import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createAudioPlayer,
  RecordingPresets,
  useAudioRecorder,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from 'expo-audio';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { api } from '@/api/client';
import { useMyActions } from '@/api/user';
import { AyahLoader } from '@/components/AyahLoader';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { toast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { ensureSession, supabase } from '@/lib/supabase';
import { spacing, useTheme } from '@/theme';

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
      toast(v.result === 'not_yet' ? t('journal.notYetToast') : t('journal.checkedIn'));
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

      <Txt variant="label" muted>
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

      <VoiceNotes />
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
  created_at: string;
}

/** Voice notes: recorded on the device, stored in a private bucket folder only you can read. */
function VoiceNotes() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [saving, setSaving] = useState(false);
  const notes = useQuery({
    queryKey: ['notes'],
    queryFn: async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) return [] as Note[];
      const { data } = await supabase
        .from('notes')
        .select('id, audio_path, transcript, created_at')
        .not('audio_path', 'is', null)
        .order('created_at', { ascending: false })
        .limit(10);
      return (data ?? []) as Note[];
    },
  });

  const start = async () => {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) return toast(t('journal.micDenied'));
    // iOS refuses to record until the audio session allows it.
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setRecording(true);
  };

  const stop = async () => {
    setRecording(false);
    setSaving(true);
    try {
      await recorder.stop();
      // Back to playback mode so voice notes play through the speaker on iOS.
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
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
      const tr = await api.transcribe(path, i18n.language).catch(() => null);
      const { error } = await supabase
        .from('notes')
        .insert({ user_id: s.user.id, audio_path: path, transcript: tr?.transcript ?? null });
      if (error) throw error;
      toast(t('journal.noteSaved'));
      void qc.invalidateQueries({ queryKey: ['notes'] });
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

  return (
    <Card>
      <Txt variant="title">🎙 {t('journal.voiceNotes')}</Txt>
      <Txt variant="caption" muted>
        {t('journal.voiceNotesBody')}
      </Txt>
      <Button
        label={recording ? `■ ${t('journal.stopSave')}` : `● ${t('journal.record')}`}
        loading={saving}
        onPress={() => void (recording ? stop() : start())}
      />
      {notes.data?.map((n) => (
        <View key={n.id} style={styles.noteRow}>
          <Button
            kind="ghost"
            label="▶"
            accessibilityHint={t('journal.play')}
            onPress={() => n.audio_path && void play(n.audio_path)}
          />
          <View style={{ flex: 1 }}>
            <Txt variant="label">{new Date(n.created_at).toLocaleString()}</Txt>
            <Txt variant="caption" muted>
              {n.transcript ?? t('journal.transcriptPending')}
            </Txt>
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: spacing.sm },
  stat: { alignItems: 'center', gap: 2, minWidth: 80 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
