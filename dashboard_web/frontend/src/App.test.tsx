import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

describe('App Shell, Navigation, and Disclaimer Tests', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          status: 'healthy',
          service: 'ecg-rhythm-dashboard-backend',
          version: '1.0.0',
          phase2_artifacts_present: true,
          phase4_artifacts_present: true,
        }),
      })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the TopBar with application title and subtitle', async () => {
    render(<App />);
    expect(screen.getByText('ECG Rhythm Classification')).toBeInTheDocument();
    expect(
      screen.getByText(/Semester 5 Software Engineering · Five-Class AAMI/i)
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Artifacts Ready')).toBeInTheDocument();
    });
  });

  it('renders the mandatory persistent disclaimer on the screen', async () => {
    render(<App />);
    const disclaimer = screen.getByRole('alert');
    expect(disclaimer).toBeInTheDocument();
    expect(disclaimer).toHaveTextContent(
      'Academic prototype only. Not a medical device. Not for diagnosis or treatment.'
    );
    await waitFor(() => {
      expect(screen.getByText('Artifacts Ready')).toBeInTheDocument();
    });
  });

  it('renders all 6 views in navigation and allows switching views', async () => {
    render(<App />);

    // Check all 6 view buttons are present
    const overviewBtn = screen.getByRole('button', { name: /overview/i });
    const modelsBtn = screen.getByRole('button', { name: /model comparison/i });
    const causalBtn = screen.getByRole('button', { name: /offline vs causal/i });
    const predictionsBtn = screen.getByRole('button', { name: /test predictions/i });
    const analyzeBtn = screen.getByRole('button', { name: /check a heartbeat/i });
    const methodBtn = screen.getByRole('button', { name: /method & limitations/i });

    expect(overviewBtn).toBeInTheDocument();
    expect(modelsBtn).toBeInTheDocument();
    expect(causalBtn).toBeInTheDocument();
    expect(predictionsBtn).toBeInTheDocument();
    expect(analyzeBtn).toBeInTheDocument();
    expect(methodBtn).toBeInTheDocument();

    // Default view is Overview
    expect(screen.getByRole('heading', { level: 2, name: 'Overview' })).toBeInTheDocument();

    // Switch to Model Comparison
    fireEvent.click(modelsBtn);
    expect(screen.getByRole('heading', { level: 2, name: 'Model Comparison' })).toBeInTheDocument();

    // Switch to Check a Heartbeat
    fireEvent.click(analyzeBtn);
    expect(screen.getByRole('heading', { level: 2, name: 'Check a Heartbeat' })).toBeInTheDocument();

    // Switch to Offline vs Causal
    fireEvent.click(causalBtn);
    expect(screen.getByRole('heading', { level: 2, name: 'Offline vs Causal' })).toBeInTheDocument();

    // Switch to Method & Limitations
    fireEvent.click(methodBtn);
    expect(screen.getByRole('heading', { level: 2, name: 'Method & Limitations' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Artifacts Ready')).toBeInTheDocument();
    });
  });

  it('fetches backend health status and updates status badge', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('Artifacts Ready')).toBeInTheDocument();
    });
  });

  it('toggles mobile menu drawer on hamburger click', async () => {
    render(<App />);
    const toggleBtn = screen.getByLabelText('Toggle navigation menu');
    expect(toggleBtn).toBeInTheDocument();

    // Click toggle to open drawer
    fireEvent.click(toggleBtn);
    expect(screen.getByText('Navigation')).toBeInTheDocument();

    // Close button inside drawer
    const closeBtn = screen.getByLabelText('Close navigation menu');
    fireEvent.click(closeBtn);

    await waitFor(() => {
      expect(screen.getByText('Artifacts Ready')).toBeInTheDocument();
    });
  });
});
