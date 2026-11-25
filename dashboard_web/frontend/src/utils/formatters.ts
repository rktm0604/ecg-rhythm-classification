/**
 * Standardized numerical and percentage formatters for ECG Rhythm Classification dashboard.
 * Enforces consistent decimal precision and presentation across all views.
 */

export type PercentContext = 'share' | 'accuracy' | 'delta';

/**
 * Formats a decimal number (e.g. 0.8824 or 88.24) or percentage into a standardized percentage string.
 */
export function formatPercent(
  value: number,
  context: PercentContext = 'accuracy',
  isAlreadyPercent: boolean = false
): string {
  if (value === null || value === undefined || isNaN(value)) {
    return 'N/A';
  }

  const pct = isAlreadyPercent
    ? value
    : Math.abs(value) <= 1.0 && value !== 0
    ? value * 100
    : value;

  if (context === 'share') {
    if (Math.abs(pct) > 0 && Math.abs(pct) < 0.1) {
      return `${pct.toFixed(3)}%`;
    }
    return `${pct.toFixed(2)}%`;
  }

  if (context === 'delta') {
    const sign = pct > 0 ? '+' : '';
    return `${sign}${pct.toFixed(2)}%`;
  }

  return `${pct.toFixed(2)}%`;
}

/**
 * Formats a metric (such as Macro-F1) with a fixed number of decimal places (default 4).
 */
export function formatMetric(value: number, decimals: number = 4): string {
  if (value === null || value === undefined || isNaN(value)) {
    return 'N/A';
  }
  return value.toFixed(decimals);
}

/**
 * Formats a delta metric (difference in Macro-F1, etc.) as a signed string (e.g. "+0.0076", "-0.0076").
 */
export function formatSignedMetric(value: number, decimals: number = 4): string {
  if (value === null || value === undefined || isNaN(value)) {
    return 'N/A';
  }
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(decimals)}`;
}

/**
 * Formats millisecond time values with unit (e.g. "47.2 ms").
 */
export function formatMs(value: number | null | undefined, decimals: number = 1): string {
  if (value === null || value === undefined || isNaN(value)) {
    return 'N/A';
  }
  return `${value.toFixed(decimals)} ms`;
}

/**
 * Formats heart rate BPM values with unit (e.g. "72.0 BPM").
 */
export function formatBpm(value: number | null | undefined, decimals: number = 1): string {
  if (value === null || value === undefined || isNaN(value)) {
    return 'N/A';
  }
  return `${value.toFixed(decimals)} BPM`;
}

/**
 * Formats a risk score or numerical index to 1 decimal place.
 */
export function formatScore(value: number | null | undefined, decimals: number = 1): string {
  if (value === null || value === undefined || isNaN(value)) {
    return 'N/A';
  }
  return value.toFixed(decimals);
}

/**
 * Formats certainty index C = (1 - H) * Q without a percent sign (W-05).
 * e.g. "High (0.92)" or "0.92".
 */
export function formatCertainty(value: number | null | undefined, label?: string): string {
  if (value === null || value === undefined || isNaN(value)) {
    return 'N/A';
  }
  const formattedVal = value.toFixed(2);
  return label ? `${label} (${formattedVal})` : formattedVal;
}

/**
 * Formats Wilson 95% confidence interval for proportion k/n (W-06).
 * e.g. "1 of 13 beats (7.7%, 95% range 1.4-33.3%)"
 */
export function formatWilson(
  k: number,
  n: number,
  lo: number,
  hi: number,
  showCounts: boolean = true
): string {
  if (n <= 0) return '0 beats (0.0%)';
  const pct = (k / n) * 100;
  const loPct = lo * 100;
  const hiPct = hi * 100;
  const rangeStr = `${loPct.toFixed(1)}–${hiPct.toFixed(1)}%`;
  if (showCounts) {
    return `${k} of ${n} beats (${pct.toFixed(1)}%, 95% range ${rangeStr})`;
  }
  return `${pct.toFixed(1)}% (95% range ${rangeStr})`;
}

/**
 * Centralized formatting namespace for all numerical values rendered in JSX.
 */
export const fmt = {
  percent: formatPercent,
  metric: formatMetric,
  signedMetric: formatSignedMetric,
  ms: formatMs,
  bpm: formatBpm,
  score: formatScore,
  certainty: formatCertainty,
  wilson: formatWilson,
};
