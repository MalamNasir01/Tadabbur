import { palette } from '@tadabbur/design-tokens';
import { Platform, Pressable, StyleSheet, View, type ViewProps } from 'react-native';

import { radii, spacing, useTheme } from '@/theme';

export function Card({
  children,
  onPress,
  accessibilityLabel,
  style,
  ...rest
}: ViewProps & { onPress?: () => void; accessibilityLabel?: string }) {
  const c = useTheme();
  const s = [styles.base, { backgroundColor: c.surface, borderColor: c.border }, style];
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        android_ripple={{ color: c.border }}
        style={({ pressed }) => [s, pressed && { opacity: 0.85 }]}
      >
        {children}
      </Pressable>
    );
  }
  return (
    <View style={s} {...rest}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radii.xl,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.sm,
    // A soft lift so white cards read as pages on the warm background.
    ...Platform.select({
      ios: {
        shadowColor: palette.ink,
        shadowOpacity: 0.07,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      },
      android: { elevation: 1 },
      default: { boxShadow: '0 4px 12px rgba(26,36,32,0.08)' },
    }),
  },
});
