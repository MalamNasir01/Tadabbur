/**
 * Quran Foundation audio, streamed from their CDN, never rehosted (§5.2). Default reciter:
 * Mishari Rashid al-`Afasy (QF recitation 7), credited wherever audio plays.
 */
export const RECITER = { id: 7, name: 'Mishari Rashid al-`Afasy', path: 'Alafasy/mp3' };

export function ayahAudioUrl(verseKey: string): string {
  const [s, a] = verseKey.split(':').map(Number);
  return `https://verses.quran.com/${RECITER.path}/${String(s).padStart(3, '0')}${String(a).padStart(3, '0')}.mp3`;
}

export function wordAudioUrl(relative: string | null | undefined): string | null {
  return relative ? `https://audio.qurancdn.com/${relative}` : null;
}

/** "112:1-112:4" ⇄ ["112:1", "112:4"] */
export const parseRange = (r: string): [string, string] => {
  const [a, b] = r.split('-');
  return [a ?? '1:1', b ?? a ?? '1:1'];
};
