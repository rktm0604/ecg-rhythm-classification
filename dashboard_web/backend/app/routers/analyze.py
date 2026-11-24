from typing import Any
from fastapi import APIRouter

from ..artifacts import artifact_store
from ..errors import InvalidFilterError
from ..inference import inference_service
from ..risk_engine import risk_engine
from ..schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    ModelReliabilityData,
    RiskComponentsData,
    RiskData,
    SequenceSummaryData,
    SignalQualityData,
    WaveformAnalysisData,
)
from ..signal_analysis import analyze_waveform

router = APIRouter(prefix="/api/analyze", tags=["analyze"])


@router.post("", response_model=AnalyzeResponse)
def analyze_beat(req: AnalyzeRequest):
    """Predicts AAMI class, computes signal metrics, and categorizes risk into LOW/MODERATE/HIGH."""
    # 1. Determine primary beat input
    if req.waveform is not None and len(req.waveform) > 0:
        waveform = req.waveform
        rr_prev = req.rr_prev or 280.0
        rr_next = req.rr_next
        rr_local = req.rr_local
    elif req.sequence is not None and len(req.sequence) > 0:
        if len(req.sequence) > 50:
            raise InvalidFilterError("Sequence length exceeds maximum allowed limit of 50 beats.")
        first = req.sequence[0]
        waveform = first.waveform
        rr_prev = first.rr_prev
        rr_next = first.rr_next
        rr_local = first.rr_local
    else:
        raise InvalidFilterError("A waveform (200 samples) or sequence of beats must be provided.")

    if rr_local is None or rr_local <= 0:
        rr_local = float((rr_prev + (rr_next or rr_prev)) / 2.0)

    # 2. Run inference on primary beat
    pred = inference_service.predict_beat(
        waveform=waveform,
        rr_prev=rr_prev,
        rr_next=rr_next,
        rr_local=rr_local,
        model_name=req.model,
        experiment=req.experiment,
    )

    # 3. Waveform mathematical analysis
    wave_analysis = analyze_waveform(
        waveform=waveform,
        rr_prev=rr_prev,
        rr_next=rr_next,
        rr_local=rr_local,
        experiment=req.experiment,
        fs=360.0,
    )

    # 4. Risk computation
    risk_res = risk_engine.compute_risk(
        probabilities=pred["probabilities"],
        rr_prev=rr_prev,
        rr_next=rr_next,
        rr_local=rr_local,
        qrs_width_ms=wave_analysis["qrs_width_ms"],
        r_amplitude=wave_analysis["r_amplitude"],
        area_asymmetry=wave_analysis["area_asymmetry"],
        signal_quality=wave_analysis["quality"]["quality_score"],
        normalized_entropy=pred["normalized_entropy"],
        experiment=req.experiment,
    )

    # 5. Model reliability data from DS2 artifacts
    artifact_store.load_artifacts()
    p2_results = artifact_store.phase2_results
    model_key = req.model
    pred_cls = pred["predicted_class"]

    final_test_report = p2_results.get("final_test", {}).get(model_key, {}).get("report", {})
    cls_report = final_test_report.get(pred_cls, {})
    ds2_prec = float(cls_report.get("precision", 0.0))
    ds2_rec = float(cls_report.get("recall", 0.0))
    ds2_f_rec = float(final_test_report.get("F", {}).get("recall", 0.0))
    ds2_q_rec = float(final_test_report.get("Q", {}).get("recall", 0.0))

    warning = None
    if ds2_rec < 0.20:
        warning = (
            f"Class '{pred_cls}' has low recall ({round(ds2_rec * 100, 1)}%) on DS2 test set. "
            "Model may under-detect or miss beats of this class."
        )

    model_reliability = ModelReliabilityData(
        predicted_class=pred_cls,
        ds2_precision=ds2_prec,
        ds2_recall=ds2_rec,
        ds2_f_recall=ds2_f_rec,
        ds2_q_recall=ds2_q_rec,
        low_recall_warning=warning,
    )

    # 6. Sequence summary if requested
    sequence_summary = None
    if req.sequence is not None and len(req.sequence) > 0:
        if len(req.sequence) > 50:
            raise InvalidFilterError("Sequence length exceeds maximum allowed limit of 50 beats.")

        beat_results = []
        for b in req.sequence:
            b_rr_local = (
                b.rr_local
                if (b.rr_local is not None and b.rr_local > 0)
                else float((b.rr_prev + (b.rr_next or b.rr_prev)) / 2.0)
            )
            b_pred = inference_service.predict_beat(
                waveform=b.waveform,
                rr_prev=b.rr_prev,
                rr_next=b.rr_next,
                rr_local=b_rr_local,
                model_name=req.model,
                experiment=req.experiment,
            )
            b_wave = analyze_waveform(
                waveform=b.waveform,
                rr_prev=b.rr_prev,
                rr_next=b.rr_next,
                rr_local=b_rr_local,
                experiment=req.experiment,
                fs=360.0,
            )
            b_risk = risk_engine.compute_risk(
                probabilities=b_pred["probabilities"],
                rr_prev=b.rr_prev,
                rr_next=b.rr_next,
                rr_local=b_rr_local,
                qrs_width_ms=b_wave["qrs_width_ms"],
                r_amplitude=b_wave["r_amplitude"],
                area_asymmetry=b_wave["area_asymmetry"],
                signal_quality=b_wave["quality"]["quality_score"],
                normalized_entropy=b_pred["normalized_entropy"],
                experiment=req.experiment,
            )
            beat_results.append(
                {
                    "predicted_class": b_pred["predicted_class"],
                    "risk": b_risk,
                    "rr_prev": b.rr_prev,
                }
            )

        seq_res = risk_engine.compute_sequence_summary(beat_results)
        sequence_summary = SequenceSummaryData(**seq_res)

    # 7. Assemble response
    quality_data = SignalQualityData(**wave_analysis["quality"])
    wave_analysis_data = WaveformAnalysisData(
        r_amplitude=wave_analysis["r_amplitude"],
        polarity=wave_analysis["polarity"],
        baseline=wave_analysis["baseline"],
        qrs_width_ms=wave_analysis["qrs_width_ms"],
        qrs_method=wave_analysis["qrs_method"],
        area_asymmetry=wave_analysis["area_asymmetry"],
        hr_prev_bpm=wave_analysis["hr_prev_bpm"],
        hr_next_bpm=wave_analysis["hr_next_bpm"],
        prematurity_index=wave_analysis["prematurity_index"],
        compensatory_pause_ratio=wave_analysis["compensatory_pause_ratio"],
        cpr_note=wave_analysis["cpr_note"],
        quality=quality_data,
    )

    risk_components = RiskComponentsData(
        model_severity_A=risk_res["components"]["model_severity_A"],
        rhythm_irregularity_I=risk_res["components"]["rhythm_irregularity_I"],
        morphology_deviation_M=risk_res["components"]["morphology_deviation_M"],
        weights=risk_res["components"]["weights"],
        robust_z_scores=risk_res["components"]["robust_z_scores"],
    )

    risk_data = RiskData(
        risk_score=risk_res["risk_score"],
        risk_level=risk_res["risk_level"],
        level_text=risk_res["level_text"],
        level_icon=risk_res["level_icon"],
        threshold_label=risk_res["threshold_label"],
        confidence_score=risk_res["confidence_score"],
        confidence_level=risk_res["confidence_level"],
        interpretation_note=risk_res["interpretation_note"],
        components=risk_components,
    )

    return AnalyzeResponse(
        model_name=pred["model_name"],
        experiment=pred["experiment"],
        predicted_class=pred["predicted_class"],
        probabilities=pred["probabilities"],
        normalized_entropy=pred["normalized_entropy"],
        normalized_waveform=pred["normalized_waveform"],
        waveform_analysis=wave_analysis_data,
        risk=risk_data,
        model_reliability=model_reliability,
        sequence_summary=sequence_summary,
    )
