import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import BookmarkPlus from 'lucide-react-native/icons/bookmark-plus';
import BookOpen from 'lucide-react-native/icons/book-open';
import Headphones from 'lucide-react-native/icons/headphones';
import Mic from 'lucide-react-native/icons/mic';
import Minus from 'lucide-react-native/icons/minus';
import Plus from 'lucide-react-native/icons/plus';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, api } from '@/api/client';
import { useSurahs } from '@/api/hooks';
import { AyahLoader } from '@/components/AyahLoader';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { AyahMarker, Ornament } from '@/components/Ornament';
import { Springy } from '@/components/Springy';
import { toast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { sections } from '@/lib/hifz';
import { springTo, tick, useReduceMotion } from '@/lib/motion';
import { arabicNumber, pageOfAyah, pageOfJuz, pageOfSurah } from '@/lib/mushaf';
import { MAX_RECITE, moveRange, type Part, partsOfJuz } from '@/lib/shelf';
import { radii, spacing, touchTarget, typography, useTheme } from '@/theme';

const TOUCH = Platform.OS === 'android' ? touchTarget.android : touchTarget.ios;
const goTo = (n: number) =>
  router.replace({ pathname: '/mushaf/[page]', params: { page: String(n) } });

/**
 * A book taken off the shelf. "s18" = surah 18, "s2a255" = opened at an ayah, "j30" = juz 30 (its
 * surahs; choosing one opens it here). Pick the ayahs, then recite, listen, read or memorise.
 */
export default function BookSheet() {
  const { t } = useTranslation();
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const surahs = useSurahs();
  const [picked, setPicked] = useState<Part | null>(null);
  const m = /^([sj])(\d+)(?:a(\d+))?$/.exec(id ?? '');
  const n = Number(m?.[2]);
  const juz = m?.[1] === 'j' && !picked ? n : null;
  const number = picked?.surah ?? n;
  const surah = surahs.data?.find((s) => s.number === number);
  const count = (s: number) => surahs.data?.find((x) => x.number === s)?.available_ayahs ?? 0;

  if (!surahs.data) return <AyahLoader />;
  return (
    <ScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + spacing.xl }]}
      nestedScrollEnabled
    >
      {juz ? (
        <>
          <Cover
            key="juz"
            arabic={arabicNumber(juz)}
            title={t('mushaf.juz', { n: juz })}
            body={t('shelf.pages', {
              count: 2,
              from: pageOfJuz(juz),
              to: juz === 30 ? 604 : pageOfJuz(juz + 1) - 1,
            })}
          />
          <Button
            icon={<BookOpen size={18} color={c.onPrimary} />}
            label={t('shelf.readJuz', { page: pageOfJuz(juz) })}
            onPress={() => goTo(pageOfJuz(juz))}
          />
          <Txt variant="label" color={c.accentText} style={styles.caps}>
            {t('shelf.inJuz')}
          </Txt>
          <View style={{ gap: spacing.sm }}>
            {partsOfJuz(juz, count).map((p) => {
              const s = surahs.data.find((x) => x.number === p.surah);
              const part = t('shelf.part', { from: p.from, to: p.to });
              return (
                <Springy
                  key={p.surah}
                  accessibilityRole="button"
                  accessibilityLabel={`${s?.name_simple}. ${part}`}
                  onPress={() => {
                    tick();
                    setPicked(p);
                  }}
                  style={[styles.item, { backgroundColor: c.surface, borderColor: c.border }]}
                >
                  <AyahMarker n={p.surah} size={32} />
                  <View style={{ flex: 1 }}>
                    <Txt variant="label">{s?.name_simple}</Txt>
                    <Txt variant="caption" muted>
                      {part}
                    </Txt>
                  </View>
                  <Text style={[styles.itemArabic, { color: c.text }]}>{s?.name_arabic}</Text>
                </Springy>
              );
            })}
          </View>
        </>
      ) : surah ? (
        <>
          <Cover
            key={surah.number}
            arabic={surah.name_arabic}
            title={surah.name_simple}
            body={[
              surah.name_translated,
              t('shelf.ayahs', { count: surah.available_ayahs }),
              pagesOf(surah.number, surah.available_ayahs, t),
            ]
              .filter(Boolean)
              .join(' · ')}
          />
          <Picker
            key={`p${surah.number}`}
            surah={surah.number}
            count={surah.available_ayahs}
            startAt={m?.[3] && !picked ? Number(m[3]) : (picked?.from ?? 1)}
            exact={!!m?.[3] && !picked}
          />
        </>
      ) : null}
    </ScrollView>
  );
}

