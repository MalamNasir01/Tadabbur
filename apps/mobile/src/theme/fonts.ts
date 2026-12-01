import { AmiriQuran_400Regular } from '@expo-google-fonts/amiri-quran';
import { Inter_400Regular, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { NotoNaskhArabic_400Regular } from '@expo-google-fonts/noto-naskh-arabic';
import { typography } from '@tadabbur/design-tokens';

/**
 * Fonts are bundled with the app (no network). Amiri Quran keeps every Uthmani mark;
 * Inter covers Hausa ɓ ɗ ƙ ʼy. Never fall back to a system font for Quran text (§5.2).
 */
export const fontAssets = {
  [typography.family.quran]: AmiriQuran_400Regular,
  [typography.family.arabicUi]: NotoNaskhArabic_400Regular,
  [typography.family.latin]: Inter_400Regular,
  [typography.family.latinSemiBold]: Inter_600SemiBold,
  [typography.family.latinBold]: Inter_700Bold,
};
