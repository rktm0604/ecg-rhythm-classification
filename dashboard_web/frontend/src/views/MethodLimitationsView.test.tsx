import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MethodLimitationsView } from './MethodLimitationsView';

describe('MethodLimitationsView Component Tests', () => {
  it('renders header, title, and overview subtitle', () => {
    render(<MethodLimitationsView />);

    expect(
      screen.getByRole('heading', { level: 2, name: 'Method & Limitations' })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Comprehensive reference on the ANSI\/AAMI EC57:1998 class mapping/i)
    ).toBeInTheDocument();
    expect(screen.getByText('Academic & Scientific Documentation')).toBeInTheDocument();
  });

  it('renders Section 1: ANSI/AAMI EC57:1998 Five-Class Mapping table', () => {
    render(<MethodLimitationsView />);

    expect(
      screen.getByRole('heading', {
        level: 3,
        name: '1. ANSI/AAMI EC57:1998 Five-Class Mapping',
      })
    ).toBeInTheDocument();

    // Verify all 5 AAMI classes are listed
    expect(screen.getByText('Non-Ectopic / Normal')).toBeInTheDocument();
    expect(screen.getByText('Supraventricular Ectopic (SVEB)')).toBeInTheDocument();
    expect(screen.getByText('Ventricular Ectopic (VEB / PVC)')).toBeInTheDocument();
    expect(screen.getByText('Fusion of Ventricular & Normal')).toBeInTheDocument();
    expect(screen.getByText('Unclassifiable / Paced')).toBeInTheDocument();

    // Verify MIT-BIH symbols
    expect(screen.getByText(/Left BBB/i)).toBeInTheDocument();
    expect(screen.getByText(/Premature ventricular contraction/i)).toBeInTheDocument();

    // Verify excluded records note
    expect(screen.getByText(/Excluded Paced Records:/i)).toBeInTheDocument();
    expect(screen.getAllByText(/102, 104, 107, 217/i).length).toBeGreaterThanOrEqual(1);
  });

  it('renders Section 2: de Chazal et al. Record Partition Protocol', () => {
    render(<MethodLimitationsView />);

    expect(
      screen.getByRole('heading', {
        level: 3,
        name: '2. Patient-Independent Record Partition Protocol',
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText(/de Chazal et al\. \(2004\)/i)
    ).toBeInTheDocument();

    // Verify split partition record counts and beats
    expect(screen.getByText('18 Records')).toBeInTheDocument();
    expect(screen.getByText('37,966 beats')).toBeInTheDocument();

    expect(screen.getByText('5 Records')).toBeInTheDocument();
    expect(screen.getByText('11,731 beats')).toBeInTheDocument();

    expect(screen.getByText('20 Records')).toBeInTheDocument();
    expect(screen.getByText('45,673 beats')).toBeInTheDocument();
  });

  it('renders Section 3: Timeline & Windowing Specifications', () => {
    render(<MethodLimitationsView />);

    expect(
      screen.getByRole('heading', {
        level: 3,
        name: '3. Offline vs Causal Signal Windowing & Latency',
      })
    ).toBeInTheDocument();

    expect(screen.getByText('Phase 2: Offline Window')).toBeInTheDocument();
    expect(screen.getByText('302.8 ms Latency')).toBeInTheDocument();

    expect(screen.getByText('Phase 4: Causal Window')).toBeInTheDocument();
    expect(screen.getByText('0 ms Latency')).toBeInTheDocument();
  });

  it('renders Section 4: Multi-Component Risk Scoring Formula', () => {
    render(<MethodLimitationsView />);

    expect(
      screen.getByRole('heading', {
        level: 3,
        name: '4. Multi-Component Risk Scoring Formula',
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText(/R = 100 × \[0\.60 × A \+ 0\.25 × I \+ 0\.15 × M\]/i)
    ).toBeInTheDocument();

    // Check component weights
    expect(screen.getByText('Model Severity (A)')).toBeInTheDocument();
    expect(screen.getByText('Rhythm Irregularity (I)')).toBeInTheDocument();
    expect(screen.getByText('Morphology Deviation (M)')).toBeInTheDocument();
    expect(screen.getByText('Weight 60%')).toBeInTheDocument();
    expect(screen.getByText('Weight 25%')).toBeInTheDocument();
    expect(screen.getByText('Weight 15%')).toBeInTheDocument();

    // Check 3 risk tiers (provisional thresholds 25 / 60)
    expect(screen.getByText(/LOW Risk \(R < 25\)/i)).toBeInTheDocument();
    expect(screen.getByText(/MODERATE Risk \(25 ≤ R < 60\)/i)).toBeInTheDocument();
    expect(screen.getByText(/HIGH Risk \(R ≥ 60\)/i)).toBeInTheDocument();
  });

  it('renders Section 5: Technical Limitations and Mandatory Disclaimer', () => {
    render(<MethodLimitationsView />);

    expect(
      screen.getByRole('heading', {
        level: 3,
        name: '5. Technical Limitations & Clinical Guardrails',
      })
    ).toBeInTheDocument();

    expect(screen.getByText('Extreme Class Imbalance')).toBeInTheDocument();
    expect(screen.getByText('Zero Recall on Minority Classes (F & Q)')).toBeInTheDocument();
    expect(screen.getByText('Single-Lead Representation (MLII)')).toBeInTheDocument();
    expect(screen.getByText('Inconclusive Quality Guardrail (Q < 0.50)')).toBeInTheDocument();

    // Mandatory disclaimer alert
    const disclaimer = screen.getByRole('alert');
    expect(disclaimer).toBeInTheDocument();
    expect(
      screen.getByText(/Academic prototype only\. Not a medical device\. Not for diagnosis or treatment\./i)
    ).toBeInTheDocument();
  });
});
