import React from 'react';
import { ShieldCheck, AlertTriangle, ShieldAlert, AlertCircle } from 'lucide-react';
import './LevelBadge.css';

export type LevelType = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL' | 'T0' | 'T1' | 'T2' | 'T3' | 'T4';

export interface LevelBadgeProps {
  level: LevelType | string;
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const LevelBadge: React.FC<LevelBadgeProps> = ({
  level,
  label,
  size = 'md',
  className = '',
}) => {
  const normLevel = level.toUpperCase();

  const getDetails = (): { displayLabel: string; icon: React.ReactNode; levelClass: string } => {
    switch (normLevel) {
      case 'LOW':
      case 'T1':
        return {
          displayLabel: label || (normLevel === 'T1' ? 'T1: None Flagged' : 'Low'),
          icon: <ShieldCheck size={size === 'sm' ? 14 : 16} aria-hidden="true" />,
          levelClass: 'level-badge-low',
        };
      case 'MODERATE':
      case 'T2':
      case 'T3':
        return {
          displayLabel:
            label ||
            (normLevel === 'T2'
              ? 'T2: One Flagged'
              : normLevel === 'T3'
              ? 'T3: Several Flagged'
              : 'Moderate'),
          icon: <AlertTriangle size={size === 'sm' ? 14 : 16} aria-hidden="true" />,
          levelClass: 'level-badge-moderate',
        };
      case 'HIGH':
      case 'CRITICAL':
      case 'T4':
        return {
          displayLabel:
            label ||
            (normLevel === 'T4'
              ? 'T4: Many Flagged'
              : normLevel === 'CRITICAL'
              ? 'Critical'
              : 'High'),
          icon: <ShieldAlert size={size === 'sm' ? 14 : 16} aria-hidden="true" />,
          levelClass: 'level-badge-high',
        };
      case 'T0':
      default:
        return {
          displayLabel: label || (normLevel === 'T0' ? 'T0: Inconclusive' : normLevel),
          icon: <AlertCircle size={size === 'sm' ? 14 : 16} aria-hidden="true" />,
          levelClass: 'level-badge-muted',
        };
    }
  };

  const { displayLabel, icon, levelClass } = getDetails();

  return (
    <span
      className={`level-badge ${levelClass} size-${size} ${className}`}
      role="status"
      aria-label={`Risk level: ${displayLabel}`}
    >
      <span className="level-badge-icon">{icon}</span>
      <span className="level-badge-text">{displayLabel}</span>
    </span>
  );
};
