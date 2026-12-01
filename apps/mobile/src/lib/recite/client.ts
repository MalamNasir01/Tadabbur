import { Platform } from 'react-native';

import Constants from 'expo-constants';

export type WordStatus = 'correct' | 'wrong' | 'skipped' | 'extra';

export interface WordEvent {
  type: 'word';
  index: number | null;
  verse_key?: string;
  position?: number;
  status: WordStatus;
  heard: string | null;
  expected: string | null;
  confidence: number;
  t_ms: number;
}

export interface Summary {
  type: 'summary';
  accuracy: number;
  words_total: number;
  words_correct: number;
  mistakes: {
    index: number | null;
    verse_key: string | null;
    type: string;
    heard: string | null;
    expected: string | null;
  }[];
  latency_ms_p50: number | null;
  latency_ms_p95: number | null;
}

export type ServerEvent =
  | WordEvent
  | Summary
  | { type: 'ready'; words: number; engine: string }
  | { type: 'position'; verse_key: string }
  | { type: 'error'; code: string; message: string }
  | { type: 'pong' };

function speechBase(): string {
  const fromEnv = process.env.EXPO_PUBLIC_SPEECH_URL;
  if (fromEnv) return fromEnv;
  const host =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? window.location.hostname
      : (Constants.expoConfig?.hostUri?.split(':')[0] ?? '127.0.0.1');
  return `ws://${host}:8001`;
}

/** One recitation over the speech WebSocket (§11.1 protocol). */
export class RecitationClient {
  private ws: WebSocket | null = null;
  private queue: ArrayBuffer[] = [];
  private ready = false;

  constructor(
    private sessionId: string,
    private token: string,
    private wsUrl: string | null,
    private onEvent: (e: ServerEvent) => void,
    private onClose: (reason: string | null) => void,
  ) {}

  connect(): void {
    const base = this.wsUrl ?? `${speechBase()}/v1/recite`;
    const ws = new WebSocket(
      `${base}?session_id=${this.sessionId}&token=${encodeURIComponent(this.token)}`,
    );
    ws.binaryType = 'arraybuffer';
    ws.onmessage = (m) => {
      const ev = JSON.parse(String(m.data)) as ServerEvent;
      if (ev.type === 'ready') {
        this.ready = true;
        this.queue.forEach((b) => ws.send(b));
        this.queue = [];
      }
      this.onEvent(ev);
    };
    ws.onclose = (e) => this.onClose(e.code === 1000 ? null : e.reason || `closed (${e.code})`);
    ws.onerror = () => this.onClose('connection error');
    this.ws = ws;
  }

  sendPcm(chunk: Int16Array): void {
    const buf = chunk.buffer.slice(
      chunk.byteOffset,
      chunk.byteOffset + chunk.byteLength,
    ) as ArrayBuffer;
    if (this.ready && this.ws?.readyState === WebSocket.OPEN) this.ws.send(buf);
    else this.queue.push(buf);
  }

  stop(): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ type: 'stop' }));
  }

  close(): void {
    this.ws?.close();
  }
}
