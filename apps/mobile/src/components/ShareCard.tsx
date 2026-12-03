import type { Ayah } from '@tadabbur/shared-types';
import * as Sharing from 'expo-sharing';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Modal, Platform, StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { radii, spacing, useTheme } from '@/theme';

import { DOWNLOAD_URL } from '@/lib/links';

import { Button } from './Button';
import { Divider, Ornament } from './Ornament';
import { QuranText } from './QuranText';
import { toast } from './Toast';
import { Txt } from './Txt';

const LOGO = require('../../assets/icon.png') as number;

/**
 * Teach it (§12.5.4): renders an image with the ayah, its translation, the "explain to a child"
 * line and a link back into the app, then opens the system share sheet. Always credited.
 */
export function ShareCard({ ayah, teachLine }: { ayah: Ayah; teachLine: string | null }) {
  const { t } = useTranslation();
  const c = useTheme('light');
  const shot = useRef<React.ComponentRef<typeof View>>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const en = ayah.translations.find((x) => x.language === 'en');

  const share = async () => {
    if (Platform.OS === 'web') {
      toast(t('card.shareWeb'));
      return;
    }
    if (!shot.current) return;
    setBusy(true);
    try {
      const uri = await captureRef(shot.current, { format: 'png', quality: 1, result: 'tmpfile' });
      if (!(await Sharing.isAvailableAsync())) {
        toast(t('card.shareUnavailable'));
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        UTI: 'public.png',
        dialogTitle: t('card.shareTitle'),
      });
    } catch (e) {
      if (__DEV__) console.warn('share card failed', e);
      toast(t('card.shareFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button kind="secondary" label={`↗ ${t('card.share')}`} onPress={() => setOpen(true)} />
      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={styles.scrim}>
          <View style={[styles.sheet, { backgroundColor: c.background }]}>
            {/* Captured as the image: `collapsable={false}` keeps this view on Android. */}
            <View
              ref={shot}
              collapsable={false}
              style={[styles.card, { backgroundColor: c.surface, borderColor: c.brandAccent }]}
            >
              <View style={[styles.band, { backgroundColor: c.primary }]}>
                <Ornament
                  size={140}
                  color={c.onPrimary}
                  opacity={0.1}
                  style={styles.bandOrnament}
                />
                <Image source={LOGO} style={styles.logo} accessibilityIgnoresInvertColors />
                <Txt variant="bodyStrong" color={c.onPrimary}>
                  Tadabbur
                </Txt>
                <Txt
                  variant="caption"
                  color={c.onPrimary}
                  style={{ marginLeft: 'auto', opacity: 0.9 }}
                >
                  Quran {ayah.verse_key}
                </Txt>
              </View>
              <View style={styles.body}>
                <QuranText size={26} selectable={false}>
                  {ayah.text_uthmani}
                </QuranText>
                {en ? <Txt color={c.text}>{en.text}</Txt> : null}
                {teachLine ? (
                  <View style={[styles.teach, { backgroundColor: c.container }]}>
                    <Txt variant="label" color={c.onContainer}>
                      {t('card.teach')}
                    </Txt>
                    <Txt color={c.onContainer}>{teachLine}</Txt>
                  </View>
                ) : null}
                <Divider />
                <Txt variant="caption" color={c.textMuted}>
                  {en ? `${en.source_name} · ` : ''}
                  {t('attribution')}
                </Txt>
                <Txt variant="label" color={c.accentText}>
                  {t('card.shareFooter', { url: DOWNLOAD_URL })}
                </Txt>
              </View>
            </View>
            <View style={styles.row}>
              <Button kind="ghost" label={t('common.close')} onPress={() => setOpen(false)} />
              <View style={{ flex: 1 }}>
                <Button label={t('card.shareNow')} loading={busy} onPress={() => void share()} />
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
  card: { borderWidth: 2, borderRadius: radii.lg, overflow: 'hidden' },
  band: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    overflow: 'hidden',
  },
  bandOrnament: { position: 'absolute', right: -30, top: -50 },
  logo: { width: 28, height: 28, borderRadius: 6 },
  body: { padding: spacing.xl, gap: spacing.md },
  teach: { borderRadius: radii.md, padding: spacing.md, gap: spacing.xs },
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
});
