import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import './StepFooter.css';

export interface StepFooterProps {
  onBack?: () => void;
  backLabel?: string;
  onNext?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  disabledReason?: string;
  isLoading?: boolean;
  extraActions?: React.ReactNode;
  className?: string;
}

export const StepFooter: React.FC<StepFooterProps> = ({
  onBack,
  backLabel = 'Back',
  onNext,
  nextLabel = 'Next',
  nextDisabled = false,
  disabledReason,
  isLoading = false,
  extraActions,
  className = '',
}) => {
  return (
    <footer className={`step-footer ${className}`}>
      <div className="step-footer-left">
        {onBack && (
          <button
            type="button"
            className="step-footer-btn-secondary"
            onClick={onBack}
            disabled={isLoading}
          >
            <ChevronLeft size={16} aria-hidden="true" />
            <span>{backLabel}</span>
          </button>
        )}
        {extraActions}
      </div>

      <div className="step-footer-right">
        {nextDisabled && disabledReason && (
          <span className="step-footer-disabled-reason" role="status">
            {disabledReason}
          </span>
        )}
        {onNext && (
          <button
            type="button"
            className="step-footer-btn-primary"
            onClick={onNext}
            disabled={nextDisabled || isLoading}
          >
            <span>{nextLabel}</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </footer>
  );
};
