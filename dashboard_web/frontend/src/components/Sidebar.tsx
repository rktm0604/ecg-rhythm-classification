import React from 'react';
import { ViewKey, VIEWS } from '../types';
import {
  LayoutDashboard,
  GitCompare,
  Clock,
  Search,
  HeartPulse,
  UploadCloud,
  BookOpen,
  X,
} from 'lucide-react';

interface SidebarProps {
  activeView: ViewKey;
  onSelectView: (view: ViewKey) => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

const VIEW_ICONS: Record<ViewKey, React.ReactNode> = {
  overview: <LayoutDashboard size={18} />,
  models: <GitCompare size={18} />,
  causal: <Clock size={18} />,
  predictions: <Search size={18} />,
  analyze: <HeartPulse size={18} />,
  upload: <UploadCloud size={18} />,
  method: <BookOpen size={18} />,
};

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  isOpenMobile,
  onCloseMobile,
}) => {
  return (
    <>
      {/* Mobile Backdrop */}
      {isOpenMobile && (
        <div
          onClick={onCloseMobile}
          aria-hidden="true"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(43, 33, 24, 0.4)',
            zIndex: 30,
          }}
        />
      )}

      {/* Sidebar Nav */}
      <aside
        className={`sidebar-nav ${isOpenMobile ? 'open' : ''}`}
        aria-label="Main Navigation"
        style={{
          width: 'var(--sidebar-width)',
          backgroundColor: 'var(--color-surface)',
          borderRight: '1px solid var(--color-border)',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 40,
        }}
      >
        {/* Mobile Header in Drawer */}
        <div
          className="drawer-mobile-header"
          style={{
            display: 'none',
            padding: 'var(--space-3) var(--space-4)',
            borderBottom: '1px solid var(--color-border)',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span style={{ fontWeight: 600, fontSize: 'var(--font-size-base)' }}>Navigation</span>
          <button
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            style={{ padding: 'var(--space-1)', color: 'var(--color-text)' }}
          >
            <X size={20} />
          </button>
        </div>

        <nav style={{ padding: 'var(--space-3) var(--space-2)', flex: 1, overflowY: 'auto' }}>
          <div
            style={{
              padding: '0 var(--space-2) var(--space-2)',
              fontSize: 'var(--font-size-xs)',
              fontWeight: 600,
              color: 'var(--color-text-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            Views
          </div>

          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {VIEWS.map((view) => {
              const isActive = activeView === view.key;
              return (
                <li key={view.key} style={{ marginBottom: 'var(--space-1)' }}>
                  <button
                    onClick={() => {
                      onSelectView(view.key);
                      onCloseMobile();
                    }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-3)',
                      padding: 'var(--space-2) var(--space-3)',
                      borderRadius: 'var(--radius-default)',
                      backgroundColor: isActive ? 'var(--color-primary)' : 'transparent',
                      color: isActive ? '#FFFBF0' : 'var(--color-text)',
                      fontWeight: isActive ? 600 : 500,
                      textAlign: 'left',
                      position: 'relative',
                      border: '1px solid',
                      borderColor: isActive ? 'var(--color-primary)' : 'transparent',
                    }}
                    onMouseEnter={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.backgroundColor = 'var(--color-surface-alt)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.backgroundColor = 'transparent';
                      }
                    }}
                  >
                    <span
                      style={{
                        color: isActive ? '#FFFBF0' : 'var(--color-primary)',
                        display: 'flex',
                        alignItems: 'center',
                      }}
                    >
                      {VIEW_ICONS[view.key]}
                    </span>
                    <span style={{ flex: 1 }}>{view.label}</span>
                    {view.badge && (
                      <span
                        style={{
                          fontSize: '0.65rem',
                          padding: '2px 6px',
                          borderRadius: 'var(--radius-full)',
                          backgroundColor: isActive ? 'rgba(255, 255, 255, 0.25)' : 'var(--color-secondary)',
                          color: '#FFFBF0',
                          fontWeight: 600,
                          textTransform: 'uppercase',
                        }}
                      >
                        {view.badge}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Sidebar Footer Metadata */}
        <div
          style={{
            padding: 'var(--space-3)',
            borderTop: '1px solid var(--color-border)',
            fontSize: 'var(--font-size-xs)',
            color: 'var(--color-text-muted)',
            backgroundColor: 'var(--color-surface-alt)',
          }}
        >
          <div><strong>Task:</strong> 5-Class AAMI</div>
          <div style={{ marginTop: 'var(--space-1)' }}>DS1: 23 records · DS2: 20 records</div>
          <div style={{ marginTop: 'var(--space-1)', opacity: 0.85 }}>fs = 360 Hz · MIT-BIH</div>
        </div>
      </aside>

      <style>{`
        @media (max-width: 768px) {
          .mobile-menu-btn {
            display: inline-flex !important;
          }
          .drawer-mobile-header {
            display: flex !important;
          }
          .sidebar-nav {
            position: fixed;
            top: 0;
            bottom: 0;
            left: 0;
            transform: translateX(-100%);
            transition: transform 0.25s ease-in-out;
            box-shadow: var(--shadow-modal);
          }
          .sidebar-nav.open {
            transform: translateX(0);
          }
        }
      `}</style>
    </>
  );
};
