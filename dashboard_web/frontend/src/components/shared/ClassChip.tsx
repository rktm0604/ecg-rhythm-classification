import React from 'react';
import { Tooltip } from './Tooltip';
import { t } from '../../i18n';
import './ClassChip.css';

export interface ClassChipProps {
  beatClass: 'N' | 'S' | 'V' | 'F' | 'Q' | string;
  showName?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

const CLASS_NAMES: Record<string, string> = {
  N: 'Normal-pattern',
  S: 'Supraventricular ectopic',
  V: 'Ventricular ectopic',
  F: 'Fusion beat',
  Q: 'Unclassifiable',
};

export const ClassChip: React.FC<ClassChipProps> = ({
  beatClass,
  showName = false,
  size = 'md',
  className = '',
}) => {
  const cls = beatClass.toUpperCase();
  const gloss = t(`class_glossary.${cls}`) || CLASS_NAMES[cls] || 'Unknown';
  const name = CLASS_NAMES[cls] || cls;

  return (
    <Tooltip content={`${name}: ${gloss}`}>
      <span
        tabIndex={0}
        className={`class-chip class-chip-${cls.toLowerCase()} size-${size} ${className}`}
        aria-label={`Beat class ${cls}: ${name}. ${gloss}`}
      >
        <span className="class-chip-symbol">{cls}</span>
        {showName && <span className="class-chip-name">{name}</span>}
      </span>
    </Tooltip>
  );
};
