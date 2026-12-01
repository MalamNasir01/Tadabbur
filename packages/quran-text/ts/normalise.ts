/**
 * Arabic normalisation for matching recitation against expected text.
 * Matching only: never display the output (CLAUDE.md §5.2).
 * Mirror of python/tadabbur_quran_text/normalise.py; both must pass test-vectors/normalise.json.
 */
const TASHKEEL = /[ً-ٰٟ]/g;
const QURANIC_MARKS = /[ۖ-ۭ]/g;
const TATWEEL = /ـ/g;
const SPACES = /\s+/g;
const LETTER_MAP: Record<string, string> = {
  آ: 'ا',
  أ: 'ا',
  إ: 'ا',
  ٱ: 'ا',
  ى: 'ي',
  ة: 'ه',
  ؤ: 'و',
  ئ: 'ي',
};
const LETTERS = new RegExp(`[${Object.keys(LETTER_MAP).join('')}]`, 'g');

export interface NormaliseOptions {
  stripTashkeel?: boolean;
}

export function normalise(text: string, { stripTashkeel = true }: NormaliseOptions = {}): string {
  let out = text.normalize('NFC').replace(TATWEEL, '').replace(QURANIC_MARKS, '');
  if (stripTashkeel) {
    out = out.replace(TASHKEEL, '').replace(LETTERS, (ch) => LETTER_MAP[ch] ?? ch);
  }
  return out.replace(SPACES, ' ').trim();
}

export function tokenise(text: string, opts: NormaliseOptions = {}): string[] {
  const norm = normalise(text, opts);
  return norm ? norm.split(' ') : [];
}
