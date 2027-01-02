import type { Plan, Reflection } from './amal';
import type { PrayerPrefs } from './prayer';
import type { useInbox } from './inbox';
import type { Who } from './auth';
import { record, Week } from './friday';
import { createContext, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Group } from './api';
import type { Friend } from './compete';
import type { Key, Lang } from './i18n';
import type { Colors } from './theme';

export type Task = { id: string; title: string; time?: string };
export type Day = { counts: Record<string, number>; log: { id: string; n: number }[]; prayers: string[]; tasks: Task[]; done: string[]; note: string; pages: number; ayahs: number; nafl: number; fast: boolean; deeds: string[]; read?: string[] };
export type Data = { lang: Lang; dark: boolean; targets: Record<string, number>; quran: { surah: number; ayah: number }; routines: Task[]; name: string; photo?: string; mushaf?: { version: 'hifz' | 'noorani'; last?: string; marks: string[]; lessons?: number[]; memorised?: Record<string, string>; surahs?: Record<string, number>; months?: Record<string, { kind: 'p' | 's'; num: number; done: number; total: number }>; meaning?: string; reciter?: string; each?: number; loop?: number }; place?: { country: string; district: string }; hidden?: string[]; prayer?: PrayerPrefs; plans?: Record<string, Plan>; amal?: Record<string, Record<string, number>>; muhasaba?: Record<string, Reflection>; friends: Friend[]; hifz: { surah: Record<string, number>; juz: Record<string, number> }; days: Record<string, Day>; friday?: Record<string, Week> };
export type Tab = 'home' | 'worship' | 'planner' | 'community' | 'profile' | 'deeds' | 'board' | 'friday' | 'mushaf' | 'amal';
export type Worship = 'istighfar' | 'durood' | 'zikr' | 'quran' | 'salah';

export const emptyDay = (): Day => ({ counts: {}, log: [], prayers: [], tasks: [], done: [], note: '', pages: 0, ayahs: 0, nafl: 0, fast: false, deeds: [] });
export const initial = (): Data => ({
  lang: 'en', dark: false, targets: {}, quran: { surah: 1, ayah: 1 }, days: {}, name: '', friends: [], hifz: { surah: {}, juz: {} },
  routines: [{ id: 'r1', title: 'Morning adhkar' }, { id: 'r2', title: 'Quran reading' }, { id: 'r3', title: 'Read one hadith' }, { id: 'r4', title: 'Beneficial study' }],
});
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const offset = (n: number) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
export const total = (d?: Day) => Object.values(d?.counts ?? {}).reduce((a, b) => a + b, 0);
const active = (d?: Day) => !!d && (total(d) > 0 || d.prayers.length > 0 || d.pages > 0 || d.ayahs > 0 || d.nafl > 0 || d.done.length > 0 || d.deeds.length > 0 || d.fast || d.note.trim() !== '');
export const streak = (data: Data) => {
  let i = active(data.days[dayKey(offset(0))]) ? 0 : 1, n = 0;
  while (active(data.days[dayKey(offset(-i++))])) n++;
  return n;
};
export const toggle = (list: string[], x: string) => (list.includes(x) ? list.filter(y => y !== x) : [...list, x]);

const KEY = 'amalora.v1';
export function useStore() {
  const [data, setData] = useState<Data | null>(null);
  const [today, setToday] = useState(dayKey());
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then(raw => setData(raw ? { ...initial(), ...JSON.parse(raw) } : initial()))
      .catch(() => setData(initial()));
    const tick = () => setToday(dayKey());
    const timer = setInterval(tick, 30000);
    const sub = AppState.addEventListener('change', tick);
    return () => { clearInterval(timer); sub.remove(); };
  }, []);
  // Save only after loading, so existing records are never overwritten by an empty state.
  useEffect(() => { if (data) AsyncStorage.setItem(KEY, JSON.stringify(data)).catch(() => {}); }, [data]);
  // Every change passes here, so anything counted while the Friday Challenge is open is noted.
  const update = (fn: (d: Data) => Data) => setData(d => (d ? record(d, fn(d)) : d));
  // Records brought from an account are not new counting.
  const replace = (fn: (d: Data) => Data) => setData(d => (d ? fn(d) : d));
  const updateDay = (fn: (d: Day) => Day, key?: string) => {
    const k = key ?? dayKey();
    setToday(dayKey());
    update(d => ({ ...d, days: { ...d.days, [k]: fn({ ...emptyDay(), ...d.days[k] }) } }));
  };
  return { data, today, update, replace, updateDay };
}

type Ctx = Omit<ReturnType<typeof useStore>, 'data'> & { data: Data; day: Day; t: (k: Key) => string; c: Colors; go: (tab: Tab, w?: Worship) => void; section: Worship; group: Group | null; openGroup: (g: Group | null) => void; back: () => void; onBack: { current: null | (() => boolean) }; inbox: ReturnType<typeof useInbox>; me: Who; refreshMe: () => Promise<void>; authError: string };
// Scrolls the open screen back to its start.
export const Top = createContext<() => void>(() => {});
// A long list sets this to be told when the reader nears the bottom of the screen.
// Brings a view near the top of the screen, for following a recitation.
export const Follow = createContext<(view: unknown) => void>(() => {});
export const End = createContext<{ current: null | (() => void) }>({ current: null });
export const AppContext = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(AppContext);
