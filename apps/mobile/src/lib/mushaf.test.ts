import { describe, expect, it } from 'vitest';

import {
  arabicNumber,
  ayahsOnPage,
  page,
  PAGE_COUNT,
  pageOfAyah,
  pageOfJuz,
  pageOfSurah,
  reciteRangeForPage,
} from './mushaf';

describe('mushaf layout', () => {
  it('has the 604 Madani pages, 15 lines each (8 on the first two)', () => {
    expect(PAGE_COUNT).toBe(604);
    expect(page(1)!.l).toHaveLength(8);
    expect(page(3)!.l).toHaveLength(15);
    expect(page(604)!.l).toHaveLength(15);
  });
  it('finds well-known pages', () => {
    expect(pageOfSurah(1)).toBe(1);
    expect(pageOfSurah(2)).toBe(2);
    expect(pageOfSurah(18)).toBe(293);
    expect(pageOfSurah(114)).toBe(604);
    expect(pageOfJuz(30)).toBe(582);
    expect(pageOfAyah('2:255')).toBe(42);
  });
  it('marks surah banners and the bismillah, with none for at-Tawbah', () => {
    expect(page(604)!.l.slice(0, 2)).toEqual(['H112', 'B']);
    expect(page(187)!.l[0]).toBe('H9');
    expect(page(187)!.l[1]).not.toBe('B');
  });
  it('lists the ayahs on a page and a recite range within one surah', () => {
    expect(ayahsOnPage(604).map((g) => g.surah)).toEqual([112, 113, 114]);
    expect(reciteRangeForPage(1)).toBe('1:1-1:7');
    expect(reciteRangeForPage(604)).toBe('114:1-114:6');
  });
  it('prints Arabic-Indic numbers', () => {
    expect(arabicNumber(255)).toBe('٢٥٥');
  });
});
