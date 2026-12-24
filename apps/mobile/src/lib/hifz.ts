const SECTION = 10; // long surahs are memorised in sections of about this many ayahs
const WHOLE_UP_TO = 15; // shorter surahs start as one plan

/** Sections of a surah, e.g. 1–10, 11–20 … (a short last part joins the one before it). */
export function sections(count: number): [number, number][] {
  if (count <= WHOLE_UP_TO) return [[1, count]];
  const out: [number, number][] = [];
  for (let a = 1; a <= count; a += SECTION) out.push([a, Math.min(count, a + SECTION - 1)]);
  const last = out[out.length - 1]!;
  if (out.length > 1 && last[1] - last[0] + 1 < 4) {
    out.pop();
    out[out.length - 1]![1] = last[1];
  }
  return out;
}
