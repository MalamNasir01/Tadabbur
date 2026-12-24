import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import Svg, { G, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme';

import { Txt } from './Txt';

/**
 * Loading indicator built from the ayah marker: the star turns slowly
 * while its gold centre pulses. Holds still when the user has "reduce motion" on (§12.3).
 */
export function AyahLoader({
  size = 56,
  label,
  color,
}: {
  size?: number;
  label?: string;
  color?: string;
}) {
  const c = useTheme();
  const { t } = useTranslation();
  const [spin] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(0));
  const [still, setStill] = useState(false);

  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setStill(v));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (still) return;
    const loop = Animated.parallel([
      Animated.loop(
        Animated.timing(spin, {
          toValue: 1,
          duration: 6000,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ),
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 0, duration: 900, useNativeDriver: true }),
        ]),
      ),
    ]);
    loop.start();
    return () => loop.stop();
  }, [still, spin, pulse]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] });
  const dotScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });
  const dot = size * 0.18;
  const text = label ?? t('common.loading');

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={text}
      style={{ alignItems: 'center', gap: 12, paddingVertical: 24 }}
    >
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={{ position: 'absolute', transform: [{ rotate }] }}>
          <Svg width={size} height={size} viewBox="0 0 100 100">
            <G fill="none" stroke={color ?? c.primary} strokeWidth={5} strokeLinejoin="round">
              <Rect x={22} y={22} width={56} height={56} rx={6} />
              <Rect x={22} y={22} width={56} height={56} rx={6} rotation={45} origin="50, 50" />
            </G>
          </Svg>
        </Animated.View>
        <Animated.View
          style={{
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            backgroundColor: c.brandAccent,
            opacity: still ? 1 : pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }),
            transform: [{ scale: still ? 1 : dotScale }],
          }}
        />
      </View>
      {label ? <Txt variant="caption">{label}</Txt> : null}
    </View>
  );
}
