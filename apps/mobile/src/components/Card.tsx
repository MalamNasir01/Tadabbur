import { Pressable, StyleSheet, View, type ViewProps } from 'react-native';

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
  base: { borderRadius: radii.lg, borderWidth: 1, padding: spacing.lg, gap: spacing.sm },
});
