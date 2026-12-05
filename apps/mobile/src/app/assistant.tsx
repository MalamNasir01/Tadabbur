import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import BookOpen from 'lucide-react-native/icons/book-open';
import Mic from 'lucide-react-native/icons/mic';
import SendHorizontal from 'lucide-react-native/icons/send-horizontal';
import Sparkles from 'lucide-react-native/icons/sparkles';
import Square from 'lucide-react-native/icons/square';
import X from 'lucide-react-native/icons/x';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api, ApiError, type AssistantAnswer, type AyahLink, type VoiceMatch } from '@/api/client';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Ornament } from '@/components/Ornament';
import { QuranText } from '@/components/QuranText';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { toast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { usePrefs } from '@/store/prefs';
import { radii, spacing, touchTarget, useTheme } from '@/theme';

type Mode = 'ask' | 'find';
type Turn = { id: number; question: string; answer?: AssistantAnswer; error?: string };

const FIND_MAX_S = 12; // a few words are enough; stop on our own after this
const FIND_MIN_S = 3;

/** The Quran assistant: ask (typed or spoken) about the whole Quran, or recite to find an ayah.
 *  Answers come only from tafsir with sources (§11.2); kid mode only has recite-to-find. */
export default function Assistant() {
  const { t } = useTranslation();
  const c = useTheme();
  const kid = usePrefs((s) => s.kidMode);
  const [mode, setMode] = useState<Mode>(kid ? 'find' : 'ask');

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={[styles.root, { backgroundColor: c.background }]}
    >
      <View style={styles.header}>
        <View style={[styles.logo, { backgroundColor: c.primary }]}>
          <Sparkles size={20} color={c.onPrimary} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt variant="title" accessibilityRole="header">
            {t('assistant.title')}
          </Txt>
          <Txt variant="caption" muted numberOfLines={2}>
            {kid ? t('assistant.kidOnlyFind') : t('assistant.subtitle')}
          </Txt>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          hitSlop={10}
          onPress={() => router.back()}
          style={[styles.round, { backgroundColor: c.container }]}
        >
          <X size={20} color={c.text} />
        </Pressable>
      </View>
      {!kid ? (
        <View style={styles.tabs}>
          <SegmentedTabs<Mode>
            value={mode}
            onChange={setMode}
            options={[
              { key: 'ask', label: t('assistant.tabAsk') },
              { key: 'find', label: t('assistant.tabFind') },
            ]}
          />
        </View>
      ) : null}
      {mode === 'ask' && !kid ? <AskChat /> : <FindByRecitation />}
    </SafeAreaView>
  );
}

/** Close the assistant, then open a screen (so Back returns to where the person was). */
function go(open: () => void) {
  router.back();
  setTimeout(open, 50);
}

