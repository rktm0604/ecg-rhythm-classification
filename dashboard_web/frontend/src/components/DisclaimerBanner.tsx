import React from 'react';
import { ShieldAlert } from 'lucide-react';

export const DisclaimerBanner: React.FC = () => {
  return (
    <div
      role="alert"
      aria-live="polite"
      style={{
        backgroundColor: 'var(--color-surface-alt)',
        borderBottom: '1px solid var(--color-border)',
        padding: 'var(--space-2) var(--space-4)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 'var(--space-2)',
        fontSize: 'var(--font-size-sm)',
        color: 'var(--color-text)',
        minHeight: 'var(--disclaimer-height)',
        textAlign: 'center',
        lineHeight: 1.3,
      }}
    >
      <ShieldAlert
        size={16}
        style={{ color: 'var(--color-secondary)', flexShrink: 0 }}
        aria-hidden="true"
      />
      <span>
        <strong>Academic prototype only.</strong> Not a medical device. Not for diagnosis or treatment.
      </span>
    </div>
  );
};
