import type { Surah } from '@tadabbur/shared-types';

/** First ayah of each juz (Hafs, Madani mushaf). */
export const JUZ_START: [surah: number, ayah: number][] = [
  [1, 1],
  [2, 142],
  [2, 253],
  [3, 93],
  [4, 24],
  [4, 148],
  [5, 82],
  [6, 111],
  [7, 88],
  [8, 41],
  [9, 93],
  [11, 6],
  [12, 53],
  [15, 1],
  [17, 1],
  [18, 75],
  [21, 1],
  [23, 1],
  [25, 21],
  [27, 56],
  [29, 46],
  [33, 31],
  [36, 28],
  [39, 32],
  [41, 47],
  [46, 1],
  [51, 31],
  [58, 1],
  [67, 1],
  [78, 1],
];

export const MAX_RECITE = 60; // ayahs in one session (the server allows no more)

export interface Part {
  surah: number;
  from: number;
  to: number;
}

/** The surahs (or parts of surahs) inside a juz. `ayahs(s)` gives a surah's length. */
export function partsOfJuz(juz: number, ayahs: (surah: number) => number): Part[] {
  const start = JUZ_START[juz - 1];
  if (!start) return [];
  const next = JUZ_START[juz]; // undefined for juz 30
  const lastSurah = next ? (next[1] === 1 ? next[0] - 1 : next[0]) : 114;
  const out: Part[] = [];
  for (let s = start[0]; s <= lastSurah; s++) {
    const to = next && s === next[0] ? next[1] - 1 : ayahs(s);
    if (to > 0) out.push({ surah: s, from: s === start[0] ? start[1] : 1, to });
  }
  return out;
}

/** "Al-Kahf", "alkahf" and "al kahf" all compare equal; accents and apostrophes are ignored. */
const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9\u0621-\u064a]/g, '');

export interface Hit {
  surah: Surah;
  /** Set when the search named an ayah, e.g. "2:255" or "baqarah 255". */
  ayah?: number;
}

/** Find surahs by number, English or Arabic name, meaning, or an ayah like "2:255". */
export function searchSurahs(all: Surah[], query: string): Hit[] {
  const q = query.trim();
  if (!q) return all.map((surah) => ({ surah }));
  const ref = /^(.+?)[\s:]+(\d{1,3})$/.exec(q);
  if (ref) {
    const ayah = Number(ref[2]);
    const hits = searchSurahs(all, ref[1]!).filter(
      (h) => h.ayah === undefined && ayah >= 1 && ayah <= h.surah.available_ayahs,
    );
    if (hits.length) return hits.map((h) => ({ surah: h.surah, ayah }));
  }
  if (/^\d+$/.test(q)) return all.filter((s) => s.number === Number(q)).map((surah) => ({ surah }));
  const p = plain(q);
  if (!p) return [];
  const named = all.filter(
    (s) => plain(s.name_simple).includes(p) || plain(s.name_arabic).includes(p),
  );
  const meaning = all.filter(
    (s) => !named.includes(s) && plain(s.name_translated ?? '').includes(p),
  );
  return [...named, ...meaning].map((surah) => ({ surah }));
}

/** Move one end of the range, keeping it in order, inside the surah and not too long. */
export function moveRange(
  r: { from: number; to: number },
  end: 'from' | 'to',
  by: number,
  count: number,
): { from: number; to: number } {
  const v = Math.min(count, Math.max(1, r[end] + by));
  if (end === 'from') return { from: v, to: Math.min(Math.max(r.to, v), v + MAX_RECITE - 1) };
  return { from: Math.max(Math.min(r.from, v), v - MAX_RECITE + 1), to: v };
}