/** Recording for both modes: m4a on the phone, sent once, never stored. */
function useRecording(maxSeconds?: number, onLimit?: { current: () => void }) {
  const { t } = useTranslation();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAt = useRef(0);
  useEffect(() => () => void (timer.current && clearInterval(timer.current)), []);

  const start = async (): Promise<boolean> => {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      toast(t('journal.micDenied'));
      return false;
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    startedAt.current = Date.now();
    setSeconds(0);
    timer.current = setInterval(() => {
      const s = Math.floor((Date.now() - startedAt.current) / 1000);
      setSeconds(s);
      if (maxSeconds && s >= maxSeconds) onLimit?.current();
    }, 250);
    setRecording(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    return true;
  };

  /** Stops and returns the file and its length in seconds (null if nothing was recorded). */
  const stop = async (): Promise<{ uri: string; seconds: number } | null> => {
    if (timer.current) clearInterval(timer.current);
    setRecording(false);
    const length = (Date.now() - startedAt.current) / 1000;
    try {
      await recorder.stop();
    } finally {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    }
    return recorder.uri ? { uri: recorder.uri, seconds: length } : null;
  };
  return { recording, seconds, start, stop };
}

function errorText(e: unknown, t: (k: string) => string): string {
  const status = e instanceof ApiError ? e.status : null;
  if (status === 429) return t('ask.tooMany');
  if (status === 403) return t('ask.kidMode');
  if (status === 0) return t('assistant.offline');
  return t('ask.failed');
}

// ------------------------------------------------------------------ ask

function AskChat() {
  const { t, i18n } = useTranslation();
  const c = useTheme();
  const [q, setQ] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [voice, setVoice] = useState<'idle' | 'writing'>('idle');
  const rec = useRecording();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [focused, setFocused] = useState(false);
  // When the keyboard opens, keep the latest message in sight just above the question box.
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () =>
      scroll.current?.scrollToEnd({ animated: true }),
    );
    return () => sub.remove();
  }, []);
  const nextId = useRef(1);

  const send = async (text: string) => {
    const question = text.trim();
    if (question.length < 3 || busy) return;
    const id = nextId.current++;
    setQ('');
    setBusy(true);
    setTurns((all) => [...all, { id, question }]);
    try {
      const answer = await api.assistantAsk(question, i18n.language);
      setTurns((all) => all.map((x) => (x.id === id ? { ...x, answer } : x)));
      if (!answer.refused) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      setTurns((all) => all.map((x) => (x.id === id ? { ...x, error: errorText(e, t) } : x)));
    } finally {
      setBusy(false);
    }
  };

  const toggleVoice = async () => {
    if (!rec.recording) return void (await rec.start());
    const file = await rec.stop();
    if (!file || file.seconds < 1) return toast(t('journal.tooShort'));
    setVoice('writing');
    try {
      const r = await api.assistantTranscribe(file.uri, i18n.language);
      if (r.text) setQ((old) => (old ? `${old} ${r.text}` : (r.text ?? '')));
      else if (r.status === 'loading') toast(t('assistant.gettingReady'));
      else if (r.status === 'empty') toast(t('assistant.notHeard'));
      else toast(t('assistant.unavailable'));
    } catch (e) {
      toast(errorText(e, t));
    } finally {
      setVoice('idle');
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      // Both platforms: Android draws edge to edge, so the window no longer shrinks for the
      // keyboard by itself and the question box would sit hidden behind it.
      behavior="padding"
    >
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={styles.chat}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        nestedScrollEnabled
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
      >
        {!turns.length ? (
          <View style={{ gap: spacing.md }}>
            <View style={[styles.welcome, { backgroundColor: c.primary }]}>
              <Ornament size={160} color={c.onPrimary} opacity={0.08} style={styles.ornament} />
              <Txt variant="title" color={c.onPrimary}>
                {t('assistant.welcomeTitle')}
              </Txt>
              <Txt color={c.onPrimary} style={{ opacity: 0.9 }}>
                {t('assistant.welcomeBody')}
              </Txt>
            </View>
            <Txt variant="label" color={c.accentText} style={styles.caps}>
              {t('assistant.suggestionsTitle')}
            </Txt>
            {[0, 1, 2, 3].map((i) => {
              const s = t(`assistant.suggestions.${i}`);
              return (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={s}
                  onPress={() => void send(s)}
                  style={({ pressed }) => [
                    styles.suggestion,
                    {
                      backgroundColor: c.surface,
                      borderColor: c.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Sparkles size={16} color={c.accentText} />
                  <Txt style={{ flex: 1 }}>{s}</Txt>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        {turns.map((turn) => (
          <View key={turn.id} style={{ gap: spacing.sm }}>
            <View style={[styles.bubble, styles.mine, { backgroundColor: c.primary }]}>
              <Txt color={c.onPrimary}>{turn.question}</Txt>
            </View>
            <Answer
              turn={turn}
              onRetry={() => {
                setTurns((all) => all.filter((x) => x.id !== turn.id));
                void send(turn.question);
              }}
            />
          </View>
        ))}
        {turns.length ? (
          <Txt variant="caption" muted style={{ textAlign: 'center' }}>
            {t('assistant.note')}
          </Txt>
        ) : null}
      </ScrollView>

      <View style={[styles.inputBar, { borderTopColor: c.border, backgroundColor: c.background }]}>
        {rec.recording || voice === 'writing' ? (
          <View style={styles.voiceState} accessibilityLiveRegion="polite">
            {voice === 'writing' ? (
              <ActivityIndicator color={c.primary} />
            ) : (
              <View style={[styles.recDot, { backgroundColor: c.feedback.wrong }]} />
            )}
            <Txt variant="caption" style={{ flex: 1 }}>
              {voice === 'writing' ? t('assistant.writingOut') : t('assistant.listening')}
            </Txt>
          </View>
        ) : null}
        <View style={styles.inputRow}>
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder={t('assistant.placeholder')}
            placeholderTextColor={c.textMuted}
            accessibilityLabel={t('assistant.placeholder')}
            multiline
            maxLength={500}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            selectionColor={c.primary}
            cursorColor={c.primary}
            style={[
              styles.input,
              {
                // A clear ring while typing, so it is obvious where the words are going.
                borderColor: focused ? c.primary : c.border,
                borderWidth: focused ? 2 : 1,
                color: c.text,
                backgroundColor: c.surface,
              },
            ]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={rec.recording ? t('assistant.stopSpeaking') : t('assistant.speak')}
            disabled={voice === 'writing' || busy}
            onPress={() => void toggleVoice()}
            style={[
              styles.round,
              styles.action,
              { backgroundColor: rec.recording ? c.feedback.wrong : c.container },
            ]}
          >
            {rec.recording ? (
              <Square size={18} color={c.onPrimary} fill={c.onPrimary} />
            ) : (
              <Mic size={22} color={c.primary} />
            )}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('assistant.send')}
            disabled={q.trim().length < 3 || busy || rec.recording}
            onPress={() => void send(q)}
            style={[
              styles.round,
              styles.action,
              { backgroundColor: c.primary, opacity: q.trim().length < 3 || busy ? 0.4 : 1 },
            ]}
          >
            {busy ? (
              <ActivityIndicator color={c.onPrimary} />
            ) : (
              <SendHorizontal size={20} color={c.onPrimary} />
            )}
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Answer({ turn, onRetry }: { turn: Turn; onRetry: () => void }) {
  const { t } = useTranslation();
  const c = useTheme();
  const a = turn.answer;
  return (
    <View
      style={[styles.bubble, styles.theirs, { backgroundColor: c.surface, borderColor: c.border }]}
      accessibilityLiveRegion="polite"
    >
      {!a && !turn.error ? (
        <View style={styles.thinking}>
          <ActivityIndicator color={c.primary} />
          <Txt muted>{t('assistant.thinking')}</Txt>
        </View>
      ) : null}
      {turn.error ? (
        <>
          <Txt color={c.feedback.wrong}>✕ {turn.error}</Txt>
          <Button kind="ghost" label={t('common.retry')} onPress={onRetry} />
        </>
      ) : null}
      {a ? (
        <>
          {a.is_sample ? <Badge tone="sample" icon="⚠" label={t('sample')} /> : null}
          <Txt>{a.refused ? `ⓘ ${a.answer}` : a.answer}</Txt>
          {a.sources.length ? (
            <Txt variant="caption" muted>
              {t('ask.sources')}: {a.sources.map((s) => s.display_ref).join(' · ')}
            </Txt>
          ) : null}
          {a.ayahs.length ? (
            <View style={{ gap: spacing.sm, marginTop: spacing.xs }}>
              <Txt variant="label" color={c.accentText}>
                {t('assistant.ayahsTitle')}
              </Txt>
              {a.ayahs.map((ay) => (
                <AyahResult key={ay.verse_key} ayah={ay} compact />
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

/** One ayah with the three next steps: read it in the mushaf, reflect on it, memorise it. */
function AyahResult({ ayah, end, compact }: { ayah: AyahLink; end?: string; compact?: boolean }) {
  const { t } = useTranslation();
  const c = useTheme();
  const range =
    end && end !== ayah.verse_key ? `${ayah.verse_key}–${end.split(':')[1]}` : ayah.verse_key;
  return (
    <Card style={{ gap: spacing.sm, padding: compact ? spacing.md : spacing.lg }}>
      <View style={styles.ayahHead}>
        <BookOpen size={18} color={c.primary} />
        <Txt variant="bodyStrong" style={{ flex: 1 }}>
          {ayah.surah_name} · {range}
        </Txt>
      </View>
      <QuranText size={compact ? 22 : 26}>{ayah.text_uthmani}</QuranText>
      {ayah.translation ? (
        <Txt muted numberOfLines={compact ? 3 : 5}>
          {ayah.translation}
        </Txt>
      ) : null}
      <View style={styles.ayahActions}>
        <Button
          kind="secondary"
          label={t('assistant.read')}
          onPress={() =>
            go(() =>
              router.push({
                pathname: '/surah/[number]',
                params: { number: String(ayah.surah), ayah: String(ayah.ayah) },
              }),
            )
          }
        />
        <Button
          kind="secondary"
          label={t('assistant.reflect')}
          onPress={() =>
            go(() => router.push({ pathname: '/card/[key]', params: { key: ayah.verse_key } }))
          }
        />
        <Button
          kind="secondary"
          label={t('assistant.memorise')}
          onPress={() =>
            go(() =>
              router.push({
                pathname: '/recite/[range]',
                params: { range: `${ayah.verse_key}-${end ?? ayah.verse_key}` },
              }),
            )
          }
        />
      </View>
    </Card>
  );
}

// ------------------------------------------------------------------ recite to find

function FindByRecitation() {
  const { t, i18n } = useTranslation();
  const c = useTheme();
  // Stops by itself after a few seconds: enough to recognise an ayah, quick to upload.
  const atLimit = useRef<() => void>(() => undefined);
  const rec = useRecording(FIND_MAX_S, atLimit);
  const [state, setState] = useState<'idle' | 'searching' | 'done'>('idle');
  const [result, setResult] = useState<{ status: string; matches: VoiceMatch[] } | null>(null);
  const stopping = useRef(false);

  const finish = async () => {
    if (stopping.current) return;
    stopping.current = true;
    try {
      const file = await rec.stop();
      if (!file || file.seconds < FIND_MIN_S) {
        toast(t('assistant.findTooShort'));
        setState('idle');
        return;
      }
      setState('searching');
      const r = await api.findByRecitation(file.uri, i18n.language);
      setResult(r);
      setState('done');
      if (r.matches.length)
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      toast(errorText(e, t));
      setState('idle');
    } finally {
      stopping.current = false;
    }
  };

  useEffect(() => {
    atLimit.current = () => void finish();
  });

  const tap = async () => {
    if (rec.recording) return void finish();
    setResult(null);
    if (await rec.start()) setState('idle');
  };

  const message =
    result?.status === 'not_found'
      ? t('assistant.findNone')
      : result?.status === 'empty'
        ? t('assistant.findEmpty')
        : result?.status === 'loading'
          ? t('assistant.gettingReady')
          : result?.status === 'unavailable'
            ? t('assistant.unavailable')
            : null;

  return (
    <ScrollView contentContainerStyle={styles.find} nestedScrollEnabled>
      {state !== 'done' || !result?.matches.length ? (
        <View style={styles.findHero}>
          <Txt variant="title" style={{ textAlign: 'center' }}>
            {t('assistant.findTitle')}
          </Txt>
          <Txt muted style={{ textAlign: 'center' }}>
            {t('assistant.findBody')}
          </Txt>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={rec.recording ? t('assistant.findStop') : t('assistant.findStart')}
            disabled={state === 'searching'}
            onPress={() => void tap()}
            style={({ pressed }) => [
              styles.bigMic,
              {
                backgroundColor: rec.recording ? c.feedback.wrong : c.primary,
                borderColor: c.brandAccent,
                transform: [{ scale: pressed ? 0.96 : 1 }],
              },
            ]}
          >
            {state === 'searching' ? (
              <ActivityIndicator size="large" color={c.onPrimary} />
            ) : rec.recording ? (
              <Square size={40} color={c.onPrimary} fill={c.onPrimary} />
            ) : (
              <Mic size={52} color={c.onPrimary} />
            )}
          </Pressable>
          <Txt
            variant="bodyStrong"
            accessibilityLiveRegion="polite"
            style={{ textAlign: 'center' }}
          >
            {state === 'searching'
              ? t('assistant.findSearching')
              : rec.recording
                ? t('assistant.findListening', { seconds: rec.seconds })
                : t('assistant.findStart')}
          </Txt>
          {rec.recording ? (
            <View style={[styles.meter, { backgroundColor: c.container }]}>
              <View
                style={[
                  styles.meterFill,
                  {
                    backgroundColor: c.brandAccent,
                    width: `${Math.min(100, (rec.seconds / FIND_MAX_S) * 100)}%`,
                  },
                ]}
              />
            </View>
          ) : null}
          {message ? (
            <Txt color={c.textMuted} style={{ textAlign: 'center' }}>
              ⓘ {message}
            </Txt>
          ) : null}
          <Txt variant="caption" muted style={{ textAlign: 'center' }}>
            {t('assistant.notStored')}
          </Txt>
        </View>
      ) : (
        <View style={{ gap: spacing.md }}>
          <Txt variant="title" accessibilityRole="header">
            {t('assistant.findResults')}
          </Txt>
          {result.matches.map((m) => (
            <AyahResult key={`${m.verse_key}-${m.end}`} ayah={m} end={m.end} />
          ))}
          <Button
            kind="ghost"
            label={t('assistant.findAgain')}
            icon={<Mic size={18} color={c.primary} />}
            onPress={() => {
              setResult(null);
              setState('idle');
            }}
          />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  logo: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  round: {
    width: touchTarget.ios,
    height: touchTarget.ios,
    borderRadius: touchTarget.ios / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabs: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  chat: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xl },
  welcome: { borderRadius: radii.xl, padding: spacing.xl, gap: spacing.sm, overflow: 'hidden' },
  ornament: { position: 'absolute', right: -40, top: -40 },
  caps: { textTransform: 'uppercase', letterSpacing: 1.2 },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    minHeight: touchTarget.android,
  },
  bubble: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.sm, maxWidth: '100%' },
  mine: { alignSelf: 'flex-end', maxWidth: '85%', borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'stretch', borderWidth: 1, borderBottomLeftRadius: 4 },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  inputBar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    gap: spacing.xs,
  },
  voiceState: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: 4 },
  recDot: { width: 10, height: 10, borderRadius: 5 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radii.lg,
    minHeight: touchTarget.android,
    maxHeight: 120,
    paddingHorizontal: spacing.md,
    paddingTop: 12,
    paddingBottom: 12,
    fontSize: 16,
    fontFamily: 'Inter',
  },
  action: { width: touchTarget.android, height: touchTarget.android, borderRadius: 24 },
  ayahHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  ayahActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  find: { padding: spacing.lg, gap: spacing.lg, flexGrow: 1 },
  findHero: { alignItems: 'center', gap: spacing.lg, paddingTop: spacing.xl },
  bigMic: {
    width: 148,
    height: 148,
    borderRadius: 74,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: spacing.md,
  },
  meter: { width: '70%', height: 6, borderRadius: 3, overflow: 'hidden' },
  meterFill: { height: 6, borderRadius: 3 },
});
