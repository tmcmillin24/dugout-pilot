import * as Notifications from 'expo-notifications';
import * as Speech from 'expo-speech';
import { AppState, Platform } from 'react-native';

const sound = 'practice-timer.wav';
const channel = 'practice-timer-bell';
const bellPlaybackMs = 1100;
const pending = new Map<string, Promise<boolean>>();

export function supportsPracticeAlerts() {
  return Platform.OS === 'ios' || Platform.OS === 'android';
}

export function listenForPracticeAnnouncements(userId: string) {
  // iOS speech follows the silent switch. Android media speech does not.
  if (Platform.OS !== 'ios') return;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const subscription = Notifications.addNotificationReceivedListener(notification => {
    if (AppState.currentState !== 'active') return;
    const { identifier, content } = notification.request;
    if (!identifier.startsWith(`dugout:practice:${userId}:`)) return;
    const { nextDrillTitle } = content.data ?? {};
    if (typeof nextDrillTitle !== 'string' || !nextDrillTitle.trim()) return;
    const timer = setTimeout(() => {
      timers.delete(timer);
      if (AppState.currentState === 'active') Speech.speak(nextDrillTitle.trim());
    }, bellPlaybackMs);
    timers.add(timer);
  });
  const appState = AppState.addEventListener('change', state => {
    if (state === 'active') return;
    timers.forEach(clearTimeout);
    timers.clear();
  });
  return () => {
    subscription.remove();
    appState.remove();
    timers.forEach(clearTimeout);
  };
}

/** Serialize replacement and cancellation for a practice draft on this device. */
export function updatePracticeAlert(id: string, deadline: number | null, phaseTitle?: string, nextDrillTitle?: string) {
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
        body: nextDrillTitle ? `Next: ${nextDrillTitle}` : phaseTitle ? `${phaseTitle} is complete.` : 'Practice block complete.',
        data: nextDrillTitle ? { nextDrillTitle } : undefined,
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
