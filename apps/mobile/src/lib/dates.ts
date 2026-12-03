/** Hijri date (Umm al-Qura) for the Today header, e.g. "11 Jumada II 1448 AH". Null when the
 *  phone's Intl data has no Islamic calendar, so the header simply leaves it out. The date can
 *  differ by a day from local moon sighting; it is a friendly label, not a ruling. */
export function hijriDate(d: Date, language: string): string | null {
  const locale = language === 'ar' ? 'ar' : 'en';
  try {
    const f = new Intl.DateTimeFormat(`${locale}-u-ca-islamic-umalqura`, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    if (f.resolvedOptions().calendar !== 'islamic-umalqura') return null;
    return f.format(d);
  } catch {
    return null;
  }
}

export type PartOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

export function partOfDay(d: Date): PartOfDay {
  const h = d.getHours();
  if (h >= 4 && h < 12) return 'morning';
  if (h >= 12 && h < 16) return 'afternoon';
  if (h >= 16 && h < 20) return 'evening';
  return 'night';
}
