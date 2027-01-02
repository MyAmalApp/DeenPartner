import { useContext, useEffect, useState, useRef } from 'react';
import { TextInput, View, Text, Linking } from 'react-native';
import { AYAHS, SURAHS } from '../data';
import { HIFZ, QURAN, QURAN_CREDIT, QURAN_LINK, basmala } from '../quran/source';
import { useRecitation } from '../audio';
import HifzPage, { PARA_PAGE, surahPage } from './HifzPage';
import { MEANINGS } from '../quran/meaning';
import { End, Follow, Top, useApp } from '../store';
import { Bar, Card, Chip, Icon, IconName, Segments, T, Tap } from '../ui';
import HifzRecord from './HifzRecord';
import { QuranRecord, useField } from './Worship';

// The design of the reading section. No Quran text is in the app yet.
export const BN = 'ফাতিহা|বাকারা|আলে ইমরান|নিসা|মায়িদা|আনআম|আরাফ|আনফাল|তাওবা|ইউনুস|হুদ|ইউসুফ|রাদ|ইবরাহীম|হিজর|নাহল|বনী ইসরাঈল|কাহফ|মারইয়াম|ত্বাহা|আম্বিয়া|হাজ্জ|মুমিনূন|নূর|ফুরকান|শুআরা|নামল|কাসাস|আনকাবূত|রূম|লুকমান|সাজদা|আহযাব|সাবা|ফাতির|ইয়াসীন|সাফফাত|সোয়াদ|যুমার|মুমিন|হা-মীম সাজদা|শূরা|যুখরুফ|দুখান|জাসিয়া|আহকাফ|মুহাম্মাদ|ফাতহ|হুজুরাত|ক্বাফ|যারিয়াত|তূর|নাজম|কামার|আর-রাহমান|ওয়াকিয়া|হাদীদ|মুজাদালা|হাশর|মুমতাহিনা|সাফ|জুমুআ|মুনাফিকূন|তাগাবুন|তালাক|তাহরীম|মুলক|কলম|হাক্কা|মাআরিজ|নূহ|জিন|মুযযাম্মিল|মুদ্দাসসির|কিয়ামাহ|দাহর|মুরসালাত|নাবা|নাযিআত|আবাসা|তাকভীর|ইনফিতার|মুতাফফিফীন|ইনশিকাক|বুরূজ|তারিক|আলা|গাশিয়া|ফাজর|বালাদ|শামস|লাইল|দুহা|ইনশিরাহ|তীন|আলাক|কদর|বাইয়্যিনা|যিলযাল|আদিয়াত|কারিআ|তাকাসুর|আসর|হুমাযা|ফীল|কুরাইশ|মাউন|কাওসার|কাফিরূন|নাসর|লাহাব|ইখলাস|ফালাক|নাস'.split('|');
export type Version = 'hifz' | 'noorani';
// A place to open: 's:2:255' is surah 2 ayah 255, 'p:3' is para 3, 'g:12' is page 12.
type Spot = string;
const LINES = { hifz: 15, noorani: 9 };
// The order a beginner learns in. Only the first lesson has its content so far.
const LESSONS: [string, string][] = [['Arabic letters', 'আরবি হরফ পরিচয়'], ['Letter shapes and joining', 'হরফের রূপ ও যুক্ত হরফ'], ['Fatha, kasra, damma', 'যবর, যের, পেশ'], ['Tanween', 'তানভীন (দুই যবর, যের, পেশ)'],
  ['Sukun (jazm)', 'জযম বা সাকিন'], ['Tashdid', 'তাশদীদ'], ['Madd (long sounds)', 'মাদ্দ (টেনে পড়া)'], ['Noon sakin and tanween rules', 'নূন সাকিন ও তানভীনের নিয়ম'], ['Meem sakin rules', 'মীম সাকিনের নিয়ম'], ['Stopping (waqf)', 'ওয়াকফ (থামার নিয়ম)']];
const LETTERS = 'ا ب ت ث ج ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك ل م ن و ه ء ي'.split(' ');
const SOUNDS = 'আলিফ বা তা ছা জীম হা খা দাল যাল রা যা সীন শীন সোয়াদ দোয়াদ ত্ব য আইন গাইন ফা ক্বাফ কাফ লাম মীম নূন ওয়াও হা হামযা ইয়া'.split(' ');

