import { dayCount } from './compete';
import type { Data } from './store';

// The Friday Challenge: Thursday 6 pm to Friday 6 pm, Bangladesh time. Each dhikr is 1 point, an ayah 10,
// a Quran page 100 and Surah Al-Kahf 2000. The database uses the same numbers for groups (update.sql).
export const AYAH_POINTS = 10, PAGE_POINTS = 100, KAHF_POINTS = 2000, GOAL = 500;
export type Week = { istighfar: number; durood: number; zikr: number; quran: number; ayahs: number; kahf: boolean };
export const emptyWeek = (): Week => ({ istighfar: 0, durood: 0, zikr: 0, quran: 0, ayahs: 0, kahf: false });
const COUNTED = ['istighfar', 'durood', 'zikr', 'quran', 'ayahs'] as const;

// Reading written down both as pages and as ayahs counts once, by whichever is larger.
export const points = (w: Week) => w.istighfar + w.durood + w.zikr + Math.max(w.quran * PAGE_POINTS, w.ayahs * AYAH_POINTS) + (w.kahf ? KAHF_POINTS : 0);
export const completed = (w: Week) => w.istighfar >= GOAL && w.durood >= GOAL && w.kahf;

const shift = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export function fridayWindow(now = Date.now()) {
  const d = new Date(now + 6 * 3600000), dow = d.getUTCDay(), hour = d.getUTCHours();
  let week = shift(d.toISOString().slice(0, 10), (5 - dow + 7) % 7);
  if (dow === 5 && hour >= 18) week = shift(week, 7);
  return { week, open: (dow === 4 && hour >= 18) || (dow === 5 && hour < 18) };
}

// Adds what was just counted to this week, only while the challenge is open.
export function record(before: Data, after: Data): Data {
  const { week, open } = fridayWindow();
  if (!open || before.days === after.days) return after;
  const next = { ...emptyWeek(), ...after.friday?.[week] };
  let changed = false;
  for (const day of [shift(week, -1), week]) {
    const a = before.days[day], b = after.days[day];
    if (a === b || !b) continue;
    for (const cat of COUNTED) {
      const n = dayCount(b, cat) - (a ? dayCount(a, cat) : 0);
      if (n) { next[cat] = Math.max(0, next[cat] + n); changed = true; }
    }
  }
  return changed ? { ...after, friday: { ...after.friday, [week]: next } } : after;
}

// Finished Fridays, and how many in a row up to the latest one.
export function badges(data: Data) {
  const done = Object.entries(data.friday ?? {}).filter(([, w]) => completed(w)).map(([k]) => k).sort();
  const { week } = fridayWindow();
  let at = done.includes(week) ? week : shift(week, -7), streak = 0;
  while (done.includes(at)) { streak++; at = shift(at, -7); }
  return { total: done.length, streak };
}
