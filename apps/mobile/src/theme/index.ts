import { colors, type ThemeColors, type ThemeName } from '@tadabbur/design-tokens';
import { useColorScheme } from 'react-native';

import { usePrefs } from '@/store/prefs';

export function useThemeName(): ThemeName {
  const scheme = useColorScheme();
  const pref = usePrefs((s) => s.theme);
  if (pref !== 'system') return pref;
  return scheme === 'dark' ? 'dark' : 'light';
}

export function useTheme(override?: ThemeName): ThemeColors {
  const name = useThemeName();
  return colors[override ?? name];
}

export { radii, spacing, typography, touchTarget } from '@tadabbur/design-tokens';
