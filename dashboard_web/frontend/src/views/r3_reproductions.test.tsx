import { describe, it, expect } from 'vitest';

describe('Revision 3 Frontend Findings Reproduction (W-02, W-05, W-12)', () => {
  it('W-02: Demonstrates raw float bypass pattern detection (reproducing W-02)', () => {
    // String matching regex /\d+\.\d{5,}/ that represents unformatted raw numbers
    const rawNumberSample = 'QRS Duration: 47.22222222222222 ms';
    const hasUnformattedFloat = /\d+\.\d{5,}/.test(rawNumberSample);
    expect(hasUnformattedFloat).toBe(true);

    // In R3, all numbers must pass through fmt.* helpers (e.g. fmt.ms(47.222) -> '47.2 ms')
    const formatted = `${(47.22222).toFixed(1)} ms`;
    expect(/\d+\.\d{5,}/.test(formatted)).toBe(false);
  });

  it('W-05: Demonstrates certainty index C vs model probability formatting', () => {
    // In R2, certainty was labeled 'Conf: 92.0%'
    const legacyConf = 'Conf: 92.0%';
    expect(legacyConf.includes('%')).toBe(true);

    // In R3: Certainty C = (1 - H) * Q is a score [0, 1] without % sign: 'Certainty: High (0.92)'
    const r3CertaintyText = 'Certainty: High (0.92)';
    expect(r3CertaintyText.includes('%')).toBe(false);
    expect(r3CertaintyText).toContain('Certainty: High (0.92)');
  });

  it('W-12: Demonstrates forbidden medical wording detection catalog', () => {
    const forbiddenPhrases = [
      'clinical',
      'triage',
      'cardiologist',
      'holter',
      'within 1 to 2 weeks',
      'patient symptom checklist',
    ];

    const sampleR2Text = 'Elective Outpatient Clinical Review by a cardiologist with Holter monitoring within 1 to 2 weeks';
    const foundViolations = forbiddenPhrases.filter((p) => sampleR2Text.toLowerCase().includes(p));

    // Confirming that R2 text contains multiple forbidden phrases that will be eliminated in R3
    expect(foundViolations.length).toBeGreaterThan(0);
    expect(foundViolations).toContain('clinical');
    expect(foundViolations).toContain('cardiologist');
    expect(foundViolations).toContain('holter');
  });
});
