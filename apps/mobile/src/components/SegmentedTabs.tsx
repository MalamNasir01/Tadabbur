import { useEffect, useState } from 'react';
import { Animated, I18nManager, Platform, Pressable, StyleSheet, View } from 'react-native';

import { springTo, tick, useReduceMotion } from '@/lib/motion';
import { radii, spacing, touchTarget, useTheme } from '@/theme';

import { Txt } from './Txt';

/** iOS segmented control / Material 3 segmented buttons (§12.2). The thumb slides to the choice. */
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
  const still = useReduceMotion();
  const index = Math.max(
    0,
    options.findIndex((o) => o.key === value),
  );
  const [pos] = useState(() => new Animated.Value(index));
  const [width, setWidth] = useState(0);
  const inset = ios ? 2 : 0;
  const seg = width ? (width - inset * 2 - (ios ? 0 : 2)) / options.length : 0;
  useEffect(() => {
    if (still) pos.setValue(index);
    else springTo(pos, index).start();
  }, [index, pos, still]);
  return (
    <View
      accessibilityRole="tablist"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[
        styles.row,
        ios
          ? { backgroundColor: c.container, borderRadius: radii.md, padding: 2 }
          : { borderColor: c.border, borderWidth: 1, borderRadius: radii.pill },
      ]}
    >
      {seg ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              top: inset,
              bottom: inset,
              start: inset,
              width: seg,
              backgroundColor: ios ? c.surface : c.container,
              borderRadius: ios ? radii.md - 2 : radii.pill,
              transform: [{ translateX: Animated.multiply(pos, I18nManager.isRTL ? -seg : seg) }],
            },
          ]}
        />
      ) : null}
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            onPress={() => {
              if (!on) tick();
              onChange(o.key);
            }}
            style={styles.seg}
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
  thumb: { position: 'absolute' },
  seg: {
    flex: 1,
    minHeight: Platform.OS === 'ios' ? touchTarget.ios - 10 : touchTarget.android - 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
});
