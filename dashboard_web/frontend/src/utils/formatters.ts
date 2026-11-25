/**
 * Standardized numerical and percentage formatters for ECG Rhythm Classification dashboard.
 * Enforces consistent decimal precision and presentation across all views.
 */

export type PercentContext = 'share' | 'accuracy' | 'delta';

/**
 * Formats a decimal number (e.g. 0.8824 or 88.24) or percentage into a standardized percentage string.
 *
 * Rules:
 * - If value is passed as ratio (<= 1.0 and >= -1.0) and context != 'delta', convert to percentage (* 100).
 * - context === 'share':
 *     - If value < 0.1% and value > 0: format with 3 decimal places (e.g. "0.015%").
 *     - Otherwise: format with 2 decimal places (e.g. "88.24%").
 * - context === 'accuracy':
 *     - Always 2 decimal places (e.g. "94.44%", "0.00%").
 * - context === 'delta':
 *     - Signed format with 2 decimal places (e.g. "+6.04%", "-0.75%").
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
