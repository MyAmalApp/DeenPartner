// Prayer times are worked out on the phone from the place and the date (Adhan library); nothing is fetched.
import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab, PrayerTimes } from 'adhan';
import { BD_DISTRICTS } from '../districts';

export type Loc = { name: string; lat: number; lon: number; cc: string; tz?: string };
export type PrayerPrefs = { loc?: Loc; method?: Method; hanafi?: boolean; adj?: Partial<Record<Five, number>>; hijri?: number; alert?: Partial<Record<Five | 'tahajjud', boolean>>; before?: number };
export type Five = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export const METHODS = ['Karachi', 'MuslimWorldLeague', 'UmmAlQura', 'Egyptian', 'NorthAmerica', 'Dubai', 'Qatar', 'Kuwait', 'Singapore', 'Turkey', 'Tehran', 'MoonsightingCommittee'] as const;
export type Method = (typeof METHODS)[number];
export const METHOD_NAMES: Record<Method, string> = { Karachi: 'Karachi', MuslimWorldLeague: 'Muslim World League', UmmAlQura: 'Umm al-Qura', Egyptian: 'Egyptian', NorthAmerica: 'ISNA (North America)', Dubai: 'Dubai', Qatar: 'Qatar', Kuwait: 'Kuwait', Singapore: 'Singapore / Malaysia', Turkey: 'Diyanet (Turkey)', Tehran: 'Tehran', MoonsightingCommittee: 'Moonsighting Committee' };

const BY_COUNTRY: Record<string, Method> = { BD: 'Karachi', IN: 'Karachi', PK: 'Karachi', AF: 'Karachi', SA: 'UmmAlQura', EG: 'Egyptian', SD: 'Egyptian', US: 'NorthAmerica', CA: 'NorthAmerica', AE: 'Dubai', QA: 'Qatar', KW: 'Kuwait', SG: 'Singapore', MY: 'Singapore', ID: 'Singapore', TR: 'Turkey', IR: 'Tehran', GB: 'MoonsightingCommittee' };
const HANAFI = ['BD', 'IN', 'PK', 'AF', 'TR'];
// Minutes of caution that bring Bangladesh in line with the timetables printed there.
const LOCAL: Record<string, Partial<Record<Five, number>>> = { BD: { fajr: -1, dhuhr: 3, maghrib: 1, isha: 1 } };

export const methodFor = (p: PrayerPrefs, cc: string) => p.method ?? BY_COUNTRY[cc] ?? 'MuslimWorldLeague';
export const hanafiFor = (p: PrayerPrefs, cc: string) => p.hanafi ?? HANAFI.includes(cc);
// Moon sighting here usually runs a day behind the Saudi calendar.
export const hijriShift = (p: PrayerPrefs, cc: string) => p.hijri ?? (['BD', 'IN', 'PK'].includes(cc) ? -1 : 0);

type City = [string, string, string, number, number, string];
const cities = () => require('./cities.json') as City[];
const toLoc = (x: City): Loc => ({ name: x[0], cc: x[1], lat: x[3], lon: x[4], tz: x[5] });
export const district = (name: string): Loc | undefined => {
  const i = BD_DISTRICTS.indexOf(name);
  if (i < 0) return;
  const [lat, lon] = (require('./districts.json') as [number, number][])[i];
  return { name, lat, lon, cc: 'BD', tz: 'Asia/Dhaka' };
};
export function searchPlaces(q: string): (Loc & { country: string })[] {
  const want = q.trim().toLowerCase();
  if (want.length < 2) return [];
  const local = BD_DISTRICTS.filter(n => n.toLowerCase().startsWith(want)).map(n => ({ ...district(n)!, country: 'Bangladesh' }));
  const world = cities().filter(x => x[0].toLowerCase().startsWith(want) && !(x[1] === 'BD' && local.some(l => l.name === x[0]))).map(x => ({ ...toLoc(x), country: x[2] }));
  return [...local, ...world].slice(0, 20);
}
// The closest known town, to put a name to a position from the phone.
export function nearest(lat: number, lon: number): Loc {
  const far = (a: number, b: number) => (a - lat) ** 2 + ((b - lon) * Math.cos((lat * Math.PI) / 180)) ** 2;
  const all: Loc[] = [...BD_DISTRICTS.map(n => district(n)!), ...cities().filter(x => x[1] !== 'BD').map(toLoc)];
  const best = all.reduce((a, b) => (far(b.lat, b.lon) < far(a.lat, a.lon) ? b : a));
  return { name: best.name, cc: best.cc, lat, lon };
}
export function placeFor(p: PrayerPrefs, place?: { country: string; district: string }): Loc {
  if (p.loc) return p.loc;
  if (place?.country === 'BD') return district(place.district) ?? district('Dhaka')!;
  if (place) {
    const inside = cities().filter(x => x[1] === place.country);
    const found = inside.find(x => x[0] === place.district) ?? inside[0];
    if (found) return toLoc(found);
  }
  return district('Dhaka')!;
}

