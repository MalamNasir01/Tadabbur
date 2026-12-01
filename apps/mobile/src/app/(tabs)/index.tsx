import { useQuery } from '@tanstack/react-query';
import { useNetworkState } from 'expo-network';
import { router } from 'expo-router';
// Per-icon imports keep the bundle small (Metro does not tree-shake barrels).
import Settings from 'lucide-react-native/icons/settings';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useDailyAyah } from '@/api/hooks';
import { api } from '@/api/client';
import { useMyActions } from '@/api/user';
import { AyahLoader } from '@/components/AyahLoader';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { QuranText } from '@/components/QuranText';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { spacing, useTheme } from '@/theme';

/** Today (§12.5.2): never more than two taps to the next likely action. */
export default function TodayScreen() {
  const { t } = useTranslation();
  const c = useTheme();
  const net = useNetworkState();
  const daily = useDailyAyah();
  const mine = useMyActions();
  const review = useQuery({ queryKey: ['review-queue'], queryFn: api.reviewQueue, retry: false });
  const nextDue = review.data?.items.find((i) => new Date(i.due_at) <= new Date());
  const offline = net.isInternetReachable === false;
  const en = daily.data?.translations.find((x) => x.language === 'en');

  return (
    <Screen>
      <View style={styles.header}>
        <Txt variant="headline" accessibilityRole="header">
          {t('today.greeting')}
        </Txt>
        <Pressable
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel={t('today.openSettings')}
          hitSlop={10}
          style={[styles.avatar, { backgroundColor: c.container }]}
        >
          <Settings size={22} color={c.onContainer} />
        </Pressable>
      </View>

      {offline ? (
        <View style={[styles.offline, { borderColor: c.border }]}>
          <Txt variant="label">⊘ {t('today.offline')}</Txt>
        </View>
      ) : null}

      <Card>
        <Txt variant="label" color={c.secondary}>
          {t('today.todaysAyah')}
        </Txt>
        {daily.isLoading ? <AyahLoader /> : null}
        {daily.isError ? (
          <EmptyState
            title={t('today.apiDown')}
            actionLabel={t('common.retry')}
            onAction={() => void daily.refetch()}
          />
        ) : null}
        {daily.data ? (
          <>
            <QuranText>{daily.data.text_uthmani}</QuranText>
            {en ? <Txt>{en.text}</Txt> : null}
            <Txt variant="caption" muted>
              {daily.data.verse_key}
              {en ? ` · ${en.source_name}` : ''}
            </Txt>
            <Button
              testID="today-reflect"
              label={t('today.reflect')}
              onPress={() =>
                router.push({ pathname: '/card/[key]', params: { key: daily.data.verse_key } })
              }
            />
          </>
        ) : null}
      </Card>

      <Card>
        <Txt variant="title">
          {mine.data?.length ? t('today.myActions') : t('today.actionTitle')}
        </Txt>
        {mine.data?.length ? (
          mine.data.slice(0, 3).map((a) => (
            <View key={a.id} style={{ gap: 2 }}>
              <Txt>☐ {a.action?.text}</Txt>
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
          ))
        ) : (
          <Txt muted>{t('today.actionEmpty')}</Txt>
        )}
      </Card>

      <View style={styles.row}>
        <Card style={{ flex: 1 }}>
          <Txt variant="label">{t('today.hifzTitle')}</Txt>
          <Txt variant="caption" muted>
            {t('today.hifzBody')}
          </Txt>
        </Card>
        <Card
          style={{ flex: 1 }}
          onPress={
            nextDue
              ? () =>
                  router.push({
                    pathname: '/recite/[range]',
                    params: { range: `${nextDue.verse_key}-${nextDue.verse_key}` },
                  })
              : undefined
          }
          accessibilityLabel={t('today.revision')}
        >
          <Txt variant="label">{t('today.revision')}</Txt>
          <Txt variant="caption" muted>
            {review.data?.due_count
              ? t('today.revisionDue', {
                  count: review.data.due_count,
                  key: nextDue?.verse_key ?? '',
                })
              : t('today.revisionNone')}
          </Txt>
        </Card>
      </View>
      <Txt variant="caption" muted>
        {t('attribution')}
      </Txt>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offline: { borderWidth: 1, borderRadius: 10, padding: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md },
});
