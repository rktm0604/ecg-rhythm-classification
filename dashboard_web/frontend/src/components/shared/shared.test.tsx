import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DevComponentsView } from '../../views/DevComponentsView';
import {
  Stepper,
  DropZone,
  FileChip,
  RadioCardGroup,
  EcgViewer,
  Drawer,
  Accordion,
  LevelBadge,
  ClassChip,
  Gauge,
} from './index';
import { t } from '../../i18n';

// Mock HTMLCanvasElement.getContext for JSDOM
beforeEach(() => {
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
    fillRect: vi.fn(),
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    scale: vi.fn(),
  })) as any;
});

describe('Shared Component Library (R3-3)', () => {
  it('i18n t() helper retrieves and formats strings and plurals from strings.en.json', () => {
    expect(t('tier.T1.title')).toBe('No beats were flagged');
    expect(t('tier.T3.title', { k: 1 })).toBe('One beat was flagged');
    expect(t('tier.T3.title', { k: 3 })).toBe('Several beats were flagged');
    expect(t('class_glossary.S')).toBe('early beats from the upper heart chambers');
  });

  it('renders DevComponentsView showcase with all shared components', () => {
    render(<DevComponentsView />);
    expect(screen.getByText(/Shared Component Library Showcase/i)).toBeInTheDocument();
    expect(screen.getByText('1. Stepper')).toBeInTheDocument();
    expect(screen.getByText('6. EcgViewer (Canvas + Fixed-Radius SVG Overlay)')).toBeInTheDocument();
  });

  it('Stepper handles aria-current, aria-disabled, and step selection', () => {
    const onSelect = vi.fn();
    render(<Stepper currentStep={2} maxCompletedStep={2} onSelectStep={onSelect} />);

    const addFileBtn = screen.getByRole('button', { name: /Add file/i });
    const checkSigBtn = screen.getByRole('button', { name: /Check signal/i });
    const nextStepsBtn = screen.getByRole('button', { name: /Next steps/i });

    expect(checkSigBtn).toHaveAttribute('aria-current', 'step');
    expect(nextStepsBtn).toHaveAttribute('aria-disabled', 'true');

    fireEvent.click(addFileBtn);
    expect(onSelect).toHaveBeenCalledWith(1);

    fireEvent.click(nextStepsBtn);
    expect(onSelect).not.toHaveBeenCalledWith(5);
  });

  it('DropZone displays invalid state with error message and FileChip displays metadata', () => {
    render(
      <DropZone
        state="invalid"
        errorMessage="File exceeds 10 MB limit"
        onFileSelected={() => {}}
      />
    );
    expect(screen.getByText('Could not load this file')).toBeInTheDocument();
    expect(screen.getByText('File exceeds 10 MB limit')).toBeInTheDocument();

    render(
      <FileChip
        filename="test.wav"
        sizeBytes={2048}
        durationSec={10.0}
        sampleRateHz={360}
        channels={1}
        bitDepth={16}
        onReplace={() => {}}
        onRemove={() => {}}
      />
    );
    expect(screen.getByText('test.wav')).toBeInTheDocument();
    expect(screen.getByText(/2\.0 KB, 10\.0 s, 360 Hz, mono, 16-bit/i)).toBeInTheDocument();
  });

  it('RadioCardGroup selects options cleanly', () => {
    const onChange = vi.fn();
    render(
      <RadioCardGroup
        name="model-test"
        legend="Model"
        value="rf"
        onChange={onChange}
        options={[
          { value: 'rf', title: 'Random Forest' },
          { value: 'cnn', title: '1D-CNN' },
        ]}
      />
    );
    const cnnRadio = screen.getByRole('radio', { name: /1D-CNN/i });
    fireEvent.click(cnnRadio);
    expect(onChange).toHaveBeenCalledWith('cnn');
  });

  it('EcgViewer renders fixed-radius 5px markers and handles keyboard navigation & peaks table', () => {
    const onSelect = vi.fn();
    const onRemove = vi.fn();
    const signal = new Array(3600).fill(0.1);
    const peaks = [
      { sample: 300, beatClass: 'N' },
      { sample: 600, beatClass: 'S', isFlagged: true },
    ];

    const { container } = render(
      <EcgViewer
        signal={signal}
        sampleRate={360}
        peaks={peaks}
        mode="edit"
        selectedPeakSample={300}
        onSelectPeak={onSelect}
        onRemovePeak={onRemove}
      />
    );

    // Verify circles have r="5" and stroke="#FFFBF0" (W-09 fix)
    const circles = container.querySelectorAll('svg circle[r="5"]');
    expect(circles.length).toBe(2);
    expect(circles[0].getAttribute('stroke')).toBe('#FFFBF0');
    expect(circles[0].getAttribute('stroke-width')).toBe('2');

    // Keyboard ArrowRight selects next peak
    const region = screen.getByRole('region', { name: /Interactive ECG waveform viewer/i });
    fireEvent.keyDown(region, { key: 'ArrowRight' });
    expect(onSelect).toHaveBeenCalledWith(600);

    // Keyboard Delete removes selected peak
    fireEvent.keyDown(region, { key: 'Delete' });
    expect(onRemove).toHaveBeenCalledWith(300);

    // Toggle Peaks Table
    const tableBtn = screen.getByRole('button', { name: /Peaks Table \(2\)/i });
    fireEvent.click(tableBtn);
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  it('Drawer closes on Escape key and Accordion toggles aria-expanded', () => {
    const onClose = vi.fn();
    render(
      <Drawer isOpen={true} onClose={onClose} title="Beat Details">
        <p>Drawer body</p>
      </Drawer>
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();

    render(
      <Accordion title="Show Technical Details">
        <p>Technical content</p>
      </Accordion>
    );
    const trigger = screen.getByRole('button', { name: /Show Technical Details/i });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Technical content')).toBeInTheDocument();
  });

  it('LevelBadge, ClassChip, and Gauge render accessible labels', () => {
    render(
      <div>
        <LevelBadge level="T1" />
        <ClassChip beatClass="V" showName />
        <Gauge label="Quality" value={0.9} threshold={0.5} thresholdType="min" whyItMatters="Signal clarity" />
      </div>
    );
    expect(screen.getByRole('status', { name: /Risk level: T1: None Flagged/i })).toBeInTheDocument();
    expect(screen.getByText('Ventricular ectopic')).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: 'Quality' })).toBeInTheDocument();
  });
});
