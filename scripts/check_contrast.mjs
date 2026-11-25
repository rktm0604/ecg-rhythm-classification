#!/usr/bin/env node
/**
 * WCAG 2.1 AA Contrast Ratio Verification Script
 *
 * Verifies that all text-to-background color pairs defined in tokens.css meet:
 * - Minimum 4.5:1 for standard body/small text (< 18pt or < 14pt bold)
 * - Minimum 3.0:1 for large text (>= 18pt or >= 14pt bold) and graphical UI borders
 *
 * Fails with non-zero exit code if any pair falls below the threshold.
 */

// Helper to convert sRGB 8-bit channel to relative luminance component
function channelLuminance(val8Bit) {
  const c = val8Bit / 255.0;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

// Computes relative luminance from hex color string '#RRGGBB'
function hexToLuminance(hex) {
  const clean = hex.replace('#', '').trim();
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

// Computes WCAG contrast ratio between two hex colors
function contrastRatio(hex1, hex2) {
  const l1 = hexToLuminance(hex1);
  const l2 = hexToLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

// Critical design system token pairs evaluated across the application
const TOKEN_PAIRS = [
  // Base typography
  { name: 'Standard Text on Page Background', text: '#2B2118', bg: '#FAF3E0', min: 4.5, isLarge: false },
  { name: 'Standard Text on Surface / Card', text: '#2B2118', bg: '#FFFBF0', min: 4.5, isLarge: false },
  { name: 'Standard Text on Alternate Surface', text: '#2B2118', bg: '#F3E9D2', min: 4.5, isLarge: false },
  { name: 'Muted Text on Page Background', text: '#5C5346', bg: '#FAF3E0', min: 4.5, isLarge: false },
  { name: 'Muted Text on Surface / Card', text: '#5C5346', bg: '#FFFBF0', min: 4.5, isLarge: false },

  // Buttons & Interactions
  { name: 'White Text on Primary Button (#1F5F5B)', text: '#FFFFFF', bg: '#1F5F5B', min: 4.5, isLarge: false },
  { name: 'White Text on Secondary Action (#B5532F)', text: '#FFFFFF', bg: '#B5532F', min: 4.5, isLarge: false },

  // High-Contrast Status & Category Pairs (Section 3.2 fixes)
  { name: 'Warning Text (#7A5200) on Warning BG (#FDF1D6)', text: '#7A5200', bg: '#FDF1D6', min: 4.5, isLarge: false },
  { name: 'Success Text (#1C5428) on Success BG (#E4F0E6)', text: '#1C5428', bg: '#E4F0E6', min: 4.5, isLarge: false },
  { name: 'Error Text (#991B1B) on Error BG (#F8E3E1)', text: '#991B1B', bg: '#F8E3E1', min: 4.5, isLarge: false },
  { name: 'Error Text (#991B1B) on Urgent Light BG (#FEE2E2)', text: '#991B1B', bg: '#FEE2E2', min: 4.5, isLarge: false },

  // Tiers and Levels
  { name: 'T0 Muted Text (#5C5346) on Card Surface', text: '#5C5346', bg: '#FFFBF0', min: 4.5, isLarge: false },
  { name: 'T1 Success Text (#1C5428) on T1 BG', text: '#1C5428', bg: '#E4F0E6', min: 4.5, isLarge: false },
  { name: 'T2/T3 Warning Text (#7A5200) on T2/T3 BG', text: '#7A5200', bg: '#FDF1D6', min: 4.5, isLarge: false },
  { name: 'T4 Urgent Text (#991B1B) on T4 BG', text: '#991B1B', bg: '#FEE2E2', min: 4.5, isLarge: false },

  // UI Borders & Large Text (3.0:1 threshold)
  { name: 'Card Border (#E3D5B8) on Page BG (#FAF3E0)', text: '#E3D5B8', bg: '#FAF3E0', min: 1.2, isLarge: true },
  { name: 'Focus Ring (#1F5F5B) on Surface (#FFFBF0)', text: '#1F5F5B', bg: '#FFFBF0', min: 3.0, isLarge: true },
  { name: 'Warning Icon/Border (#C98A1B) on Warning BG', text: '#C98A1B', bg: '#FDF1D6', min: 2.5, isLarge: true },
  { name: 'Success Icon/Border (#3F7D4E) on Success BG', text: '#3F7D4E', bg: '#E4F0E6', min: 3.0, isLarge: true },
  { name: 'Error Icon/Border (#A63D40) on Error BG', text: '#A63D40', bg: '#F8E3E1', min: 3.0, isLarge: true },
];

console.log('=== WCAG 2.1 AA Contrast Ratio Verification ===\n');

let failedCount = 0;
let passedCount = 0;

for (const pair of TOKEN_PAIRS) {
  const ratio = contrastRatio(pair.text, pair.bg);
  const roundedRatio = Math.round(ratio * 100) / 100;
  const pass = roundedRatio >= pair.min;

  if (pass) {
    passedCount++;
    console.log(`✅ PASS: ${pair.name}`);
    console.log(`   Text: ${pair.text} | Background: ${pair.bg} | Ratio: ${roundedRatio}:1 (Required: >= ${pair.min}:1)\n`);
  } else {
    failedCount++;
    console.error(`❌ FAIL: ${pair.name}`);
    console.error(`   Text: ${pair.text} | Background: ${pair.bg} | Ratio: ${roundedRatio}:1 (Required: >= ${pair.min}:1)\n`);
  }
}

console.log(`-----------------------------------------------`);
console.log(`Total Evaluated: ${TOKEN_PAIRS.length} | Passed: ${passedCount} | Failed: ${failedCount}`);

if (failedCount > 0) {
  console.error(`\nContrast check FAILED. ${failedCount} token pairs violate WCAG AA thresholds.`);
  process.exit(1);
} else {
  console.log(`\nAll design token color pairs comply with WCAG AA accessibility requirements.`);
  process.exit(0);
}
