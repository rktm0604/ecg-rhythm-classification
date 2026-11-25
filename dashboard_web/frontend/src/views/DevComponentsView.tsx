import React, { useState } from 'react';
import { Activity } from 'lucide-react';
import {
  Accordion,
  BeatCard,
  ClassChip,
  Drawer,
  DropZone,
  EcgViewer,
  EmptyState,
  FileChip,
  Gauge,
  InlineAlert,
  LevelBadge,
  MetricTile,
  RadioCardGroup,
  StepFooter,
  Stepper,
} from '../components/shared';

// Generate synthetic 10-second ECG-like signal for testing EcgViewer
const generateDemoSignal = () => {
  const fs = 360;
  const totalSamples = fs * 10;
  const signal = new Array(totalSamples).fill(0);
  const peaks: number[] = [];
  for (let t = 0.8; t < 9.5; t += 0.85) {
    const rIdx = Math.round(t * fs);
    peaks.push(rIdx);
    for (let k = -15; k <= 15; k++) {
      if (rIdx + k >= 0 && rIdx + k < totalSamples) {
        if (Math.abs(k) <= 4) {
          signal[rIdx + k] = 1.4 * Math.exp(-(k * k) / 4);
        } else if (k === -6 || k === 6) {
          signal[rIdx + k] = -0.3;
        }
      }
    }
  }
  return { signal, peaks };
};

