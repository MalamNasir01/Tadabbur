import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
  type StyleProp,
  type ViewStyle,
  View,
} from 'react-native';

/** Space kept between the bottom of the text box being typed in and the top of the keyboard. */
const GAP = 24;

/** Makes room for the keyboard so the text box someone is typing in stays in sight.
 *  Android draws the app edge to edge (behind the keyboard), so the page must shrink itself;
 *  on iOS the scroll views do it with `automaticallyAdjustKeyboardInsets`. */
export function KeyboardAware({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  if (Platform.OS !== 'android') return <View style={[{ flex: 1 }, style]}>{children}</View>;
  return (
    <KeyboardAvoidingView behavior="padding" style={[{ flex: 1 }, style]}>
      {children}
    </KeyboardAvoidingView>
  );
}

/** For a page's ScrollView: when the keyboard opens over the text box being typed in, scroll
 *  just enough to show it (and a little below it). iOS does this itself, so this is Android only.
 *  Returns props to spread on the ScrollView. */
export function useScrollToFocusedInput(
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void,
) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = Keyboard.addListener('keyboardDidShow', (e) => {
      const keyboardTop = e.endCoordinates.screenY;
      // Wait one frame so the page has finished shrinking above the keyboard.
      requestAnimationFrame(() => {
        const input = TextInput.State.currentlyFocusedInput();
        if (!input || !ref.current) return;
        input.measureInWindow((_x, y, _w, h) => {
          const overlap = y + h + GAP - keyboardTop;
          if (overlap > 0) {
            ref.current?.scrollTo({ y: offset.current + overlap, animated: true });
          }
        });
      });
    });
    return () => sub.remove();
  }, []);
  return {
    ref,
    scrollEventThrottle: 16,
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = e.nativeEvent.contentOffset.y;
      onScroll?.(e);
    },
  };
}
