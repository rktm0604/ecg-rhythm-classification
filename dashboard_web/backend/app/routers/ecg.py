"""
Multi-Beat ECG (WAV) Analysis Router.

Stateless endpoint accepting a WAV audio file, running Pan-Tompkins R-peak detection,
segmenting individual heartbeat windows, computing model predictions, morphology metrics,
risk evaluations, and recording-wide rhythm summaries.
"""

from typing import Literal
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
import numpy as np

from ..inference import inference_service
from ..recommendation_engine import recommendation_engine
from ..risk_engine import risk_engine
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
):
    """Stateless multi-beat analysis of an uploaded ECG recording in WAV format."""
    file_bytes = await file.read()
    filename = file.filename or "recording.wav"

    # 1. Decode & Validate WAV, Resample to 360 Hz & Gate on ECG-likeness
    decoded = validate_and_decode_wav(file_bytes, filename)
    signal_arr = np.asarray(
        decoded.get("resampled_signal_array", decoded["resampled_signal"]),
        dtype=np.float32,
    )
    total_samples = len(signal_arr)
    duration_sec = decoded["original_duration_seconds"]

    # 2. Pan-Tompkins R-Peak Detection
    r_peaks = pan_tompkins_detector(signal_arr, fs=360.0)

    if len(r_peaks) < 2:
        raise HTTPException(
            status_code=422,
            detail="Insufficient cardiac cycles detected in signal (minimum 2 beats required for rhythm analysis).",
        )

    # 3. Compute RR Intervals and Heart Rates
    rr_intervals = []
    for i in range(len(r_peaks) - 1):
        rr_intervals.append(float(r_peaks[i + 1] - r_peaks[i]))

    hr_list = [(60.0 * 360.0) / rr for rr in rr_intervals if rr > 0]
    mean_hr = float(np.mean(hr_list)) if hr_list else 72.0
    min_hr = float(np.min(hr_list)) if hr_list else 72.0
    max_hr = float(np.max(hr_list)) if hr_list else 72.0
    pause_count = sum(1 for rr in rr_intervals if rr > 720.0)  # > 2.0s pause (720 samples at 360 Hz)

    # 4. Multi-Beat Extraction, Inference & Risk Assessment
    beats: list[EcgBeatItem] = []
    class_counts = {"N": 0, "S": 0, "V": 0, "F": 0, "Q": 0}
    max_risk_score = 0.0
    risk_level_severity = {"LOW": 1, "MODERATE": 2, "HIGH": 3}
    highest_severity = 1
    max_risk_level = "LOW"

    for i, r_idx in enumerate(r_peaks):
        # RR features
        if i == 0:
            rr_prev = float(r_peaks[1] - r_peaks[0])
            rr_next = float(r_peaks[1] - r_peaks[0]) if len(r_peaks) > 1 else 280.0
        elif i == len(r_peaks) - 1:
            rr_prev = float(r_peaks[i] - r_peaks[i - 1])
            rr_next = rr_prev
        else:
            rr_prev = float(r_peaks[i] - r_peaks[i - 1])
            rr_next = float(r_peaks[i + 1] - r_peaks[i])

        # Running median of up to preceding 10 intervals
        prev_intervals = [
            float(r_peaks[k] - r_peaks[k - 1])
            for k in range(max(1, i - 9), i + 1)
        ]
        rr_local = float(np.median(prev_intervals)) if prev_intervals else rr_prev

        # Timeline-specific window extraction (200 samples)
        if timeline_mode == "phase2_offline":
            start = r_idx - 90
            end = r_idx + 110
            if start < 0 or end > total_samples:
                pad_left = max(0, -start)
                pad_right = max(0, end - total_samples)
                sub_win = signal_arr[max(0, start) : min(total_samples, end)]
                raw_win = np.pad(sub_win, (pad_left, pad_right), mode="edge")
            else:
                raw_win = signal_arr[start:end]
            eval_rr_next = rr_next
        else:  # phase4_causal
            start = r_idx - 199
            end = r_idx + 1
            if start < 0:
                pad_left = -start
                sub_win = signal_arr[0:end]
                raw_win = np.pad(sub_win, (pad_left, 0), mode="edge")
            else:
                raw_win = signal_arr[start:end]
            eval_rr_next = None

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
        if r_score > max_risk_score:
            max_risk_score = r_score
        if risk_level_severity.get(r_level, 1) > highest_severity:
            highest_severity = risk_level_severity.get(r_level, 1)
            max_risk_level = r_level

        time_sec = round(float(r_idx / 360.0), 3)

        beats.append(
            EcgBeatItem(
                beat_index=i,
                r_peak_sample=int(r_idx),
                time_seconds=time_sec,
                rr_prev=round(rr_prev, 1),
                rr_next=round(rr_next, 1) if timeline_mode == "phase2_offline" else None,
                rr_local=round(rr_local, 1),
                predicted_class=pred_cls,
                probabilities={k: round(v, 4) for k, v in probs.items()},
                confidence=round(confidence, 4),
                risk_score=round(r_score, 1),
                risk_level=r_level,
                qrs_duration_ms=wave_analysis.get("qrs_duration_ms"),
                morphology_score=wave_analysis.get("morphology_score"),
                fwhm_ms=wave_analysis.get("fwhm_ms"),
            )
        )

    total_beats = len(beats)
    burden_percentages = {
        cls: round((count / total_beats) * 100.0, 2)
        for cls, count in class_counts.items()
    }

    rhythm_summary = RhythmSummary(
        total_beats=total_beats,
        mean_hr_bpm=round(mean_hr, 1),
        min_hr_bpm=round(min_hr, 1),
        max_hr_bpm=round(max_hr, 1),
        class_counts=class_counts,
        burden_percentages=burden_percentages,
        max_risk_level=max_risk_level,
        max_risk_score=round(max_risk_score, 1),
        pause_count=pause_count,
        duration_seconds=round(duration_sec, 3),
    )

    # Initial baseline recommendation (no symptoms reported yet)
    rec_data = recommendation_engine.evaluate(rhythm_summary.model_dump())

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
    )


@router.post("/recommendations", response_model=RecommendationResponse)
def evaluate_symptom_recommendations(req: RecommendationRequest):
    """Dynamically evaluates triage recommendations based on rhythm summary and patient symptom checklist."""
    rec_data = recommendation_engine.evaluate(
        rhythm_summary=req.rhythm_summary.model_dump(),
        symptoms=req.symptoms,
        signal_quality=req.signal_quality,
    )
    return RecommendationResponse(**rec_data)