function pagesOf(
  s: number,
  count: number,
  t: (k: string, o: Record<string, unknown>) => string,
): string {
  const from = pageOfSurah(s);
  const to = pageOfAyah(`${s}:${count}`) ?? from;
  return t('shelf.pages', { count: to - from + 1, from, to });
}

/** The cover swings open as the sheet arrives. */
function Cover({ arabic, title, body }: { arabic: string; title: string; body: string }) {
  const c = useTheme();
  const still = useReduceMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) v.setValue(1);
    else springTo(v, 1).start();
  }, [still, v]);
  return (
    <Animated.View
      style={[
        styles.cover,
        {
          backgroundColor: c.hero,
          borderColor: c.brandAccent,
          transform: [
            { perspective: 900 },
            { rotateX: v.interpolate({ inputRange: [0, 1], outputRange: ['28deg', '0deg'] }) },
            { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
          ],
        },
      ]}
    >
      <Ornament size={190} color={c.onHero} opacity={0.08} style={styles.ornament} />
      <Text allowFontScaling={false} style={[styles.arabic, { color: c.onHero }]}>
        {arabic}
      </Text>
      <Txt variant="headline" color={c.onHero} accessibilityRole="header">
        {title}
      </Txt>
      <Txt variant="caption" color={c.onHero} style={{ textAlign: 'center', opacity: 0.92 }}>
        {body}
      </Txt>
    </Animated.View>
  );
}

function Picker({
  surah,
  count,
  startAt,
  exact,
}: {
  surah: number;
  count: number;
  startAt: number;
  exact: boolean;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const qc = useQueryClient();
  const parts = sections(count);
  const first = Math.max(
    0,
    parts.findIndex(([a, b]) => startAt >= a && startAt <= b),
  );
  const [r, setR] = useState(() =>
    exact ? { from: startAt, to: startAt } : { from: startAt, to: parts[first]![1] },
  );
  const range = `${surah}:${r.from}-${surah}:${r.to}`;
  const step = (end: 'from' | 'to', by: number) => {
    tick();
    setR((x) => moveRange(x, end, by, count));
  };
  const recite = (tab: 'recite' | 'listen') =>
    router.replace({ pathname: '/recite/[range]', params: { range, tab } });
  const plan = useMutation({
    mutationFn: () => api.createPlan(`${surah}:${r.from}`, `${surah}:${r.to}`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['plans'] });
      router.back();
      toast(t('mushaf.planAdded', { range: `${surah}:${r.from}–${r.to}` }));
    },
    onError: (e) =>
      toast(e instanceof ApiError && e.status === 409 ? t('hifz.tooManyPlans') : t('ask.failed')),
  });

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={[styles.panel, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Txt variant="label" color={c.accentText} style={styles.caps}>
          {t('shelf.choose')}
        </Txt>
        <View style={styles.steppers}>
          <Stepper label={t('shelf.from')} value={r.from} onStep={(by) => step('from', by)} />
          <Stepper label={t('shelf.to')} value={r.to} onStep={(by) => step('to', by)} />
        </View>
        {parts.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.bleed}
            contentContainerStyle={styles.chips}
          >
            {count <= MAX_RECITE ? (
              <Chip
                label={t('shelf.whole')}
                selected={r.from === 1 && r.to === count}
                onPress={() => {
                  tick();
                  setR({ from: 1, to: count });
                }}
              />
            ) : null}
            {[...parts.slice(first), ...parts.slice(0, first)].map(([a, b]) => (
              <Chip
                key={a}
                label={`${a}–${b}`}
                selected={r.from === a && r.to === b}
                onPress={() => {
                  tick();
                  setR({ from: a, to: b });
                }}
              />
            ))}
          </ScrollView>
        ) : null}
      </View>
      <Button
        testID="book-recite"
        icon={<Mic size={20} color={c.onPrimary} />}
        label={
          r.from === r.to
            ? t('shelf.reciteAyah', { from: r.from })
            : t('shelf.reciteAyahs', { from: r.from, to: r.to })
        }
        onPress={() => recite('recite')}
      />
      <View style={styles.actions}>
        <Action
          icon={<Headphones size={22} color={c.primary} />}
          label={t('shelf.listen')}
          onPress={() => recite('listen')}
        />
        <Action
          icon={<BookOpen size={22} color={c.primary} />}
          label={t('shelf.read')}
          onPress={() => goTo(pageOfAyah(`${surah}:${r.from}`) ?? pageOfSurah(surah))}
        />
        <Action
          icon={<BookmarkPlus size={22} color={c.primary} />}
          label={t('mushaf.memorise')}
          busy={plan.isPending}
          onPress={() => plan.mutate()}
        />
      </View>
    </View>
  );
}

