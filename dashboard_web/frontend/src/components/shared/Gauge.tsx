import React from 'react';
import { HelpCircle, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Tooltip } from './Tooltip';
import './Gauge.css';

export interface GaugeProps {
  label: string;
  value: number;
  threshold: number;
  unit?: string;
  min?: number;
  max?: number;
  thresholdType?: 'min' | 'max'; // 'max' means value must be <= threshold; 'min' means value must be >= threshold
  whyItMatters: string;
  formatter?: (val: number) => string;
  className?: string;
}

export const Gauge: React.FC<GaugeProps> = ({
  label,
  value,
  threshold,
  unit = '',
  min = 0,
  max = 1,
  thresholdType = 'max',
  whyItMatters,
  formatter = (v) => v.toFixed(3),
  className = '',
}) => {
  const isPassing =
    thresholdType === 'max' ? value <= threshold : value >= threshold;

  // Percentage for progress fill (clamped 0 to 100)
  const range = max - min || 1;
  const pct = Math.min(100, Math.max(0, ((value - min) / range) * 100));
  const threshPct = Math.min(100, Math.max(0, ((threshold - min) / range) * 100));

  return (
    <div className={`gauge-container ${isPassing ? 'pass' : 'fail'} ${className}`}>
      <div className="gauge-header">
        <div className="gauge-label-group">
          <span className="gauge-label">{label}</span>
          <Tooltip content={whyItMatters}>
            <button
              type="button"
              className="gauge-help-btn"
              aria-label={`Why ${label} matters: ${whyItMatters}`}
            >
              <HelpCircle size={14} aria-hidden="true" />
            </button>
          </Tooltip>
        </div>
        <div className="gauge-status-indicator">
          {isPassing ? (
            <span className="gauge-badge pass">
              <CheckCircle2 size={12} aria-hidden="true" /> Pass
            </span>
          ) : (
            <span className="gauge-badge fail">
              <AlertTriangle size={12} aria-hidden="true" /> Out of Range
            </span>
          )}
        </div>
      </div>

      <div className="gauge-bar-track" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={min} aria-valuemax={max}>
        <div
          className={`gauge-bar-fill ${isPassing ? 'fill-pass' : 'fill-fail'}`}
          style={{ width: `${pct}%` }}
        />
        <div
          className="gauge-threshold-line"
          style={{ left: `${threshPct}%` }}
          title={`Threshold: ${formatter(threshold)}`}
        />
      </div>

      <div className="gauge-footer">
        <span className="gauge-current-val tabular-nums">
          Current: <strong>{formatter(value)}{unit}</strong>
        </span>
        <span className="gauge-threshold-val tabular-nums">
          Limit: {thresholdType === 'max' ? '≤' : '≥'} {formatter(threshold)}{unit}
        </span>
      </div>
    </div>
  );
};