const latin = (v: string) => v.replace(/[০-৯]/g, d => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
// Spelling differs from person to person, so vowel length, doubled letters and punctuation are ignored.
const plain = (v: string) => v.normalize('NFC').toLowerCase().replace(/[\s'’\-.]/g, '').replace(/ী/g, 'ি').replace(/ূ/g, 'ু').replace(/^al|^আল/, '').replace(/(.)\1+/g, '$1');

function search(q: string): Spot[] {
  const s = latin(q).trim().toLowerCase();
  if (!s) return [];
  const ref = s.match(/^(\d{1,3})\s*[:.\/ ]\s*(\d{1,3})$/);
  if (ref) return +ref[1] >= 1 && +ref[1] <= 114 && +ref[2] >= 1 && +ref[2] <= AYAHS[+ref[1] - 1] ? [`s:${+ref[1]}:${+ref[2]}`] : [];
  const para = s.match(/^(?:para|juz|পারা)\s*(\d+)$/);
  if (para) return +para[1] >= 1 && +para[1] <= 30 ? [`p:${+para[1]}`] : [];
  const page = s.match(/^(?:page|পৃষ্ঠা|পাতা)\s*(\d+)$/);
  if (page) return +page[1] >= 1 && +page[1] <= 610 ? [`g:${+page[1]}`] : [];
  if (/^\d+$/.test(s)) return [+s >= 1 && +s <= 114 && `s:${+s}`, +s >= 1 && +s <= 30 && `p:${+s}`, +s >= 1 && +s <= 610 && `g:${+s}`].filter(Boolean) as Spot[];
  // A name, with an ayah number after it if wanted: "baqarah 255".
  const [, name, ayah] = s.match(/^(.*?)[\s:]*(\d*)$/)!;
  const want = plain(name);
  if (!want) return [];
  return SURAHS.map((n, i) => (plain(n).includes(want) || plain(BN[i]).includes(want)) && (!ayah || (+ayah >= 1 && +ayah <= AYAHS[i])) ? `s:${i + 1}${ayah ? `:${+ayah}` : ''}` : '').filter(Boolean).slice(0, 20);
}

// Noorani reading: one card for each ayah, scrolling down. Only a few are drawn at a time.
// Where the Arabic, the meanings and the recitation come from: shown under Settings.
export function Credits() {
  const { c, t } = useApp();
  const [shown, setShown] = useState(false);
  const link = (label: string, url: string) => (
    <T key={url} size={12} color={c.muted} accessibilityRole="link" onPress={() => Linking.openURL(url)} style={{ textDecorationLine: 'underline', paddingVertical: 4 }}>{label}</T>
  );
  return (
    <View style={{ alignItems: 'center' }}>
      <Tap label={t('creditsWord')} accessibilityState={{ expanded: shown }} onPress={() => setShown(!shown)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 40 }}>
        <Icon name="information-outline" size={16} color={c.muted} />
        <T size={12} color={c.muted}>{t('creditsWord')}</T>
        <Icon name={shown ? 'chevron-up' : 'chevron-down'} size={16} color={c.muted} />
      </Tap>
      {shown && (
        <View style={{ alignItems: 'center' }}>
          {!!QURAN_CREDIT && link(`${t('arabicWord')}: ${QURAN_CREDIT}`, QURAN_LINK)}
          {MEANINGS.map(m => link(`${m.name}: ${m.credit}`, 'https://quranenc.com'))}
          {link(`${t('recitationWord')}: Alafasy (audio-cdn.tarteel.ai) · Sudais (audio.qurancdn.com)`, 'https://qul.tarteel.ai')}
        </View>
      )}
    </View>
  );
}

// The source marks headings with <b> tags: show them as bold, not as tags.
const bold = (x: string) => x.split(/<\/?b>/).map((part, i) => (i % 2 ? <Text key={i} style={{ fontWeight: 'bold' }}>{part}</Text> : part));

function AyahList({ n, from, saved, onBookmark, go, name, num, lang, setLang }: { lang: string; setLang: (id: string) => void; n: number; from: number; saved: string[]; onBookmark: (spot: Spot) => void; go: (spot: Spot) => void; name: string; num: (n: number) => string }) {
  const { c, t } = useApp();
  const field = useField();
  const toTop = useContext(Top);
  const max = AYAHS[n - 1];
  const [start, setStart] = useState(from);
  const [count, setCount] = useState(10);
  const [ask, setAsk] = useState('');
  const [tafsir, setTafsir] = useState<number | null>(null);
  // Marking an ayah as read adds it to today's ayahs, which the ranking counts; once a day each.
  const { data, today, updateDay } = useApp();
  const read = data.days[today]?.read ?? [];
  const toggleRead = (key: string) => updateDay(d => {
    const had = d.read?.includes(key);
    return { ...d, read: had ? d.read!.filter(x => x !== key) : [...(d.read ?? []), key], ayahs: Math.max(0, (d.ayahs ?? 0) + (had ? -1 : 1)) };
  });
  const [big, setBig] = useState(false);
  const [note, setNote] = useState<number | null>(null);
  const meaning = MEANINGS.find(x => x.id === lang) ?? MEANINGS[0];
  const words = meaning.surah(n);
  // Scrolling near the bottom brings the next ayahs.
  const end = useContext(End);
  const follow = useContext(Follow);
  const cards = useRef<Record<number, unknown>>({});
  const sound = useRecitation();
  useEffect(() => {
    end.current = () => setCount(k => Math.min(k + 10, max - start + 1));
    return () => { end.current = null; };
  }, [end, max, start]);
  // The recitation carries on from ayah to ayah: show the one being read and bring it into view.
  const heard = sound.now?.ayah[0] === n ? sound.now.ayah[1] : 0;
  useEffect(() => {
    if (!heard || heard < start) return;
    if (heard > start + count - 3) setCount(Math.min(heard - start + 4, max - start + 1));
    const timer = setTimeout(() => follow(cards.current[heard]), 80);
    return () => clearTimeout(timer);
  }, [heard]);
  const jump = (a: number) => { setStart(Math.min(max, Math.max(1, a))); setCount(10); setTafsir(null); setNote(null); toTop(); };
  const typed = +latin(ask).replace(/\D/g, '');
  const submit = () => { if (typed) jump(typed); setAsk(''); };
  const Act = ({ icon, label, onPress, off, on }: { icon: IconName; label: string; onPress?: () => void; off?: boolean; on?: boolean }) => (
    <Tap label={label} disabled={off} accessibilityState={{ disabled: off, selected: on }} onPress={onPress} style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 8, opacity: off ? 0.35 : 1 }}>
      <Icon name={icon} size={22} color={on ? c.gold : c.green} />
      <T size={10} w="bold" color={c.muted}>{label}</T>
    </Tap>
  );
  const shown = Array.from({ length: Math.min(count, max - start + 1) }, (_, i) => start + i);
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Tap label={t('prevSurah')} disabled={n <= 1} onPress={() => go(`s:${n - 1}`)} style={{ width: 34, height: 42, justifyContent: 'center', opacity: n <= 1 ? 0.3 : 1 }}><Icon name="chevron-left" size={28} /></Tap>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <T size={20} w="black" numberOfLines={1}>{name}</T>
          <T size={12} color={c.muted}>{num(max)} {t('uAyahs')}</T>
        </View>
        <Tap label={t('textSize')} accessibilityState={{ selected: big }} onPress={() => setBig(!big)} style={{ width: 34, height: 42, alignItems: 'center', justifyContent: 'center' }}><Icon name={big ? 'magnify-minus-outline' : 'magnify-plus-outline'} /></Tap>
        <Tap label={t('nextSurah')} disabled={n >= 114} onPress={() => go(`s:${n + 1}`)} style={{ width: 34, height: 42, alignItems: 'flex-end', justifyContent: 'center', opacity: n >= 114 ? 0.3 : 1 }}><Icon name="chevron-right" size={28} /></Tap>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <View style={{ flex: 1 }}><TextInput {...field} accessibilityLabel={t('goAyah')} value={ask} onChangeText={setAsk} onSubmitEditing={submit} keyboardType="number-pad" placeholder={`${t('goAyah')} (1-${max})`} /></View>
        <Chip label={t('goWord')} on onPress={submit} />
      </View>
      {MEANINGS.length > 1 && (
        <Segments value={lang} options={MEANINGS.map(x => ({ id: x.id, name: x.name }))} onChange={setLang} />
      )}
      {/* Every surah but the first and the ninth opens with the basmala, shown on its own line. */}
      {!!QURAN && start === 1 && n !== 1 && n !== 9 && (
        <T style={{ fontFamily: 'Quran', fontSize: 28, lineHeight: 56, textAlign: 'center', writingDirection: 'rtl' }}>{basmala(QURAN, n).line}</T>
      )}
      {sound.bar(false)}
      {read.length > 0 && <T size={12} w="bold" color={c.green} style={{ textAlign: 'center' }}>{t('readToday')}: {num(read.length)}</T>}
      {start > 1 && <Chip label={t('earlier')} onPress={() => jump(start - 10)} />}
      {shown.map(a => {
        const spot = `s:${n}:${a}`, marked = saved.includes(spot), done = read.includes(`${n}:${a}`);
        const playing = sound.now?.ayah[0] === n && sound.now.ayah[1] === a;
        return (
          <View key={a} ref={el => { cards.current[a] = el; }}>
          <Card style={{ gap: 10, paddingBottom: 6, borderColor: a === from && from > 1 ? c.gold : c.line }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T w="black" color={c.gold}>{num(n)}:{num(a)}</T>
              {done && <Icon name="check-circle" size={20} />}
            </View>
            {/* Empty lines where a build carries no Arabic text. */}
            {QURAN ? (
              <T style={{ fontFamily: 'Quran', fontSize: big ? 36 : 28, lineHeight: big ? 76 : 60, textAlign: 'right', writingDirection: 'rtl' }}>{a === 1 ? basmala(QURAN, n).first : QURAN[n - 1][a - 1]}</T>
            ) : (
              <View accessibilityLabel={t('quranLater')} style={{ alignItems: 'flex-end', gap: big ? 26 : 18, paddingVertical: big ? 16 : 10 }}>
                {[100, 62].map(w => <View key={w} style={{ width: `${w}%`, height: big ? 14 : 10, borderRadius: 7, backgroundColor: c.line }} />)}
              </View>
            )}
            <T size={big ? 19 : 15} style={{ lineHeight: big ? 29 : 23 }}>{words.text[a - 1]}</T>
            {!meaning.tafsir && !!words.notes[a] && (
              <View style={{ gap: 6 }}>
                <Tap label={t('footnotes')} accessibilityState={{ expanded: note === a }} onPress={() => setNote(note === a ? null : a)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', minHeight: 30 }}>
                  <T size={12} w="bold" color={c.green}>{t('footnotes')}</T>
                  <Icon name={note === a ? 'chevron-up' : 'chevron-down'} size={18} />
                </Tap>
                {note === a && <T size={big ? 15 : 13} color={c.muted} style={{ lineHeight: big ? 24 : 20 }}>{bold(words.notes[a])}</T>}
              </View>
            )}
            {tafsir === a && (
              <View style={{ padding: 12, borderRadius: 14, backgroundColor: c.soft }}>
                {!meaning.tafsir ? <T color={c.muted}>{t('tafsirLater')}</T> : words.notes[a] ? (
                  <>
                    <T size={12} w="bold" color={c.green}>{t('footnotes')} · {meaning.credit.split(' · ')[0]}</T>
                    <T size={big ? 17 : 14} style={{ lineHeight: big ? 28 : 23, marginTop: 6 }}>{bold(words.notes[a])}</T>
                  </>
                ) : <T color={c.muted}>{t('noNote')}</T>}
              </View>
            )}
            <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: c.line }}>
              <Act icon={playing ? 'stop-circle-outline' : 'play-circle-outline'} label={playing ? t('stopWord') : t('playShort')} on={playing} onPress={() => (playing ? sound.stop() : sound.play(Array.from({ length: max - a + 1 }, (_, i): [number, number] => [n, a + i])))} />
              <Act icon="book-open-outline" label={t('tafsirWord')} on={tafsir === a} onPress={() => setTafsir(tafsir === a ? null : a)} />
              <Act icon={marked ? 'bookmark' : 'bookmark-outline'} label={t('saveName')} on={marked} onPress={() => onBookmark(spot)} />
              <Act icon={done ? 'check-circle' : 'check-circle-outline'} label={t('readWord')} on={done} onPress={() => toggleRead(`${n}:${a}`)} />
            </View>
          </Card>
          </View>
        );
      })}
    </View>
  );
}

