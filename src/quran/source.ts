// The Quran text, its font and the 15-line pages are not in the repository: the owner has to allow
// sharing them first. A private build replaces this file with one that loads them.
// A line is a surah heading, the basmala, or the words of one line of the printed page.
export type Line = ['s', number, number] | ['b', number, ''] | ['a', number, string[]]; // [kind, centred, value]
export const QURAN: string[][] | null = null; // [surah][ayah]
export const QURAN_FONT: number | null = null;
export const HIFZ: { pages: Line[][]; wide: number[]; ayahs: [number, number][][] } | null = null; // wide: longest line of each page, in em
