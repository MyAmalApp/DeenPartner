import type { Account } from './auth';
import { Cat, dayCount } from './compete';
import { PHRASES } from './data';
import { Data, emptyDay } from './store';

// Puts an account's name, place and counts onto this phone. Where both have a number, the larger one stays,
// so signing in never lowers a count and never adds the same count twice.
export function restore(d: Data, a: Account): Data {
  const days = { ...d.days };
  for (const row of a.activity) {
    const cat = row.category as Cat, day = { ...emptyDay(), ...days[row.day] };
    const more = row.count - dayCount(day, cat);
    if (more <= 0) continue;
    if (cat === 'quran') day.pages = row.count;
    else if (cat === 'ayahs') day.ayahs = row.count;
    else {
      // The database keeps one total per category, so the difference goes to its first phrase.
      const first = PHRASES.find(p => p.group === cat);
      if (!first) continue;
      day.counts = { ...day.counts, [first.id]: (day.counts[first.id] ?? 0) + more };
    }
    days[row.day] = day;
  }
  const place = a.country && a.district ? { country: a.country, district: a.district } : d.place;
  return { ...d, days, name: a.name, photo: a.photo ?? d.photo, place, hidden: a.hidden ?? [] };
}
