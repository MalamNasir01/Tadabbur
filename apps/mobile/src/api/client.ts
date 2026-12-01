import type { Ayah, Card, SearchHit, Surah, SurahDetail } from '@tadabbur/shared-types';

import { env } from '@/config/env';
import { ensureSession, resetSession } from '@/lib/supabase';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function get<T>(path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${env.apiUrl}${path}`, { headers: { Accept: 'application/json' } });
  } catch {
    throw new ApiError(0, 'offline');
  }
  if (!res.ok) throw new ApiError(res.status, `${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** Authed call; on 401 (expired or deleted guest) start a fresh guest session and retry once. */
async function withSession<T>(call: (token: string) => Promise<T>): Promise<T> {
  try {
    return await call((await ensureSession()).access_token);
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401) throw e;
    await resetSession();
    return call((await ensureSession()).access_token);
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  return withSession((token) => postWith<T>(path, body, token));
}

async function postWith<T>(path: string, body: unknown, token: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${env.apiUrl}${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'offline');
  }
  if (!res.ok) throw new ApiError(res.status, `${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

export interface AskResult {
  refused: boolean;
  answer: string;
  sources: { display_ref: string; source_name: string }[];
  is_sample: boolean;
}

export async function getAuthed<T>(path: string): Promise<T> {
  return withSession((token) => getWith<T>(path, token));
}

async function getWith<T>(path: string, token: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${env.apiUrl}${path}`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new ApiError(0, 'offline');
  }
  if (!res.ok) throw new ApiError(res.status, `${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

export interface HifzPlan {
  id: string;
  ayah_start: string;
  ayah_end: string;
  pace_ayahs_per_day: number;
  status: string;
  sessions: number;
  best_accuracy: number | null;
}

export interface SessionTicket {
  session_id: string;
  token: string;
  expires_at: string;
  ws_url: string | null;
}

export interface SessionReport {
  session_id: string;
  ayah_start: string;
  ayah_end: string;
  accuracy: number | null;
  words_total: number | null;
  words_correct: number | null;
  model_version: string | null;
  mistakes: {
    type: string;
    verse_key: string | null;
    position: number | null;
    expected: string | null;
    heard: string | null;
    audio_url: string | null;
  }[];
  by_type: Record<string, number>;
  weakest_ayah: string | null;
}

export const api = {
  meta: () =>
    get<{ mock_mode: boolean; sample_label: string | null; attribution: string }>('/v1/meta'),
  surahs: () => get<Surah[]>('/v1/surahs'),
  surah: (n: number, langs: string) => get<SurahDetail>(`/v1/surahs/${n}?translations=${langs}`),
  ayah: (key: string, langs: string) =>
    get<Ayah>(`/v1/ayahs/${key}?translations=${langs}&words=true`),
  card: (key: string, lang: string) => get<Card>(`/v1/ayahs/${key}/card?lang=${lang}`),
  daily: (lang: string) => get<Ayah>(`/v1/daily-ayah?lang=${lang}`),
  search: (q: string, langs: string) =>
    get<SearchHit[]>(`/v1/search?q=${encodeURIComponent(q)}&translations=${langs}`),
  commit: (actionId: number, reminderAt: string | null) =>
    post<{ user_action_id: string; text: string; reminder_at: string | null }>(
      `/v1/actions/${actionId}/commit`,
      { reminder_at: reminderAt },
    ),
  ask: (verseKey: string, question: string) =>
    post<AskResult>('/v1/ask', { verse_key: verseKey, question }),
  plans: () => getAuthed<HifzPlan[]>('/v1/hifz/plans'),
  createPlan: (start: string, end: string) =>
    post<HifzPlan>('/v1/hifz/plans', { ayah_start: start, ayah_end: end }),
  startSession: (start: string, end: string, planId?: string) =>
    post<SessionTicket>('/v1/hifz/sessions', {
      ayah_start: start,
      ayah_end: end,
      plan_id: planId ?? null,
    }),
  report: (id: string) => getAuthed<SessionReport>(`/v1/hifz/sessions/${id}`),
};
