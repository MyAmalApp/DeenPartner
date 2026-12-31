// Translations from QuranEnc.com, kept word for word. Their terms: no changes, credit QuranEnc.com
// and the publisher, show the version, and move to newer versions when they appear.
export type Meaning = { id: string; name: string; credit: string; text: string[][]; notes: Record<string, string> };

const en = require('./en.json') as Pick<Meaning, 'text' | 'notes'>;

export const MEANINGS: Meaning[] = [
  { id: 'en', name: 'English', credit: 'Saheeh International · QuranEnc.com · v1.1.2', text: en.text, notes: en.notes },
];
