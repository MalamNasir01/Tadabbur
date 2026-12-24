import { palette as p } from './palette';

export type ThemeName = 'light' | 'dark' | 'highContrast';

export interface ThemeColors {
  background: string;
  surface: string;
  primary: string;
  onPrimary: string;
  /** Deep Green panels (today's ayah, prompts, players): the same green in light and dark. */
  hero: string;
  onHero: string;
  secondary: string;
  onSecondary: string;
  decorative: string;
  /** Logo accent: large shapes and icons only. */
  brandAccent: string;
  /** Gold that passes AA for small text (section labels, highlights). */
  accentText: string;
  container: string;
  onContainer: string;
  text: string;
  textMuted: string;
  border: string;
  feedback: {
    wrong: string;
    skipped: string;
    extra: string;
    tashkeel: string;
    tajweed: string;
  };
}

export const colors: Record<ThemeName, ThemeColors> = {
  light: {
    background: p.oliveTint,
    surface: p.white,
    primary: p.green900,
    onPrimary: p.white,
    hero: p.green900,
    onHero: p.white,
    secondary: p.olive700,
    onSecondary: p.white,
    decorative: p.olive500,
    brandAccent: p.gold,
    accentText: p.olive700,
    container: p.oliveTintDeep,
    onContainer: p.ink,
    text: p.ink,
    textMuted: p.inkMuted,
    border: p.oliveBorder,
    feedback: {
      wrong: p.red600,
      skipped: p.grey600,
      extra: p.purple600,
      tashkeel: p.orange700,
      tajweed: p.blue700,
    },
  },
  dark: {
    background: p.ink,
    surface: p.inkSurface,
    primary: p.olive300,
    onPrimary: p.ink,
    hero: p.green900,
    onHero: p.white,
    secondary: p.oliveTint,
    onSecondary: p.ink,
    decorative: p.olive500,
    brandAccent: p.gold,
    accentText: p.gold,
    container: p.inkContainer,
    onContainer: p.oliveTint,
    text: p.oliveTint,
    textMuted: p.mutedOnInk,
    border: p.inkBorder,
    feedback: {
      wrong: p.red300,
      skipped: p.grey400,
      extra: p.purple300,
      tashkeel: p.orange300,
      tajweed: p.blue300,
    },
  },
  highContrast: {
    background: p.white,
    surface: p.white,
    primary: '#0B3B1E',
    onPrimary: p.white,
    hero: '#0B3B1E',
    onHero: p.white,
    secondary: '#3A4A1F',
    onSecondary: p.white,
    decorative: '#3A4A1F',
    brandAccent: p.gold,
    accentText: '#3A4A1F',
    container: p.oliveTint,
    onContainer: p.black,
    text: p.black,
    textMuted: '#2B3330',
    border: p.black,
    feedback: {
      wrong: '#8E0000',
      skipped: '#303030',
      extra: '#4A0072',
      tashkeel: '#7C2D00',
      tajweed: '#0B2E8A',
    },
  },
};

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radii = { sm: 6, md: 10, lg: 16, xl: 24, pill: 999 } as const;

/** Minimum touch targets (CLAUDE.md §12.3). */
export const touchTarget = { ios: 44, android: 48 } as const;

export const typography = {
  // Names as registered with expo-font (apps/mobile/src/theme/fonts.ts).
  // Quran: Amiri Quran (OFL) until the KFGQPC/QPC font licence is confirmed (DECISIONS #18).
  family: {
    quran: 'AmiriQuran',
    arabicUi: 'NotoNaskhArabic',
    latin: 'Inter',
    latinSemiBold: 'Inter-SemiBold',
    latinBold: 'Inter-Bold',
  },
  quran: {
    defaultSize: 28,
    minSize: 26,
    maxSize: 48,
    lineHeightRatio: 1.9,
    // Amiri Quran's real reach, measured over every word of the mushaf (DECISIONS #87), in ems from
    // the baseline. Phones cut off whatever is drawn outside a text box, so every box that holds
    // Quran text must be at least this tall (§5.2).
    inkAbove: 1.82,
    inkBelow: 0.96,
    // The font's own line box (hhea): where the baseline sits when a line height is set.
    fontAscent: 1.815,
    fontDescent: 0.634,
  },
  scale: { caption: 12, body: 16, bodyLarge: 18, title: 20, headline: 24, display: 32 },
} as const;
