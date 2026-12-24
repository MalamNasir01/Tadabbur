import { describe, expect, it } from 'vitest';
import { colors, contrastRatio, palette, type ThemeName } from './index';

const AA_TEXT = 4.5;
const AA_LARGE_OR_UI = 3;
const themes: ThemeName[] = ['light', 'dark', 'highContrast'];

describe('WCAG AA contrast', () => {
  for (const name of themes) {
    const c = colors[name];
    it(`${name}: body text on background and surface`, () => {
      expect(contrastRatio(c.text, c.background)).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(c.text, c.surface)).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(c.textMuted, c.background)).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(c.textMuted, c.surface)).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(c.accentText, c.background)).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(c.accentText, c.surface)).toBeGreaterThanOrEqual(AA_TEXT);
    });
    it(`${name}: text on primary, secondary and container`, () => {
      expect(contrastRatio(c.onPrimary, c.primary)).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(c.onHero, c.hero)).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(c.primary, c.background)).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(c.primary, c.surface)).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(c.primary, c.container)).toBeGreaterThanOrEqual(AA_LARGE_OR_UI);
      expect(contrastRatio(palette.ink, c.brandAccent)).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(c.onSecondary, c.secondary)).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(c.onContainer, c.container)).toBeGreaterThanOrEqual(AA_TEXT);
    });
    it(`${name}: feedback colours are visible on background`, () => {
      for (const v of Object.values(c.feedback)) {
        expect(contrastRatio(v, c.background)).toBeGreaterThanOrEqual(AA_LARGE_OR_UI);
      }
    });
  }

  it('decorative olive fails text contrast, so it must never be used for text', () => {
    expect(contrastRatio(palette.white, palette.olive500)).toBeLessThan(AA_TEXT);
  });

  it('matches the ratios quoted at Step 0', () => {
    expect(contrastRatio(palette.white, palette.green900)).toBeCloseTo(8.6, 0);
    expect(contrastRatio(palette.white, palette.olive700)).toBeCloseTo(6.0, 0);
  });
});
