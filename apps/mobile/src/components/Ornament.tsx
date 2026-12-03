import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { typography, useTheme } from '@/theme';

/**
 * Geometric decoration only (eight-point star, as in the Rub el Hizb marker): no human or animal
 * imagery in religious contexts (§12.2). Hidden from screen readers.
 */
export function Ornament({
  size = 120,
  color,
  opacity = 1,
  style,
}: {
  size?: number;
  color?: string;
  opacity?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const fill = color ?? c.brandAccent;
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[{ width: size, height: size, opacity }, style]}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <G stroke={fill} strokeWidth={1.6} fill="none">
          <Rect x={20} y={20} width={60} height={60} />
          <Rect x={20} y={20} width={60} height={60} transform="rotate(45 50 50)" />
          <Circle cx={50} cy={50} r={14} />
          <Circle cx={50} cy={50} r={44} />
          <Path d="M50 6 L50 20 M50 80 L50 94 M6 50 L20 50 M80 50 L94 50" />
        </G>
      </Svg>
    </View>
  );
}

/** Ayah number inside an eight-point star, like the end-of-ayah marks in a mushaf. */
export function AyahMarker({ n, size = 34, color }: { n: number; size?: number; color?: string }) {
  const c = useTheme();
  const stroke = color ?? c.brandAccent;
  return (
    <View accessibilityLabel={`${n}`} style={[styles.marker, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox="0 0 40 40" style={StyleSheet.absoluteFill}>
        <G stroke={stroke} strokeWidth={1.8} fill="none">
          <Rect x={8} y={8} width={24} height={24} rx={2} />
          <Rect x={8} y={8} width={24} height={24} rx={2} transform="rotate(45 20 20)" />
        </G>
      </Svg>
      <Text
        maxFontSizeMultiplier={1.3}
        style={{
          fontFamily: typography.family.latinSemiBold,
          fontSize: size * 0.32,
          color: c.text,
        }}
      >
        {n}
      </Text>
    </View>
  );
}

/** A thin gold rule with a small star in the middle, used between sections. */
export function Divider({ color }: { color?: string }) {
  const c = useTheme();
  const col = color ?? c.brandAccent;
  return (
    <View accessible={false} style={styles.divider}>
      <View style={[styles.line, { backgroundColor: col }]} />
      <Svg width={14} height={14} viewBox="0 0 20 20">
        <G fill={col}>
          <Rect x={5} y={5} width={10} height={10} />
          <Rect x={5} y={5} width={10} height={10} transform="rotate(45 10 10)" />
        </G>
      </Svg>
      <View style={[styles.line, { backgroundColor: col }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  marker: { alignItems: 'center', justifyContent: 'center' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 8, opacity: 0.7 },
  line: { flex: 1, height: StyleSheet.hairlineWidth * 2 },
});
