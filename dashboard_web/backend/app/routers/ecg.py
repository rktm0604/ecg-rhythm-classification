"""
Multi-Beat ECG (WAV) Analysis Router.

Stateless endpoint accepting a WAV audio file, running Pan-Tompkins R-peak detection,
segmenting individual heartbeat windows, computing model predictions, morphology metrics,
risk evaluations, and recording-wide rhythm summaries.
"""

import json
import math
from typing import Literal, Optional
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
import numpy as np

from ..inference import inference_service
from ..artifacts import artifact_store
from ..recommendation_engine import recommendation_engine
from ..risk_engine import compute_wilson_ci, risk_engine
from ..rpeak_detector import pan_tompkins_detector
from ..schemas import (
    EcgAnalyzeResponse,
    EcgBeatItem,
    RecommendationRequest,
    RecommendationResponse,
    RhythmSummary,
)
from ..signal_analysis import analyze_waveform
from ..wav_processor import validate_and_decode_wav

router = APIRouter(prefix="/api/ecg", tags=["ecg"])


def _safe_zscore(window: np.ndarray) -> np.ndarray:
    """Normalize one heartbeat window with epsilon protection against division by zero."""
    win = np.asarray(window, dtype=np.float32)
    std = float(np.std(win))
    return (win - float(np.mean(win))) / (std + 1e-8)


