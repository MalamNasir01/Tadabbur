/**
 * Brand palette supplied by the product owner (DECISIONS #86): Deep Green, Olive Green, Light
 * Olive, Metallic Gold, Soft Olive, Dark Ink, White. Everything under "derived" is a tint or
 * shade of those, needed for dark mode, borders and readable small text.
 */
export const palette = {
  white: '#FFFFFF',
  green900: '#1E5631', // Deep Green: main
  olive700: '#556B2F', // Olive Green: secondary
  olive500: '#708238', // Light Olive: accent. Large shapes and icons only (fails AA for text)
  gold: '#D4AF37', // Metallic Gold: accent. Shapes, or behind ink text; never text on light
  oliveTint: '#E8EDDC', // Soft Olive: backgrounds
  ink: '#1A2420', // Dark Ink: text
  // Derived
  olive300: '#B4C47A',
  oliveTintDeep: '#D9E1C6',
  oliveBorder: '#CBD5B4',
  inkMuted: '#505C56',
  inkSurface: '#24312B',
  inkContainer: '#34432F',
  inkBorder: '#3B4A42',
  mutedOnInk: '#AAB6A8',
  black: '#000000',
  // Feedback hues. Always paired with an icon or underline, never colour alone.
  red600: '#B71C1C',
  red300: '#EF9A9A',
  grey600: '#616161',
  grey400: '#BDBDBD',
  purple600: '#6A1B9A',
  purple300: '#CE93D8',
  orange700: '#A34A08',
  orange300: '#FDBA74',
  blue700: '#1D4ED8',
  blue300: '#93C5FD',
} as const;