function Action({
  icon,
  label,
  busy,
  onPress,
}: {
  icon: React.ReactNode;
  label: string;
  busy?: boolean;
  onPress: () => void;
}) {
  const c = useTheme();
  return (
    <Springy
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: !!busy }}
      disabled={busy}
      onPress={onPress}
      style={[styles.action, { backgroundColor: c.surface, borderColor: c.border }]}
    >
      {icon}
      <Txt variant="label">{label}</Txt>
    </Springy>
  );
}

/** − 12 +, one ayah at a time; hold to run through them, faster the longer you hold. */
function Stepper({
  label,
  value,
  onStep,
}: {
  label: string;
  value: number;
  onStep: (by: number) => void;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const step = useRef(onStep);
  useEffect(() => {
    step.current = onStep;
  });
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  const run = (by: number, wait = 160) => {
    step.current(by);
    timer.current = setTimeout(() => run(by, Math.max(45, wait * 0.9)), wait);
  };
  const button = (by: 1 | -1) => (
    <Springy
      accessibilityRole="button"
      accessibilityLabel={t(by < 0 ? 'shelf.less' : 'shelf.more', { what: label })}
      onPress={() => onStep(by)}
      onLongPress={() => run(by)}
      delayLongPress={280}
      onPressOut={stop}
      style={[styles.stepBtn, { backgroundColor: c.container }]}
    >
      {by < 0 ? (
        <Minus size={18} color={c.onContainer} />
      ) : (
        <Plus size={18} color={c.onContainer} />
      )}
    </Springy>
  );
  return (
    <View style={styles.stepper}>
      <Txt variant="caption" muted>
        {label}
      </Txt>
      <View style={styles.stepRow}>
        {button(-1)}
        <Txt variant="title" accessibilityLiveRegion="polite" style={styles.stepValue}>
          {value}
        </Txt>
        {button(1)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.lg, paddingTop: spacing.xl, gap: spacing.lg },
  cover: {
    borderRadius: radii.xl,
    borderWidth: 1.5,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    gap: spacing.xs,
    overflow: 'hidden',
  },
  ornament: { position: 'absolute', right: -50, top: -50 },
  arabic: { fontFamily: typography.family.arabicUi, fontSize: 40, lineHeight: 72 },
  caps: { textTransform: 'uppercase', letterSpacing: 1.2 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    minHeight: 60,
  },
  itemArabic: { fontFamily: typography.family.arabicUi, fontSize: 20 },
  panel: { borderWidth: 1, borderRadius: radii.xl, padding: spacing.lg, gap: spacing.md },
  steppers: { flexDirection: 'row', gap: spacing.md },
  stepper: { flex: 1, gap: spacing.xs, alignItems: 'center' },
  stepRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  stepBtn: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: TOUCH / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: { flex: 1, textAlign: 'center', fontVariant: ['tabular-nums'] },
  bleed: { marginHorizontal: -spacing.lg },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  actions: { flexDirection: 'row', gap: spacing.md },
  action: {
    flex: 1,
    minHeight: 76,
    borderWidth: 1,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
});
