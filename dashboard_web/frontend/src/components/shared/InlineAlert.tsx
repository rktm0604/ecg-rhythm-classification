import React from 'react';
import { Info, CheckCircle2, AlertTriangle, ShieldAlert } from 'lucide-react';
import './InlineAlert.css';

export interface InlineAlertProps {
  severity: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export const InlineAlert: React.FC<InlineAlertProps> = ({
  severity,
  title,
  children,
  action,
  className = '',
}) => {
  const icons = {
    info: <Info size={18} aria-hidden="true" />,
    success: <CheckCircle2 size={18} aria-hidden="true" />,
    warning: <AlertTriangle size={18} aria-hidden="true" />,
    error: <ShieldAlert size={18} aria-hidden="true" />,
  };

  const role = severity === 'error' || severity === 'warning' ? 'alert' : 'status';

  return (
    <div className={`inline-alert severity-${severity} ${className}`} role={role}>
      <div className="inline-alert-icon">{icons[severity]}</div>
      <div className="inline-alert-content">
        {title && <div className="inline-alert-title">{title}</div>}
        <div className="inline-alert-body">{children}</div>
      </div>
      {action && <div className="inline-alert-action">{action}</div>}
    </div>
  );
};
