import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { radii, spacing, touchTarget, useTheme } from '@/theme';

import { Txt } from './Txt';

/** iOS segmented control / Material 3 segmented buttons (§12.2). */
export function SegmentedTabs<K extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (k: K) => void;
}) {
  const c = useTheme();
  const ios = Platform.OS === 'ios';
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.row,
        ios
          ? { backgroundColor: c.container, borderRadius: radii.md, padding: 2 }
          : { borderColor: c.border, borderWidth: 1, borderRadius: radii.pill },
      ]}
    >
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            onPress={() => onChange(o.key)}
            style={[
              styles.seg,
              ios
                ? on && { backgroundColor: c.background, borderRadius: radii.md - 2 }
                : on && { backgroundColor: c.container, borderRadius: radii.pill },
            ]}
          >
            <Txt variant="label" numberOfLines={1} color={on ? c.text : c.textMuted}>
              {!ios && on && options.length <= 3 ? '✓ ' : ''}
              {o.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  seg: {
    flex: 1,
    minHeight: Platform.OS === 'ios' ? touchTarget.ios - 10 : touchTarget.android - 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
});
