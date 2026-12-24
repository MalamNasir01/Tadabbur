import { useQuery } from '@tanstack/react-query';
import { palette } from '@tadabbur/design-tokens';
import { router } from 'expo-router';
import BookOpen from 'lucide-react-native/icons/book-open';
import Search from 'lucide-react-native/icons/search';
import X from 'lucide-react-native/icons/x';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import { useSurahs } from '@/api/hooks';
import { AyahLoader } from '@/components/AyahLoader';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { KeyboardAware } from '@/components/KeyboardAware';
import { Ornament } from '@/components/Ornament';
import { PlanStrip } from '@/components/PlanStrip';
import { SampleBanner } from '@/components/SampleBanner';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { type Book, ShelfRow } from '@/components/ShelfRow';
import { Txt } from '@/components/Txt';
import { arabicNumber, page } from '@/lib/mushaf';
import { searchSurahs } from '@/lib/shelf';
import { usePrefs } from '@/store/prefs';
import { radii, spacing, useTheme } from '@/theme';

type Shelf = 'surah' | 'juz';
const PER_ROW: Record<Shelf, number> = { surah: 3, juz: 5 };
const JUZ = Array.from({ length: 30 }, (_, i) => i + 1);

/**
 * Hifz Studio (§12.5.5): one shelf, arranged by surah or by juz. Searching narrows the same shelf.
 * Tapping a book opens it (book/[id]) to choose ayahs, then recite, listen, read or memorise.
 */
export default function HifzTab() {
  const { t } = useTranslation();
  const c = useTheme();
  const { width: screen } = useWindowDimensions();
  const plans = useQuery({ queryKey: ['plans'], queryFn: api.plans });
  const surahs = useSurahs();
  const [shelf, setShelf] = useState<Shelf>('surah');
  const [query, setQuery] = useState('');
  const last = usePrefs((s) => s.lastMushafPage);
  const here = last ? page(last) : undefined;
  const searching = !!query.trim();
  const by: Shelf = searching ? 'surah' : shelf; // people search for surahs

  const rows = useMemo(() => {
    const reading = t('shelf.readingNow');
    const books: Book[] =
      by === 'juz'
        ? JUZ.map((n) => ({
            key: `j${n}`,
            title: arabicNumber(n),
            caption: t('mushaf.juz', { n }),
            label: here?.j === n ? t('mushaf.juzReading', { n }) : t('mushaf.juz', { n }),
            reading: here?.j === n,
          }))
        : searchSurahs(
            (surahs.data ?? []).filter((s) => s.available_ayahs > 0),
            query,
          ).map(({ surah: s, ayah }) => ({
            key: ayah ? `s${s.number}a${ayah}` : `s${s.number}`,
            title: s.name_arabic,
            caption: s.name_simple,
            small: ayah ? `${s.number}:${ayah}` : String(s.number),
            label: `${s.number}. ${s.name_simple}, ${t('shelf.ayahs', { count: s.available_ayahs })}${
              here?.s === s.number ? `. ${reading}` : ''
            }`,
            reading: here?.s === s.number,
          }));
    const out: Book[][] = [];
    for (let i = 0; i < books.length; i += PER_ROW[by]) out.push(books.slice(i, i + PER_ROW[by]));
    return out;
  }, [by, here?.j, here?.s, query, surahs.data, t]);

  const open = useCallback(
    (id: string) => router.push({ pathname: '/book/[id]', params: { id } }),
    [],
  );

  const header = (
    <View style={styles.header}>
      <SampleBanner />
      <View style={[styles.hero, { backgroundColor: c.hero }]}>
        <Ornament size={200} color={c.onHero} opacity={0.08} style={styles.heroOrnament} />
        <Txt variant="headline" color={c.onHero} accessibilityRole="header">
          {t('tabs.hifz')}
        </Txt>
        <Txt color={c.onHero} style={{ opacity: 0.9 }}>
          {t('hifz.heroBody')}
        </Txt>
        <View style={{ marginTop: spacing.sm }}>
          <Button
            testID="hifz-open-mushaf"
            kind="accent"
            icon={<BookOpen size={18} color={palette.ink} />}
            label={last ? t('mushaf.continue', { page: last }) : t('mushaf.begin')}
            onPress={() =>
              router.push({ pathname: '/mushaf/[page]', params: { page: String(last ?? 1) } })
            }
          />
        </View>
      </View>

      {plans.data?.length && !searching ? (
        <PlanStrip plans={plans.data} surahs={surahs.data ?? []} />
      ) : null}

      <View style={[styles.search, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Search size={18} color={c.textMuted} />
        <TextInput
          testID="hifz-search"
          value={query}
          onChangeText={setQuery}
          placeholder={t('shelf.search')}
          placeholderTextColor={c.textMuted}
          accessibilityLabel={t('shelf.search')}
          autoCorrect={false}
          returnKeyType="search"
          style={[styles.searchInput, { color: c.text }]}
        />
        {query ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.clear')}
            hitSlop={8}
            onPress={() => setQuery('')}
            style={styles.clear}
          >
            <X size={18} color={c.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {!searching ? (
        <SegmentedTabs<Shelf>
          value={shelf}
          onChange={setShelf}
          options={[
            { key: 'surah', label: t('shelf.surahs') },
            { key: 'juz', label: t('shelf.juzTab') },
          ]}
        />
      ) : null}
      {!plans.data?.length && !searching ? <Txt muted>{t('hifz.emptyBody')}</Txt> : null}
    </View>
  );

  const empty = surahs.isLoading ? (
    <AyahLoader />
  ) : surahs.isError ? (
    <EmptyState
      title={t('ask.failed')}
      actionLabel={t('common.retry')}
      onAction={() => void surahs.refetch()}
    />
  ) : (
    <Txt muted style={{ textAlign: 'center', paddingVertical: spacing.xl }}>
      {t('shelf.nothing')}
    </Txt>
  );

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.background }}>
      <KeyboardAware>
        <FlatList
          data={rows}
          // Changing the arrangement or the search gives new keys, so the new rows spring in.
          keyExtractor={(r) => r.map((b) => b.key).join()}
          renderItem={({ item, index }) => (
            <ShelfRow
              books={item}
              perRow={PER_ROW[by]}
              width={screen - spacing.lg * 2}
              order={index}
              onOpen={open}
            />
          )}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          contentContainerStyle={styles.content}
          initialNumToRender={6}
          windowSize={7}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
        />
      </KeyboardAware>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl * 2,
    paddingTop: Platform.OS === 'web' ? 72 : spacing.lg, // web preview: the tab bar floats on top
  },
  header: { gap: spacing.lg, paddingBottom: spacing.sm },
  hero: { borderRadius: radii.xl, padding: spacing.xl, gap: spacing.sm, overflow: 'hidden' },
  heroOrnament: { position: 'absolute', right: -50, top: -50 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
    minHeight: 50,
  },
  searchInput: { flex: 1, fontSize: 16, paddingVertical: spacing.sm },
  clear: { width: 32, height: 44, alignItems: 'center', justifyContent: 'center' },
});
