import { useState } from 'react';
import {
  Animated,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { springTo, useReduceMotion } from '@/lib/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * A button that gives under the finger and springs back. `lift` raises it instead (a book being
 * pulled from the shelf). With "reduce motion" on it only dims.
 */
export function Springy({
  style,
  lift,
  onPressIn,
  onPressOut,
  children,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  lift?: boolean;
  children?: React.ReactNode;
}) {
  const still = useReduceMotion();
  const [p] = useState(() => new Animated.Value(0));
  const transform = still
    ? []
    : lift
      ? [
          { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, -10] }) },
          { scale: p.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) },
        ]
      : [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.96] }) }];
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        springTo(p, 1, 'press').start();
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        springTo(p, 0, 'press').start();
        onPressOut?.(e);
      }}
      style={[
        style,
        { transform },
        still && { opacity: p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.7] }) },
      ]}
    >
      {children}
    </AnimatedPressable>
  );
}
