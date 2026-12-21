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

/** Authed upload of a short recording (the assistant). The audio is sent once and never stored. */
async function postAudio<T>(path: string, uri: string): Promise<T> {
  let audio: ArrayBuffer;
  try {
    audio = await (await fetch(uri)).arrayBuffer();
  } catch {
    throw new ApiError(0, 'no recording');
  }
  return withSession(async (token) => {
    let res: Response;
    try {
      res = await fetch(`${env.apiUrl}${path}`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/octet-stream',
          Authorization: `Bearer ${token}`,
        },
        body: audio,
      });
    } catch {
      throw new ApiError(0, 'offline');
    }
    if (!res.ok) throw new ApiError(res.status, `${path}: HTTP ${res.status}`);
    return (await res.json()) as T;
  });
}

/** Authed DELETE (no response body expected). */
async function del(path: string): Promise<void> {
  await withSession(async (token) => {
    let res: Response;
    try {
      res = await fetch(`${env.apiUrl}${path}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      throw new ApiError(0, 'offline');
    }
    if (!res.ok) throw new ApiError(res.status, `${path}: HTTP ${res.status}`);
  });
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

export interface ReviewQueue {
  due_count: number;
  items: {
    verse_key: string;
    due_at: string;
    interval_days: number;
    last_result: number | null;
    mistake_weight: number;
  }[];
}

export interface Circle {
  id: string;
  name: string;
  invite_code: string;
  role: 'teacher' | 'member' | 'parent';
  members: number;
}

export interface CircleFeed {
  circle: Circle;
  daily_ayah: string | null;
  posts: {
    id: string;
    author: string;
    mine: boolean;
    body: string;
    verse_key: string | null;
    created_at: string;
  }[];
  assignments: {
    id: string;
    title: string;
    ayah_start: string;
    ayah_end: string;
    due_at: string | null;
    submitted: boolean;
  }[];
  members: { user_id: string; name: string; role: string; shares_reports: boolean }[];
}

export interface StudentReport {
  student: string;
  sessions: { ayah_start: string; ayah_end: string; accuracy: number | null; started_at: string }[];
  submissions: { title: string; accuracy: number | null; submitted_at: string }[];
  frequent_mistakes: { verse_key: string; word: string; count: number }[];
}

export interface AyahLink {
  verse_key: string;
  surah: number;
  ayah: number;
  surah_name: string;
  text_uthmani: string;
  translation: string | null;
}

export interface AssistantAnswer {
  refused: boolean;
  answer: string;
  sources: { display_ref: string; source_name: string }[];
  ayahs: AyahLink[];
  is_sample: boolean;
}

export interface VoiceMatch extends AyahLink {
  end: string;
  score: number;
}

type Lang = 'en' | 'ha' | 'ar';
const lang = (l: string): Lang => (l === 'ha' || l === 'ar' ? l : 'en');

export const api = {
  meta: () =>
    get<{ mock_mode: boolean; sample_label: string | null; attribution: string }>('/v1/meta'),
  surahs: () => get<Surah[]>('/v1/surahs'),
  surah: (n: number, langs: string) => get<SurahDetail>(`/v1/surahs/${n}?translations=${langs}`),
  /** Ayahs (with words) on one mushaf page; the app places them with its line layout. */
  page: (n: number) => get<Ayah[]>(`/v1/pages/${n}`),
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
  // The Quran assistant: questions about the whole Quran, spoken questions, recite to find.
  assistantAsk: (question: string, l: string) =>
    post<AssistantAnswer>('/v1/assistant/ask', { question, lang: lang(l) }),
  assistantTranscribe: (uri: string, l: string) =>
    postAudio<{ text: string | null; status: string }>(
      `/v1/assistant/transcribe?language=${lang(l)}`,
      uri,
    ),
  findByRecitation: (uri: string, l: string) =>
    postAudio<{ status: string; matches: VoiceMatch[] }>(`/v1/search/voice?lang=${lang(l)}`, uri),
  plans: () => getAuthed<HifzPlan[]>('/v1/hifz/plans'),
  mistakes: (days = 90) =>
    getAuthed<{ verse_key: string; position: number; expected: string; count: number }[]>(
      `/v1/hifz/mistakes?days=${days}`,
    ),
  removePlan: (id: string) => del(`/v1/hifz/plans/${id}`),
  createPlan: (start: string, end: string) =>
    post<HifzPlan>('/v1/hifz/plans', { ayah_start: start, ayah_end: end }),
  startSession: (start: string, end: string, planId?: string) =>
    post<SessionTicket>('/v1/hifz/sessions', {
      ayah_start: start,
      ayah_end: end,
      plan_id: planId ?? null,
    }),
  report: (id: string) => getAuthed<SessionReport>(`/v1/hifz/sessions/${id}`),
  reviewQueue: () => getAuthed<ReviewQueue>('/v1/hifz/review-queue'),
  circles: () => getAuthed<Circle[]>('/v1/circles'),
  createCircle: (name: string) => post<Circle>('/v1/circles', { name }),
  joinCircle: (code: string) => post<Circle>('/v1/circles/join', { invite_code: code }),
  feed: (id: string) => getAuthed<CircleFeed>(`/v1/circles/${id}/feed`),
  createAssignment: (id: string, title: string, start: string, end: string) =>
    post<{ id: string }>(`/v1/circles/${id}/assignments`, {
      title,
      ayah_start: start,
      ayah_end: end,
    }),
  submitAssignment: (id: string, sessionId: string) =>
    post<{ status: string }>(`/v1/assignments/${id}/submit`, { session_id: sessionId }),
  studentReport: (studentId: string, circleId: string) =>
    getAuthed<StudentReport>(`/v1/teacher/students/${studentId}/report?circle_id=${circleId}`),
  transcribe: (path: string, language?: string) =>
    post<{ transcript: string | null; status: string }>('/v1/notes/transcribe', {
      path,
      language: language && ['en', 'ha', 'ar'].includes(language) ? language : null,
    }),
};
