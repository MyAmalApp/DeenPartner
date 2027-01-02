// A notification at each chosen waqt, set on the phone itself for the days ahead. The web has none.
import { Platform } from 'react-native';
import { Five, Loc, PrayerPrefs, timesFor } from '.';

export type Alert = Five | 'tahajjud';
export const canAlert = Platform.OS !== 'web';

export async function askAlerts() {
  if (!canAlert) return true;
  const N = require('expo-notifications') as typeof import('expo-notifications');
  // The channel has to exist before Android 13 will ask.
  if (Platform.OS === 'android') await N.setNotificationChannelAsync('prayer', { name: 'Prayer times', importance: N.AndroidImportance.HIGH, sound: 'default' });
  return (await N.requestPermissionsAsync()).granted;
}

export async function scheduleAlerts(loc: Loc, prefs: PrayerPrefs, name: (a: Alert) => string, soon: (a: Alert, min: number) => string) {
  if (!canAlert) return;
  const N = require('expo-notifications') as typeof import('expo-notifications');
  N.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
  await N.cancelAllScheduledNotificationsAsync();
  const chosen = (Object.keys(prefs.alert ?? {}) as Alert[]).filter(a => prefs.alert![a]);
  if (!chosen.length || !(await N.getPermissionsAsync()).granted) return;
  const now = Date.now(), early = prefs.before ?? 0;
  const due: { at: number; title: string }[] = [];
  for (let i = 0; i < 10; i++) {
    const t = timesFor(loc, prefs, new Date(), i), next = timesFor(loc, prefs, new Date(), i + 1);
    for (const a of chosen) {
      const at = a === 'tahajjud' ? next.fajr.getTime() - (next.fajr.getTime() - t.maghrib.getTime()) / 3 : t[a].getTime();
      due.push({ at, title: name(a) });
      if (early) due.push({ at: at - early * 60000, title: soon(a, early) });
    }
  }
  // iPhones keep at most 64 waiting, so the nearest ones go first.
  for (const x of due.filter(x => x.at > now).sort((a, b) => a.at - b.at).slice(0, 60)) {
    await N.scheduleNotificationAsync({ content: { title: x.title, body: loc.name, sound: 'default' }, trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: x.at, channelId: 'prayer' } });
  }
}
