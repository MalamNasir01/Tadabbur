import { useQuery } from '@tanstack/react-query';

import { cardFromPack, loadPack, surahFromPack } from '@/lib/packs';
import { usePrefs } from '@/store/prefs';

import { api, ApiError } from './client';

export function useLangs(): string {
  const showHausa = usePrefs((s) => s.showHausa);
  const locale = usePrefs((s) => s.locale);
  return showHausa || locale === 'ha' ? 'en,ha' : 'en';
}

const retry = (count: number, err: unknown) =>
  !(err instanceof ApiError && err.status === 404) && count < 2;

export const useSurahs = () => useQuery({ queryKey: ['surahs'], queryFn: api.surahs, retry });

/** Offline-first: a downloaded pack wins; otherwise the network. */
export function useSurah(n: number) {
  const langs = useLangs();
  return useQuery({
    queryKey: ['surah', n, langs],
    retry,
    queryFn: async () => {
      const pack = await loadPack(`surah-${n}`);
      const local = pack ? surahFromPack(pack, n) : null;
      if (local) {
        // Packs hold every translation; show only the ones the user picked.
        const wanted = langs.split(',');
        const ayahs = local.ayahs.map((a) => ({
          ...a,
          translations: a.translations.filter((tr) => wanted.includes(tr.language)),
        }));
        return { ...local, ayahs, offline: true as const };
      }
      return { ...(await api.surah(n, langs)), offline: false as const };
    },
  });
}

export function useAyah(key: string) {
  const langs = useLangs();
  return useQuery({ queryKey: ['ayah', key, langs], queryFn: () => api.ayah(key, langs), retry });
}

export function useCard(key: string, lang = 'en') {
  return useQuery({
    queryKey: ['card', key, lang],
    retry,
    queryFn: async () => {
      const surah = Number(key.split(':')[0]);
      const pack = await loadPack(`surah-${surah}`);
      const local = pack ? cardFromPack(pack, key) : null;
      if (local) return local;
      return api.card(key, lang);
    },
  });
}

export function useDailyAyah() {
  const langs = useLangs();
  return useQuery({ queryKey: ['daily', langs], queryFn: () => api.daily(langs), retry });
}

export function useSearch(q: string) {
  const langs = useLangs();
  return useQuery({
    queryKey: ['search', q, langs],
    queryFn: () => api.search(q, langs),
    enabled: q.trim().length >= 2,
    retry,
  });
}
