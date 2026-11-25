import { describe, it, expect } from 'vitest';
import { parseWavHeader } from './wavParser';

function createSyntheticWavFile(
  sampleRate: number,
  channels: number,
  bitDepth: number,
  durationSec: number,
  filename = 'test.wav'
): File {
  const numSamples = Math.round(sampleRate * durationSec);
  const bytesPerSample = bitDepth / 8;
  const dataSize = numSamples * channels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * bytesPerSample, true);
  view.setUint16(32, channels * bytesPerSample, true);
  view.setUint16(34, bitDepth, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  return new File([buffer], filename, { type: 'audio/wav' });
}

describe('parseWavHeader', () => {
  it('parses valid 10s 360Hz mono 16-bit WAV header accurately', async () => {
    const file = createSyntheticWavFile(360, 1, 16, 10.0, 'normal_100.wav');
    const meta = await parseWavHeader(file);

    expect(meta.valid).toBe(true);
    expect(meta.sampleRate).toBe(360);
    expect(meta.channels).toBe(1);
    expect(meta.bitDepth).toBe(16);
    expect(meta.durationSec).toBeCloseTo(10.0, 1);
  });

  it('rejects non-WAV file extension', async () => {
    const file = new File(['dummy'], 'audio.mp3', { type: 'audio/mpeg' });
    const meta = await parseWavHeader(file);
    expect(meta.valid).toBe(false);
    expect(meta.error).toMatch(/Unsupported file type/i);
  });

  it('rejects duration shorter than 5 seconds', async () => {
    const file = createSyntheticWavFile(360, 1, 16, 2.5, 'short.wav');
    const meta = await parseWavHeader(file);
    expect(meta.valid).toBe(false);
    expect(meta.error).toMatch(/shorter than minimum 5 s/i);
  });

  it('rejects sample rate outside 100-48000 Hz', async () => {
    const file = createSyntheticWavFile(50, 1, 16, 10.0, 'low_fs.wav');
    const meta = await parseWavHeader(file);
    expect(meta.valid).toBe(false);
    expect(meta.error).toMatch(/Sample rate 50 Hz is outside supported range/i);
  });
});
