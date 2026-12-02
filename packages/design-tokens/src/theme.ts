import { palette as p } from './palette';

export type ThemeName = 'light' | 'dark' | 'highContrast';

export interface ThemeColors {
  background: string;
  surface: string;
  primary: string;
  onPrimary: string;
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
    background: p.parchment,
    surface: p.white,
    primary: p.green900,
    onPrimary: p.white,
    secondary: p.olive700,
    onSecondary: p.white,
    decorative: p.olive500,
    brandAccent: p.gold,
    accentText: p.goldText,
    container: p.oliveTint,
    onContainer: p.ink,
    text: p.ink,
    textMuted: p.inkMuted,
    border: '#E6DFCC',
    feedback: {
      wrong: p.red600,
      skipped: p.grey600,
      extra: p.purple600,
      tashkeel: p.orange700,
      tajweed: p.blue700,
    },
  },
  dark: {
    background: p.nightBg,
    surface: p.nightSurface,
    primary: p.green300,
    onPrimary: p.nightBg,
    secondary: p.olive300,
    onSecondary: p.nightBg,
    decorative: p.olive300,
    brandAccent: p.goldLight,
    accentText: p.goldTextDark,
    container: p.oliveTintDark,
    onContainer: p.nightText,
    text: p.nightText,
    textMuted: p.nightMuted,
    border: '#2C3B32',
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
    secondary: '#3A4A1F',
    onSecondary: p.white,
    decorative: '#3A4A1F',
    brandAccent: p.gold,
    accentText: '#5C3D0A',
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
  quran: { defaultSize: 28, minSize: 26, maxSize: 48, lineHeightRatio: 1.9 },
  scale: { caption: 12, body: 16, bodyLarge: 18, title: 20, headline: 24, display: 32 },
} as const;
