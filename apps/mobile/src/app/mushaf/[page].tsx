import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import BookmarkPlus from 'lucide-react-native/icons/bookmark-plus';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import Eye from 'lucide-react-native/icons/eye';
import EyeOff from 'lucide-react-native/icons/eye-off';
import Mic from 'lucide-react-native/icons/mic';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, api } from '@/api/client';
import { useSurahs } from '@/api/hooks';
import { MushafPage, type MushafMode } from '@/components/MushafPage';
import { toast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { PAGE_COUNT, reciteRangeForPage } from '@/lib/mushaf';
import { usePrefs } from '@/store/prefs';
import { radii, spacing, touchTarget, useTheme } from '@/theme';

const PAGES = Array.from({ length: PAGE_COUNT }, (_, i) => i + 1);
const BAR = 56;
const DOCK = 76; // strip under the page for the mic, so it never covers a word
const TOUCH = Platform.OS === 'android' ? touchTarget.android : touchTarget.ios;

/**
 * The mushaf, page by page (Hifz shelf → a juz or surah). Pages turn like a printed mushaf: the
 * next page is to the left. Read mode: tap a word for its Tadabbur Card. Hide mode: only the
 * first word of each ayah shows; tap a hidden word to peek. Mistakes: words you got wrong in
 * recent recitations are marked (colour + underline, never colour alone).
 */
export default function MushafScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const params = useLocalSearchParams<{ page: string }>();
  const start = Math.min(PAGE_COUNT, Math.max(1, Number(params.page) || 1));
  const [current, setCurrent] = useState(start);
  const [mode, setMode] = useState<MushafMode>('read');
  const [showMistakes, setShowMistakes] = useState(false);
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set());
  const setPrefs = usePrefs((s) => s.set);

  const surahs = useSurahs();
  const surahNames = useMemo(
    () => new Map((surahs.data ?? []).map((s) => [s.number, s.name_arabic])),
    [surahs.data],
  );
  const fatiha = useQuery({
    queryKey: ['page', 1],
    queryFn: () => api.page(1),
    staleTime: Infinity,
  });
  const bismillah = fatiha.data?.find((a) => a.verse_key === '1:1')?.text_uthmani ?? null;

  const mistakesQ = useQuery({
    queryKey: ['mistakes', 90],
    queryFn: () => api.mistakes(90),
    enabled: showMistakes,
    retry: false,
  });
  const mistakes = useMemo(
    () =>
      showMistakes
        ? new Set((mistakesQ.data ?? []).map((m) => `${m.verse_key}:${m.position}`))
        : new Set<string>(),
    [showMistakes, mistakesQ.data],
  );

  const pageH = height - insets.top - insets.bottom - BAR - DOCK;

  const onWord = useCallback(
    (verseKey: string, position: number) => {
      if (mode === 'hide') {
        setRevealed((r) => new Set(r).add(`${verseKey}:${position}`));
        return;
      }
      router.push({ pathname: '/card/[key]', params: { key: verseKey } });
    },
    [mode],
  );

  // Stable (FlatList refuses a changing onViewableItemsChanged): both setters never change.
  const onViewable = useCallback(
    ({ viewableItems }: { viewableItems: { item: unknown }[] }) => {
      const p = viewableItems[0]?.item;
      if (typeof p === 'number') {
        setCurrent(p);
        setPrefs({ lastMushafPage: p });
      }
    },
    [setPrefs],
  );

  const toggleMistakes = () => {
    const next = !showMistakes;
    setShowMistakes(next);
    if (next) toast(t('mushaf.mistakesOn'));
  };

  const qc = useQueryClient();
  const addPlan = useMutation({
    mutationFn: (range: string) => {
      const [from, to] = range.split('-') as [string, string];
      return api.createPlan(from, to);
    },
    onSuccess: (p) => {
      void qc.invalidateQueries({ queryKey: ['plans'] });
      toast(t('mushaf.planAdded', { range: `${p.ayah_start} – ${p.ayah_end}` }));
    },
    onError: (e) =>
      toast(e instanceof ApiError && e.status === 409 ? t('hifz.tooManyPlans') : t('ask.failed')),
  });
  const memorise = () => {
    const range = reciteRangeForPage(current);
    if (range) addPlan.mutate(range);
  };

  const recite = () => {
    const range = reciteRangeForPage(current);
    if (range) router.push({ pathname: '/recite/[range]', params: { range } });
  };

  return (
    <View style={[styles.root, { backgroundColor: c.background, paddingTop: insets.top }]}>
      <View style={[styles.bar, { height: BAR, borderBottomColor: c.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/hifz'))}
          style={styles.icon}
        >
          <ChevronLeft size={24} color={c.text} />
        </Pressable>
        <Txt variant="label" style={{ flex: 1 }} numberOfLines={1}>
          {t('mushaf.page', { n: current })}
        </Txt>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: showMistakes }}
          accessibilityLabel={t('mushaf.mistakes')}
          onPress={toggleMistakes}
          style={[
            styles.pill,
            { borderColor: c.border },
            showMistakes && { backgroundColor: c.container },
          ]}
        >
          <TriangleAlert size={16} color={showMistakes ? c.feedback.wrong : c.textMuted} />
          <Txt variant="caption">{t('mushaf.mistakes')}</Txt>
        </Pressable>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: mode === 'hide' }}
          accessibilityLabel={mode === 'hide' ? t('mushaf.show') : t('mushaf.hide')}
          onPress={() => {
            setMode(mode === 'hide' ? 'read' : 'hide');
            setRevealed(new Set());
          }}
          style={[
            styles.pill,
            { borderColor: c.border },
            mode === 'hide' && { backgroundColor: c.container },
          ]}
        >
          {mode === 'hide' ? (
            <EyeOff size={16} color={c.primary} />
          ) : (
            <Eye size={16} color={c.textMuted} />
          )}
          <Txt variant="caption">{mode === 'hide' ? t('mushaf.show') : t('mushaf.hide')}</Txt>
        </Pressable>
      </View>

      <FlatList
        data={PAGES}
        keyExtractor={(p) => String(p)}
        horizontal
        inverted // page 1 on the right; the next page is to the left, as in a printed mushaf
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={start - 1}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        windowSize={3}
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        extraData={`${mode}|${revealed.size}|${mistakes.size}|${surahNames.size}|${bismillah}`}
        renderItem={({ item }) => (
          <PageWithData
            pageNo={item}
            width={width}
            height={pageH}
            bismillah={bismillah}
            surahNames={surahNames}
            mode={mode}
            revealed={revealed}
            mistakes={mistakes}
            onWord={onWord}
          />
        )}
      />

      <View
        style={[
          styles.dock,
          { height: DOCK + insets.bottom, paddingBottom: insets.bottom, borderTopColor: c.border },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('mushaf.recite')}
          onPress={recite}
          style={({ pressed }) => [
            styles.fab,
            { backgroundColor: c.primary, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Mic size={26} color={c.onPrimary} />
        </Pressable>
        <Pressable
          testID="mushaf-memorise"
          accessibilityRole="button"
          accessibilityLabel={t('mushaf.memorise')}
          accessibilityState={{ busy: addPlan.isPending }}
          disabled={addPlan.isPending}
          onPress={memorise}
          style={[styles.pill, styles.memorise, { borderColor: c.border, top: (DOCK - TOUCH) / 2 }]}
        >
          <BookmarkPlus size={18} color={c.primary} />
          <Txt variant="caption">{t('mushaf.memorise')}</Txt>
        </Pressable>
      </View>
    </View>
  );
}

function PageWithData(
  props: Omit<React.ComponentProps<typeof MushafPage>, 'ayahs'> & { pageNo: number },
) {
  const q = useQuery({
    queryKey: ['page', props.pageNo],
    queryFn: () => api.page(props.pageNo),
    staleTime: 24 * 60 * 60 * 1000,
  });
  return <MushafPage {...props} ayahs={q.data} />;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  icon: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: TOUCH,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  dock: {
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  memorise: { position: 'absolute', right: spacing.md },
  fab: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
});
