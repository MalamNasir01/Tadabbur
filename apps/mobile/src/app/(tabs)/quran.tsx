import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSearch, useSurahs } from '@/api/hooks';
import { AyahLoader } from '@/components/AyahLoader';
import { EmptyState } from '@/components/EmptyState';
import { QuranText } from '@/components/QuranText';
import { SampleBanner } from '@/components/SampleBanner';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { Txt } from '@/components/Txt';
import { usePrefs } from '@/store/prefs';
import { radii, spacing, typography, useTheme } from '@/theme';

type View_ = 'surahs' | 'bookmarks';

/** Quran (§12.5.3): surah list, search, bookmarks. Launch-scope surahs first. */
export default function QuranScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const [q, setQ] = useState('');
  const [view, setView] = useState<View_>('surahs');
  const surahs = useSurahs();
  const search = useSearch(q);
  const bookmarks = usePrefs((s) => s.bookmarks);

  const sorted = useMemo(
    () =>
      [...(surahs.data ?? [])].sort(
        (a, b) =>
          Number(b.available_ayahs > 0) - Number(a.available_ayahs > 0) || a.number - b.number,
      ),
    [surahs.data],
  );
  const searching = q.trim().length >= 2;
  const openKey = (key: string) => {
    const [s, a] = key.split(':');
    router.push({ pathname: '/surah/[number]', params: { number: s ?? '1', ayah: a ?? '1' } });
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: c.background }]}>
      <View style={styles.head}>
        <Txt variant="headline" accessibilityRole="header">
          {t('tabs.quran')}
        </Txt>
        <SampleBanner />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={t('quran.search')}
          placeholderTextColor={c.textMuted}
          accessibilityLabel={t('quran.search')}
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
          style={[
            styles.search,
            { backgroundColor: c.surface, borderColor: c.border, color: c.text },
          ]}
        />
        {!searching ? (
          <SegmentedTabs<View_>
            value={view}
            onChange={setView}
            options={[
              { key: 'surahs', label: t('quran.surahs') },
              { key: 'bookmarks', label: `${t('quran.bookmarks')} (${bookmarks.length})` },
            ]}
          />
        ) : null}
      </View>

      {searching ? (
        <FlatList
          data={search.data ?? []}
          keyExtractor={(h) => `${h.verse_key}-${h.match}`}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            search.isFetching ? <AyahLoader /> : <EmptyState title={t('quran.noResults')} />
          }
          renderItem={({ item }) => (
            <Row onPress={() => openKey(item.verse_key)} label={item.verse_key}>
              <Txt variant="label" muted>
                {item.verse_key}
              </Txt>
              {item.match === 'arabic' ? (
                <QuranText size={typography.quran.minSize}>{item.text_uthmani}</QuranText>
              ) : (
                <Txt numberOfLines={3}>{item.snippet}</Txt>
              )}
            </Row>
          )}
        />
      ) : view === 'bookmarks' ? (
        <FlatList
          data={bookmarks}
          keyExtractor={(k) => k}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<EmptyState title={t('quran.noBookmarks')} />}
          renderItem={({ item }) => (
            <Row onPress={() => openKey(item)} label={item}>
              <Txt variant="bodyStrong">🔖 {item}</Txt>
            </Row>
          )}
        />
      ) : (
        <FlatList
          data={sorted}
          keyExtractor={(s) => String(s.number)}
          contentContainerStyle={styles.list}
          initialNumToRender={20}
          ListEmptyComponent={
            surahs.isLoading ? (
              <AyahLoader />
            ) : (
              <EmptyState
                title={t('today.apiDown')}
                actionLabel={t('common.retry')}
                onAction={() => void surahs.refetch()}
              />
            )
          }
          renderItem={({ item: s }) => {
            const available = s.available_ayahs > 0;
            return (
              <Row
                label={`${s.number}. ${s.name_simple}`}
                disabled={!available}
                onPress={() =>
                  router.push({ pathname: '/surah/[number]', params: { number: String(s.number) } })
                }
              >
                <View style={styles.surahRow}>
                  <View style={[styles.num, { borderColor: available ? c.secondary : c.border }]}>
                    <Txt variant="label">{s.number}</Txt>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Txt variant="bodyStrong">{s.name_simple}</Txt>
                    <Txt variant="caption" muted>
                      {s.name_translated} ·{' '}
                      {!available
                        ? t('quran.notAvailable')
                        : s.available_ayahs < s.ayah_count
                          ? t('quran.partial', { count: s.available_ayahs })
                          : t('quran.ayahs', { count: s.ayah_count })}
                    </Txt>
                  </View>
                  <Txt
                    style={{ fontFamily: typography.family.arabicUi, fontSize: 20 }}
                    color={available ? c.text : c.textMuted}
                  >
                    {s.name_arabic}
                  </Txt>
                </View>
              </Row>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

function Row({
  children,
  onPress,
  label,
  disabled,
}: {
  children: React.ReactNode;
  onPress: () => void;
  label: string;
  disabled?: boolean;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: c.border }}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: c.border, opacity: disabled ? 0.5 : pressed ? 0.7 : 1 },
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  head: {
    padding: spacing.lg,
    paddingTop: Platform.OS === 'web' ? 72 : spacing.lg,
    gap: spacing.md,
  },
  search: {
    borderWidth: 1,
    borderRadius: radii.md,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    fontSize: 16,
    fontFamily: 'Inter',
  },
  list: { paddingHorizontal: spacing.lg, paddingBottom: 120 },
  row: {
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    minHeight: 56,
    gap: spacing.xs,
    justifyContent: 'center',
  },
  surahRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  num: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
