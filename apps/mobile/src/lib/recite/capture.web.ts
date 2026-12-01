/**
 * Web preview capture: microphone (getUserMedia) or a reciter's clip, converted to 16 kHz mono
 * PCM16 in 250 ms chunks: the exact format the speech service expects (§11.1).
 */
export type PcmSink = (chunk: Int16Array) => void;
export interface Capture {
  stop: () => void;
}

export const canCaptureLive = true;
const RATE = 16000;
const CHUNK = 4000; // 250 ms

function toInt16(f: Float32Array): Int16Array {
  const out = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) out[i] = Math.max(-1, Math.min(1, f[i]!)) * 32767;
  return out;
}

export async function startMic(sink: PcmSink): Promise<Capture> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
  });
  const ctx = new AudioContext({ sampleRate: RATE });
  const src = ctx.createMediaStreamSource(stream);
  // ScriptProcessor is deprecated but universally available; fine for a dev preview.
  const proc = ctx.createScriptProcessor(4096, 1, 1);
  let pending: number[] = [];
  proc.onaudioprocess = (e) => {
    pending = pending.concat(Array.from(e.inputBuffer.getChannelData(0)));
    while (pending.length >= CHUNK) {
      sink(toInt16(Float32Array.from(pending.slice(0, CHUNK))));
      pending = pending.slice(CHUNK);
    }
  };
  src.connect(proc);
  proc.connect(ctx.destination);
  return {
    stop: () => {
      proc.disconnect();
      src.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
    },
  };
}

/** Dev/demo: stream a recitation clip into the recogniser in real time (no microphone needed). */
export async function playClipInto(
  url: string,
  sink: PcmSink,
  onDone: () => void,
): Promise<Capture> {
  const data = await (await fetch(url)).arrayBuffer();
  const decoded = await new AudioContext().decodeAudioData(data);
  const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * RATE), RATE);
  const node = offline.createBufferSource();
  node.buffer = decoded;
  node.connect(offline.destination);
  node.start();
  const pcm = (await offline.startRendering()).getChannelData(0);
  let i = 0;
  const timer = setInterval(() => {
    if (i >= pcm.length) {
      clearInterval(timer);
      onDone();
      return;
    }
    sink(toInt16(pcm.subarray(i, i + CHUNK)));
    i += CHUNK;
  }, 250);
  return { stop: () => clearInterval(timer) };
}
