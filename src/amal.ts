// The monthly plan and what each day asks of it. Everything here stays on the phone.
import { PHRASES } from './data';
import { Data, Day, emptyDay } from './store';

export type Item = { id: string; cat: string; en: string; bn: string; check?: boolean; step?: number; cap?: number; auto?: boolean; presets: [number, number, number] };
export const ITEMS: Item[] = [
  { id: 'salah', cat: 'namaz', en: 'Five daily prayers', bn: '৫ ওয়াক্ত নামাজ', cap: 5, auto: true, presets: [150, 150, 150] },
  { id: 'jamaat', cat: 'namaz', en: 'Prayers in jamaah', bn: 'জামাতে নামাজ', cap: 5, presets: [60, 100, 150] },
  { id: 'tahajjud', cat: 'namaz', en: 'Tahajjud', bn: 'তাহাজ্জুদ', check: true, presets: [4, 10, 20] },
  { id: 'duha', cat: 'namaz', en: 'Ishraq / Duha', bn: 'ইশরাক / চাশত', check: true, presets: [8, 15, 30] },
  { id: 'pages', cat: 'quran', en: 'Quran pages', bn: 'কুরআন তিলাওয়াত (পাতা)', presets: [20, 40, 90] },
  { id: 'hifz', cat: 'quran', en: 'Hifz (pages)', bn: 'হিফজ (পাতা)', presets: [0, 3, 5] },
  { id: 'meaning', cat: 'quran', en: 'Meaning / tafsir (ayahs)', bn: 'অর্থ বা তাফসীর (আয়াত)', step: 5, presets: [0, 60, 150] },
  { id: 'istighfar', cat: 'zikr', en: 'Istighfar', bn: 'ইস্তেগফার', auto: true, presets: [1500, 3000, 6000] },
  { id: 'durood', cat: 'zikr', en: 'Durood', bn: 'দরুদ', auto: true, presets: [1500, 3000, 6000] },
  { id: 'zikr', cat: 'zikr', en: 'Tasbih', bn: 'তাসবিহ', auto: true, presets: [990, 3000, 6000] },
  { id: 'adhkar', cat: 'zikr', en: 'Morning and evening adhkar', bn: 'সকাল-সন্ধ্যার আযকার', check: true, presets: [15, 30, 30] },
  { id: 'fast', cat: 'roza', en: 'Voluntary fast', bn: 'নফল রোজা', check: true, presets: [0, 4, 8] },
  { id: 'hadith', cat: 'ilm', en: 'Hadith read', bn: 'হাদিস পড়া', presets: [0, 15, 30] },
  { id: 'book', cat: 'ilm', en: 'Islamic book (pages)', bn: 'ইসলামি বই (পাতা)', step: 5, presets: [0, 60, 150] },
  { id: 'seerah', cat: 'ilm', en: 'Seerah (pages)', bn: 'সীরাহ (পাতা)', step: 5, presets: [0, 60, 150] },
  { id: 'sadaqah', cat: 'amal', en: 'Sadaqah', bn: 'দান-সদকা', check: true, presets: [2, 4, 8] },
  { id: 'relatives', cat: 'amal', en: 'Keeping ties with relatives', bn: 'আত্মীয়ের খোঁজ নেওয়া', check: true, presets: [2, 4, 8] },
];
export const CATS: Record<string, [string, string]> = { namaz: ['Prayer', 'নামাজ'], quran: ['Quran', 'কুরআন'], zikr: ['Dhikr', 'যিকির'], roza: ['Fasting', 'রোজা'], ilm: ['Knowledge', 'ইলম'], amal: ['Good deeds', 'আমল'], own: ['My own', 'নিজের'] };

