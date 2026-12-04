import type { Ayah, Card, CardLayer, Citation } from '@tadabbur/shared-types';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useCommit } from '@/api/user';
import { usePrefs } from '@/store/prefs';
import { radii, spacing, useTheme } from '@/theme';

import { AskBox } from './AskBox';
import { Badge, GradingBadge } from './Badge';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { QuranText } from './QuranText';
import { ReportIssue } from './ReportIssue';
import { SegmentedTabs } from './SegmentedTabs';
import { ShareCard } from './ShareCard';
import { toast } from './Toast';
import { Txt } from './Txt';
import { WordToken } from './WordToken';

type Tab = 'meaning' | 'context' | 'lessons' | 'liveIt';

/**
 * Tadabbur Card (§12.5.4): Meaning · Context · Lessons · Live it. Each sentence carries numbered
 * source markers that open the Sources list, so every visible sentence has a source (§15).
 */
export function TadabburCard({
  ayah,
  card,
  compact,
}: {
  ayah: Ayah;
  card: Card | null | undefined;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const [tab, setTab] = useState<Tab>('meaning');
  const [word, setWord] = useState<number | null>(null);
  const [showSources, setShowSources] = useState(false);
  const commit = useCommit();
  const kidMode = usePrefs((s) => s.kidMode);

  // Number each distinct source once, in order of first use, across the whole card.
  const sources = useMemo(() => {
    const list: Citation[] = [];
    if (card) {
      for (const layer of [card.meaning, card.context, card.lessons, card.action, card.teach]) {
        layer?.sentences.forEach((s) =>
          s.citations.forEach((ci) => {
            if (!list.some((x) => sameSource(x, ci))) list.push(ci);
          }),
        );
      }
    }
    return list;
  }, [card]);
  const indexOf = (ci: Citation) => sources.findIndex((x) => sameSource(x, ci)) + 1;

  const en = ayah.translations.find((x) => x.language === 'en');
  const ha = ayah.translations.find((x) => x.language === 'ha');

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Txt variant="label" muted>
          {ayah.verse_key}
        </Txt>
        {card?.is_sample ? <Badge tone="sample" icon="⚠" label={t('sample')} /> : null}
      </View>

      <QuranText>{ayah.text_uthmani}</QuranText>
      {en ? (
        <View style={styles.translation}>
          <Txt>{en.text}</Txt>
          <Txt variant="caption" muted>
            {t('reader.translation', { name: en.source_name })}
          </Txt>
        </View>
      ) : null}
      {ha ? (
        <View style={styles.translation}>
          <Txt accessibilityLanguage="ha">{ha.text}</Txt>
          <Txt variant="caption" muted>
            {t('reader.translation', { name: ha.source_name })}
          </Txt>
        </View>
      ) : null}

      {!compact && ayah.words?.length ? (
        <View style={{ gap: spacing.sm }}>
          <Txt variant="label" muted>
            {t('card.words')}
          </Txt>
          <ScrollView
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.words}
            // Words read right-to-left, so the row runs right-to-left too.
            style={{ transform: [{ scaleX: -1 }] }}
          >
            {ayah.words.map((w) => (
              <View key={w.position} style={{ transform: [{ scaleX: -1 }] }}>
                <WordToken
                  text={w.text_uthmani}
                  gloss={w.translation_en}
                  selected={word === w.position}
                  onPress={() => setWord(word === w.position ? null : w.position)}
                />
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {!card ? (
        <>
          <EmptyState title={t('card.comingSoonTitle')} body={t('card.comingSoon')} />
          {/* Ask answers from the tafsir passages, so it works before a card is published. */}
          {!compact && !kidMode ? <AskBox verseKey={ayah.verse_key} /> : null}
        </>
      ) : (
        <>
          <SegmentedTabs<Tab>
            value={tab}
            onChange={setTab}
            options={[
              { key: 'meaning', label: t('card.meaning') },
              { key: 'context', label: t('card.context') },
              { key: 'lessons', label: t('card.lessons') },
              { key: 'liveIt', label: t('card.liveIt') },
            ]}
          />
          <View style={[styles.panel, { backgroundColor: c.surface, borderColor: c.border }]}>
            {tab === 'meaning' && <Sentences layer={card.meaning} indexOf={indexOf} />}
            {tab === 'context' && (
              <View style={{ gap: spacing.md }}>
                {card.context?.period ? (
                  <Badge icon="◷" label={`${t('card.period')}: ${card.context.period}`} />
                ) : null}
                <Sentences layer={card.context} indexOf={indexOf} />
                {card.context?.occasion ? (
                  <View style={{ gap: spacing.xs }}>
                    <Txt>{card.context.occasion}</Txt>
                    {card.context.occasion_grading ? (
                      <GradingBadge grading={card.context.occasion_grading as never} />
                    ) : null}
                  </View>
                ) : card.context?.no_occasion_message ? (
                  <View style={[styles.note, { borderColor: c.border }]}>
                    <Txt muted>ⓘ {card.context.no_occasion_message}</Txt>
                  </View>
                ) : null}
              </View>
            )}
            {tab === 'lessons' && <Sentences layer={card.lessons} indexOf={indexOf} bullets />}
            {tab === 'liveIt' && (
              <View style={{ gap: spacing.md }}>
                <Sentences layer={card.action} indexOf={indexOf} />
                {card.commit_action ? (
                  <Button
                    testID="card-commit"
                    label={commit.isSuccess ? `✓ ${t('card.commitDone')}` : t('card.commit')}
                    loading={commit.isPending}
                    disabled={commit.isSuccess}
                    accessibilityHint={card.commit_action.text}
                    onPress={() => {
                      const action = card.commit_action;
                      if (!action) return;
                      commit.mutate(
                        { actionId: action.id, text: action.text },
                        {
                          onSuccess: (r) =>
                            toast(
                              r.reminded
                                ? t('card.committedAt', {
                                    time: r.at.toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    }),
                                  })
                                : t('card.committedNoReminder'),
                            ),
                          onError: () => toast(t('card.commitFailed')),
                        },
                      );
                    }}
                  />
                ) : null}
                {card.teach?.sentences.length ? (
                  <View style={[styles.note, { borderColor: c.secondary }]}>
                    <Txt variant="label">{t('card.teach')}</Txt>
                    <Sentences layer={card.teach} indexOf={indexOf} />
                  </View>
                ) : null}
              </View>
            )}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showSources }}
            onPress={() => setShowSources((v) => !v)}
            style={styles.sourcesToggle}
          >
            <Txt variant="label" color={c.primary}>
              {showSources ? '▾' : '▸'} {t('card.sources')} ({sources.length})
            </Txt>
          </Pressable>
          {showSources ? (
            <View style={{ gap: spacing.sm }}>
              {sources.map((s, i) => (
                <View key={`${s.source_name}-${s.display_ref}`} style={styles.sourceRow}>
                  <Txt variant="label">[{i + 1}]</Txt>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt>{s.display_ref}</Txt>
                    <Txt variant="caption" muted>
                      {s.attribution}
                    </Txt>
                    {s.grading ? <GradingBadge grading={s.grading} /> : null}
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          {!compact ? (
            <View style={{ gap: spacing.md }}>
              {!kidMode ? (
                <ShareCard ayah={ayah} teachLine={card.teach?.sentences[0]?.text ?? null} />
              ) : null}
              {!kidMode ? <AskBox verseKey={ayah.verse_key} /> : null}
              <ReportIssue reflectionId={card.meaning?.id ?? card.lessons?.id} />
            </View>
          ) : null}
        </>
      )}
      <Txt variant="caption" muted>
        {t('attribution')}
      </Txt>
    </View>
  );
}

const sameSource = (a: Citation, b: Citation) =>
  a.display_ref === b.display_ref && a.source_name === b.source_name;

function Sentences({
  layer,
  indexOf,
  bullets,
}: {
  layer: CardLayer | null | undefined;
  indexOf: (c: Citation) => number;
  bullets?: boolean;
}) {
  const c = useTheme();
  if (!layer?.sentences.length) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      {layer.sentences.map((s, i) => (
        <Txt key={i} variant="bodyStrong" style={{ lineHeight: 26 }}>
          {bullets ? '•  ' : ''}
          {s.text}{' '}
          <Txt variant="caption" color={c.primary}>
            {s.citations.map((ci) => `[${indexOf(ci)}]`).join('')}
          </Txt>
        </Txt>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.lg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  translation: { gap: spacing.xs },
  words: { gap: spacing.xs, paddingVertical: spacing.xs },
  panel: { borderWidth: 1, borderRadius: radii.lg, padding: spacing.lg, minHeight: 120 },
  note: { borderWidth: 1, borderRadius: radii.md, padding: spacing.md, gap: spacing.xs },
  sourcesToggle: { minHeight: 44, justifyContent: 'center' },
  sourceRow: { flexDirection: 'row', gap: spacing.sm },
});
