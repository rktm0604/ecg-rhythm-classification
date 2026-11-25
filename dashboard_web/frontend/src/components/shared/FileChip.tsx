import React from 'react';
import { FileAudio, RefreshCw, X } from 'lucide-react';
import './FileChip.css';

export interface FileChipProps {
  filename: string;
  sizeBytes?: number;
  durationSec?: number;
  sampleRateHz?: number;
  channels?: number;
  bitDepth?: number;
  onReplace?: () => void;
  onRemove?: () => void;
  className?: string;
}

export const FileChip: React.FC<FileChipProps> = ({
  filename,
  sizeBytes,
  durationSec,
  sampleRateHz,
  channels,
  bitDepth,
  onReplace,
  onRemove,
  className = '',
}) => {
  const parts: string[] = [];

  if (sizeBytes !== undefined) {
    parts.push(`${(sizeBytes / 1024).toFixed(1)} KB`);
  }
  if (durationSec !== undefined) {
    parts.push(`${durationSec.toFixed(1)} s`);
  }
  if (sampleRateHz !== undefined) {
    parts.push(`${sampleRateHz} Hz`);
  }
  if (channels !== undefined) {
    parts.push(channels === 1 ? 'mono' : channels === 2 ? 'stereo' : `${channels} ch`);
  }
  if (bitDepth !== undefined) {
    parts.push(`${bitDepth}-bit`);
  }

  return (
    <div className={`file-chip ${className}`}>
      <div className="file-chip-info">
        <span className="file-chip-icon" aria-hidden="true">
          <FileAudio size={20} />
        </span>
        <div className="file-chip-details">
          <span className="file-chip-name">{filename}</span>
          {parts.length > 0 && (
            <span className="file-chip-meta tabular-nums">{parts.join(', ')}</span>
          )}
        </div>
      </div>

      <div className="file-chip-actions">
        {onReplace && (
          <button
            type="button"
            className="file-chip-btn"
            onClick={onReplace}
            aria-label={`Replace file ${filename}`}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>Replace</span>
          </button>
        )}
        {onRemove && (
          <button
            type="button"
            className="file-chip-btn btn-remove"
            onClick={onRemove}
            aria-label={`Remove file ${filename}`}
          >
            <X size={14} aria-hidden="true" />
            <span>Remove</span>
          </button>
        )}
      </div>
    </div>
  );
};