const ymd = (at: Date, tz?: string) => {
  try { if (tz) return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at).split('-').map(Number); } catch {}
  return [at.getFullYear(), at.getMonth() + 1, at.getDate()];
};
export function timesFor(loc: Loc, p: PrayerPrefs, at: Date, dayShift = 0) {
  const [y, m, d] = ymd(at, loc.tz);
  const params = CalculationMethod[methodFor(p, loc.cc)]();
  const here = new Coordinates(loc.lat, loc.lon);
  params.madhab = hanafiFor(p, loc.cc) ? Madhab.Hanafi : Madhab.Shafi;
  params.highLatitudeRule = HighLatitudeRule.recommended(here);
  const base = LOCAL[loc.cc] ?? {};
  (['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as Five[]).forEach(k => { params.adjustments[k] = (base[k] ?? 0) + (p.adj?.[k] ?? 0); });
  return new PrayerTimes(here, new Date(y, m - 1, d + dayShift, 12), params);
}

export type Period = 'fajr' | 'sunrise' | 'morning' | 'noon' | 'dhuhr' | 'asr' | 'sunset' | 'maghrib' | 'isha';
const plus = (d: Date, min: number) => new Date(d.getTime() + min * 60000);
// Where the day stands: the part now running, when it ends, and the sun's or moon's way across the sky.
export function moment(loc: Loc, p: PrayerPrefs, now: Date) {
  let t = timesFor(loc, p, now), next = timesFor(loc, p, now, 1);
  // Before dawn still belongs to the night that began yesterday.
  if (now < t.fajr) { next = t; t = timesFor(loc, p, now, -1); }
  const marks: [Period, Date][] = [['fajr', t.fajr], ['sunrise', t.sunrise], ['morning', plus(t.sunrise, 15)], ['noon', plus(t.dhuhr, -7)], ['dhuhr', t.dhuhr], ['asr', t.asr], ['sunset', plus(t.maghrib, -15)], ['maghrib', t.maghrib], ['isha', t.isha]];
  let i = marks.length - 1;
  while (i > 0 && now < marks[i][1]) i--;
  const day = now >= t.sunrise && now < t.maghrib;
  const from = day ? t.sunrise : now >= t.maghrib ? t.maghrib : timesFor(loc, p, now, -1).maghrib;
  const to = day ? t.maghrib : now >= t.maghrib ? next.sunrise : t.sunrise;
  const along = (x: Date) => Math.min(1, Math.max(0, (x.getTime() - from.getTime()) / (to.getTime() - from.getTime())));
  return {
    t, next, period: marks[i][0], starts: marks[i][1], ends: marks[i + 1]?.[1] ?? next.fajr, day, at: along(now),
    dots: (day ? [t.dhuhr, t.asr] : [t.isha, now >= t.maghrib ? next.fajr : t.fajr]).map(along),
    // The last third of the night, for tahajjud.
    lastThird: new Date(next.fajr.getTime() - (next.fajr.getTime() - t.maghrib.getTime()) / 3),
  };
}

export function clock(at: Date, tz: string | undefined, bn: boolean) {
  let h = at.getHours(), m = at.getMinutes();
  try {
    if (tz) [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at).split(':').map(Number);
  } catch {}
  return digits(`${h % 12 || 12}:${String(m).padStart(2, '0')}`, bn);
}
export const digits = (v: string | number, bn: boolean) => (bn ? String(v).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[+d]) : String(v));

const HIJRI = ['Muharram|মুহাররম', 'Safar|সফর', "Rabi al-Awwal|রবিউল আউয়াল", "Rabi al-Thani|রবিউস সানি", 'Jumada al-Ula|জমাদিউল আউয়াল', 'Jumada al-Akhirah|জমাদিউস সানি', 'Rajab|রজব', "Sha'ban|শাবান", 'Ramadan|রমজান', 'Shawwal|শাওয়াল', "Dhu al-Qa'dah|জিলকদ", 'Dhu al-Hijjah|জিলহজ'];
export function hijri(loc: Loc, p: PrayerPrefs, at: Date, bn: boolean) {
  const [y, m, d] = ymd(at, loc.tz);
  const n = Date.UTC(y, m - 1, d) / 86400000 + hijriShift(p, loc.cc);
  const months = require('./hijri.json') as [number, number, number][];
  let i = months.length - 1;
  while (i > 0 && months[i][0] > n) i--;
  const [start, year, month] = months[i];
  return `${digits(n - start + 1, bn)} ${HIJRI[month - 1].split('|')[bn ? 1 : 0]} ${digits(year, bn)}`;
}
// The Bangla calendar as revised in Bangladesh: the year opens on 14 April.
export function bangla(loc: Loc, at: Date) {
  const [y, m, d] = ymd(at, loc.tz);
  const now = Date.UTC(y, m - 1, d), first = m > 4 || (m === 4 && d >= 14) ? y : y - 1;
  let left = (now - Date.UTC(first, 3, 14)) / 86400000, i = 0;
  const leap = new Date(Date.UTC(first + 1, 1, 29)).getUTCMonth() === 1;
  const size = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, leap ? 30 : 29, 30];
  while (left >= size[i]) left -= size[i++];
  return `${digits(left + 1, true)} ${'বৈশাখ|জ্যৈষ্ঠ|আষাঢ়|শ্রাবণ|ভাদ্র|আশ্বিন|কার্তিক|অগ্রহায়ণ|পৌষ|মাঘ|ফাল্গুন|চৈত্র'.split('|')[i]}`;
}
