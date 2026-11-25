import React from 'react';
import { ShieldCheck, AlertTriangle, ShieldAlert } from 'lucide-react';
import { ClassChip } from './ClassChip';
import './BeatCard.css';

export interface BeatCardProps {
  beatIndex: number;
  timeSeconds: number;
  predictedClass: string;
  riskLevel: string;
  waveform: number[];
  isSelected?: boolean;
  isFlagged?: boolean;
  onClick?: () => void;
  className?: string;
}

export const BeatCard: React.FC<BeatCardProps> = ({
  beatIndex,
  timeSeconds,
  predictedClass,
  riskLevel,
  waveform,
  isSelected = false,
  isFlagged = false,
  onClick,
  className = '',
}) => {
  // Decimate waveform to 60 points for crisp sparkline
  const sparkPoints = React.useMemo(() => {
    if (!waveform || waveform.length === 0) return '';
    const targetCount = 60;
    const step = Math.max(1, Math.floor(waveform.length / targetCount));
    const sampled: number[] = [];
    for (let i = 0; i < waveform.length && sampled.length < targetCount; i += step) {
      sampled.push(waveform[i]);
    }
    const min = Math.min(...sampled);
    const max = Math.max(...sampled);
    const range = max - min || 1;
    const w = 100;
    const h = 36;
    return sampled
      .map((val, idx) => {
        const x = (idx / (sampled.length - 1 || 1)) * w;
        const y = h - ((val - min) / range) * (h - 6) - 3;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [waveform]);

  const lvlNorm = riskLevel.toUpperCase();
  const levelIcon =
    lvlNorm === 'HIGH' ? (
      <ShieldAlert size={13} color="var(--color-error)" aria-hidden="true" />
    ) : lvlNorm === 'MODERATE' ? (
      <AlertTriangle size={13} color="var(--color-warning)" aria-hidden="true" />
    ) : (
      <ShieldCheck size={13} color="var(--color-success)" aria-hidden="true" />
    );

  return (
    <button
      type="button"
      className={`shared-beat-card ${isSelected ? 'is-selected' : ''} ${isFlagged ? 'is-flagged' : ''} ${className}`}
      onClick={onClick}
      aria-pressed={isSelected}
      aria-label={`Beat ${beatIndex + 1} at ${timeSeconds.toFixed(2)}s, class ${predictedClass}, level ${riskLevel}`}
    >
      <div className="beat-card-top">
        <span className="beat-card-idx tabular-nums">#{beatIndex + 1}</span>
        <ClassChip beatClass={predictedClass} size="sm" />
        <span className="beat-card-lvl-icon" title={`Level: ${riskLevel}`}>
          {levelIcon}
        </span>
      </div>

      <div className="beat-card-sparkline" aria-hidden="true">
        <svg viewBox="0 0 100 36" width="100%" height="36" preserveAspectRatio="none">
          <polyline
            fill="none"
            stroke="var(--ecg-stroke)"
            strokeWidth="1.5"
            points={sparkPoints}
          />
        </svg>
      </div>

      <div className="beat-card-bottom tabular-nums">
        <span>{timeSeconds.toFixed(2)} s</span>
      </div>
    </button>
  );
};
