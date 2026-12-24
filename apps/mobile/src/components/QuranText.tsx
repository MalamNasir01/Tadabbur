import { StyleSheet, Text, type TextProps, useWindowDimensions } from 'react-native';

import { quranPadding } from '@/lib/quranBox';
import { usePrefs } from '@/store/prefs';
import { typography, useTheme } from '@/theme';

/**
 * Quran text, exactly as stored. Never truncated (no numberOfLines), never auto-corrected,
 * always in the Quran font, always right-to-left (§5.2).
 */
export function QuranText({
  children,
  size,
  style,
  ...rest
}: Omit<TextProps, 'numberOfLines' | 'ellipsizeMode'> & { children: string; size?: number }) {
  const c = useTheme();
  const pref = usePrefs((s) => s.quranFontSize);
  const fontSize = size ?? pref;
  const { fontScale } = useWindowDimensions();
  // Room for the marks above the first line and below the last, which phones would cut off.
  const pad = quranPadding(fontSize * fontScale, typography.quran.lineHeightRatio);
  return (
    <Text
      accessibilityLanguage="ar"
      selectable
      style={[
        styles.base,
        {
          color: c.text,
          fontSize,
          lineHeight: Math.round(fontSize * typography.quran.lineHeightRatio),
          paddingTop: pad.top,
          paddingBottom: pad.bottom,
          marginTop: -pad.top,
          marginBottom: -Math.round(pad.bottom / 2),
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  base: {
    fontFamily: typography.family.quran,
    writingDirection: 'rtl',
    textAlign: 'right',
  },
});
