import React from 'react';
import { HelpCircle } from 'lucide-react';
import { Tooltip } from './Tooltip';
import './MetricTile.css';

export interface MetricTileProps {
  title: string;
  value: React.ReactNode;
  unit?: string;
  subtext?: React.ReactNode;
  icon?: React.ReactNode;
  status?: 'normal' | 'warning' | 'error' | 'info';
  tooltip?: string;
  className?: string;
}

export const MetricTile: React.FC<MetricTileProps> = ({
  title,
  value,
  unit,
  subtext,
  icon,
  status = 'normal',
  tooltip,
  className = '',
}) => {
  return (
    <div className={`metric-tile status-${status} ${className}`}>
      <div className="metric-tile-header">
        <span className="metric-tile-title">{title}</span>
        {tooltip && (
          <Tooltip content={tooltip}>
            <button
              type="button"
              className="metric-tile-help"
              aria-label={`About ${title}: ${tooltip}`}
            >
              <HelpCircle size={14} aria-hidden="true" />
            </button>
          </Tooltip>
        )}
        {icon && <span className="metric-tile-icon">{icon}</span>}
      </div>

      <div className="metric-tile-value-row">
        <span className="metric-tile-value tabular-nums">{value}</span>
        {unit && <span className="metric-tile-unit">{unit}</span>}
      </div>

      {subtext && <div className="metric-tile-subtext">{subtext}</div>}
    </div>
  );
};
