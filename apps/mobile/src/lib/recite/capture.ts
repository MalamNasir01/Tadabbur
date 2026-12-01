/**
 * Native microphone capture needs live 16 kHz PCM, which Expo Go cannot provide. It ships with
 * the Tadabbur development build (OPEN_ITEMS #41) via a native audio-stream module.
 */
export type PcmSink = (chunk: Int16Array) => void;
export interface Capture {
  stop: () => void;
}

export const canCaptureLive = false;

export async function startMic(_sink: PcmSink): Promise<Capture> {
  throw new Error('needs-dev-build');
}

export async function playClipInto(
  _url: string,
  _sink: PcmSink,
  _onDone: () => void,
): Promise<Capture> {
  throw new Error('needs-dev-build');
}
