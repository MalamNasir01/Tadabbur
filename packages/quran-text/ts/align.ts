/**
 * Expected-text alignment: mirror of python/tadabbur_quran_text/align.py. Integer costs and the
 * same tie-break order, so both implementations give identical results on
 * test-vectors/alignment.json. Used for on-device follow-along (phase 1.5).
 */
import { tokenise } from './normalise';

export type Status = 'correct' | 'wrong' | 'skipped' | 'extra' | 'pending';

export interface Op {
  status: Status;
  expected: number | null;
  heard: number | null;
  similarity: number;
}

export const MATCH = 0.6;
export const GAP = 1000;
export const WRONG = 1000;
export const NEAR = 500;

function lev(a: string, b: string): number {
  const A = [...a];
  const B = [...b];
  let prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i];
    for (let j = 1; j <= B.length; j++) {
      cur.push(
        Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (A[i - 1] === B[j - 1] ? 0 : 1)),
      );
    }
    prev = cur;
  }
  return prev[B.length]!;
}

function sim(a: string, b: string): number {
  if (a === b) return 1;
  const n = Math.max([...a].length, [...b].length);
  return n ? 1 - lev(a, b) / n : 1;
}

export function similarity(expected: string, heard: string): number {
  return Math.max(
    sim(expected, heard),
    sim(expected.replaceAll('ا', ''), heard.replaceAll('ا', '')),
  );
}

/** Python's round() is banker's rounding; match it exactly. */
function pyRound(x: number): number {
  const f = Math.floor(x);
  const diff = x - f;
  if (diff > 0.5) return f + 1;
  if (diff < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}

const subCost = (s: number) => (s >= MATCH ? pyRound((1 - s) * NEAR) : WRONG);

export function alignTokens(
  expected: string[],
  heard: string[],
  { final }: { final: boolean },
): Op[] {
  const m = expected.length;
  const n = heard.length;
  const sims = expected.map((e) => heard.map((h) => similarity(e, h)));
  const d: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 1; i <= m; i++) d[i]![0] = i * GAP;
  for (let j = 1; j <= n; j++) d[0]![j] = j * GAP;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      d[i]![j] = Math.min(
        d[i - 1]![j - 1]! + subCost(sims[i - 1]![j - 1]!),
        d[i - 1]![j]! + GAP,
        d[i]![j - 1]! + GAP,
      );
    }
  }

  let end = m;
  if (!final) {
    end = 0;
    // Ties go to the latest end (see align.py).
    for (let i = 1; i <= m; i++) if (d[i]![n]! <= d[end]![n]!) end = i;
  }

  const ops: Op[] = [];
  for (let k = m - 1; k >= end; k--)
    ops.push({ status: 'pending', expected: k, heard: null, similarity: 0 });
  let i = end;
  let j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i]![j] === d[i - 1]![j - 1]! + subCost(sims[i - 1]![j - 1]!)) {
      const s = sims[i - 1]![j - 1]!;
      ops.push({
        status: s >= MATCH ? 'correct' : 'wrong',
        expected: i - 1,
        heard: j - 1,
        similarity: s,
      });
      i--;
      j--;
    } else if (i > 0 && d[i]![j] === d[i - 1]![j]! + GAP) {
      ops.push({ status: 'skipped', expected: i - 1, heard: null, similarity: 0 });
      i--;
    } else {
      ops.push({ status: 'extra', expected: null, heard: j - 1, similarity: 0 });
      j--;
    }
  }
  return ops.reverse();
}

export function align(expectedText: string, heardText: string, { final = true } = {}): Op[] {
  return alignTokens(tokenise(expectedText), tokenise(heardText), { final });
}

export function accuracy(ops: Op[]): number {
  const counted = ops.filter((o) => o.expected !== null && o.status !== 'pending');
  if (!counted.length) return 0;
  const c = counted.filter((o) => o.status === 'correct').length;
  const n = counted.length;
  return Math.floor((2000 * c + n) / (2 * n)) / 10; // integer rounding, identical to Python
}
