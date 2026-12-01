import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

/** Next time the clock shows HH:MM, today or tomorrow, in the phone's time zone. */
export function nextOccurrence(hhmm: string, now = new Date()): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(now);
  d.setHours(h ?? 6, m ?? 0, 0, 0);
  if (d <= now) d.setDate(d.getDate() + 1);
  return d;
}

/**
 * Gentle local reminder for a committed action (§2: no guilt, no shame streaks). Asks for
 * notification permission at the moment the user commits, never at app start.
 */
export async function scheduleActionReminder(text: string, at: Date): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const current = await Notifications.getPermissionsAsync();
  const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
  if (!granted) return false;
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Your action for today', body: text, data: { kind: 'action' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
  });
  return true;
}

const DAILY_ID = 'tadabbur-daily-ayah';

/**
 * One gentle daily reminder at the time the user chose in onboarding (after Fajr, before
 * sleep…). Rescheduled whenever the time changes; local, so it works without push credentials.
 */
export async function scheduleDailyReminder(hhmm: string, body: string): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const perm = await Notifications.getPermissionsAsync();
  const granted = perm.granted || (await Notifications.requestPermissionsAsync()).granted;
  if (!granted) return false;
  await Notifications.cancelScheduledNotificationAsync(DAILY_ID).catch(() => undefined);
  const [hour, minute] = hhmm.split(':').map(Number);
  await Notifications.scheduleNotificationAsync({
    identifier: DAILY_ID,
    content: { title: 'Tadabbur', body, data: { kind: 'daily' } },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: hour ?? 6,
      minute: minute ?? 0,
    },
  });
  return true;
}

export async function cancelDailyReminder(): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelScheduledNotificationAsync(DAILY_ID).catch(() => undefined);
}
