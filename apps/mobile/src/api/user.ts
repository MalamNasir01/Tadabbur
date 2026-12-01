import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { scheduleActionReminder, nextOccurrence } from '@/lib/reminders';
import { ensureSession, supabase } from '@/lib/supabase';
import { usePrefs } from '@/store/prefs';

import { api } from './client';

export interface ActiveAction {
  id: string;
  status: string;
  reminder_at: string | null;
  action: { text: string; ayah_id: number } | null;
}

/** The user's active actions, straight from Supabase (RLS: own rows only). */
export function useMyActions() {
  return useQuery({
    queryKey: ['my-actions'],
    queryFn: async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) return [] as ActiveAction[];
      const { data, error } = await supabase
        .from('user_actions')
        .select('id, status, reminder_at, action:actions(text, ayah_id)')
        .eq('status', 'active')
        .order('committed_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as ActiveAction[];
    },
  });
}

export function useCommit() {
  const qc = useQueryClient();
  const reminderTime = usePrefs((s) => s.reminderTime);
  return useMutation({
    mutationFn: async ({ actionId, text }: { actionId: number; text: string }) => {
      const at = nextOccurrence(reminderTime);
      const res = await api.commit(actionId, at.toISOString());
      const reminded = await scheduleActionReminder(text, at).catch(() => false);
      return { ...res, reminded, at };
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-actions'] }),
  });
}

export async function reportIssue(reflectionId: number, reason: string, details: string) {
  const session = await ensureSession();
  const { error } = await supabase.from('content_reports').insert({
    user_id: session.user.id,
    reflection_id: reflectionId,
    reason,
    details: details.trim() || null,
  });
  if (error) throw error;
}