export default function Mushaf() {
  const { c, t, data, update, onBack, section, today } = useApp();
  const toTop = useContext(Top);
  const field = useField();
  const saved = data.mushaf ?? { version: 'hifz' as Version, marks: [] as Spot[] };
  const set = (x: Partial<typeof saved>) => update(d => ({ ...d, mushaf: { ...saved, ...x } }));
  const [list, setList] = useState<'surah' | 'para' | 'saved'>('surah');
  const [find, setFind] = useState('');
  const [open, setOpen] = useState<Spot | null>(null);
  const [night, setNight] = useState(false);
  const [hidden, setHidden] = useState(false);
  // Pages learnt by heart, private to this phone: page -> the day it was last gone over.
  const memorised = saved.memorised ?? {};
  const keep = (page: number, day?: string) => {
    const next = { ...memorised };
    if (day) next[page] = day; else delete next[page];
    set({ memorised: next });
  };
  const daysSince = (day: string) => Math.round((Date.parse(today) - Date.parse(day)) / 86400000);
  const sound = useRecitation();
  // Turning the page or closing it ends the recitation.
  useEffect(() => () => sound.stop(), [open]);
  const [big, setBig] = useState(false);
  const [record, setRecord] = useState(section === 'quran');
  useEffect(() => setRecord(section === 'quran'), [section]);
  const [journey, setJourney] = useState(false);
  const [learning, setLearning] = useState(true);
  const [lesson, setLesson] = useState<number | null>(null);
  const [letter, setLetter] = useState<number | null>(null);
  // Back closes the page first.
  useEffect(() => {
    if (!open && lesson === null) return;
    onBack.current = () => { setOpen(null); setLesson(null); setLetter(null); return true; };
    return () => { onBack.current = null; };
  }, [open, lesson, onBack]);

  const bangla = data.lang === 'bn';
  const num = (n: number) => (bangla ? n.toLocaleString('bn-BD', { useGrouping: false }) : String(n));
  const surah = (n: number) => (bangla ? BN[n - 1] : SURAHS[n - 1]);
  const title = (spot: Spot) => {
    const [kind, n, a] = spot.split(':');
    if (kind === 'p') return `${t('paraWord')} ${num(+n)}`;
    if (kind === 'g') return `${t('page')} ${num(+n)}`;
    return `${surah(+n)}${a ? ` · ${t('ayah')} ${num(+a)}` : ''}`;
  };
  const show = (spot: Spot) => { setFind(''); setOpen(spot); set({ last: spot }); toTop(); };

  const passed = saved.lessons ?? [];
  if (lesson !== null) {
    const done = passed.includes(lesson);
    return (
      <View style={{ gap: 10 }}>
        <View>
          <T size={12} w="bold" color={c.gold}>{t('lessonWord')} {num(lesson + 1)}</T>
          <T size={22} w="black">{LESSONS[lesson][bangla ? 1 : 0]}</T>
        </View>
        {lesson === 0 ? (
          <>
            <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
              {LETTERS.map((x, i) => (
                <Tap key={i} label={SOUNDS[i]} accessibilityState={{ selected: letter === i }} onPress={() => setLetter(i)} style={{ flexBasis: '17%', flexGrow: 1, maxWidth: '19%', height: 72, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: letter === i ? c.soft : c.card, borderWidth: letter === i ? 2 : 1, borderColor: letter === i ? c.green : c.line }}>
                  <T size={30} style={{ fontFamily: 'Amiri_400Regular', lineHeight: 46 }}>{x}</T>
                  <T size={10} color={c.muted}>{SOUNDS[i]}</T>
                </Tap>
              ))}
            </View>
          </>
        ) : (
          <Card><T color={c.muted} style={{ textAlign: 'center', paddingVertical: 40 }}>{t('lessonLater')}</T></Card>
        )}
        <View accessibilityState={{ disabled: true }} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, opacity: 0.4 }}>
          <Icon name="volume-high" /><T w="bold" color={c.green}>{t('soundLater')}</T>
        </View>
        <Chip label={`${done ? '✓ ' : ''}${t('lessonDone')}`} on={done} onPress={() => set({ lessons: done ? passed.filter(x => x !== lesson) : [...passed, lesson] })} />
      </View>
    );
  }

  if (open && saved.version === 'noorani' && open[0] === 's') {
    const [, n, a] = open.split(':');
    return <AyahList key={open} lang={saved.meaning ?? 'en'} setLang={meaning => set({ meaning })} n={+n} from={a ? +a : 1} saved={saved.marks} go={show} name={surah(+n)} num={num}
      onBookmark={spot => set({ last: spot, marks: saved.marks.includes(spot) ? saved.marks.filter(x => x !== spot) : [spot, ...saved.marks] })} />;
  }

  if (open) {
    const [kind, n] = open.split(':');
    // With the printed pages in the build, a surah or para opens on its page and the arrows turn pages.
    const sheet = HIFZ && saved.version === 'hifz' ? (kind === 'g' ? +n : kind === 'p' ? PARA_PAGE[+n - 1] : surahPage(+n)) : 0;
    const at = sheet || +n;
    const max = sheet ? 610 : kind === 's' ? 114 : kind === 'p' ? 30 : 610;
    const step = (by: number) => show(sheet ? `g:${at + by}` : `${kind}:${at + by}`);
    const marked = saved.marks.includes(open);
    const paper = night ? '#10201A' : '#FFFBEF', ink = night ? '#3E5B4E' : '#E4D9B8';
    const Tool = ({ icon, label, onPress, off, on }: { icon: IconName; label: string; onPress?: () => void; off?: boolean; on?: boolean }) => (
      <Tap label={label} disabled={off} accessibilityState={{ disabled: off, selected: on }} onPress={onPress} style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.3 : 1 }}>
        <Icon name={icon} size={24} color={on ? c.gold : c.green} />
      </Tap>
    );
    return (
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <View style={{ flex: 1 }}>
            <T size={20} w="black" numberOfLines={1}>{title(open)}</T>
            <T size={12} color={c.muted}>{t(saved.version === 'hifz' ? 'mushafHifz' : 'mushafNoorani')}{sheet ? ` · ${t('page')} ${num(sheet)} · ${t('paraWord')} ${num(PARA_PAGE.filter(x => x <= sheet).length)}` : ''}</T>
          </View>
          <Tap label={t('textSize')} accessibilityState={{ selected: big }} onPress={() => setBig(!big)} style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }}><Icon name={big ? 'magnify-minus-outline' : 'magnify-plus-outline'} /></Tap>
          {!!sheet && <Tap label={t(hidden ? 'showText' : 'hideText')} accessibilityState={{ selected: hidden }} onPress={() => setHidden(!hidden)} style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }}><Icon name={hidden ? 'eye-outline' : 'eye-off-outline'} /></Tap>}
          <Tap label={t('nightRead')} accessibilityState={{ selected: night }} onPress={() => setNight(!night)} style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }}><Icon name={night ? 'white-balance-sunny' : 'weather-night'} /></Tap>
          <Tap label={t('bookmark')} accessibilityState={{ selected: marked }} onPress={() => set({ last: open, marks: marked ? saved.marks.filter(x => x !== open) : [open, ...saved.marks] })} style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }}><Icon name={marked ? 'bookmark' : 'bookmark-outline'} color={marked ? c.gold : c.green} /></Tap>
        </View>
        {/* The page itself: empty lines where a build carries no pages. */}
        <View style={{ backgroundColor: paper, borderRadius: 8, borderWidth: 2, borderColor: '#B89B4F', padding: 5 }}>
          <View style={{ borderWidth: 1, borderColor: '#B89B4F', borderRadius: 4, paddingHorizontal: sheet ? 6 : 16, paddingVertical: 10 }}>
            {sheet ? <HifzPage n={sheet} ink={night ? '#E8E2CF' : '#14241D'} rule={ink} big={big} surah={surah} hidden={hidden} reveal={t('showLine')} /> : <>
            {Array.from({ length: LINES[saved.version] }, (_, i) => (
              <View key={i} style={{ height: (saved.version === 'hifz' ? 28 : 46) * (big ? 1.3 : 1), justifyContent: 'center', borderBottomWidth: 1, borderColor: ink }} />
            ))}
            <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ backgroundColor: paper, paddingHorizontal: 14, paddingVertical: 8 }}><T w="bold" color={night ? '#B9D5C8' : '#8A6D2F'}>{t('quranLater')}</T></View>
            </View>
            </>}
          </View>
        </View>
        {!!memorised[sheet] && (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
            <T size={12} w="bold" color={c.green}>{t('memorisedWord')} · {daysSince(memorised[sheet]) ? `${num(daysSince(memorised[sheet]))} ${t('daysAgo')}` : t('revisedToday')}</T>
            {daysSince(memorised[sheet]) > 0 && <Chip label={t('reviseDone')} onPress={() => keep(sheet, today)} />}
          </View>
        )}
        {!!sheet && sound.bar(true)}
        {saved.version === 'noorani' && <T size={12} color={c.muted} style={{ textAlign: 'center' }}>{t('tajweedLater')}</T>}
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderRadius: 18, borderWidth: 1, borderColor: c.line }}>
          <Tool icon="chevron-left" label={t('prevOne')} off={at <= 1} onPress={() => step(-1)} />
          {sheet ? sound.loopAyah : <Tool icon="repeat" label={t('repeatWord')} off />}
          <Tool icon={sound.now ? 'stop-circle' : 'play-circle'} label={sound.now ? t('stopWord') : t('playWord')} off={!sheet} on={!!sound.now} onPress={() => (sound.now ? sound.stop() : sound.play(HIFZ!.ayahs[sheet - 1]))} />
          {!!sheet && sound.loopPage}
          <Tool icon={memorised[sheet] ? 'check-circle' : 'check-circle-outline'} label={t('memorisedWord')} off={!sheet} on={!!memorised[sheet]} onPress={() => keep(sheet, memorised[sheet] ? undefined : today)} />
          <Tool icon="chevron-right" label={t('nextOne')} off={at >= max} onPress={() => step(1)} />
        </View>
      </View>
    );
  }

  const row = (spot: Spot, lead: string, name: string, note?: string) => (
    <Tap key={spot} label={name} onPress={() => show(spot)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, borderBottomWidth: 1, borderColor: c.line }}>
      <T w="black" color={c.gold} style={{ width: 34 }}>{lead}</T>
      <T w="bold" numberOfLines={1} style={{ flex: 1 }}>{name}</T>
      {!!note && <T size={12} color={c.muted}>{note}</T>}
      <Icon name="chevron-right" size={18} color={c.muted} />
    </Tap>
  );
  const spotRow = (spot: Spot) => row(spot, spot[0] === 's' ? num(+spot.split(':')[1]) : '•', title(spot));
  const found = search(find);
  return (
    <View style={{ gap: 10 }}>
      <T size={26} w="black">{t('quran')}</T>
      <Segments value={journey ? 'journey' : record ? 'record' : saved.version} options={[{ id: 'hifz', name: t('hifzShort') }, { id: 'noorani', name: t('nooraniShort') }, { id: 'journey', name: t('journeyShort') }, { id: 'record', name: t('recordShort') }]} onChange={x => { setRecord(x === 'record'); setJourney(x === 'journey'); if (x === 'hifz' || x === 'noorani') set({ version: x }); }} />
      {!record && !journey && saved.version === 'noorani' && (
        <Segments value={learning ? 'learn' : 'read'} options={[{ id: 'learn', name: t('learnWord') }, { id: 'read', name: t('readShort') }]} onChange={x => setLearning(x === 'learn')} />
      )}
      {journey ? <HifzRecord /> : record ? <QuranRecord /> : saved.version === 'noorani' && learning ? (
        <>
          <View style={{ gap: 6 }}>
            <T size={12} w="bold" color={c.muted}>{num(passed.length)}/{num(LESSONS.length)} {t('lessonsLearnt')}</T>
            <Bar value={passed.length} max={LESSONS.length} />
          </View>
          <Card style={{ paddingVertical: 4, gap: 0 }}>
            {LESSONS.map((x, i) => (
              <Tap key={i} label={x[bangla ? 1 : 0]} onPress={() => setLesson(i)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderBottomWidth: i === LESSONS.length - 1 ? 0 : 1, borderColor: c.line }}>
                <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: passed.includes(i) ? c.green : c.soft }}>
                  {passed.includes(i) ? <Icon name="check" size={18} color={c.onGreen} /> : <T w="black" color={c.green}>{num(i + 1)}</T>}
                </View>
                <T w="bold" style={{ flex: 1 }}>{x[bangla ? 1 : 0]}</T>
                <Icon name="chevron-right" size={18} color={c.muted} />
              </Tap>
            ))}
          </Card>
        </>
      ) : (<>
      <TextInput {...field} accessibilityLabel={t('quranFind')} value={find} onChangeText={setFind} placeholder={t('quranFind')} autoCorrect={false} />
      {find.trim() ? (
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          {found.length ? found.map(spotRow) : <T color={c.muted} style={{ paddingVertical: 12 }}>{t('noMatch')}</T>}
        </Card>
      ) : (
        <>
          {!!saved.last && (
            <Tap label={`${t('cont')}: ${title(saved.last)}`} onPress={() => show(saved.last!)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: c.soft }}>
              <Icon name="play" />
              <View style={{ flex: 1 }}><T size={11} w="bold" color={c.muted}>{t('cont')}</T><T w="black" numberOfLines={1}>{title(saved.last)}</T></View>
            </Tap>
          )}
          {HIFZ && saved.version === 'hifz' && (() => {
            const pages = Object.keys(memorised).map(Number);
            // Anything left a week or more is due again, longest waiting first.
            const due = pages.filter(p => daysSince(memorised[p]) >= 7).sort((a, b) => daysSince(memorised[b]) - daysSince(memorised[a]));
            return (
              <Card style={{ gap: 8, paddingVertical: 12 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <T w="black">{t('memorisedWord')}</T>
                  <T w="black" color={c.green}>{num(pages.length)}/{num(610)} {t('page')}</T>
                </View>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: c.soft, overflow: 'hidden' }}><View style={{ height: 6, width: `${(pages.length / 610) * 100}%`, backgroundColor: c.green }} /></View>
                {due.length > 0 && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                    <T size={12} w="bold" color={c.goldText}>{t('reviseDue')}:</T>
                    {due.slice(0, 6).map(p => <Chip key={p} label={`${t('page')} ${num(p)}`} onPress={() => show(`g:${p}`)} />)}
                    {due.length > 6 && <T size={12} color={c.muted}>+{num(due.length - 6)}</T>}
                  </View>
                )}
              </Card>
            );
          })()}
          <Segments value={list} options={[{ id: 'surah', name: t('surahWord') }, { id: 'para', name: t('paraWord') }, { id: 'saved', name: t('savedWord') }]} onChange={setList} />
          {list === 'para' ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {Array.from({ length: 30 }, (_, i) => (
                <Tap key={i} label={`${t('paraWord')} ${i + 1}`} onPress={() => show(`p:${i + 1}`)} style={{ flexBasis: '15%', flexGrow: 1, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.card, borderWidth: 1, borderColor: c.line }}>
                  <T w="black" color={c.green}>{num(i + 1)}</T>
                  {saved.version === 'hifz' && (() => {
                    const n = Object.keys(memorised).filter(p => +p >= PARA_PAGE[i] && +p < (PARA_PAGE[i + 1] ?? 611)).length;
                    return n ? <T size={9} w="bold" color={c.goldText}>{num(n)}/{num((PARA_PAGE[i + 1] ?? 611) - PARA_PAGE[i])}</T> : null;
                  })()}
                </Tap>
              ))}
            </View>
          ) : (
            <Card style={{ paddingVertical: 4, gap: 0 }}>
              {list === 'surah' && SURAHS.map((_, i) => row(`s:${i + 1}`, num(i + 1), surah(i + 1), `${num(AYAHS[i])} ${t('uAyahs')}`))}
              {list === 'saved' && (saved.marks.length ? saved.marks.map(spotRow) : <T color={c.muted} style={{ paddingVertical: 12 }}>{t('noSaved')}</T>)}
            </Card>
          )}
        </>
      )}
      </>)}
    </View>
  );
}
