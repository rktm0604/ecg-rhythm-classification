/**
 * Client-side RIFF WAV Header Parser & Pre-Flight Validator.
 *
 * Extracts sample rate, channels, bit depth, and duration in-browser
 * without transmitting invalid files to the server.
 */

export interface WavHeaderMetadata {
  valid: boolean;
  error?: string;
  filename: string;
  sizeBytes: number;
  sampleRate?: number;
  channels?: number;
  bitDepth?: number;
  durationSec?: number;
  audioFormat?: number;
}

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const MIN_DURATION_SEC = 5.0;
const MAX_DURATION_SEC = 60.0;
const MIN_SAMPLE_RATE = 100;
const MAX_SAMPLE_RATE = 48000;

function readString(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length && offset + i < view.byteLength; i++) {
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

export async function parseWavHeader(file: File): Promise<WavHeaderMetadata> {
  const base: WavHeaderMetadata = {
    valid: false,
    filename: file.name,
    sizeBytes: file.size,
  };

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      ...base,
      error: `File size (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds maximum 10 MB limit.`,
    };
  }

  const lowerName = file.name.toLowerCase();
  const isWavType =
    lowerName.endsWith('.wav') ||
    file.type === 'audio/wav' ||
    file.type === 'audio/x-wav' ||
    file.type === 'audio/wave';

  if (!isWavType) {
    return {
      ...base,
      error: 'Unsupported file type. Please select an uncompressed .wav file.',
    };
  }

  if (file.size < 44) {
    return {
      ...base,
      error: 'File is too small to contain a valid WAV header.',
    };
  }

  let buffer: ArrayBuffer;
  try {
    const slice = file.slice(0, Math.min(file.size, 4096));
    if (typeof slice.arrayBuffer === 'function') {
      buffer = await slice.arrayBuffer();
    } else if (typeof file.arrayBuffer === 'function') {
      const full = await file.arrayBuffer();
      buffer = full.slice(0, Math.min(full.byteLength, 4096));
    } else {
      buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(slice);
      });
    }
  } catch {
    return {
      ...base,
      error: 'Could not read file bytes in browser.',
    };
  }

  const view = new DataView(buffer);
  const riff = readString(view, 0, 4);
  const wave = readString(view, 8, 4);

  if (riff !== 'RIFF' || wave !== 'WAVE') {
    return {
      ...base,
      error: 'Invalid WAV header: missing RIFF/WAVE signature.',
    };
  }

  let offset = 12;
  let audioFormat = 0;
  let channels = 0;
  let sampleRate = 0;
  let bitDepth = 0;
  let dataSize = 0;
  let foundFmt = false;
  let foundData = false;

  while (offset + 8 <= view.byteLength) {
    const chunkId = readString(view, offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);

    if (chunkId === 'fmt ' && offset + 24 <= view.byteLength) {
      audioFormat = view.getUint16(offset + 8, true);
      channels = view.getUint16(offset + 10, true);
      sampleRate = view.getUint32(offset + 12, true);
      bitDepth = view.getUint16(offset + 22, true);
      foundFmt = true;
    } else if (chunkId === 'data') {
      dataSize = chunkSize;
      foundData = true;
      break;
    }

    // Advance to next chunk (chunks are word-aligned)
    offset += 8 + chunkSize + (chunkSize % 2);
  }

  if (!foundFmt) {
    return {
      ...base,
      error: 'Invalid WAV header: missing format (fmt) chunk.',
    };
  }

  if (audioFormat !== 1 && audioFormat !== 3) {
    return {
      ...base,
      audioFormat,
      channels,
      sampleRate,
      bitDepth,
      error: `Unsupported WAV encoding (format code ${audioFormat}). Please export as uncompressed PCM WAV.`,
    };
  }

  if (sampleRate < MIN_SAMPLE_RATE || sampleRate > MAX_SAMPLE_RATE) {
    return {
      ...base,
      audioFormat,
      channels,
      sampleRate,
      bitDepth,
      error: `Sample rate ${sampleRate} Hz is outside supported range (${MIN_SAMPLE_RATE}–${MAX_SAMPLE_RATE} Hz).`,
    };
  }

  const bytesPerSample = Math.max(1, bitDepth / 8);
  const effectiveDataBytes = foundData ? dataSize : Math.max(0, file.size - 44);
  const durationSec = effectiveDataBytes / (sampleRate * Math.max(1, channels) * bytesPerSample);

  if (durationSec < MIN_DURATION_SEC) {
    return {
      ...base,
      audioFormat,
      channels,
      sampleRate,
      bitDepth,
      durationSec,
      error: `Recording duration (${durationSec.toFixed(1)} s) is shorter than minimum ${MIN_DURATION_SEC} s.`,
    };
  }

  if (durationSec > MAX_DURATION_SEC) {
    return {
      ...base,
      audioFormat,
      channels,
      sampleRate,
      bitDepth,
      durationSec,
      error: `Recording duration (${durationSec.toFixed(1)} s) exceeds maximum ${MAX_DURATION_SEC} s.`,
    };
  }

  return {
    valid: true,
    filename: file.name,
    sizeBytes: file.size,
    sampleRate,
    channels,
    bitDepth,
    durationSec,
    audioFormat,
  };
}
