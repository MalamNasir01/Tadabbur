import type { Ayah } from '@tadabbur/shared-types';
import { useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import Bookmark from 'lucide-react-native/icons/bookmark';
import BookmarkCheck from 'lucide-react-native/icons/bookmark-check';
import Download from 'lucide-react-native/icons/download';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { useSurah } from '@/api/hooks';
import { AyahLoader } from '@/components/AyahLoader';
import { Badge } from '@/components/Badge';
import { EmptyState } from '@/components/EmptyState';
import { QuranText } from '@/components/QuranText';
import { toast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { deletePack, downloadPack } from '@/lib/packs';
import { usePrefs } from '@/store/prefs';
import { spacing, useTheme } from '@/theme';

/** Verse-by-verse reader (§12.5.3). Tap an ayah → Tadabbur Card sheet. */
export default function SurahReader() {
  const { t } = useTranslation();
  const c = useTheme();
  const qc = useQueryClient();
  const { number, ayah } = useLocalSearchParams<{ number: string; ayah?: string }>();
  const n = Number(number);
  const surah = useSurah(n);
  const { bookmarks, toggleBookmark } = usePrefs();
  const [busy, setBusy] = useState(false);
  const list = useRef<FlatList<Ayah>>(null);

  // Jump to the requested ayah once. It used to jump again whenever the surah data refreshed,
  // pulling the reader back down while someone was scrolling up.
  const jumped = useRef<string | null>(null);
  useEffect(() => {
    if (!ayah || !surah.data || jumped.current === ayah) return;
    const idx = surah.data.ayahs.findIndex((a) => a.ayah === Number(ayah));
    jumped.current = ayah;
    if (idx > 0) setTimeout(() => list.current?.scrollToIndex({ index: idx, animated: true }), 300);
  }, [ayah, surah.data]);
  // Long surahs: rows far down aren't measured yet, so go near them first, then exactly there.
  const retryJump = ({
    index,
    averageItemLength,
  }: {
    index: number;
    averageItemLength: number;
  }) => {
    list.current?.scrollToOffset({ offset: index * averageItemLength, animated: false });
    setTimeout(() => list.current?.scrollToIndex({ index, animated: true }), 120);
  };

  const toggleDownload = async () => {
    setBusy(true);
    try {
      if (surah.data?.offline) {
        await deletePack(`surah-${n}`);
      } else {
        const info = await downloadPack(`surah-${n}`);
        toast(`${t('reader.downloaded')} · ${Math.round(info.bytes / 1024)} KB`);
      }
      await qc.invalidateQueries({ queryKey: ['surah', n] });
    } catch {
      toast(t('today.apiDown'));
    } finally {
      setBusy(false);
    }
  };

  const s = surah.data;
  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <Stack.Screen
        options={{
          title: s ? `${s.number}. ${s.name_simple}` : '',
          headerRight: () =>
            s ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={s.offline ? t('reader.removeDownload') : t('reader.download')}
                onPress={() => void toggleDownload()}
                disabled={busy}
                hitSlop={10}
                style={styles.iconBtn}
              >
                {busy ? (
                  <AyahLoader />
                ) : s.offline ? (
                  <Trash2 size={22} color={c.primary} />
                ) : (
                  <Download size={22} color={c.primary} />
                )}
              </Pressable>
            ) : null,
        }}
      />
      {surah.isLoading ? <AyahLoader /> : null}
      {surah.isError ? (
        <EmptyState
          title={t('today.apiDown')}
          actionLabel={t('common.retry')}
          onAction={() => void surah.refetch()}
        />
      ) : null}
      {s ? (
        <FlatList
          ref={list}
          data={s.ayahs}
          keyExtractor={(a) => a.verse_key}
          contentContainerStyle={styles.list}
          onScrollToIndexFailed={retryJump}
          ListHeaderComponent={
            <View style={styles.header}>
              <Txt style={styles.arabicName}>{s.name_arabic}</Txt>
              <Txt muted>
                {s.name_translated} · {s.revelation_place === 'makkah' ? 'Makkan' : 'Madinan'} ·{' '}
                {s.ayah_count}
              </Txt>
              {s.offline ? <Badge icon="⤓" label={t('reader.offlineCopy')} /> : null}
              {s.ayahs.length < s.ayah_count ? (
                <Badge icon="ⓘ" label={t('quran.partial', { count: s.ayahs.length })} />
              ) : null}
            </View>
          }
          ListEmptyComponent={<EmptyState title={t('quran.notAvailable')} />}
          renderItem={({ item: a }) => {
            const marked = bookmarks.includes(a.verse_key);
            const open = () =>
              router.push({ pathname: '/card/[key]', params: { key: a.verse_key } });
            return (
              <View style={[styles.ayah, { borderBottomColor: c.border }]}>
                <View style={styles.ayahTop}>
                  <View style={[styles.num, { borderColor: c.secondary }]}>
                    <Txt variant="caption">{a.ayah}</Txt>
                  </View>
                  <View style={styles.actions}>
                    {a.has_card ? <Badge icon="✦" label={t('reader.hasCard')} /> : null}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        marked ? t('reader.removeBookmark') : t('reader.bookmark')
                      }
                      accessibilityState={{ selected: marked }}
                      onPress={() => toggleBookmark(a.verse_key)}
                      hitSlop={8}
                      style={styles.iconBtn}
                    >
                      {marked ? (
                        <BookmarkCheck size={22} color={c.primary} />
                      ) : (
                        <Bookmark size={22} color={c.textMuted} />
                      )}
                    </Pressable>
                  </View>
                </View>
                {/* Sibling of the bookmark button, not its parent: no nested buttons. */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${a.verse_key}. ${t('reader.openCard')}`}
                  onPress={open}
                  android_ripple={{ color: c.border }}
                  style={{ gap: spacing.md }}
                >
                  <QuranText>{a.text_uthmani}</QuranText>
                  {a.translations.map((tr) => (
                    <View key={tr.resource_id} style={{ gap: 2 }}>
                      <Txt accessibilityLanguage={tr.language}>{tr.text}</Txt>
                      <Txt variant="caption" muted>
                        {tr.source_name}
                      </Txt>
                    </View>
                  ))}
                </Pressable>
              </View>
            );
          }}
          ListFooterComponent={
            <Txt variant="caption" muted style={{ padding: spacing.lg }}>
              {t('attribution')}
            </Txt>
          }
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  list: { paddingBottom: 80 },
  header: { alignItems: 'center', gap: spacing.sm, padding: spacing.xl },
  arabicName: { fontFamily: 'NotoNaskhArabic', fontSize: 34, lineHeight: 60 },
  ayah: { padding: spacing.lg, gap: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  ayahTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  num: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
