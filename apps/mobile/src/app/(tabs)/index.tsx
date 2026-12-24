import { useQuery } from '@tanstack/react-query';
import { palette } from '@tadabbur/design-tokens';
import { useNetworkState } from 'expo-network';
import { router } from 'expo-router';
// Per-icon imports keep the bundle small (Metro does not tree-shake barrels).
import BookOpen from 'lucide-react-native/icons/book-open';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import Circle from 'lucide-react-native/icons/circle';
import Mic from 'lucide-react-native/icons/mic';
import NotebookPen from 'lucide-react-native/icons/notebook-pen';
import RefreshCcw from 'lucide-react-native/icons/refresh-ccw';
import Settings from 'lucide-react-native/icons/settings';
import WifiOff from 'lucide-react-native/icons/wifi-off';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useDailyAyah } from '@/api/hooks';
import { api } from '@/api/client';
import { useMyActions } from '@/api/user';
import { AyahLoader } from '@/components/AyahLoader';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Logo } from '@/components/Logo';
import { Ornament } from '@/components/Ornament';
import { QuranText } from '@/components/QuranText';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { hijriDate, partOfDay } from '@/lib/dates';
import { usePrefs } from '@/store/prefs';
import { radii, spacing, useTheme } from '@/theme';

/** Today (§12.5.2): never more than two taps to the next likely action. */
export default function TodayScreen() {
  const { t, i18n } = useTranslation();
  const c = useTheme();
  const net = useNetworkState();
  const kidMode = usePrefs((s) => s.kidMode);
  const daily = useDailyAyah();
  const mine = useMyActions();
  const plans = useQuery({ queryKey: ['plans'], queryFn: api.plans, retry: false });
  const review = useQuery({ queryKey: ['review-queue'], queryFn: api.reviewQueue, retry: false });
  const nextDue = review.data?.items.find((i) => new Date(i.due_at) <= new Date());
  const offline = net.isInternetReachable === false;
  const en = daily.data?.translations.find((x) => x.language === 'en');
  const plan = plans.data?.[0];
  const hijri = hijriDate(new Date(), i18n.language);

  const openPlan = () =>
    plan
      ? router.push({
          pathname: '/recite/[range]',
          params: { range: `${plan.ayah_start}-${plan.ayah_end}`, plan: plan.id },
        })
      : router.push('/hifz');

  return (
    <Screen>
      <View style={styles.header}>
        <Logo size={52} />
        <View style={{ flex: 1, gap: 2 }}>
          {hijri ? (
            <Txt variant="label" color={c.accentText}>
              {hijri}
            </Txt>
          ) : null}
          <Txt variant="headline" accessibilityRole="header">
            {kidMode ? t('today.greetingKid') : t('today.greeting')}
          </Txt>
          <Txt muted>{t(`today.partOfDay.${partOfDay(new Date())}`)}</Txt>
        </View>
        <Pressable
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel={t('today.openSettings')}
          hitSlop={10}
          style={[styles.avatar, { backgroundColor: c.surface, borderColor: c.border }]}
        >
          <Settings size={22} color={c.text} />
        </Pressable>
      </View>

      {offline ? (
        <View style={[styles.offline, { backgroundColor: c.container }]}>
          <WifiOff size={18} color={c.onContainer} />
          <Txt variant="label" color={c.onContainer} style={{ flex: 1 }}>
            {t('today.offline')}
          </Txt>
        </View>
      ) : null}

      {/* Today's ayah: the heart of the screen. */}
      <View style={[styles.hero, { backgroundColor: c.hero }]}>
        <Ornament size={220} color={c.onHero} opacity={0.07} style={styles.heroOrnament} />
        <View style={styles.heroLabel}>
          <View style={[styles.dot, { backgroundColor: c.brandAccent }]} />
          <Txt variant="label" color={c.onHero} style={styles.caps}>
            {t('today.todaysAyah')}
          </Txt>
        </View>
        {daily.isLoading ? <AyahLoader color={c.onHero} /> : null}
        {daily.isError ? (
          <View style={{ backgroundColor: c.surface, borderRadius: radii.lg }}>
            <EmptyState
              title={t('today.apiDown')}
              actionLabel={t('common.retry')}
              onAction={() => void daily.refetch()}
            />
          </View>
        ) : null}
        {daily.data ? (
          <>
            <QuranText style={{ color: c.onHero }}>{daily.data.text_uthmani}</QuranText>
            {en ? (
              <Txt color={c.onHero} style={{ opacity: 0.92 }}>
                {en.text}
              </Txt>
            ) : null}
            <Txt variant="caption" color={c.onHero} style={{ opacity: 0.8 }}>
              {daily.data.verse_key}
              {en ? ` · ${en.source_name}` : ''}
            </Txt>
            <Button
              testID="today-reflect"
              kind="accent"
              icon={<BookOpen size={18} color={palette.ink} />}
              label={t('today.reflect')}
              onPress={() =>
                router.push({ pathname: '/card/[key]', params: { key: daily.data.verse_key } })
              }
            />
          </>
        ) : null}
      </View>

      <View style={styles.tiles}>
        <Tile
          icon={<Mic size={22} color={c.primary} />}
          title={t('today.hifzTitle')}
          body={plan ? `${plan.ayah_start} – ${plan.ayah_end}` : t('today.hifzStart')}
          onPress={openPlan}
        />
        <Tile
          icon={<RefreshCcw size={22} color={c.primary} />}
          title={t('today.revision')}
          body={
            review.data?.due_count
              ? t('today.revisionDue', {
                  count: review.data.due_count,
                  key: nextDue?.verse_key ?? '',
                })
              : t('today.revisionNone')
          }
          badge={review.data?.due_count || undefined}
          onPress={
            nextDue
              ? () =>
                  router.push({
                    pathname: '/recite/[range]',
                    params: { range: `${nextDue.verse_key}-${nextDue.verse_key}` },
                  })
              : () => router.push('/hifz')
          }
        />
      </View>

      <Card onPress={() => router.push('/journal')} accessibilityLabel={t('today.myActions')}>
        <View style={styles.cardHead}>
          <View style={[styles.iconWrap, { backgroundColor: c.container }]}>
            <NotebookPen size={20} color={c.primary} />
          </View>
          <Txt variant="title" style={{ flex: 1 }}>
            {mine.data?.length ? t('today.myActions') : t('today.actionTitle')}
          </Txt>
          <ChevronRight size={20} color={c.textMuted} />
        </View>
        {mine.data?.length ? (
          mine.data.slice(0, 3).map((a) => (
            <View key={a.id} style={styles.action}>
              <Circle size={20} color={c.brandAccent} />
              <View style={{ flex: 1, gap: 2 }}>
                <Txt>{a.action?.text}</Txt>
                {a.reminder_at ? (
                  <Txt variant="caption" muted>
                    {t('today.reminderAt', {
                      time: new Date(a.reminder_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      }),
                    })}
                  </Txt>
                ) : null}
              </View>
            </View>
          ))
        ) : (
          <Txt muted>{t('today.actionEmpty')}</Txt>
        )}
      </Card>

      <Txt variant="caption" muted style={{ textAlign: 'center' }}>
        {t('attribution')}
      </Txt>
    </Screen>
  );
}

function Tile({
  icon,
  title,
  body,
  badge,
  onPress,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  badge?: number;
  onPress: () => void;
}) {
  const c = useTheme();
  return (
    <Card style={{ flex: 1 }} onPress={onPress} accessibilityLabel={`${title}. ${body}`}>
      <View style={styles.cardHead}>
        <View style={[styles.iconWrap, { backgroundColor: c.container }]}>{icon}</View>
        {badge ? (
          <View style={[styles.badge, { backgroundColor: c.brandAccent }]}>
            <Txt variant="caption" color={palette.ink} style={{ fontWeight: '700' }}>
              {badge}
            </Txt>
          </View>
        ) : null}
      </View>
      <Txt variant="bodyStrong">{title}</Txt>
      <Txt variant="caption" muted>
        {body}
      </Txt>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offline: {
    borderRadius: radii.lg,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  hero: {
    borderRadius: radii.xl,
    padding: spacing.xl,
    gap: spacing.md,
    overflow: 'hidden',
  },
  heroOrnament: { position: 'absolute', right: -60, top: -60 },
  heroLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  caps: { textTransform: 'uppercase', letterSpacing: 1.2 },
  tiles: { flexDirection: 'row', gap: spacing.md },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    marginLeft: 'auto',
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
});
