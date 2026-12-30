import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export type LivePracticeTimer = {
  sessionID: string;
  notificationID: string;
  drills: { title: string; seconds: number }[];
  phase: number;
  deadline: number | null;
  seconds: number;
  updatedAt: number;
};

const native = Platform.OS === 'ios' ? requireOptionalNativeModule<{
  sync: (state: string) => Promise<boolean>;
  read: (sessionID: string) => Promise<string | null>;
  end: (sessionID: string | null) => Promise<void>;
}>('DugoutPracticeActivity') : null;

let writes = Promise.resolve();
function write(operation: () => Promise<unknown>) {
  writes = writes.then(async () => { await operation(); }).catch(() => { /* The in-app timer is still available. */ });
}
export function syncPracticeActivity(timer: LivePracticeTimer) {
  if (native) write(() => native.sync(JSON.stringify(timer)));
}
export function endPracticeActivity(sessionID: string | null) {
  if (native) write(() => native.end(sessionID));
}
export async function readPracticeActivity(sessionID: string): Promise<LivePracticeTimer | null> {
  if (!native) return null;
  try {
    await writes;
    const state = await native.read(sessionID);
    return state ? JSON.parse(state) as LivePracticeTimer : null;
  } catch {
    return null;
  }
}
