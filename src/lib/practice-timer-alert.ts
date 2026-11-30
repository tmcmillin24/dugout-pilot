import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const sound = 'practice-timer.wav';
const channel = 'practice-timer';
const pending = new Map<string, Promise<boolean>>();

export function supportsPracticeAlerts() {
  return Platform.OS === 'ios' || Platform.OS === 'android';
}

/** Serialize replacement and cancellation for a practice draft on this device. */
export function updatePracticeAlert(id: string, deadline: number | null, phaseTitle?: string) {
  if (!supportsPracticeAlerts()) return Promise.resolve(false);

  const prior = pending.get(id);
  const next = (prior ?? Promise.resolve()).catch(() => {}).then(async () => {
    await Notifications.cancelScheduledNotificationAsync(id);
    if (!deadline || deadline <= Date.now()) return false;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(channel, {
        name: 'Practice timer',
        importance: Notifications.AndroidImportance.HIGH,
        sound,
        enableVibrate: true,
        vibrationPattern: [0, 300, 150, 300, 150, 300],
      });
    }

    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) {
      permission = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowSound: true, allowBadge: false },
      });
    }
    if (!permission.granted || deadline <= Date.now() || pending.get(id) !== next) return false;

    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: {
        title: 'Practice timer finished',
        body: phaseTitle ? `${phaseTitle} is complete.` : 'Time for the next practice block.',
        sound,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(deadline),
        channelId: channel,
      },
    });
    return true;
  });
  pending.set(id, next);
  return next.finally(() => {
    if (pending.get(id) === next) pending.delete(id);
  });
}
