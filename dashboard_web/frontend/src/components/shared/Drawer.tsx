import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import './Drawer.css';

export interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

export const Drawer: React.FC<DrawerProps> = ({
  isOpen,
  onClose,
  title,
  children,
  footer,
  className = '',
}) => {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    // Focus close button on open
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="shared-drawer-backdrop" onClick={onClose} role="presentation">
      <aside
        className={`shared-drawer-panel ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : 'Details Drawer'}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="shared-drawer-header">
          <h3 className="shared-drawer-title">{title}</h3>
          <button
            ref={closeBtnRef}
            type="button"
            className="shared-drawer-close"
            onClick={onClose}
            aria-label="Close drawer"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div className="shared-drawer-body">{children}</div>

        {footer && <footer className="shared-drawer-footer">{footer}</footer>}
      </aside>
    </div>
  );
};
