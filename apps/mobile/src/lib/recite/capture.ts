/**
 * Native microphone capture for Hifz: live 16 kHz mono PCM16 in 250 ms chunks, the exact format
 * the speech service expects (§11.1). Uses @siteed/audio-studio, a native module that ships in
 * the installed app (EAS build) but not in Expo Go, so everything here checks for it first.
 */
import { requireOptionalNativeModule } from 'expo';

export type PcmSink = (chunk: Int16Array) => void;
export interface Capture {
  stop: () => void;
}

interface AudioStudioNative {
  requestPermissionsAsync: () => Promise<{ granted: boolean }>;
  startRecording: (config: Record<string, unknown>) => Promise<unknown>;
  stopRecording: () => Promise<unknown>;
  // Expo native modules are event emitters themselves.
  addListener: (event: 'AudioData', fn: (e: AudioDataPayload) => void) => { remove: () => void };
}

interface AudioDataPayload {
  encoded?: string;
}

const native = requireOptionalNativeModule<AudioStudioNative>('AudioStudio');

/** False in Expo Go (no native module): the screen then offers the listen-only flow. */
export const canCaptureLive = native !== null;

const CHUNK = 4000; // 250 ms of 16 kHz samples

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP = new Uint8Array(256);
for (let i = 0; i < B64.length; i++) LOOKUP[B64.charCodeAt(i)] = i;

/** Base64 → bytes without atob (not available on every Hermes build). */
export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i + 1 < clean.length; i += 4) {
    const a = LOOKUP[clean.charCodeAt(i)]!;
    const b = LOOKUP[clean.charCodeAt(i + 1)]!;
    const c = i + 2 < clean.length ? LOOKUP[clean.charCodeAt(i + 2)]! : 0;
    const d = i + 3 < clean.length ? LOOKUP[clean.charCodeAt(i + 3)]! : 0;
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (i + 2 < clean.length && o < out.length) out[o++] = (n >> 8) & 255;
    if (i + 3 < clean.length && o < out.length) out[o++] = n & 255;
  }
  return out;
}

/** Re-cuts arbitrary PCM16 byte chunks into fixed 250 ms Int16Array frames. */
export function makeFramer(sink: PcmSink): (bytes: Uint8Array) => void {
  let pending = new Uint8Array(0);
  return (bytes) => {
    const merged = new Uint8Array(pending.length + bytes.length);
    merged.set(pending);
    merged.set(bytes, pending.length);
    let off = 0;
    while (merged.length - off >= CHUNK * 2) {
      const frame = merged.slice(off, off + CHUNK * 2);
      sink(new Int16Array(frame.buffer, 0, CHUNK));
      off += CHUNK * 2;
    }
    pending = merged.slice(off);
  };
}

export async function startMic(sink: PcmSink): Promise<Capture> {
  if (!native) throw new Error('needs-dev-build');
  const perm = await native.requestPermissionsAsync();
  if (!perm.granted) throw new Error('mic-denied');
  const push = makeFramer(sink);
  const sub = native.addListener('AudioData', (e) => {
    if (e.encoded) push(base64ToBytes(e.encoded));
  });
  try {
    await native.startRecording({
      sampleRate: 16000,
      channels: 1,
      encoding: 'pcm_16bit',
      interval: 250,
      // Audio stays in memory and is streamed only (§5.4): no analysis, no compressed copy.
      enableProcessing: false,
      output: { primary: { enabled: false }, compressed: { enabled: false } },
      ios: { audioSession: { category: 'PlayAndRecord', mode: 'Measurement' } },
    });
  } catch (e) {
    sub.remove();
    throw e;
  }
  return {
    stop: () => {
      sub.remove();
      void native.stopRecording().catch(() => undefined);
    },
  };
}

/** Streaming a reciter's clip into the recogniser is a web-preview demo only. */
export async function playClipInto(
  _url: string,
  _sink: PcmSink,
  _onDone: () => void,
): Promise<Capture> {
  throw new Error('web-preview-only');
}
