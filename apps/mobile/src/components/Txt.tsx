import { StyleSheet, Text, type TextProps } from 'react-native';

import { typography, useTheme } from '@/theme';

type Variant = 'display' | 'headline' | 'title' | 'body' | 'bodyStrong' | 'caption' | 'label';

const f = typography.family;
const variants = StyleSheet.create({
  display: { fontFamily: f.latinBold, fontSize: typography.scale.display, lineHeight: 40 },
  headline: { fontFamily: f.latinBold, fontSize: typography.scale.headline, lineHeight: 31 },
  title: { fontFamily: f.latinSemiBold, fontSize: typography.scale.title, lineHeight: 27 },
  body: { fontFamily: f.latin, fontSize: typography.scale.body, lineHeight: 24 },
  bodyStrong: { fontFamily: f.latinSemiBold, fontSize: typography.scale.body, lineHeight: 24 },
  caption: { fontFamily: f.latin, fontSize: typography.scale.caption, lineHeight: 17 },
  label: { fontFamily: f.latinSemiBold, fontSize: 14, lineHeight: 19 },
});

/** All Latin-script UI text. Respects the system font scale (Dynamic Type / font size). */
export function Txt({
  variant = 'body',
  muted,
  color,
  style,
  ...rest
}: TextProps & { variant?: Variant; muted?: boolean; color?: string }) {
  const c = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={2}
      style={[variants[variant], { color: color ?? (muted ? c.textMuted : c.text) }, style]}
      {...rest}
    />
  );
}
