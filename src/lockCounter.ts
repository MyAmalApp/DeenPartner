import { requireOptionalNativeModule } from 'expo';
import { useEffect } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import { Data, emptyDay } from './store';

type Native = {
  start(id: string, label: string, base: number, volume: boolean): void;
  stop(): void;
  open(): void;
  setBase(id: string, base: number): void;
  running(): string;
  volume(): boolean;
  take(): string;
  // Missing in app versions built before the counter could come up by itself.
  setAuto?(on: boolean): void;
  auto?(): boolean;
  canOverlay?(): boolean;
  askOverlay?(): void;
  // Missing in app versions built before voice counting.
  startVoice?(): boolean;
  voiceCount?(): number;
  stopVoice?(): number;
};
// Only in the installed Android app. In a browser this is null and the option is not shown.
export const lockCounter = requireOptionalNativeModule<Native>('DeenCounter');

export async function allowNotifications() {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return true;
  return (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)) === 'granted';
}

export async function allowMicrophone() {
  if (Platform.OS !== 'android') return false;
  return (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)) === 'granted';
}

// Moves counts made on the lock screen into the app's own records.
export function useLockCounts(ready: boolean, update: (fn: (d: Data) => Data) => void) {
  useEffect(() => {
    if (!ready || !lockCounter) return;
    const take = () => {
      if (AppState.currentState !== 'active') return;
      const found = Object.entries(JSON.parse(lockCounter!.take()) as Record<string, number>);
      if (!found.length) return;
      update(d => {
        const days = { ...d.days };
        for (const [key, n] of found) {
          const [date, id] = key.split('|');
          const day = { ...emptyDay(), ...days[date] };
          days[date] = { ...day, counts: { ...day.counts, [id]: Math.max(0, (day.counts[id] ?? 0) + n) } };
        }
        return { ...d, days };
      });
    };
    take();
    const timer = setInterval(take, 1500);
    const sub = AppState.addEventListener('change', take);
    return () => { clearInterval(timer); sub.remove(); };
  }, [ready]);
}
