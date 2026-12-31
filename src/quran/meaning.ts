// Translations from QuranEnc.com, kept word for word. Their terms: no changes, credit QuranEnc.com
// and the publisher, show the version, and move to newer versions when they appear.
// One file per surah, so opening a surah only reads its own.
export type Surah = { text: string[]; notes: Record<string, string> };
export type Meaning = { id: string; name: string; credit: string; tafsir: boolean; surah: (n: number) => Surah };

const en: (() => Surah)[] = [
  () => require('./en/1.json'), () => require('./en/2.json'), () => require('./en/3.json'), () => require('./en/4.json'),
  () => require('./en/5.json'), () => require('./en/6.json'), () => require('./en/7.json'), () => require('./en/8.json'),
  () => require('./en/9.json'), () => require('./en/10.json'), () => require('./en/11.json'), () => require('./en/12.json'),
  () => require('./en/13.json'), () => require('./en/14.json'), () => require('./en/15.json'), () => require('./en/16.json'),
  () => require('./en/17.json'), () => require('./en/18.json'), () => require('./en/19.json'), () => require('./en/20.json'),
  () => require('./en/21.json'), () => require('./en/22.json'), () => require('./en/23.json'), () => require('./en/24.json'),
  () => require('./en/25.json'), () => require('./en/26.json'), () => require('./en/27.json'), () => require('./en/28.json'),
  () => require('./en/29.json'), () => require('./en/30.json'), () => require('./en/31.json'), () => require('./en/32.json'),
  () => require('./en/33.json'), () => require('./en/34.json'), () => require('./en/35.json'), () => require('./en/36.json'),
  () => require('./en/37.json'), () => require('./en/38.json'), () => require('./en/39.json'), () => require('./en/40.json'),
  () => require('./en/41.json'), () => require('./en/42.json'), () => require('./en/43.json'), () => require('./en/44.json'),
  () => require('./en/45.json'), () => require('./en/46.json'), () => require('./en/47.json'), () => require('./en/48.json'),
  () => require('./en/49.json'), () => require('./en/50.json'), () => require('./en/51.json'), () => require('./en/52.json'),
  () => require('./en/53.json'), () => require('./en/54.json'), () => require('./en/55.json'), () => require('./en/56.json'),
  () => require('./en/57.json'), () => require('./en/58.json'), () => require('./en/59.json'), () => require('./en/60.json'),
  () => require('./en/61.json'), () => require('./en/62.json'), () => require('./en/63.json'), () => require('./en/64.json'),
  () => require('./en/65.json'), () => require('./en/66.json'), () => require('./en/67.json'), () => require('./en/68.json'),
  () => require('./en/69.json'), () => require('./en/70.json'), () => require('./en/71.json'), () => require('./en/72.json'),
  () => require('./en/73.json'), () => require('./en/74.json'), () => require('./en/75.json'), () => require('./en/76.json'),
  () => require('./en/77.json'), () => require('./en/78.json'), () => require('./en/79.json'), () => require('./en/80.json'),
  () => require('./en/81.json'), () => require('./en/82.json'), () => require('./en/83.json'), () => require('./en/84.json'),
  () => require('./en/85.json'), () => require('./en/86.json'), () => require('./en/87.json'), () => require('./en/88.json'),
  () => require('./en/89.json'), () => require('./en/90.json'), () => require('./en/91.json'), () => require('./en/92.json'),
  () => require('./en/93.json'), () => require('./en/94.json'), () => require('./en/95.json'), () => require('./en/96.json'),
  () => require('./en/97.json'), () => require('./en/98.json'), () => require('./en/99.json'), () => require('./en/100.json'),
  () => require('./en/101.json'), () => require('./en/102.json'), () => require('./en/103.json'), () => require('./en/104.json'),
  () => require('./en/105.json'), () => require('./en/106.json'), () => require('./en/107.json'), () => require('./en/108.json'),
  () => require('./en/109.json'), () => require('./en/110.json'), () => require('./en/111.json'), () => require('./en/112.json'),
  () => require('./en/113.json'), () => require('./en/114.json'),
];
const bn: (() => Surah)[] = [
  () => require('./bn/1.json'), () => require('./bn/2.json'), () => require('./bn/3.json'), () => require('./bn/4.json'),
  () => require('./bn/5.json'), () => require('./bn/6.json'), () => require('./bn/7.json'), () => require('./bn/8.json'),
  () => require('./bn/9.json'), () => require('./bn/10.json'), () => require('./bn/11.json'), () => require('./bn/12.json'),
  () => require('./bn/13.json'), () => require('./bn/14.json'), () => require('./bn/15.json'), () => require('./bn/16.json'),
  () => require('./bn/17.json'), () => require('./bn/18.json'), () => require('./bn/19.json'), () => require('./bn/20.json'),
  () => require('./bn/21.json'), () => require('./bn/22.json'), () => require('./bn/23.json'), () => require('./bn/24.json'),
  () => require('./bn/25.json'), () => require('./bn/26.json'), () => require('./bn/27.json'), () => require('./bn/28.json'),
  () => require('./bn/29.json'), () => require('./bn/30.json'), () => require('./bn/31.json'), () => require('./bn/32.json'),
  () => require('./bn/33.json'), () => require('./bn/34.json'), () => require('./bn/35.json'), () => require('./bn/36.json'),
  () => require('./bn/37.json'), () => require('./bn/38.json'), () => require('./bn/39.json'), () => require('./bn/40.json'),
  () => require('./bn/41.json'), () => require('./bn/42.json'), () => require('./bn/43.json'), () => require('./bn/44.json'),
  () => require('./bn/45.json'), () => require('./bn/46.json'), () => require('./bn/47.json'), () => require('./bn/48.json'),
  () => require('./bn/49.json'), () => require('./bn/50.json'), () => require('./bn/51.json'), () => require('./bn/52.json'),
  () => require('./bn/53.json'), () => require('./bn/54.json'), () => require('./bn/55.json'), () => require('./bn/56.json'),
  () => require('./bn/57.json'), () => require('./bn/58.json'), () => require('./bn/59.json'), () => require('./bn/60.json'),
  () => require('./bn/61.json'), () => require('./bn/62.json'), () => require('./bn/63.json'), () => require('./bn/64.json'),
  () => require('./bn/65.json'), () => require('./bn/66.json'), () => require('./bn/67.json'), () => require('./bn/68.json'),
  () => require('./bn/69.json'), () => require('./bn/70.json'), () => require('./bn/71.json'), () => require('./bn/72.json'),
  () => require('./bn/73.json'), () => require('./bn/74.json'), () => require('./bn/75.json'), () => require('./bn/76.json'),
  () => require('./bn/77.json'), () => require('./bn/78.json'), () => require('./bn/79.json'), () => require('./bn/80.json'),
  () => require('./bn/81.json'), () => require('./bn/82.json'), () => require('./bn/83.json'), () => require('./bn/84.json'),
  () => require('./bn/85.json'), () => require('./bn/86.json'), () => require('./bn/87.json'), () => require('./bn/88.json'),
  () => require('./bn/89.json'), () => require('./bn/90.json'), () => require('./bn/91.json'), () => require('./bn/92.json'),
  () => require('./bn/93.json'), () => require('./bn/94.json'), () => require('./bn/95.json'), () => require('./bn/96.json'),
  () => require('./bn/97.json'), () => require('./bn/98.json'), () => require('./bn/99.json'), () => require('./bn/100.json'),
  () => require('./bn/101.json'), () => require('./bn/102.json'), () => require('./bn/103.json'), () => require('./bn/104.json'),
  () => require('./bn/105.json'), () => require('./bn/106.json'), () => require('./bn/107.json'), () => require('./bn/108.json'),
  () => require('./bn/109.json'), () => require('./bn/110.json'), () => require('./bn/111.json'), () => require('./bn/112.json'),
  () => require('./bn/113.json'), () => require('./bn/114.json'),
];

// tafsir: the notes are long enough to be read as a short explanation, under the Tafsir button.
export const MEANINGS: Meaning[] = [
  { id: 'en', name: 'English', credit: 'Saheeh International · QuranEnc.com · v1.1.2', tafsir: false, surah: n => en[n - 1]() },
  { id: 'bn', name: 'বাংলা', credit: 'ড. আবু বকর যাকারিয়া · QuranEnc.com · v1.1.1', tafsir: true, surah: n => bn[n - 1]() },
];
