import { typography } from '@tadabbur/design-tokens';

const q = typography.quran;

/** Space above and below the baseline (in ems) when a line height of `ratio` ems is set. */
export function around(ratio: number): { above: number; below: number } {
  const lead = (ratio - q.fontAscent - q.fontDescent) / 2;
  return { above: q.fontAscent + lead, below: q.fontDescent + lead };
}

/** The smallest line height (in ems) whose box holds every mark of the Quran font. */
export const SAFE_RATIO =
  q.fontAscent +
  q.fontDescent +
  2 * Math.max(0, q.inkAbove - q.fontAscent, q.inkBelow - q.fontDescent);

/** A one-line text box that holds every mark, and where the middle of the letters falls in it. */
export function quranBox(fontSize: number): { height: number; inkCentre: number } {
  const height = Math.ceil(fontSize * SAFE_RATIO);
  const { above } = around(SAFE_RATIO);
  // Typical words reach 1.11 em above and 0.5 em below the baseline.
  return { height, inkCentre: (above - (1.11 - 0.5) / 2) * fontSize };
}

/** Extra room a normal paragraph needs above its first line and below its last (in px). */
export function quranPadding(fontSize: number, ratio: number): { top: number; bottom: number } {
  const a = around(ratio);
  return {
    top: Math.ceil(Math.max(0, q.inkAbove - a.above) * fontSize),
    bottom: Math.ceil(Math.max(0, q.inkBelow - a.below) * fontSize),
  };
}
