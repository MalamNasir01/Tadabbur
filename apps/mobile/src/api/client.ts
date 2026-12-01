import type { Ayah, Card, SearchHit, Surah, SurahDetail } from '@tadabbur/shared-types';

import { env } from '@/config/env';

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
};