@router.post("/analyze", response_model=EcgAnalyzeResponse)
async def analyze_ecg_recording(
    file: UploadFile = File(...),
    model: Literal["Random Forest", "1D-CNN"] = Form("Random Forest"),
    timeline_mode: Literal["phase2_offline", "phase4_causal"] = Form("phase2_offline"),
    channel: int = Form(0),
    invert_polarity: bool = Form(False),
    fs_override: Optional[int] = Form(None),
    custom_peaks: Optional[str] = Form(None),
):
    """Stateless multi-beat analysis of an uploaded ECG recording in WAV format."""
    file_bytes = await file.read()
    filename = file.filename or "recording.wav"

    # 1. Decode & Validate WAV, Resample to 360 Hz & Gate on ECG-likeness
    decoded = validate_and_decode_wav(
        file_bytes,
        filename,
        channel=channel,
        invert_polarity=invert_polarity,
        fs_override=fs_override,
    )
    signal_arr = np.asarray(
        decoded.get("resampled_signal_array", decoded["resampled_signal"]),
        dtype=np.float32,
    )
    total_samples = len(signal_arr)
    duration_sec = decoded["original_duration_seconds"]
    stage_log = [f"Decoded & resampled {filename} to 360 Hz ({total_samples} samples)"]

    # 2. Pan-Tompkins R-Peak Detection or Custom User Peaks
    if custom_peaks is not None:
        try:
            parsed_peaks = json.loads(custom_peaks)
            if not isinstance(parsed_peaks, list):
                raise ValueError("custom_peaks must be a JSON array of sample indices.")
            valid_peaks = sorted(
                set(int(p) for p in parsed_peaks if 0 <= int(p) < total_samples)
            )
            r_peaks = np.asarray(valid_peaks, dtype=int)
            stage_log.append(f"Using {len(r_peaks)} user-edited R-peaks")
        except Exception as exc:
            raise HTTPException(status_code=422, detail=f"Invalid custom_peaks: {exc}")
    else:
        r_peaks = pan_tompkins_detector(signal_arr, fs=360.0)
        stage_log.append(f"Pan-Tompkins detected {len(r_peaks)} R-peaks")

    if len(r_peaks) < 2:
        raise HTTPException(
            status_code=422,
            detail="Insufficient cardiac cycles detected in signal (minimum 2 beats required for rhythm analysis).",
        )

    # 3. Compute RR Intervals and Heart Rates across detected peaks
    rr_intervals = []
    for i in range(len(r_peaks) - 1):
        rr_intervals.append(float(r_peaks[i + 1] - r_peaks[i]))

    hr_list = [(60.0 * 360.0) / rr for rr in rr_intervals if rr > 0]
    mean_hr = float(np.mean(hr_list)) if hr_list else 72.0
    min_hr = float(np.min(hr_list)) if hr_list else 72.0
    max_hr = float(np.max(hr_list)) if hr_list else 72.0
    pause_count = sum(1 for rr in rr_intervals if rr > 720.0)  # > 2.0s pause (720 samples at 360 Hz)

    # Load reference stats for QRS comparison
    qrs_ref = risk_engine.ref_stats.get("normal_morphology_reference", {}).get("qrs_duration_ms", {})
    qrs_ref_median = float(qrs_ref.get("median", 30.56))
    qrs_ref_scale = float(qrs_ref.get("scale_1_4826_mad", 37.06))
    qrs_ref_iqr = float(qrs_ref.get("iqr", 50.0))

    # Load model reliability from DS2 artifacts
    artifact_store.load_artifacts()
    p2_results = artifact_store.phase2_results
    final_test_report = p2_results.get("final_test", {}).get(model, {}).get("report", {})
    ds2_f_rec = float(final_test_report.get("F", {}).get("recall", 0.0))
    ds2_q_rec = float(final_test_report.get("Q", {}).get("recall", 0.0))

    # 4. Multi-Beat Extraction, Inference & Risk Assessment with Edge Beat Skipping (W-01)
    beats: list[EcgBeatItem] = []
    class_counts = {"N": 0, "S": 0, "V": 0, "F": 0, "Q": 0}
    total_detected_peaks = len(r_peaks)

    for i, r_idx in enumerate(r_peaks):
        # Strict boundary and neighbor checks (W-01: Beats lacking context are skipped, not padded)
        if timeline_mode == "phase2_offline":
            # Phase 2 requires: previous peak, next peak, 90 samples before R, 110 samples after R
            if i == 0 or i == total_detected_peaks - 1:
                continue
            start = r_idx - 90
            end = r_idx + 110
            if start < 0 or end > total_samples:
                continue
            rr_prev = float(r_peaks[i] - r_peaks[i - 1])
            rr_next = float(r_peaks[i + 1] - r_peaks[i])
            eval_rr_next = rr_next
            r_peak_offset = 90
        else:  # phase4_causal
            # Phase 4 requires: previous peak, 199 samples before R
            if i == 0:
                continue
            start = r_idx - 199
            end = r_idx + 1
            if start < 0 or end > total_samples:
                continue
            rr_prev = float(r_peaks[i] - r_peaks[i - 1])
            rr_next = None
            eval_rr_next = None
            r_peak_offset = 199

        # Running median of up to preceding 10 intervals
        prev_intervals = [
            float(r_peaks[k] - r_peaks[k - 1])
            for k in range(max(1, i - 9), i + 1)
        ]
        rr_local = float(np.median(prev_intervals)) if prev_intervals else rr_prev

        # Exact unpadded window slice
        raw_win = signal_arr[start:end]
        norm_win = _safe_zscore(raw_win).tolist()

        # Inference
        pred = inference_service.predict_beat(
            waveform=norm_win,
            rr_prev=rr_prev,
            rr_next=eval_rr_next,
            rr_local=rr_local,
            model_name=model,
            experiment=timeline_mode,
        )

        pred_cls = pred["predicted_class"]
        class_counts[pred_cls] = class_counts.get(pred_cls, 0) + 1
        probs = pred["probabilities"]
        confidence = float(max(probs.values()))
        pred_cls_prob = float(probs.get(pred_cls, confidence))

        # Waveform morphological metrics
        wave_analysis = analyze_waveform(
            waveform=norm_win,
            rr_prev=rr_prev,
            rr_next=eval_rr_next,
            rr_local=rr_local,
            experiment=timeline_mode,
            fs=360.0,
        )

        # Risk scoring
        risk_res = risk_engine.compute_risk(
            probabilities=probs,
            rr_prev=rr_prev,
            rr_next=eval_rr_next,
            rr_local=rr_local,
            qrs_width_ms=wave_analysis["qrs_width_ms"],
            r_amplitude=wave_analysis["r_amplitude"],
            area_asymmetry=wave_analysis["area_asymmetry"],
            signal_quality=wave_analysis["quality"]["quality_score"],
            normalized_entropy=pred["normalized_entropy"],
            experiment=timeline_mode,
        )

        r_score = float(risk_res["risk_score"])
        r_level = str(risk_res["risk_level"])

        time_sec = round(float(r_idx / 360.0), 3)

        # W-02: FWHM from wave_analysis["qrs_fwhm_ms"]
        fwhm_val = wave_analysis.get("qrs_fwhm_ms")
        fwhm_ms = round(float(fwhm_val), 2) if fwhm_val is not None else None

        # W-03: QRS Duration & reference comparison
        qrs_dur = wave_analysis.get("qrs_duration_ms")
        qrs_duration_ms = round(float(qrs_dur), 2) if qrs_dur is not None else None
        qrs_robust_z = (
            round(abs(float(qrs_dur) - qrs_ref_median) / qrs_ref_scale, 2)
            if qrs_dur is not None
            else None
        )

        # W-05: Certainty Index C = (1 - H) * Q
        norm_entropy = float(pred.get("normalized_entropy", 0.0))
        qual_score = float(wave_analysis["quality"]["quality_score"])
        certainty_c = max(0.0, min(1.0, (1.0 - norm_entropy) * qual_score))
        if certainty_c >= 0.80:
            certainty_label = "High"
        elif certainty_c >= 0.60:
            certainty_label = "Moderate"
        else:
            certainty_label = "Low"

        # W-07: Model reliability for predicted class
        cls_rep = final_test_report.get(pred_cls, {})
        ds2_prec = float(cls_rep.get("precision", 0.0))
        ds2_rec = float(cls_rep.get("recall", 0.0))
        warning_msg = None
        if ds2_rec < 0.20:
            warning_msg = (
                f"Class '{pred_cls}' has low recall ({round(ds2_rec * 100, 1)}%) on DS2 test set. "
                "Model may under-detect or miss beats of this class."
            )
        model_rel = {
            "predicted_class": pred_cls,
            "ds2_precision": round(ds2_prec, 4),
            "ds2_recall": round(ds2_rec, 4),
            "ds2_f_recall": round(ds2_f_rec, 4),
            "ds2_q_recall": round(ds2_q_rec, 4),
            "low_recall_warning": warning_msg,
        }

        # Rhythm metrics dict
        rhythm_metrics = {
            "prematurity_index": wave_analysis.get("prematurity_index"),
            "pause_ratio_PR": wave_analysis.get("pause_ratio_PR"),
            "pair_sum_ratio_SR": wave_analysis.get("pair_sum_ratio_SR"),
            "pause_pattern_label": wave_analysis.get("pause_pattern_label"),
            "irregularity_I": wave_analysis.get("irregularity_I"),
            "compensatory_pause_ratio": wave_analysis.get("compensatory_pause_ratio"),
            "cpr_note": wave_analysis.get("cpr_note"),
            "hr_prev_bpm": wave_analysis.get("hr_prev_bpm"),
            "hr_next_bpm": wave_analysis.get("hr_next_bpm"),
        }

        beats.append(
            EcgBeatItem(
                beat_index=len(beats),
                r_peak_sample=int(r_idx),
                time_seconds=time_sec,
                rr_prev=round(rr_prev, 1),
                rr_next=round(rr_next, 1) if timeline_mode == "phase2_offline" else None,
                rr_local=round(rr_local, 1),
                predicted_class=pred_cls,
                probabilities={k: round(v, 4) for k, v in probs.items()},
                confidence=round(confidence, 4),
                certainty=round(certainty_c, 4),
                certainty_label=certainty_label,
                predicted_class_probability=round(pred_cls_prob, 4),
                risk_score=round(r_score, 1),
                risk_level=r_level,
                qrs_duration_ms=qrs_duration_ms,
                qrs_robust_z=qrs_robust_z,
                qrs_reference_median=qrs_ref_median,
                qrs_reference_iqr=qrs_ref_iqr,
                morphology_score=wave_analysis.get("morphology_score"),
                fwhm_ms=fwhm_ms,
                waveform=[round(float(val), 4) for val in norm_win],
                r_peak_offset=r_peak_offset,
                qrs_onset_sample=(
                    int(wave_analysis["qrs_onset_sample"])
                    if wave_analysis.get("qrs_onset_sample") is not None
                    else None
                ),
                qrs_offset_sample=(
                    int(wave_analysis["qrs_offset_sample"])
                    if wave_analysis.get("qrs_offset_sample") is not None
                    else None
                ),
                risk_components=risk_res.get("components", {}),
                signal_quality_details=wave_analysis.get("quality", {}),
                rhythm_metrics=rhythm_metrics,
                model_reliability=model_rel,
            )
        )

    analysed_beats = len(beats)
    edge_skipped_count = total_detected_peaks - analysed_beats
    edge_skipped_reason = (
        f"Analysed {analysed_beats} of {total_detected_peaks} detected beats; "
        f"{edge_skipped_count} edge beats skipped: not enough signal before or after"
    )

    if analysed_beats == 0:
        raise HTTPException(
            status_code=422,
            detail="No beats could be analysed due to insufficient boundary signal around detected peaks.",
        )

    # Class burdens and Wilson 95% confidence intervals (W-06)
    burden_percentages = {
        cls: round((count / analysed_beats) * 100.0, 2)
        for cls, count in class_counts.items()
    }
    burden_intervals: dict[str, list[float]] = {}
    for cls, count in class_counts.items():
        lo, hi = compute_wilson_ci(count, analysed_beats)
        burden_intervals[cls] = [round(lo, 4), round(hi, 4)]

    # W-04: Nearest-rank 90th percentile recording level calculation
    beat_scores = [b.risk_score for b in beats]
    sorted_scores = sorted(beat_scores)
    idx_90th = math.ceil(0.90 * analysed_beats) - 1
    recording_level_score = float(sorted_scores[idx_90th])

    def _map_level(score: float) -> str:
        if score < 25.0:
            return "LOW"
        elif score < 60.0:
            return "MODERATE"
        else:
            return "HIGH"

    recording_level = _map_level(recording_level_score)
    highest_beat_score = float(max(beat_scores))
    highest_beat_level = _map_level(highest_beat_score)

    rhythm_summary = RhythmSummary(
        total_beats=analysed_beats,
        total_detected_peaks=total_detected_peaks,
        analysed_beats=analysed_beats,
        edge_skipped_count=edge_skipped_count,
        edge_skipped_reason=edge_skipped_reason,
        mean_hr_bpm=round(mean_hr, 1),
        min_hr_bpm=round(min_hr, 1),
        max_hr_bpm=round(max_hr, 1),
        class_counts=class_counts,
        burden_percentages=burden_percentages,
        burden_intervals=burden_intervals,
        recording_level=recording_level,
        recording_level_score=round(recording_level_score, 1),
        highest_beat_level=highest_beat_level,
        highest_beat_score=round(highest_beat_score, 1),
        max_risk_level=highest_beat_level,
        max_risk_score=round(highest_beat_score, 1),
        pause_count=pause_count,
        duration_seconds=round(duration_sec, 3),
    )

    # Initial baseline recommendation (no symptoms reported yet)
    rec_data = recommendation_engine.evaluate(
        rhythm_summary=rhythm_summary.model_dump(),
        symptoms={"urgent": [], "nonurgent": []},
        beats=beats,
        model_name=model,
    )

    stage_log.append(
        f"Analysed {analysed_beats} of {total_detected_peaks} beats ({edge_skipped_count} edge beats skipped)"
    )
    stage_log.append(
        f"Evaluated Recommendation Engine v2 (Tier {rec_data['tier_id']}, Step {rec_data['next_step']['index']})"
    )

    return EcgAnalyzeResponse(
        filename=filename,
        duration_seconds=round(duration_sec, 3),
        sample_rate=360,
        total_samples=total_samples,
        model_name=model,
        timeline_mode=timeline_mode,
        rhythm_summary=rhythm_summary,
        beats=beats,
        signal_samples=[round(float(v), 4) for v in signal_arr],
        recommendation=RecommendationResponse(**rec_data),
        stage_log=stage_log,
    )


@router.post("/recommend", response_model=RecommendationResponse)
@router.post("/recommendations", response_model=RecommendationResponse)
def evaluate_recommendations(req: RecommendationRequest):
    """Dynamically evaluates screening recommendations v2 based on summary, beats, and symptoms."""
    sum_obj = req.summary or req.rhythm_summary
    if sum_obj is None:
        raise HTTPException(
            status_code=422,
            detail="Missing summary object in recommendation request.",
        )
    rec_data = recommendation_engine.evaluate(
        rhythm_summary=sum_obj.model_dump(),
        symptoms=req.symptoms,
        beats=req.beats,
        signal_quality=req.signal_quality,
        model_name=req.model_name,
    )
    return RecommendationResponse(**rec_data)