export const DevComponentsView: React.FC = () => {
  const { signal, peaks: initialPeaks } = React.useMemo(() => generateDemoSignal(), []);
  const [step, setStep] = useState(2);
  const [model, setModel] = useState<'rf' | 'cnn'>('rf');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [peaks, setPeaks] = useState<number[]>(initialPeaks);
  const [selectedPeak, setSelectedPeak] = useState<number | null>(initialPeaks[2] || null);

  return (
    <div style={{ maxWidth: 'var(--page-max-width)', margin: '0 auto', padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
      <header>
        <h1 style={{ fontFamily: 'var(--font-heading)', fontSize: '32px', lineHeight: '40px', fontWeight: 600, margin: '0 0 8px 0' }}>
          Shared Component Library Showcase (/dev/components)
        </h1>
        <p style={{ color: 'var(--color-text-muted)', margin: 0 }}>
          Interactive verification harness for Revision 3 shared UI components, tokens, keyboard navigation, and WCAG AA contrast.
        </p>
      </header>

      {/* 1. Stepper */}
      <section>
        <h2>1. Stepper</h2>
        <Stepper currentStep={step} maxCompletedStep={3} onSelectStep={setStep} />
      </section>

      {/* 2. DropZone & FileChip */}
      <section style={{ display: 'grid', gap: 'var(--space-4)', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
        <div>
          <h2>2. DropZone (Idle & Selected)</h2>
          <DropZone state="idle" onFileSelected={() => {}} />
        </div>
        <div>
          <h2>3. FileChip</h2>
          <FileChip
            filename="normal_100.wav"
            sizeBytes={7168}
            durationSec={10.0}
            sampleRateHz={360}
            channels={1}
            bitDepth={16}
            onReplace={() => {}}
            onRemove={() => {}}
          />
        </div>
      </section>

      {/* 4. RadioCardGroup */}
      <section>
        <h2>4. RadioCardGroup</h2>
        <RadioCardGroup
          name="demo-model"
          legend="Select Model Architecture"
          value={model}
          onChange={setModel}
          options={[
            { value: 'rf', title: 'Random Forest', badge: 'Macro-F1 0.3860', description: 'Baseline tree ensemble with RR features.' },
            { value: 'cnn', title: '1D-CNN', badge: 'Macro-F1 0.2855', description: 'Deep convolutional network on raw beat window.' },
          ]}
        />
      </section>

      {/* 5. Badges, Chips, Metrics & Gauges */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        <h2>5. LevelBadges, ClassChips, MetricTiles & Gauges</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
          <LevelBadge level="T0" />
          <LevelBadge level="T1" />
          <LevelBadge level="T2" />
          <LevelBadge level="T4" />
          <LevelBadge level="LOW" />
          <LevelBadge level="MODERATE" />
          <LevelBadge level="HIGH" />
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          <ClassChip beatClass="N" showName />
          <ClassChip beatClass="S" showName />
          <ClassChip beatClass="V" showName />
          <ClassChip beatClass="F" showName />
          <ClassChip beatClass="Q" showName />
        </div>

        <div style={{ display: 'grid', gap: 'var(--space-3)', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
          <MetricTile title="Mean Heart Rate" value="72.4" unit="BPM" subtext="Range: 66 – 78 BPM" icon={<Activity size={18} />} tooltip="Average beats per minute" />
          <Gauge label="Flatline Fraction" value={0.02} threshold={0.20} thresholdType="max" whyItMatters="Ensures signal is not disconnected or flat." />
          <Gauge label="Signal Quality Q" value={0.94} threshold={0.50} thresholdType="min" whyItMatters="Overall waveform clarity score." />
        </div>
      </section>

      {/* 6. EcgViewer */}
      <section>
        <h2>6. EcgViewer (Canvas + Fixed-Radius SVG Overlay)</h2>
        <EcgViewer
          signal={signal}
          sampleRate={360}
          mode="edit"
          peaks={peaks.map((s, idx) => ({
            sample: s,
            beatClass: idx === 3 ? 'S' : 'N',
            isFlagged: idx === 3,
          }))}
          selectedPeakSample={selectedPeak}
          onSelectPeak={setSelectedPeak}
          onAddPeak={(s) => setPeaks((prev) => [...prev, s].sort((a, b) => a - b))}
          onRemovePeak={(s) => setPeaks((prev) => prev.filter((p) => p !== s))}
          onResetPeaks={() => setPeaks(initialPeaks)}
        />
      </section>

      {/* 7. BeatCards & Drawer */}
      <section>
        <h2>7. BeatCards & Drawer</h2>
        <div style={{ display: 'flex', gap: 'var(--space-3)', overflowX: 'auto', paddingBottom: 'var(--space-2)' }}>
          {peaks.slice(0, 5).map((s, idx) => (
            <BeatCard
              key={s}
              beatIndex={idx}
              timeSeconds={s / 360}
              predictedClass={idx === 3 ? 'S' : 'N'}
              riskLevel={idx === 3 ? 'MODERATE' : 'LOW'}
              waveform={signal.slice(Math.max(0, s - 90), s + 110)}
              isSelected={s === selectedPeak}
              isFlagged={idx === 3}
              onClick={() => {
                setSelectedPeak(s);
                setDrawerOpen(true);
              }}
            />
          ))}
        </div>

        <Drawer isOpen={drawerOpen} onClose={() => setDrawerOpen(false)} title="Beat Details">
          <p>Inspecting beat at sample {selectedPeak}.</p>
        </Drawer>
      </section>

      {/* 8. Alerts, Accordions, EmptyState, StepFooter */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        <h2>8. InlineAlerts, Accordion, EmptyState & StepFooter</h2>
        <InlineAlert severity="info" title="Information">Processed in memory. Nothing is stored.</InlineAlert>
        <InlineAlert severity="success" title="Signal Passed">This looks like a valid ECG recording.</InlineAlert>
        <InlineAlert severity="warning" title="Caution">One beat was flagged for review.</InlineAlert>
        <InlineAlert severity="error" title="Error">File exceeds 10 MB limit.</InlineAlert>

        <Accordion title="Inspect Technical Details">
          <p style={{ margin: 0 }}>Additional technical metadata and diagnostic thresholds.</p>
        </Accordion>

        <EmptyState
          title="No beats selected"
          description="Select a beat card from the strip above to inspect its waveform and probability distribution."
        />

        <StepFooter
          onBack={() => setStep((s) => Math.max(1, s - 1))}
          onNext={() => setStep((s) => Math.min(5, s + 1))}
          nextDisabled={step === 5}
          disabledReason="Already on last step"
        />
      </section>
    </div>
  );
};
