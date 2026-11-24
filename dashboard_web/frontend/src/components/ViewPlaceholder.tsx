import React from 'react';
import { ViewKey, VIEWS } from '../types';

interface ViewPlaceholderProps {
  viewKey: ViewKey;
}

export const ViewPlaceholder: React.FC<ViewPlaceholderProps> = ({ viewKey }) => {
  const currentView = VIEWS.find((v) => v.key === viewKey) || VIEWS[0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <div>
        <h2 style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)', marginBottom: 'var(--space-1)' }}>
          {currentView.label}
        </h2>
        <p style={{ color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)', margin: 0 }}>
          {currentView.description}
        </p>
      </div>

      <div
        className="card"
        style={{
          padding: 'var(--space-6)',
          textAlign: 'center',
          backgroundColor: 'var(--color-surface)',
          border: '1px dashed var(--color-border)',
        }}
      >
        <div
          style={{
            display: 'inline-block',
            padding: 'var(--space-2) var(--space-4)',
            backgroundColor: 'var(--color-surface-alt)',
            borderRadius: 'var(--radius-full)',
            fontSize: 'var(--font-size-xs)',
            fontWeight: 600,
            color: 'var(--color-primary)',
            marginBottom: 'var(--space-3)',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
          }}
        >
          Phase 1 Scaffold
        </div>
        <h3 style={{ fontSize: 'var(--font-size-xl)', marginBottom: 'var(--space-2)' }}>
          {currentView.label} Module Ready
        </h3>
        <p style={{ color: 'var(--color-text-muted)', maxWidth: '600px', margin: '0 auto', fontSize: 'var(--font-size-sm)' }}>
          View components and artifact integrations will be loaded incrementally according to the Phase protocol.
        </p>
      </div>
    </div>
  );
};
