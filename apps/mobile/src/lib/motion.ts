import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Platform } from 'react-native';

/** Springs, so every movement can be interrupted and picks up from where it is. */
export const SPRING = {
  press: { stiffness: 420, damping: 26, mass: 0.7 },
  settle: { stiffness: 240, damping: 24, mass: 0.9 },
} as const;
const NATIVE = Platform.OS !== 'web';

export function springTo(v: Animated.Value, toValue: number, kind: keyof typeof SPRING = 'settle') {
  return Animated.spring(v, { toValue, ...SPRING[kind], useNativeDriver: NATIVE });
}

/** True when the phone's "reduce motion" setting is on: things fade or stay still instead. */
export function useReduceMotion(): boolean {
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
  return still;
}

/** A light tick as a choice changes. iPhone only: on Android vibration is opt-in (§12.2). */
export function tick() {
  if (Platform.OS === 'ios') void Haptics.selectionAsync();
}