// A deed of one's own, or a surah chosen for reading: `name` is the Bangla (or typed) name, `en` the English one.
export type Own = { id: string; name: string; en?: string; cat?: string; check?: boolean; step?: number };
// `picks` holds the book chosen for hadith, literature and seerah.
export type Plan = { targets: Record<string, number>; own: Own[]; picks?: Record<string, string> };
export type Reflection = { good: string; short: string; next: string };
export const ownItem = (x: Own): Item => ({ id: x.id, cat: x.cat ?? 'own', en: x.en ?? x.name, bn: x.name, check: x.check ?? true, step: x.step, presets: [0, 0, 0] });
// Everything a plan can hold, with the chosen book written beside its line.
export const everything = (plan?: Plan) => [...ITEMS, ...(plan?.own ?? []).map(ownItem)].map(x => {
  const book = plan?.picks?.[x.id]?.trim();
  return book ? { ...x, en: `${x.en} · ${book}`, bn: `${x.bn} · ${book}` } : x;
});
export const planned = (plan?: Plan) => (plan ? everything(plan).filter(x => plan.targets[x.id] > 0) : []);

// Where each deed is already recorded elsewhere in the app, that record is the one read and written.
const DEED_IDS = ['tahajjud', 'duha', 'sadaqah'];
export function read(data: Data, key: string, id: string): number {
  const d: Day = { ...emptyDay(), ...data.days[key] };
  if (id === 'salah') return d.prayers.length;
  if (id === 'pages') return d.pages;
  if (id === 'fast') return d.fast ? 1 : 0;
  if (DEED_IDS.includes(id)) return d.deeds.includes(id) ? 1 : 0;
  if (id === 'istighfar' || id === 'durood' || id === 'zikr') return PHRASES.filter(p => p.group === id).reduce((n, p) => n + (d.counts[p.id] ?? 0), 0);
  return data.amal?.[key]?.[id] ?? 0;
}
export function write(data: Data, key: string, id: string, value: number): Data {
  const d: Day = { ...emptyDay(), ...data.days[key] };
  const day = (x: Day): Data => ({ ...data, days: { ...data.days, [key]: x } });
  if (id === 'pages') return day({ ...d, pages: value });
  if (id === 'fast') return day({ ...d, fast: !!value });
  if (DEED_IDS.includes(id)) return day({ ...d, deeds: value ? [...new Set([...d.deeds, id])] : d.deeds.filter(x => x !== id) });
  return { ...data, amal: { ...data.amal, [key]: { ...data.amal?.[key], [id]: value } } };
}

const key = (month: string, d: number) => `${month}-${String(d).padStart(2, '0')}`;
export const daysIn = (month: string) => new Date(+month.slice(0, 4), +month.slice(5), 0).getDate();
export const monthDays = (data: Data, month: string, id: string) => Array.from({ length: daysIn(month) }, (_, i) => read(data, key(month, i + 1), id));

// What is left of the month's target is shared over the days that are left.
export function today(data: Data, item: Item, target: number, date: string) {
  const month = date.slice(0, 7), at = +date.slice(8);
  const before = monthDays(data, month, item.id).slice(0, at - 1).reduce((a, b) => a + b, 0);
  const value = read(data, date, item.id), left = daysIn(month) - at + 1, rest = Math.max(0, target - before);
  // A deed done now and then is asked for only when the remaining days are all needed.
  const goal = item.check ? (rest >= left ? 1 : 0) : Math.min(item.cap ?? Infinity, Math.ceil(rest / left));
  return { value, goal, total: before + value, met: goal > 0 ? value >= goal : item.check ? value > 0 : rest === 0 };
}
export function score(data: Data, date: string) {
  const plan = data.plans?.[date.slice(0, 7)];
  const asked = planned(plan).map(x => today(data, x, plan!.targets[x.id], date)).filter(x => x.goal > 0);
  return { done: asked.filter(x => x.met).length, of: asked.length };
}

// How much of a month's plan was carried out. A deed done beyond its target does not make up for another.
export function report(data: Data, month: string) {
  const plan = data.plans?.[month];
  const rows = planned(plan).map(item => {
    const sum = monthDays(data, month, item.id).reduce((a, b) => a + b, 0), target = plan!.targets[item.id];
    return { item, sum, target, pct: Math.min(100, Math.floor((sum / target) * 100)) };
  });
  return { rows, pct: rows.length ? Math.round(rows.reduce((a, r) => a + r.pct, 0) / rows.length) : 0 };
}
