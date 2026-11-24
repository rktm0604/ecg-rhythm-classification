import React from 'react';
import { Menu, Activity, CheckCircle2, AlertCircle } from 'lucide-react';

interface TopBarProps {
  onToggleSidebar: () => void;
  isBackendHealthy: boolean | null;
}

export const TopBar: React.FC<TopBarProps> = ({ onToggleSidebar, isBackendHealthy }) => {
  return (
    <header
      style={{
        height: 'var(--topbar-height)',
        backgroundColor: 'var(--color-surface)',
        borderBottom: '1px solid var(--color-border)',
        padding: '0 var(--space-4)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        zIndex: 20,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
        <button
          onClick={onToggleSidebar}
          aria-label="Toggle navigation menu"
          className="mobile-menu-btn"
          style={{
            padding: 'var(--space-1) var(--space-2)',
            display: 'none',
            color: 'var(--color-text)',
            backgroundColor: 'var(--color-surface-alt)',
            border: '1px solid var(--color-border)',
          }}
        >
          <Menu size={20} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: 'var(--color-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#FFFBF0',
            }}
          >
            <Activity size={20} />
          </div>
          <div>
            <h1
              style={{
                fontSize: 'var(--font-size-lg)',
                fontFamily: 'var(--font-heading)',
                margin: 0,
                color: 'var(--color-text)',
                lineHeight: 1.2,
              }}
            >
              ECG Rhythm Classification
            </h1>
            <p
              style={{
                fontSize: 'var(--font-size-xs)',
                color: 'var(--color-text-muted)',
                margin: 0,
              }}
            >
              Semester 5 Software Engineering · Five-Class AAMI
            </p>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-1)',
            padding: 'var(--space-1) var(--space-2)',
            borderRadius: 'var(--radius-full)',
            backgroundColor:
              isBackendHealthy === true
                ? 'var(--color-success-bg)'
                : isBackendHealthy === false
                ? 'var(--color-error-bg)'
                : 'var(--color-surface-alt)',
            fontSize: 'var(--font-size-xs)',
            fontWeight: 500,
            color:
              isBackendHealthy === true
                ? 'var(--color-success)'
                : isBackendHealthy === false
                ? 'var(--color-error)'
                : 'var(--color-text-muted)',
            border: '1px solid var(--color-border)',
          }}
          title={
            isBackendHealthy === true
              ? 'FastAPI service and artifacts ready'
              : isBackendHealthy === false
              ? 'Backend service unreachable'
              : 'Checking backend status...'
          }
        >
          {isBackendHealthy === true ? (
            <CheckCircle2 size={13} />
          ) : (
            <AlertCircle size={13} />
          )}
          <span>
            {isBackendHealthy === true
              ? 'Artifacts Ready'
              : isBackendHealthy === false
              ? 'API Offline'
              : 'Connecting...'}
          </span>
        </div>
      </div>
    </header>
  );
};
