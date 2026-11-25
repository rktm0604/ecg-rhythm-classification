import { describe, it, expect } from 'vitest';
import { formatPercent, formatMetric, formatSignedMetric } from './formatters';

describe('formatters utility (CR-13)', () => {
  it('formats regular shares with 2 decimals and small shares (<0.1%) with 3 decimals', () => {
    // Normal shares: 88.24%
    expect(formatPercent(0.8824, 'share')).toBe('88.24%');
    expect(formatPercent(88.24, 'share')).toBe('88.24%');

    // Rare Q share: 0.015%
    expect(formatPercent(0.00015, 'share')).toBe('0.015%');
    expect(formatPercent(0.015, 'share', true)).toBe('0.015%');

    // 0%
    expect(formatPercent(0, 'share')).toBe('0.00%');
  });

  it('formats accuracy with exactly 2 decimals', () => {
    expect(formatPercent(0.9444, 'accuracy')).toBe('94.44%');
    expect(formatPercent(94.44, 'accuracy')).toBe('94.44%');
    expect(formatPercent(0, 'accuracy')).toBe('0.00%');
    expect(formatPercent(1.0, 'accuracy')).toBe('100.00%');
  });

  it('formats delta percentages with sign and 2 decimals', () => {
    expect(formatPercent(0.0604, 'delta')).toBe('+6.04%');
    expect(formatPercent(-0.0075, 'delta')).toBe('-0.75%');
    expect(formatPercent(0, 'delta')).toBe('0.00%');
  });

  it('formats metrics with fixed 4 decimals', () => {
    expect(formatMetric(0.386)).toBe('0.3860');
    expect(formatMetric(0.28552)).toBe('0.2855');
  });

  it('formats signed delta metrics with sign and fixed decimals', () => {
    expect(formatSignedMetric(0.0076)).toBe('+0.0076');
    expect(formatSignedMetric(-0.0076)).toBe('-0.0076');
    expect(formatSignedMetric(0)).toBe('0.0000');
  });

  it('handles null/undefined/NaN gracefully', () => {
    expect(formatPercent(NaN)).toBe('N/A');
    expect(formatMetric(NaN)).toBe('N/A');
    expect(formatSignedMetric(NaN)).toBe('N/A');
  });
});
