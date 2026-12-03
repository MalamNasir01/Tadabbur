/**
 * Zaitun palette (DECISIONS #2). Replace with design/tokens.json once Figma Make exports arrive.
 * `decorativeOlive` is for large shapes and icons only: it fails AA for text.
 */
export const palette = {
  white: '#FFFFFF',
  green900: '#1E5631',
  green300: '#7FB08F',
  olive700: '#556B2F',
  olive300: '#A8B865',
  olive500: '#708238',
  oliveTint: '#E8EDDC',
  oliveTintDark: '#26331F',
  ink: '#1A2420',
  inkMuted: '#5F6B66',
  nightBg: '#0F1A14',
  nightSurface: '#16241C',
  nightText: '#E6ECE6',
  nightMuted: '#9AA8A0',
  surfaceLight: '#F7F9F4',
  // Warm paper background (DECISIONS #67): white cards sit on it like pages.
  parchment: '#FAF6EC',
  goldText: '#85601F',
  goldTextDark: '#E0B46A',
  // Logo accent (the gold centre of the ayah marker, DECISIONS #58). Decorative only, never text.
  gold: '#B8893B',
  goldLight: '#D4A85A',
  black: '#000000',
  // Feedback hues. Always paired with an icon or underline, never colour alone.
  red600: '#C62828',
  red300: '#EF9A9A',
  grey600: '#616161',
  grey400: '#BDBDBD',
  purple600: '#6A1B9A',
  purple300: '#CE93D8',
  orange700: '#B45309',
  orange300: '#FDBA74',
  blue700: '#1D4ED8',
  blue300: '#93C5FD',
} as const;
