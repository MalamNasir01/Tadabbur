import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createAudioPlayer,
  RecordingPresets,
  useAudioRecorder,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from 'expo-audio';
import * as Haptics from 'expo-haptics';
import Mic from 'lucide-react-native/icons/mic';
import PenLine from 'lucide-react-native/icons/pen-line';
import Play from 'lucide-react-native/icons/play';
import Sprout from 'lucide-react-native/icons/sprout';
import Star from 'lucide-react-native/icons/star';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { api } from '@/api/client';
import { useMyActions } from '@/api/user';
import { AyahLoader } from '@/components/AyahLoader';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Divider, Ornament } from '@/components/Ornament';
import { Screen } from '@/components/Screen';
import { toast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { ensureSession, supabase } from '@/lib/supabase';
import { radii, spacing, useTheme } from '@/theme';

type Result = 'yes' | 'partly' | 'not_yet';

function monthStart(): string {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
}

/** Journal (§12.5.7): gentle check-ins, monthly summary, teach counter, voice notes. No streaks. */
export default function Journal() {
  const { t } = useTranslation();
  const c = useTheme();
  const qc = useQueryClient();
  const actions = useMyActions();

  const month = useQuery({
    queryKey: ['journal-month'],
    queryFn: async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) return { yes: 0, partly: 0, taught: 0 };
      const [checkins, taught] = await Promise.all([
        supabase.from('action_checkins').select('result').gte('created_at', monthStart()),
        supabase
          .from('teach_logs')
          .select('id', { count: 'exact', head: true })
          .gte('created_at', monthStart()),
      ]);
      const rows = checkins.data ?? [];
      return {
        yes: rows.filter((r) => r.result === 'yes').length,
        partly: rows.filter((r) => r.result === 'partly').length,
        taught: taught.count ?? 0,
      };
    },
  });

  const checkIn = useMutation({
    mutationFn: async ({ id, result }: { id: string; result: Result }) => {
      await ensureSession();
      const { error } = await supabase
        .from('action_checkins')
        .insert({ user_action_id: id, result });
      if (error) throw error;
      if (result !== 'not_yet') {
        await supabase
          .from('user_actions')
          .update({ status: result === 'yes' ? 'done' : 'partly' })
          .eq('id', id);
      }
    },
    onSuccess: (_d, v) => {
      if (v.result === 'yes' && Platform.OS !== 'web')
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast(
        v.result === 'not_yet'
          ? t('journal.notYetToast')
          : v.result === 'yes'
            ? t('journal.yesToast')
            : t('journal.checkedIn'),
      );
      void qc.invalidateQueries({ queryKey: ['journal-days'] });
      void qc.invalidateQueries({ queryKey: ['my-actions'] });
      void qc.invalidateQueries({ queryKey: ['journal-month'] });
    },
    onError: () => toast(t('ask.failed')),
  });

  const taught = useMutation({
    mutationFn: async () => {
      const s = await ensureSession();
      const { error } = await supabase.from('teach_logs').insert({ user_id: s.user.id });
      if (error) throw error;
    },
    onSuccess: () => {
      toast(t('journal.taughtToast'));
      void qc.invalidateQueries({ queryKey: ['journal-days'] });
      void qc.invalidateQueries({ queryKey: ['journal-month'] });
    },
  });

  return (
    <Screen>
      <Txt variant="headline" accessibilityRole="header">
        {t('tabs.journal')}
      </Txt>

      <Card>
        <Txt variant="title">{t('journal.monthTitle')}</Txt>
        {month.data ? (
          <View style={styles.stats}>
            <Stat value={month.data.yes} label={t('journal.didIt')} />
            <Stat value={month.data.partly} label={t('journal.partly')} />
            <Stat
              value={month.data.taught}
              label={t('journal.taught', { count: month.data.taught })}
            />
          </View>
        ) : (
          <AyahLoader />
        )}
        <Button
          kind="secondary"
          label={t('journal.iTaught')}
          loading={taught.isPending}
          onPress={() => taught.mutate()}
        />
      </Card>

      <MonthGarden />

      <Txt variant="label" color={c.accentText} style={styles.caps}>
        {t('journal.actions')}
      </Txt>
      {actions.data?.length ? (
        actions.data.map((a) => (
          <Card key={a.id}>
            <Txt>{a.action?.text}</Txt>
            <Txt variant="caption" muted>
              {t('journal.didYou')}
            </Txt>
            <View style={styles.row}>
              {(['yes', 'partly', 'not_yet'] as Result[]).map((r) => (
                <Button
                  key={r}
                  kind={r === 'yes' ? 'primary' : 'secondary'}
                  label={t(`journal.result.${r}`)}
                  disabled={checkIn.isPending}
                  onPress={() => checkIn.mutate({ id: a.id, result: r })}
                />
              ))}
            </View>
          </Card>
        ))
      ) : (
        <EmptyState title={t('journal.noActions')} body={t('today.actionEmpty')} />
      )}

      <PromptCard />
      <Notes />
      <Txt variant="caption" muted style={{ color: c.textMuted }}>
        {t('journal.noStreaks')}
      </Txt>
    </Screen>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${value} ${label}`}>
      <Txt variant="display">{value}</Txt>
      <Txt variant="caption" muted style={{ textAlign: 'center' }}>
        {label}
      </Txt>
    </View>
  );
}

interface Note {
  id: string;
  audio_path: string | null;
  transcript: string | null;
  text: string | null;
  created_at: string;
}

type NoteState = 'working' | 'empty' | 'failed';

function when(iso: string, lang: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'short' });
  const time = d.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
  return `${day} · ${time}`;
}

/** Days this month with any step (a check-in, a note, teaching someone): a quiet picture of
 *  the month, never a streak count, so a missed day is just an empty square (§12.1). */
function MonthGarden() {
  const { t } = useTranslation();
  const c = useTheme();
  const days = useQuery({
    queryKey: ['journal-days'],
    queryFn: async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) return [] as number[];
      const since = monthStart();
      const [a, b, d] = await Promise.all([
        supabase.from('action_checkins').select('created_at').gte('created_at', since),
        supabase.from('notes').select('created_at').gte('created_at', since),
        supabase.from('teach_logs').select('created_at').gte('created_at', since),
      ]);
      const all = [...(a.data ?? []), ...(b.data ?? []), ...(d.data ?? [])];
      return [...new Set(all.map((r) => new Date(r.created_at as string).getDate()))];
    },
  });
  const now = new Date();
  const total = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const lead = (new Date(now.getFullYear(), now.getMonth(), 1).getDay() + 6) % 7; // Monday first
  const lit = new Set(days.data ?? []);
  return (
    <Card>
      <View style={styles.head}>
        <Sprout size={20} color={c.primary} />
        <Txt variant="title" style={{ flex: 1 }}>
          {t('journal.gardenTitle')}
        </Txt>
      </View>
      <View
        style={styles.grid}
        accessible
        accessibilityLabel={t('journal.gardenDays', { count: lit.size })}
      >
        {Array.from({ length: lead }, (_, i) => (
          <View key={`l${i}`} style={styles.cell} />
        ))}
        {Array.from({ length: total }, (_, i) => {
          const day = i + 1;
          const on = lit.has(day);
          const today = day === now.getDate();
          return (
            <View
              key={day}
              style={[
                styles.cell,
                styles.day,
                {
                  backgroundColor: on ? c.primary : c.container,
                  borderColor: today ? c.brandAccent : 'transparent',
                  opacity: day > now.getDate() ? 0.45 : 1,
                },
              ]}
            >
              {on ? (
                <Star size={12} color={c.brandAccent} fill={c.brandAccent} />
              ) : (
                <Txt variant="caption" muted style={{ fontSize: 10 }}>
                  {day}
                </Txt>
              )}
            </View>
          );
        })}
      </View>
      <Txt variant="caption" muted>
        {lit.size ? t('journal.gardenDays', { count: lit.size }) : t('journal.gardenEmpty')}
      </Txt>
    </Card>
  );
}

const PROMPTS = 10; // journal.prompts.0 … 9, one per day in turn

/** A gentle question for today, answered in writing (saved as a private note). */
function PromptCard() {
  const { t } = useTranslation();
  const c = useTheme();
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [dayOfYear] = useState(() =>
    Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86_400_000),
  );
  const save = useMutation({
    mutationFn: async () => {
      const s = await ensureSession();
      const { error } = await supabase
        .from('notes')
        .insert({ user_id: s.user.id, text: text.trim() });
      if (error) throw error;
    },
    onSuccess: () => {
      setText('');
      toast(t('journal.reflectionSaved'));
      void qc.invalidateQueries({ queryKey: ['notes'] });
      void qc.invalidateQueries({ queryKey: ['journal-days'] });
    },
    onError: () => toast(t('ask.failed')),
  });
  return (
    <View style={[styles.prompt, { backgroundColor: c.primary }]}>
      <Ornament size={160} color={c.onPrimary} opacity={0.08} style={styles.promptOrnament} />
      <Txt variant="label" color={c.onPrimary} style={styles.caps}>
        {t('journal.promptLabel')}
      </Txt>
      <Txt variant="title" color={c.onPrimary}>
        {t(`journal.prompts.${dayOfYear % PROMPTS}`)}
      </Txt>
      <TextInput
        value={text}
        onChangeText={setText}
        multiline
        maxLength={2000}
        placeholder={t('journal.promptPlaceholder')}
        placeholderTextColor={c.textMuted}
        accessibilityLabel={t('journal.promptPlaceholder')}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        selectionColor={c.primary}
        cursorColor={c.primary}
        style={[
          styles.input,
          {
            backgroundColor: c.surface,
            color: c.text,
            // A gold ring while typing (the card is teal, so a teal ring would vanish).
            borderColor: focused ? c.brandAccent : 'transparent',
          },
        ]}
      />
      <Button
        kind="accent"
        label={t('journal.saveReflection')}
        disabled={!text.trim()}
        loading={save.isPending}
        onPress={() => save.mutate()}
      />
    </View>
  );
}

/** Notes: written reflections and voice notes, stored privately (only you can read them).
 *  A voice note is saved first and transcribed after, so a slow server never loses it. */
function Notes() {
  const { t, i18n } = useTranslation();
  const c = useTheme();
  const qc = useQueryClient();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [saving, setSaving] = useState(false);
  const [state, setState] = useState<Record<string, NoteState>>({});
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => void (timer.current && clearInterval(timer.current)), []);

  const notes = useQuery({
    queryKey: ['notes'],
    queryFn: async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) return [] as Note[];
      const { data } = await supabase
        .from('notes')
        .select('id, audio_path, transcript, text, created_at')
        .order('created_at', { ascending: false })
        .limit(15);
      return (data ?? []) as Note[];
    },
  });

  const transcribe = async (n: { id: string; audio_path: string }) => {
    setState((m) => ({ ...m, [n.id]: 'working' }));
    try {
      const r = await api.transcribe(n.audio_path, i18n.language);
      if (r.transcript) {
        await supabase.from('notes').update({ transcript: r.transcript }).eq('id', n.id);
        setState(({ [n.id]: _done, ...rest }) => rest);
        void qc.invalidateQueries({ queryKey: ['notes'] });
      } else {
        setState((m) => ({ ...m, [n.id]: r.status === 'empty' ? 'empty' : 'failed' }));
      }
    } catch {
      setState((m) => ({ ...m, [n.id]: 'failed' }));
    }
  };

  const start = async () => {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) return toast(t('journal.micDenied'));
    // iOS refuses to record until the audio session allows it.
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setSeconds(0);
    timer.current = setInterval(() => setSeconds((x) => x + 1), 1000);
    setRecording(true);
  };

  const stop = async () => {
    if (timer.current) clearInterval(timer.current);
    setRecording(false);
    setSaving(true);
    try {
      await recorder.stop();
      // Back to playback mode so voice notes play through the speaker on iOS.
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (seconds < 2) {
        toast(t('journal.tooShort'));
        return;
      }
      const uri = recorder.uri;
      if (!uri) throw new Error('no recording');
      const s = await ensureSession();
      const ext = Platform.OS === 'web' ? 'webm' : 'm4a';
      const path = `${s.user.id}/${Date.now()}.${ext}`;
      const blob = await (await fetch(uri)).arrayBuffer();
      const up = await supabase.storage
        .from('notes-audio')
        .upload(path, blob, { contentType: Platform.OS === 'web' ? 'audio/webm' : 'audio/mp4' });
      if (up.error) throw up.error;
      const { data, error } = await supabase
        .from('notes')
        .insert({ user_id: s.user.id, audio_path: path })
        .select('id')
        .single();
      if (error) throw error;
      toast(t('journal.noteSaved'));
      void qc.invalidateQueries({ queryKey: ['notes'] });
      void qc.invalidateQueries({ queryKey: ['journal-days'] });
      void transcribe({ id: data.id as string, audio_path: path });
    } catch {
      toast(t('ask.failed'));
    } finally {
      setSaving(false);
    }
  };

  const play = async (path: string) => {
    const { data } = await supabase.storage.from('notes-audio').createSignedUrl(path, 300);
    if (data?.signedUrl) createAudioPlayer({ uri: data.signedUrl }).play();
  };

  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return (
    <Card>
      <View style={styles.head}>
        <Mic size={20} color={c.primary} />
        <Txt variant="title" style={{ flex: 1 }}>
          {t('journal.voiceNotes')}
        </Txt>
      </View>
      <Txt variant="caption" muted>
        {t('journal.voiceNotesBody')}
      </Txt>
      {recording ? (
        <View style={styles.recRow} accessibilityLiveRegion="polite">
          <View style={[styles.recDot, { backgroundColor: c.feedback.wrong }]} />
          <Txt variant="bodyStrong">{t('journal.recording', { time: clock })}</Txt>
        </View>
      ) : null}
      <Button
        label={recording ? `■ ${t('journal.stopSave')}` : `● ${t('journal.record')}`}
        loading={saving}
        onPress={() => void (recording ? stop() : start())}
      />
      {notes.data?.length ? <Divider /> : null}
      {notes.data?.map((n) => {
        const st = state[n.id];
        return (
          <View key={n.id} style={styles.noteRow}>
            <View style={[styles.noteIcon, { backgroundColor: c.container }]}>
              {n.audio_path ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('journal.play')}
                  hitSlop={8}
                  onPress={() => n.audio_path && void play(n.audio_path)}
                >
                  <Play size={18} color={c.primary} fill={c.primary} />
                </Pressable>
              ) : (
                <PenLine size={18} color={c.primary} />
              )}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="caption" muted>
                {when(n.created_at, i18n.language)}
              </Txt>
              {n.text ? <Txt>{n.text}</Txt> : null}
              {n.audio_path ? (
                n.transcript ? (
                  <Txt>{n.transcript}</Txt>
                ) : st === 'working' ? (
                  <Txt variant="caption" muted>
                    {t('journal.transcribing')}
                  </Txt>
                ) : (
                  <View style={styles.retryRow}>
                    <Txt variant="caption" muted style={{ flex: 1 }}>
                      {st === 'empty' ? t('journal.couldNotHear') : t('journal.transcriptPending')}
                    </Txt>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        n.audio_path && void transcribe({ id: n.id, audio_path: n.audio_path })
                      }
                      hitSlop={8}
                    >
                      <Txt variant="label" color={c.primary}>
                        {t('journal.transcribeAgain')}
                      </Txt>
                    </Pressable>
                  </View>
                )
              ) : null}
            </View>
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: spacing.sm },
  stat: { alignItems: 'center', gap: 2, minWidth: 80 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  noteIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  caps: { textTransform: 'uppercase', letterSpacing: 1.2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cell: { width: '11.5%', aspectRatio: 1 },
  day: {
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prompt: { borderRadius: radii.xl, padding: spacing.xl, gap: spacing.md, overflow: 'hidden' },
  promptOrnament: { position: 'absolute', right: -40, top: -40 },
  input: {
    borderRadius: radii.lg,
    borderWidth: 2,
    padding: spacing.md,
    minHeight: 88,
    textAlignVertical: 'top',
    fontSize: 16,
  },
  recRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  recDot: { width: 10, height: 10, borderRadius: 5 },
});
