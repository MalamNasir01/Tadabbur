import { useQueries } from '@tanstack/react-query';
import type { Ayah } from '@tadabbur/shared-types';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { api } from '@/api/client';
import { useLangs } from '@/api/hooks';
import { AyahLoader } from '@/components/AyahLoader';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { QuranText } from '@/components/QuranText';
import { Screen } from '@/components/Screen';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { Txt } from '@/components/Txt';
import { WordToken, type WordStatus } from '@/components/WordToken';
import { ayahAudioUrl, parseRange, RECITER } from '@/lib/quranAudio';
import { canCaptureLive, playClipInto, startMic, type Capture } from '@/lib/recite/capture';
import { RecitationClient, type ServerEvent } from '@/lib/recite/client';
import { usePrefs } from '@/store/prefs';
import { radii, spacing, useTheme } from '@/theme';

type Tab = 'listen' | 'understand' | 'recite';

function keysBetween(start: string, end: string): string[] {
  const [s, a] = start.split(':').map(Number);
  const [, b] = end.split(':').map(Number);
  return Array.from({ length: (b ?? a!) - a! + 1 }, (_, i) => `${s}:${a! + i}`);
}

/** Listen → Understand first → Recite (§12.5.5). */
export default function ReciteScreen() {
  const { t } = useTranslation();
  const { range, plan, assignment } = useLocalSearchParams<{
    range: string;
    plan?: string;
    assignment?: string;
  }>();
  const [start, end] = parseRange(range);
  const keys = useMemo(() => keysBetween(start, end), [start, end]);
  const langs = useLangs();
  const ayahs = useQueries({
    queries: keys.map((k) => ({ queryKey: ['ayah', k, langs], queryFn: () => api.ayah(k, langs) })),
  });
  const loaded = ayahs.every((q) => q.data);
  const data = ayahs.map((q) => q.data).filter((a): a is Ayah => !!a);
  const [tab, setTab] = useState<Tab>('listen');

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: `${start} – ${end}` }} />
      <SegmentedTabs<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { key: 'listen', label: t('hifz.listen') },
          { key: 'understand', label: t('hifz.understand') },
          { key: 'recite', label: t('hifz.recite') },
        ]}
      />
      {!loaded ? <AyahLoader /> : null}
      {loaded && tab === 'listen' ? <Listen ayahs={data} /> : null}
      {loaded && tab === 'understand' ? (
        <Understand ayahs={data} onReady={() => setTab('recite')} />
      ) : null}
      {loaded && tab === 'recite' ? (
        <Recite ayahs={data} start={start} end={end} planId={plan} assignmentId={assignment} />
      ) : null}
    </Screen>
  );
}

function Listen({ ayahs }: { ayahs: Ayah[] }) {
  const { t } = useTranslation();
  const c = useTheme();
  const [repeat, setRepeat] = useState(3);
  const [current, setCurrent] = useState<number | null>(null);
  const player = useRef<AudioPlayer | null>(null);
  const lowData = usePrefs((s) => s.lowData);

  const stop = () => {
    player.current?.remove();
    player.current = null;
    setCurrent(null);
  };
  useEffect(() => stop, []);

  const play = (i = 0, round = 1) => {
    if (i >= ayahs.length) {
      if (round < repeat) play(0, round + 1);
      else stop();
      return;
    }
    player.current?.remove();
    const p = createAudioPlayer({ uri: ayahAudioUrl(ayahs[i]!.verse_key) });
    player.current = p;
    setCurrent(i);
    p.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish) play(i + 1, round);
    });
    p.play();
  };

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={styles.row}>
        <Txt variant="label">{t('hifz.repeat')}</Txt>
        {[1, 3, 5, 10].map((n) => (
          <Chip key={n} label={`×${n}`} selected={repeat === n} onPress={() => setRepeat(n)} />
        ))}
      </View>
      {lowData ? (
        <Txt variant="caption" muted>
          ⓘ {t('hifz.lowData')}
        </Txt>
      ) : null}
      <Button
        label={current === null ? `▶ ${t('hifz.play')}` : `■ ${t('hifz.stop')}`}
        onPress={() => (current === null ? play() : stop())}
      />
      {ayahs.map((a, i) => (
        <View
          key={a.verse_key}
          style={[
            styles.ayah,
            {
              borderColor: current === i ? c.secondary : c.border,
              backgroundColor: current === i ? c.container : c.surface,
            },
          ]}
        >
          <Txt variant="caption" muted>
            {a.verse_key}
          </Txt>
          <QuranText>{a.text_uthmani}</QuranText>
        </View>
      ))}
      <Txt variant="caption" muted>
        {t('hifz.reciterCredit', { name: RECITER.name })} · {t('attribution')}
      </Txt>
    </View>
  );
}

