import { PHRASES, Group } from './data';
import { Day, dayKey, Data, offset } from './store';

export type Cat = Group | 'quran' | 'ayahs';
// New categories go at the end so that score codes made before it was added still read correctly.
export const CATS: Cat[] = ['istighfar', 'durood', 'zikr', 'quran', 'ayahs'];
// Quran counts pages read; the others count phrases.
export const dayCount = (d: Day, cat: Cat) => (cat === 'quran' ? d.pages ?? 0 : cat === 'ayahs' ? d.ayahs ?? 0 : PHRASES.filter(p => p.group === cat).reduce((a, p) => a + (d.counts[p.id] ?? 0), 0));
export const PERIODS = ['today', 'weekly', 'monthly', 'allTime'] as const;
export type Period = (typeof PERIODS)[number];
// scores[category][period]
export type Scores = number[][];
export type Friend = { name: string; date: string; scores: Scores };

// The competition week starts on Saturday.
export const weekStart = (d = offset(0)) => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 1) % 7)); return dayKey(x); };

export function myScores(data: Data): Scores {
  const today = dayKey(offset(0)), week = weekStart(), month = today.slice(0, 7);
  return CATS.map(cat => {
    const out = [0, 0, 0, 0];
    for (const [k, day] of Object.entries(data.days)) {
      const n = dayCount(day, cat);
      if (k === today) out[0] += n;
      if (k >= week && k <= today) out[1] += n;
      if (k.startsWith(month)) out[2] += n;
      out[3] += n;
    }
    return out;
  });
}

// A friend's score only counts in a period if their code was made inside that period.
export function friendScore(f: Friend, cat: number, period: number) {
  const made = new Date(`${f.date}T12:00:00`);
  const fresh = [f.date === dayKey(offset(0)), weekStart(made) === weekStart(), f.date.slice(0, 7) === dayKey(offset(0)).slice(0, 7), true][period];
  return fresh ? f.scores[cat]?.[period] ?? 0 : 0;
}

export const bestDay = (data: Data, cat: Cat) => Math.max(0, ...Object.values(data.days).map(d => dayCount(d, cat)));

const PREFIX = 'DEENPARTNER1:';
const OLD_PREFIX = 'AMALORA1:';
export const makeCode = (data: Data) => PREFIX + encodeURIComponent(JSON.stringify({ name: data.name.trim(), date: dayKey(offset(0)), scores: myScores(data) }));
export function readCode(text: string): Friend | null {
  const prefix = text.includes(OLD_PREFIX) ? OLD_PREFIX : PREFIX;
  const at = text.indexOf(prefix);
  if (at < 0) return null;
  try {
    const f = JSON.parse(decodeURIComponent(text.slice(at + prefix.length).trim().split(/\s/)[0]));
    const ok = typeof f.name === 'string' && f.name.trim() && /^\d{4}-\d{2}-\d{2}$/.test(f.date) && f.date <= dayKey(offset(1)) &&
      Array.isArray(f.scores) && f.scores.length >= 3 && f.scores.length <= 12 && f.scores.every((r: unknown) => Array.isArray(r) && r.length === 4 && r.every(n => Number.isSafeInteger(n) && (n as number) >= 0));
    return ok ? { name: f.name.trim().slice(0, 24), date: f.date, scores: f.scores } : null;
  } catch { return null; }
}
