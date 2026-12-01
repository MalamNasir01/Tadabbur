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
