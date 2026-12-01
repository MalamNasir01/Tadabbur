import { describe, expect, it } from 'vitest';

import vectors from '../test-vectors/alignment.json';
import { accuracy, align, similarity } from './align';

describe('alignment matches the Python implementation exactly', () => {
  for (const c of vectors.cases) {
    it(c.name, () => {
      const ops = align(c.expected, c.heard, { final: c.final });
      expect(ops.map((o) => o.status)).toEqual(c.statuses);
      expect(ops.map((o) => [o.expected, o.heard])).toEqual(c.pairs);
      expect(accuracy(ops)).toBe(c.accuracy);
    });
  }
  it('ignores alef differences', () => {
    expect(similarity('العلمين', 'العالمين')).toBe(1);
  });
});
