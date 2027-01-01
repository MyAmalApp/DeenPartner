// IndoPak text word by word and the DigitalKhatt IndoPak font (SIL OFL, font/LICENSE.txt), both from
// QUL (qul.tarteel.ai); line breaks from QUL's "Indopak 15 lines - Qudratullah" layout. The only thing
// added to the text is an invisible letter mark before each end-of-ayah sign, so its number sits inside.
// A line is a surah heading, the basmala, or the words of one line of the printed page.
export type Line = ['s', number, number] | ['b', number, ''] | ['a', number, string[]]; // [kind, centred, value]
export const QURAN: string[][] | null = require('./ayahs-text.json'); // [surah][ayah]
export const QURAN_FONT: number | null = require('./font/DigitalKhattIndoPak.ttf');
export const QURAN_CREDIT: string = 'DigitalKhatt IndoPak · QUL';
export const QURAN_LINK = 'https://qul.tarteel.ai';
// The basmala stands before the first ayah of every surah but the first and the ninth: 1:1 without its end sign.
export const basmala = (ayahs: string[][], surah: number): { line: string; first: string } => ({ line: surah === 1 || surah === 9 ? '' : ayahs[0][0].split(' ').slice(0, 4).join(' '), first: ayahs[surah - 1][0] });
export const HIFZ: { pages: Line[][]; wide: number[]; ayahs: [number, number][][] } | null = {
  pages: require('./pages.json'), wide: require('./wide.json'), ayahs: require('./page-ayahs.json'), // wide: longest line of each page, in em
};
