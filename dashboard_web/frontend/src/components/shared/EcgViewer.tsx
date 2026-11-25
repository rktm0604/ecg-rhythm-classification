import React, { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  PlusCircle,
  Trash2,
  Undo2,
  Redo2,
  RotateCcw,
  Table,
} from 'lucide-react';
import './EcgViewer.css';

export interface EcgPeakMarker {
  sample: number;
  beatClass?: string;
  riskLevel?: string;
  isFlagged?: boolean;
  label?: string;
}

export interface EcgViewerProps {
  signal: number[];
  sampleRate?: number;
  peaks?: EcgPeakMarker[];
  mode?: 'readonly' | 'edit';
  selectedPeakSample?: number | null;
  onSelectPeak?: (sample: number | null) => void;
  onAddPeak?: (sample: number) => void;
  onRemovePeak?: (sample: number) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onResetPeaks?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  height?: number;
  className?: string;
}

export const EcgViewer: React.FC<EcgViewerProps> = ({
  signal,
  sampleRate = 360,
  peaks = [],
  mode = 'readonly',
  selectedPeakSample = null,
  onSelectPeak,
  onAddPeak,
  onRemovePeak,
  onUndo,
  onRedo,
  onResetPeaks,
  canUndo = false,
  canRedo = false,
  height = 240,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);

  const totalDurationSec = Math.max(0.1, signal.length / sampleRate);
  const defaultSpan = Math.min(10, totalDurationSec);

  const [viewStartSec, setViewStartSec] = useState<number>(0);
  const [viewDurationSec, setViewDurationSec] = useState<number>(defaultSpan);
  const [containerWidth, setContainerWidth] = useState<number>(800);

  const [isAddMode, setIsAddMode] = useState<boolean>(false);
  const [crosshairSec, setCrosshairSec] = useState<number | null>(null);
  const [showTable, setShowTable] = useState<boolean>(false);
  const [isDraggingPan, setIsDraggingPan] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; startSec: number }>({ x: 0, startSec: 0 });

  // Reset viewport when signal length changes significantly
  useEffect(() => {
    setViewStartSec(0);
    setViewDurationSec(Math.min(10, Math.max(0.1, signal.length / sampleRate)));
  }, [signal.length, sampleRate]);

  // Measure container width dynamically
  useEffect(() => {
    const updateWidth = () => {
      if (containerRef.current) {
        setContainerWidth(Math.max(300, containerRef.current.clientWidth));
      }
    };
    updateWidth();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateWidth) : null;
    if (ro && containerRef.current) {
      ro.observe(containerRef.current);
    }
    window.addEventListener('resize', updateWidth);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateWidth);
    };
  }, []);

  // Amplitude bounds
  const { minAmp, maxAmp } = useMemo(() => {
    if (!signal || signal.length === 0) return { minAmp: -1, maxAmp: 1 };
    let min = signal[0];
    let max = signal[0];
    for (let i = 1; i < signal.length; i++) {
      if (signal[i] < min) min = signal[i];
      if (signal[i] > max) max = signal[i];
    }
    const pad = (max - min) * 0.12 || 0.5;
    return { minAmp: min - pad, maxAmp: max + pad };
  }, [signal]);

  const sortedPeaks = useMemo(() => {
    return [...peaks].sort((a, b) => a.sample - b.sample);
  }, [peaks]);

  // Helper conversions
  const secToX = useCallback(
    (sec: number) => ((sec - viewStartSec) / viewDurationSec) * containerWidth,
    [viewStartSec, viewDurationSec, containerWidth]
  );

  const xToSec = useCallback(
    (x: number) => viewStartSec + (x / containerWidth) * viewDurationSec,
    [viewStartSec, viewDurationSec, containerWidth]
  );

  const ampToY = useCallback(
    (amp: number) => {
      const topPad = 24;
      const bottomPad = 28;
      const plotH = Math.max(40, height - topPad - bottomPad);
      const norm = (amp - minAmp) / (maxAmp - minAmp || 1);
      return topPad + plotH * (1 - norm);
    },
    [minAmp, maxAmp, height]
  );

  // Zoom controls
  const handleZoom = useCallback(
    (factor: number, anchorSec?: number) => {
      const center = anchorSec ?? viewStartSec + viewDurationSec / 2;
      const nextDur = Math.min(totalDurationSec, Math.max(0.5, viewDurationSec * factor));
      const ratio = (center - viewStartSec) / viewDurationSec;
      let nextStart = center - ratio * nextDur;
      nextStart = Math.max(0, Math.min(totalDurationSec - nextDur, nextStart));
      setViewDurationSec(nextDur);
      setViewStartSec(nextStart);
    },
    [viewStartSec, viewDurationSec, totalDurationSec]
  );

  const handleFit = useCallback(() => {
    setViewStartSec(0);
    setViewDurationSec(totalDurationSec);
  }, [totalDurationSec]);

  // Snap to local extremum within +/- 40 ms
  const snapToExtremum = useCallback(
    (targetSample: number) => {
      const halfWin = Math.round(0.04 * sampleRate); // 40ms
      const lo = Math.max(0, targetSample - halfWin);
      const hi = Math.min(signal.length - 1, targetSample + halfWin);
      let bestIdx = targetSample;
      let bestAbs = -1;
      for (let i = lo; i <= hi; i++) {
        const val = Math.abs(signal[i]);
        if (val > bestAbs) {
          bestAbs = val;
          bestIdx = i;
        }
      }
      return bestIdx;
    },
    [signal, sampleRate]
  );

  // Draw main ECG canvas with min-max decimation & clinical ECG grid
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = containerWidth * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = '#FFFBF0';
    ctx.fillRect(0, 0, containerWidth, height);

    const topPad = 24;
    const bottomPad = 28;
    const plotBottom = height - bottomPad;

    // Grid spacing: 0.04s minor, 0.2s major when zoomed in enough
    const pxPerSec = containerWidth / viewDurationSec;
    const drawMinor = pxPerSec >= 100;
    const majorStep = pxPerSec >= 60 ? 0.2 : pxPerSec >= 20 ? 1.0 : 2.0;

    if (drawMinor) {
      ctx.strokeStyle = 'rgba(227, 213, 184, 0.45)';
      ctx.lineWidth = 0.75;
      const firstMinor = Math.floor(viewStartSec / 0.04) * 0.04;
      for (let t = firstMinor; t <= viewStartSec + viewDurationSec; t += 0.04) {
        const x = secToX(t);
        if (x >= 0 && x <= containerWidth) {
          ctx.beginPath();
          ctx.moveTo(x, topPad);
          ctx.lineTo(x, plotBottom);
          ctx.stroke();
        }
      }
    }

    // Major grid + time axis ticks
    ctx.strokeStyle = '#E3D5B8';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#5C5346';
    ctx.font = '11px ui-monospace, monospace';
    ctx.textAlign = 'center';

    const firstMajor = Math.floor(viewStartSec / majorStep) * majorStep;
    for (let t = firstMajor; t <= viewStartSec + viewDurationSec + 0.001; t += majorStep) {
      const x = secToX(t);
      if (x >= 0 && x <= containerWidth) {
        ctx.beginPath();
        ctx.moveTo(x, topPad);
        ctx.lineTo(x, plotBottom);
        ctx.stroke();

        // Time tick label
        if (x > 20 && x < containerWidth - 20) {
          ctx.fillText(`${t.toFixed(majorStep < 1 ? 1 : 0)}s`, x, height - 8);
        }
      }
    }

    // Baseline axis line
    ctx.strokeStyle = '#C8B89A';
    ctx.beginPath();
    ctx.moveTo(0, plotBottom);
    ctx.lineTo(containerWidth, plotBottom);
    ctx.stroke();

    // Waveform drawing with min-max decimation per pixel column
    if (signal.length > 0) {
      ctx.strokeStyle = '#2B2118';
      ctx.lineWidth = 1.6;
      ctx.beginPath();

      const startSample = Math.max(0, Math.floor(viewStartSec * sampleRate));
      const endSample = Math.min(
        signal.length - 1,
        Math.ceil((viewStartSec + viewDurationSec) * sampleRate)
      );
      const samplesInView = endSample - startSample;

      if (samplesInView <= containerWidth * 2) {
        // Direct polyline when zoomed in
        let started = false;
        for (let s = startSample; s <= endSample; s++) {
          const x = secToX(s / sampleRate);
          const y = ampToY(signal[s]);
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
      } else {
        // Min-max decimation per pixel column
        for (let px = 0; px < containerWidth; px++) {
          const t0 = xToSec(px);
          const t1 = xToSec(px + 1);
          const s0 = Math.max(0, Math.floor(t0 * sampleRate));
          const s1 = Math.min(signal.length - 1, Math.ceil(t1 * sampleRate));
          if (s0 > s1) continue;

          let minV = signal[s0];
          let maxV = signal[s0];
          for (let s = s0 + 1; s <= s1; s++) {
            if (signal[s] < minV) minV = signal[s];
            if (signal[s] > maxV) maxV = signal[s];
          }
          const yMin = ampToY(maxV);
          const yMax = ampToY(minV);
          ctx.moveTo(px, yMin);
          ctx.lineTo(px, Math.max(yMin + 1, yMax));
        }
      }
      ctx.stroke();
    }
  }, [
    signal,
    sampleRate,
    containerWidth,
    height,
    viewStartSec,
    viewDurationSec,
    secToX,
    xToSec,
    ampToY,
  ]);

  // Draw Minimap
  useEffect(() => {
    const canvas = minimapRef.current;
    if (!canvas || signal.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = containerWidth;
    const h = 32;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#F3E9D2';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#6B5B48';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const step = Math.max(1, Math.floor(signal.length / w));
    for (let px = 0; px < w; px++) {
      const idx = Math.min(signal.length - 1, Math.floor((px / w) * signal.length));
      let minV = signal[idx];
      let maxV = signal[idx];
      for (let k = 0; k < step && idx + k < signal.length; k++) {
        const v = signal[idx + k];
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
      const y1 = h - ((maxV - minAmp) / (maxAmp - minAmp || 1)) * (h - 4) - 2;
      const y2 = h - ((minV - minAmp) / (maxAmp - minAmp || 1)) * (h - 4) - 2;
      ctx.moveTo(px, y1);
      ctx.lineTo(px, Math.max(y1 + 1, y2));
    }
    ctx.stroke();

    // Highlight active viewport window
    const vx0 = (viewStartSec / totalDurationSec) * w;
    const vw = (viewDurationSec / totalDurationSec) * w;
    ctx.fillStyle = 'rgba(31, 95, 91, 0.22)';
    ctx.fillRect(vx0, 0, vw, h);
    ctx.strokeStyle = '#1F5F5B';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(vx0, 0.5, vw, h - 1);
  }, [signal, containerWidth, minAmp, maxAmp, viewStartSec, viewDurationSec, totalDurationSec]);

  // Mouse interactions on main plot
  const handlePlotMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isAddMode && mode === 'edit' && onAddPeak) {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const clickSec = xToSec(x);
      const rawSample = Math.round(clickSec * sampleRate);
      const snapped = snapToExtremum(rawSample);
      onAddPeak(snapped);
      return;
    }

    setIsDraggingPan(true);
    dragStartRef.current = { x: e.clientX, startSec: viewStartSec };
  };

  const handlePlotMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const sec = Math.max(0, Math.min(totalDurationSec, xToSec(x)));
    setCrosshairSec(sec);

    if (isDraggingPan) {
      const dx = e.clientX - dragStartRef.current.x;
      const dt = (dx / containerWidth) * viewDurationSec;
      const nextStart = Math.max(
        0,
        Math.min(totalDurationSec - viewDurationSec, dragStartRef.current.startSec - dt)
      );
      setViewStartSec(nextStart);
    }
  };

  const handlePlotMouseUp = () => {
    setIsDraggingPan(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.2 : 0.82;
      handleZoom(factor, crosshairSec ?? undefined);
    }
  };

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (sortedPeaks.length > 0 && onSelectPeak) {
        const curIdx = sortedPeaks.findIndex((p) => p.sample === selectedPeakSample);
        const nextIdx = curIdx < 0 ? 0 : Math.min(sortedPeaks.length - 1, curIdx + 1);
        const nextSample = sortedPeaks[nextIdx].sample;
        onSelectPeak(nextSample);
        const nextSec = nextSample / sampleRate;
        if (nextSec < viewStartSec || nextSec > viewStartSec + viewDurationSec) {
          setViewStartSec(Math.max(0, Math.min(totalDurationSec - viewDurationSec, nextSec - viewDurationSec / 2)));
        }
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (sortedPeaks.length > 0 && onSelectPeak) {
        const curIdx = sortedPeaks.findIndex((p) => p.sample === selectedPeakSample);
        const prevIdx = curIdx <= 0 ? 0 : curIdx - 1;
        const prevSample = sortedPeaks[prevIdx].sample;
        onSelectPeak(prevSample);
        const prevSec = prevSample / sampleRate;
        if (prevSec < viewStartSec || prevSec > viewStartSec + viewDurationSec) {
          setViewStartSec(Math.max(0, Math.min(totalDurationSec - viewDurationSec, prevSec - viewDurationSec / 2)));
        }
      }
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      handleZoom(0.75);
    } else if (e.key === '-') {
      e.preventDefault();
      handleZoom(1.33);
    } else if (e.key === '0' || e.key.toLowerCase() === 'f') {
      e.preventDefault();
      handleFit();
    } else if (mode === 'edit') {
      if (e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setIsAddMode((prev) => !prev);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedPeakSample !== null && onRemovePeak) {
        e.preventDefault();
        onRemovePeak(selectedPeakSample);
      } else if (e.key === 'Enter' && isAddMode && crosshairSec !== null && onAddPeak) {
        e.preventDefault();
        const snapped = snapToExtremum(Math.round(crosshairSec * sampleRate));
        onAddPeak(snapped);
      }
    }
  };

  // Visible peaks in current viewport
  const visiblePeaks = useMemo(() => {
    const sMin = viewStartSec * sampleRate - 10;
    const sMax = (viewStartSec + viewDurationSec) * sampleRate + 10;
    return sortedPeaks.filter((p) => p.sample >= sMin && p.sample <= sMax);
  }, [sortedPeaks, viewStartSec, viewDurationSec, sampleRate]);

  // Crosshair sample amplitude
  const crosshairAmp = useMemo(() => {
    if (crosshairSec === null || signal.length === 0) return null;
    const idx = Math.max(0, Math.min(signal.length - 1, Math.round(crosshairSec * sampleRate)));
    return signal[idx];
  }, [crosshairSec, signal, sampleRate]);

  // Selected peak RR interval
  const selectedPeakRR = useMemo(() => {
    if (selectedPeakSample === null) return null;
    const idx = sortedPeaks.findIndex((p) => p.sample === selectedPeakSample);
    if (idx <= 0) return null;
    const diffSamples = sortedPeaks[idx].sample - sortedPeaks[idx - 1].sample;
    return Math.round((diffSamples / sampleRate) * 1000);
  }, [sortedPeaks, selectedPeakSample, sampleRate]);

  return (
    <div
      ref={containerRef}
      className={`shared-ecg-viewer ${isAddMode ? 'mode-add' : ''} ${className}`}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      role="region"
      aria-label={`Interactive ECG waveform viewer. ${sortedPeaks.length} peaks marked. Use Left/Right arrows to select peaks, +/- to zoom.`}
    >
      {/* Toolbar */}
      <div className="ecg-viewer-toolbar">
        <div className="ecg-toolbar-group">
          <button
            type="button"
            className="ecg-tool-btn"
            onClick={() => handleZoom(0.75)}
            aria-label="Zoom in"
            title="Zoom in (+)"
          >
            <ZoomIn size={15} aria-hidden="true" />
            <span>Zoom In</span>
          </button>
          <button
            type="button"
            className="ecg-tool-btn"
            onClick={() => handleZoom(1.33)}
            aria-label="Zoom out"
            title="Zoom out (-)"
          >
            <ZoomOut size={15} aria-hidden="true" />
            <span>Zoom Out</span>
          </button>
          <button
            type="button"
            className="ecg-tool-btn"
            onClick={handleFit}
            aria-label="Fit full signal"
            title="Fit signal (F)"
          >
            <Maximize2 size={15} aria-hidden="true" />
            <span>Fit</span>
          </button>
        </div>

        {mode === 'edit' && (
          <div className="ecg-toolbar-group">
            <button
              type="button"
              className={`ecg-tool-btn ${isAddMode ? 'is-active' : ''}`}
              onClick={() => setIsAddMode((prev) => !prev)}
              aria-pressed={isAddMode}
              title="Toggle Add Peak mode (A)"
            >
              <PlusCircle size={15} aria-hidden="true" />
              <span>{isAddMode ? 'Adding (Click Trace)' : 'Add Peak (A)'}</span>
            </button>
            <button
              type="button"
              className="ecg-tool-btn"
              disabled={selectedPeakSample === null}
              onClick={() => selectedPeakSample !== null && onRemovePeak?.(selectedPeakSample)}
              title="Remove selected peak (Delete)"
            >
              <Trash2 size={15} aria-hidden="true" />
              <span>Remove</span>
            </button>
            <button
              type="button"
              className="ecg-tool-btn"
              disabled={!canUndo}
              onClick={onUndo}
              title="Undo"
            >
              <Undo2 size={15} aria-hidden="true" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              className="ecg-tool-btn"
              disabled={!canRedo}
              onClick={onRedo}
              title="Redo"
            >
              <Redo2 size={15} aria-hidden="true" />
              <span>Redo</span>
            </button>
            <button
              type="button"
              className="ecg-tool-btn"
              onClick={onResetPeaks}
              title="Reset to auto-detected peaks"
            >
              <RotateCcw size={15} aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        )}

        <div className="ecg-toolbar-group">
          <button
            type="button"
            className={`ecg-tool-btn ${showTable ? 'is-active' : ''}`}
            onClick={() => setShowTable((prev) => !prev)}
            aria-expanded={showTable}
          >
            <Table size={15} aria-hidden="true" />
            <span>Peaks Table ({sortedPeaks.length})</span>
          </button>
        </div>
      </div>

      {/* Main Canvas + Non-Scaled SVG Overlay */}
      <div
        className="ecg-viewer-plot"
        style={{ height: `${height}px` }}
        onMouseDown={handlePlotMouseDown}
        onMouseMove={handlePlotMouseMove}
        onMouseUp={handlePlotMouseUp}
        onMouseLeave={() => {
          setIsDraggingPan(false);
          setCrosshairSec(null);
        }}
        onWheel={handleWheel}
      >
        <canvas ref={canvasRef} className="ecg-canvas" />

        {/* Fixed 1:1 Screen Pixel SVG Overlay (fixes W-09 distortion) */}
        <svg
          className="ecg-svg-overlay"
          width={containerWidth}
          height={height}
          viewBox={`0 0 ${containerWidth} ${height}`}
          aria-hidden="true"
        >
          {/* Crosshair vertical line */}
          {crosshairSec !== null && (
            <line
              x1={secToX(crosshairSec)}
              y1={24}
              x2={secToX(crosshairSec)}
              y2={height - 28}
              stroke="#1F5F5B"
              strokeWidth={1}
              strokeDasharray="4 3"
            />
          )}

          {/* Peak Markers: Fixed 5px screen radius with 2px #FFFBF0 stroke */}
          {visiblePeaks.map((peak) => {
            const cx = secToX(peak.sample / sampleRate);
            const cy = ampToY(signal[peak.sample] ?? 0);
            const isSelected = peak.sample === selectedPeakSample;
            const fill = isSelected
              ? '#1F5F5B'
              : peak.isFlagged
              ? '#C98A1B'
              : '#B5532F';

            return (
              <g
                key={peak.sample}
                style={{ cursor: 'pointer' }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPeak?.(peak.sample);
                }}
              >
                {isSelected && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={9}
                    fill="none"
                    stroke="#1F5F5B"
                    strokeWidth={2}
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={5}
                  fill={fill}
                  stroke="#FFFBF0"
                  strokeWidth={2}
                />
              </g>
            );
          })}
        </svg>

        {/* HTML Overlay Labels (never stretched or rotated) */}
        <div className="ecg-html-overlay" aria-hidden="true">
          {visiblePeaks.map((peak) => {
            if (!peak.beatClass && !peak.label) return null;
            const leftPx = secToX(peak.sample / sampleRate);
            const topPx = Math.max(4, ampToY(signal[peak.sample] ?? 0) - 26);
            return (
              <span
                key={`lbl-${peak.sample}`}
                className={`ecg-peak-html-label ${peak.isFlagged ? 'is-flagged' : ''}`}
                style={{ left: `${leftPx}px`, top: `${topPx}px` }}
              >
                {peak.label || peak.beatClass}
              </span>
            );
          })}
        </div>

        {/* Crosshair Readout Pill */}
        {(crosshairSec !== null || selectedPeakRR !== null) && (
          <div className="ecg-readout-pill tabular-nums">
            {crosshairSec !== null && crosshairAmp !== null && (
              <span>
                t = {crosshairSec.toFixed(3)} s | amp = {crosshairAmp.toFixed(2)}
              </span>
            )}
            {selectedPeakRR !== null && (
              <span className="ecg-rr-readout">
                Selected RR: <strong>{selectedPeakRR} ms</strong>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Minimap Brush */}
      <div
        className="ecg-minimap-container"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const frac = (e.clientX - rect.left) / rect.width;
          const targetCenter = frac * totalDurationSec;
          const nextStart = Math.max(
            0,
            Math.min(totalDurationSec - viewDurationSec, targetCenter - viewDurationSec / 2)
          );
          setViewStartSec(nextStart);
        }}
        title="Click minimap to jump to position"
      >
        <canvas ref={minimapRef} className="ecg-minimap-canvas" />
      </div>

      {/* Accessible Data Table of Peaks */}
      {showTable && (
        <div className="ecg-peaks-table-wrap">
          <table className="ecg-peaks-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Time (s)</th>
                <th>Sample</th>
                <th>RR Interval (ms)</th>
                <th>Class</th>
              </tr>
            </thead>
            <tbody>
              {sortedPeaks.map((p, idx) => {
                const rrMs =
                  idx > 0
                    ? Math.round(((p.sample - sortedPeaks[idx - 1].sample) / sampleRate) * 1000)
                    : null;
                return (
                  <tr
                    key={`row-${p.sample}`}
                    className={p.sample === selectedPeakSample ? 'is-selected' : ''}
                    onClick={() => onSelectPeak?.(p.sample)}
                  >
                    <td className="tabular-nums">{idx + 1}</td>
                    <td className="tabular-nums">{(p.sample / sampleRate).toFixed(3)}</td>
                    <td className="tabular-nums">{p.sample}</td>
                    <td className="tabular-nums">{rrMs !== null ? `${rrMs} ms` : '—'}</td>
                    <td>{p.beatClass || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
