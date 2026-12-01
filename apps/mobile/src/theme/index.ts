import { colors, type ThemeColors, type ThemeName } from '@tadabbur/design-tokens';
import { useColorScheme } from 'react-native';

export function useTheme(override?: ThemeName): ThemeColors {
  const scheme = useColorScheme();
  return colors[override ?? (scheme === 'dark' ? 'dark' : 'light')];
}

export { radii, spacing, typography, touchTarget } from '@tadabbur/design-tokens';
