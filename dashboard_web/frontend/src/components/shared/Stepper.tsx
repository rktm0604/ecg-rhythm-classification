import React from 'react';
import { Check } from 'lucide-react';
import './Stepper.css';

export interface StepItem {
  id: number;
  label: string;
}

export interface StepperProps {
  steps?: StepItem[];
  currentStep: number;
  maxCompletedStep?: number;
  onSelectStep: (stepId: number) => void;
  className?: string;
}

const DEFAULT_STEPS: StepItem[] = [
  { id: 1, label: 'Add file' },
  { id: 2, label: 'Check signal' },
  { id: 3, label: 'Review R-peaks' },
  { id: 4, label: 'Results' },
  { id: 5, label: 'Next steps' },
];

export const Stepper: React.FC<StepperProps> = ({
  steps = DEFAULT_STEPS,
  currentStep,
  maxCompletedStep = 0,
  onSelectStep,
  className = '',
}) => {
  const activeStepObj = steps.find((s) => s.id === currentStep) || steps[0];
  const progressPct = Math.round((currentStep / steps.length) * 100);

  return (
    <nav className={`shared-stepper ${className}`} aria-label="ECG Pipeline Progress">
      {/* Desktop / Tablet Ordered List */}
      <ol className="stepper-list">
        {steps.map((step, idx) => {
          const isCurrent = step.id === currentStep;
          const isComplete = step.id < currentStep || step.id <= maxCompletedStep;
          const isClickable = isComplete || isCurrent || step.id <= maxCompletedStep + 1;
          const isUpcoming = !isCurrent && !isComplete;

          return (
            <React.Fragment key={step.id}>
              <li className="stepper-list-item">
                <button
                  type="button"
                  className={`stepper-btn ${isCurrent ? 'is-current' : ''} ${isComplete && !isCurrent ? 'is-complete' : ''} ${isUpcoming ? 'is-upcoming' : ''}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  aria-disabled={!isClickable ? 'true' : undefined}
                  onClick={() => {
                    if (isClickable) onSelectStep(step.id);
                  }}
                >
                  <span className="stepper-circle" aria-hidden="true">
                    {isComplete && !isCurrent ? <Check size={16} strokeWidth={2.5} /> : step.id}
                  </span>
                  <span className="stepper-label">{step.label}</span>
                </button>
              </li>
              {idx < steps.length - 1 && (
                <li className="stepper-connector" aria-hidden="true" />
              )}
            </React.Fragment>
          );
        })}
      </ol>

      {/* Mobile Compact View (< 640px) */}
      <div className="stepper-mobile" aria-hidden="false">
        <div className="stepper-mobile-header">
          <span className="stepper-mobile-text">
            Step {currentStep} of {steps.length}: <strong>{activeStepObj.label}</strong>
          </span>
          <span className="stepper-mobile-pct tabular-nums">{progressPct}%</span>
        </div>
        <div
          className="stepper-mobile-track"
          role="progressbar"
          aria-valuenow={currentStep}
          aria-valuemin={1}
          aria-valuemax={steps.length}
        >
          <div className="stepper-mobile-fill" style={{ width: `${progressPct}%` }} />
        </div>
      </div>
    </nav>
  );
};
