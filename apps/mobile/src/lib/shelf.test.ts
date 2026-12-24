import type { Surah } from '@tadabbur/shared-types';
import { describe, expect, it } from 'vitest';

import { JUZ_START, moveRange, partsOfJuz, searchSurahs } from './shelf';

const surah = (
  number: number,
  name_simple: string,
  name_arabic: string,
  meaning: string,
  n: number,
) => ({ number, name_simple, name_arabic, name_translated: meaning, available_ayahs: n }) as Surah;
const ALL = [
  surah(2, 'Al-Baqarah', 'البقرة', 'The Cow', 286),
  surah(18, 'Al-Kahf', 'الكهف', 'The Cave', 110),
  surah(36, 'Ya-Sin', 'يس', 'Ya Sin', 83),
];
const names = (q: string) => searchSurahs(ALL, q).map((h) => h.surah.number);

describe('searching the shelf', () => {
  it('finds a surah however it is typed', () => {
    for (const q of ['kahf', 'al kahf', 'AlKahf', '18', 'الكهف', 'cave'])
      expect(names(q)).toEqual([18]);
    expect(names('yasin')).toEqual([36]);
    expect(names('')).toEqual([2, 18, 36]);
    expect(names('zzz')).toEqual([]);
  });
  it('finds an ayah', () => {
    expect(searchSurahs(ALL, '2:255')).toMatchObject([{ surah: { number: 2 }, ayah: 255 }]);
    expect(searchSurahs(ALL, 'baqarah 255')).toMatchObject([{ surah: { number: 2 }, ayah: 255 }]);
    expect(searchSurahs(ALL, '2:999')).toEqual([]);
  });
});

describe('juz contents', () => {
  const len = (s: number) => ({ 1: 7, 2: 286, 17: 111, 18: 110 })[s] ?? 5;
  it('splits surahs at the juz boundary', () => {
    expect(JUZ_START).toHaveLength(30);
    expect(partsOfJuz(1, len)).toEqual([
      { surah: 1, from: 1, to: 7 },
      { surah: 2, from: 1, to: 141 },
    ]);
    expect(partsOfJuz(2, len)).toEqual([{ surah: 2, from: 142, to: 252 }]);
    expect(partsOfJuz(15, len)).toEqual([
      { surah: 17, from: 1, to: 111 },
      { surah: 18, from: 1, to: 74 },
    ]);
    expect(partsOfJuz(30, len)).toHaveLength(37);
  });
});

describe('choosing ayahs', () => {
  it('stays in order, inside the surah, and within one session', () => {
    expect(moveRange({ from: 1, to: 10 }, 'to', 1, 110)).toEqual({ from: 1, to: 11 });
    expect(moveRange({ from: 10, to: 10 }, 'from', 1, 110)).toEqual({ from: 11, to: 11 });
    expect(moveRange({ from: 1, to: 7 }, 'to', 5, 7)).toEqual({ from: 1, to: 7 });
    expect(moveRange({ from: 1, to: 60 }, 'to', 1, 110)).toEqual({ from: 2, to: 61 });
    expect(moveRange({ from: 5, to: 9 }, 'to', -6, 110)).toEqual({ from: 3, to: 3 });
  });
});
