// The Arabic text shipped with the app: Tanzil Simple 1.1 (tanzil.net, CC BY 3.0), word for word; its
// copyright notice is in quran-simple.txt and tanzil.json. Font: Amiri Quran (OFL).
// A private build may replace this file with text, font and 15-line pages that may not be shared yet.
// A line is a surah heading, the basmala, or the words of one line of the printed page.
export type Line = ['s', number, number] | ['b', number, ''] | ['a', number, string[]]; // [kind, centred, value]
export const QURAN: string[][] | null = require('./tanzil.json').ayahs; // [surah][ayah]
export const QURAN_FONT: number | null = require('@expo-google-fonts/amiri-quran/400Regular/AmiriQuran_400Regular.ttf');
export const QURAN_CREDIT: string = 'Tanzil Project · tanzil.net';
// The basmala as this text writes it before the first ayah of a surah, and the words it takes there.
export const basmala = (ayahs: string[][], surah: number): { line: string; first: string } => {
  const words = ayahs[surah - 1][0].split(' ');
  return surah === 1 || surah === 9 ? { line: '', first: ayahs[surah - 1][0] } : { line: words.slice(0, 4).join(' '), first: words.slice(4).join(' ') };
};
export const HIFZ: { pages: Line[][]; wide: number[]; ayahs: [number, number][][] } | null = null; // wide: longest line of each page, in em
