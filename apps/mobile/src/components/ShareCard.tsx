import type { Ayah } from '@tadabbur/shared-types';
import * as Sharing from 'expo-sharing';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { radii, spacing, useTheme } from '@/theme';

import { Button } from './Button';
import { QuranText } from './QuranText';
import { toast } from './Toast';
import { Txt } from './Txt';

/**
 * Teach it (§12.5.4): renders an image with the ayah, its translation, the "explain to a child"
 * line and a link back into the app, then opens the system share sheet. Always credited.
 */
export function ShareCard({ ayah, teachLine }: { ayah: Ayah; teachLine: string | null }) {
  const { t } = useTranslation();
  const c = useTheme('light');
  const shot = useRef<React.ComponentRef<typeof View>>(null);
  const [open, setOpen] = useState(false);
  const en = ayah.translations.find((x) => x.language === 'en');

  const share = async () => {
    if (Platform.OS === 'web') {
      toast(t('card.shareWeb'));
      return;
    }
    try {
      const uri = shot.current
        ? await captureRef(shot.current, { format: 'png', quality: 1 })
        : null;
      if (uri && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: t('card.shareTitle') });
      }
    } catch {
      toast(t('ask.failed'));
    }
  };

  return (
    <>
      <Button kind="secondary" label={`↗ ${t('card.share')}`} onPress={() => setOpen(true)} />
      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={styles.scrim}>
          <View style={[styles.sheet, { backgroundColor: c.background }]}>
            <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.decorative }]}>
              <QuranText size={26}>{ayah.text_uthmani}</QuranText>
              {en ? <Txt color={c.text}>{en.text}</Txt> : null}
              {teachLine ? (
                <View style={[styles.teach, { backgroundColor: c.container }]}>
                  <Txt variant="label" color={c.onContainer}>
                    {t('card.teach')}
                  </Txt>
                  <Txt color={c.onContainer}>{teachLine}</Txt>
                </View>
              ) : null}
              <Txt variant="caption" color={c.textMuted}>
                Quran {ayah.verse_key}
                {en ? ` · ${en.source_name}` : ''} · tadabbur://card/{ayah.verse_key}
              </Txt>
              <Txt variant="label" color={c.primary}>
                Tadabbur
              </Txt>
            </View>
            <View style={styles.row}>
              <Button kind="ghost" label={t('common.close')} onPress={() => setOpen(false)} />
              <View style={{ flex: 1 }}>
                <Button label={t('card.shareNow')} onPress={() => void share()} />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.xl,
    gap: spacing.lg,
  },
  card: { borderWidth: 2, borderRadius: radii.lg, padding: spacing.xl, gap: spacing.md },
  teach: { borderRadius: radii.md, padding: spacing.md, gap: spacing.xs },
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
});
