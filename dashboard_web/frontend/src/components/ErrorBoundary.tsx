import { Component, ReactNode, ErrorInfo } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  viewName: string;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error(`ErrorBoundary caught error in view "${this.props.viewName}":`, error, errorInfo);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="error-boundary-card" role="alert" style={{
          backgroundColor: 'var(--color-bg-card)',
          border: '1px solid var(--color-danger)',
          borderRadius: 'var(--radius-lg)',
          padding: '2rem',
          margin: '2rem auto',
          maxWidth: '600px',
          textAlign: 'center',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div style={{ color: 'var(--color-danger)', marginBottom: '1rem' }}>
            <AlertTriangle size={36} style={{ margin: '0 auto' }} />
          </div>
          <h3 style={{
            fontFamily: 'var(--font-serif)',
            fontSize: 'var(--font-size-xl)',
            marginBottom: '0.5rem',
            color: 'var(--color-text-main)'
          }}>
            An error occurred in {this.props.viewName}
          </h3>
          <p style={{
            fontSize: 'var(--font-size-sm)',
            color: 'var(--color-text-muted)',
            marginBottom: '1.5rem',
            fontFamily: 'monospace'
          }}>
            {this.state.error?.message || 'Unexpected rendering error.'}
          </p>
          <button
            onClick={this.handleRetry}
            className="btn-retry"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              backgroundColor: 'var(--color-primary)',
              color: '#ffffff',
              padding: '0.5rem 1.25rem',
              borderRadius: 'var(--radius-md)',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 500,
              fontSize: 'var(--font-size-sm)'
            }}
          >
            <RotateCcw size={16} />
            Retry View
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