function Understand({ ayahs, onReady }: { ayahs: Ayah[]; onReady: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={{ gap: spacing.md }}>
      <Txt variant="title">{t('hifz.understandTitle')}</Txt>
      {ayahs.map((a) => (
        <Card
          key={a.verse_key}
          onPress={() => router.push({ pathname: '/card/[key]', params: { key: a.verse_key } })}
        >
          <Txt variant="caption" muted>
            {a.verse_key}
            {a.has_card ? ` · ✦ ${t('reader.hasCard')}` : ''}
          </Txt>
          {a.translations.map((tr) => (
            <Txt key={tr.resource_id}>{tr.text}</Txt>
          ))}
        </Card>
      ))}
      <Button label={t('hifz.readyToRecite')} onPress={onReady} />
    </View>
  );
}

interface Revealed {
  status: WordStatus;
  heard: string | null;
}

function Recite({
  ayahs,
  start,
  end,
  planId,
  assignmentId,
}: {
  ayahs: Ayah[];
  start: string;
  end: string;
  planId?: string;
  assignmentId?: string;
}) {
  const { t } = useTranslation();
  const c = useTheme();
  const words = useMemo(
    () => ayahs.flatMap((a) => (a.words ?? []).map((w) => ({ ...w, verse_key: a.verse_key }))),
    [ayahs],
  );
  const [explained, setExplained] = useState(false);
  const [state, setState] = useState<'idle' | 'connecting' | 'live' | 'paused' | 'finishing'>(
    'idle',
  );
  const [revealed, setRevealed] = useState<Record<number, Revealed>>({});
  const [extras, setExtras] = useState(0);
  const [peek, setPeek] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const client = useRef<RecitationClient | null>(null);
  const capture = useRef<Capture | null>(null);
  const sessionId = useRef<string | null>(null);

  const onEvent = (e: ServerEvent) => {
    if (e.type === 'ready') setState('live');
    if (e.type === 'word') {
      if (e.status === 'extra' || e.index === null) setExtras((n) => n + 1);
      else {
        setRevealed((r) => ({ ...r, [e.index as number]: { status: e.status, heard: e.heard } }));
        if (e.status === 'correct' && Platform.OS === 'ios')
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    }
    if (e.type === 'error') setError(e.code === 'not_ready' ? t('hifz.gettingReady') : e.message);
    if (e.type === 'summary' && sessionId.current) {
      if (Platform.OS !== 'web')
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace({
        pathname: '/report/[id]',
        params: assignmentId
          ? { id: sessionId.current, assignment: assignmentId }
          : { id: sessionId.current },
      });
    }
  };

  const begin = async (source: 'mic' | 'demo') => {
    setError(null);
    setRevealed({});
    setExtras(0);
    setState('connecting');
    try {
      const ticket = await api.startSession(start, end, planId);
      sessionId.current = ticket.session_id;
      const cl = new RecitationClient(
        ticket.session_id,
        ticket.token,
        ticket.ws_url,
        onEvent,
        (reason) => {
          if (reason) setError(reason);
        },
      );
      cl.connect();
      client.current = cl;
      const sink = (chunk: Int16Array) => cl.sendPcm(chunk);
      if (source === 'mic') capture.current = await startMic(sink);
      else {
        // Demo: stream each ayah's recitation in turn, then finish.
        const playAll = async (i: number): Promise<void> => {
          if (i >= ayahs.length) return finish();
          capture.current = await playClipInto(
            ayahAudioUrl(ayahs[i]!.verse_key),
            sink,
            () => void playAll(i + 1),
          );
        };
        await playAll(0);
      }
    } catch (e) {
      setState('idle');
      capture.current?.stop();
      client.current?.close();
      const msg = String(e instanceof Error ? e.message : e);
      setError(
        msg === 'needs-dev-build'
          ? t('hifz.needsDevBuild')
          : msg === 'mic-denied'
            ? t('journal.micDenied')
            : t('hifz.couldNotStart'),
      );
    }
  };

  const finish = () => {
    capture.current?.stop();
    setState('finishing');
    client.current?.stop();
  };
  useEffect(
    () => () => {
      capture.current?.stop();
      client.current?.close();
    },
    [],
  );

  if (!explained) {
    return (
      <Card>
        <Txt variant="title">🎙 {t('hifz.micTitle')}</Txt>
        <Txt>{t('hifz.micBody')}</Txt>
        <Button label={t('common.continue')} onPress={() => setExplained(true)} />
      </Card>
    );
  }

  const done = Object.keys(revealed).length;
  return (
    <View style={{ gap: spacing.lg }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('hifz.peek')}
        onPressIn={() => setPeek(true)}
        onPressOut={() => setPeek(false)}
        style={[styles.board, { borderColor: c.border, backgroundColor: c.surface }]}
      >
        <View style={styles.words}>
          {words.map((w, i) => {
            const r = revealed[i];
            if (r || peek) {
              return (
                <WordToken
                  key={i}
                  text={w.text_uthmani}
                  status={r?.status ?? 'idle'}
                  gloss={r?.status === 'wrong' ? r.heard : null}
                />
              );
            }
            return (
              <View
                key={i}
                accessible={false}
                style={[
                  styles.hidden,
                  { backgroundColor: c.container, width: 24 + w.text_uthmani.length * 7 },
                ]}
              />
            );
          })}
        </View>
      </Pressable>
      <Txt variant="caption" muted>
        {t('hifz.progress', { done, total: words.length })}
        {extras ? ` · ${t('hifz.extras', { count: extras })}` : ''} · {t('hifz.peekHint')}
      </Txt>
      {error ? <Txt color={c.feedback.wrong}>✕ {error}</Txt> : null}

      {state === 'idle' ? (
        <View style={{ gap: spacing.sm }}>
          <Button
            testID="recite-start"
            label={`● ${t('hifz.start')}`}
            disabled={!canCaptureLive}
            onPress={() => void begin('mic')}
          />
          {!canCaptureLive ? (
            <Txt variant="caption" muted>
              ⓘ {t('hifz.needsDevBuild')}
            </Txt>
          ) : null}
          {__DEV__ && Platform.OS === 'web' ? (
            <Button
              kind="secondary"
              label={t('hifz.demo', { name: RECITER.name })}
              onPress={() => void begin('demo')}
            />
          ) : null}
        </View>
      ) : state === 'connecting' || state === 'finishing' ? (
        <AyahLoader />
      ) : (
        <View style={styles.row}>
          <Button
            kind="secondary"
            label={state === 'paused' ? `▶ ${t('hifz.resume')}` : `❚❚ ${t('hifz.pause')}`}
            onPress={async () => {
              if (state === 'paused') {
                capture.current = await startMic((ch) => client.current?.sendPcm(ch));
                setState('live');
              } else {
                capture.current?.stop();
                setState('paused');
              }
            }}
          />
          <View style={{ flex: 1 }}>
            <Button testID="recite-finish" label={`✓ ${t('hifz.finish')}`} onPress={finish} />
          </View>
        </View>
      )}
      <Txt variant="caption" muted>
        {t('hifz.privacy')}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  ayah: { borderWidth: 1, borderRadius: radii.lg, padding: spacing.md, gap: spacing.xs },
  board: { borderWidth: 1, borderRadius: radii.lg, padding: spacing.md, minHeight: 160 },
  words: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: spacing.xs, alignItems: 'center' },
  hidden: { height: 34, borderRadius: radii.md, margin: 4 },
});
