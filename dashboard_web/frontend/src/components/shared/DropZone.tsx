import React, { useRef, useState } from 'react';
import { UploadCloud, AlertCircle, Loader2, CheckCircle2 } from 'lucide-react';
import './DropZone.css';

export type DropZoneState = 'idle' | 'drag-over' | 'invalid' | 'reading' | 'selected';

export interface DropZoneProps {
  state?: DropZoneState;
  errorMessage?: string;
  onFileSelected: (file: File) => void;
  accept?: string;
  maxSizeMB?: number;
  selectedContent?: React.ReactNode;
  className?: string;
}

export const DropZone: React.FC<DropZoneProps> = ({
  state = 'idle',
  errorMessage,
  onFileSelected,
  accept = '.wav,audio/wav,audio/x-wav',
  maxSizeMB = 10,
  selectedContent,
  className = '',
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const effectiveState: DropZoneState = isDragging ? 'drag-over' : state;

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFileSelected(e.dataTransfer.files[0]);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFileSelected(e.target.files[0]);
      e.target.value = ''; // Reset so re-selecting same file triggers change
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      inputRef.current?.click();
    }
  };

  return (
    <div
      className={`shared-dropzone state-${effectiveState} ${className}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        onChange={handleInputChange}
        className="dropzone-hidden-input"
        aria-label="Upload WAV ECG file"
      />

      {effectiveState === 'selected' && selectedContent ? (
        <div className="dropzone-selected-wrapper">{selectedContent}</div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          className="dropzone-trigger"
          onClick={() => inputRef.current?.click()}
          onKeyDown={handleKeyDown}
          aria-label="Choose a WAV file or drag and drop it here"
        >
          <div className="dropzone-icon" aria-hidden="true">
            {effectiveState === 'reading' ? (
              <Loader2 size={32} className="animate-spin" />
            ) : effectiveState === 'invalid' ? (
              <AlertCircle size={32} />
            ) : effectiveState === 'selected' ? (
              <CheckCircle2 size={32} />
            ) : (
              <UploadCloud size={32} />
            )}
          </div>

          <div className="dropzone-copy">
            {effectiveState === 'reading' ? (
              <p className="dropzone-title">Reading WAV header...</p>
            ) : effectiveState === 'invalid' ? (
              <>
                <p className="dropzone-title error-text">Could not load this file</p>
                {errorMessage && <p className="dropzone-subtitle error-text">{errorMessage}</p>}
              </>
            ) : effectiveState === 'drag-over' ? (
              <p className="dropzone-title">Drop your WAV file here</p>
            ) : (
              <>
                <p className="dropzone-title">
                  Drag and drop a <strong>.wav</strong> ECG file here, or <span className="dropzone-browse">browse</span>
                </p>
                <p className="dropzone-subtitle">
                  Uncompressed PCM WAV (8-bit to 32-bit, mono or stereo), up to {maxSizeMB} MB.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
