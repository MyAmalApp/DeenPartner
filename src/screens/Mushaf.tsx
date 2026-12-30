import { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { AYAHS, SURAHS } from '../data';
import { useApp } from '../store';
import { Card, Icon, IconName, Segments, T, Tap } from '../ui';
import { useField } from './Worship';

// The design of the reading section. No Quran text is in the app yet.
const BN = 'ফাতিহা|বাকারা|আলে ইমরান|নিসা|মায়িদা|আনআম|আরাফ|আনফাল|তাওবা|ইউনুস|হুদ|ইউসুফ|রাদ|ইবরাহীম|হিজর|নাহল|বনী ইসরাঈল|কাহফ|মারইয়াম|ত্বাহা|আম্বিয়া|হাজ্জ|মুমিনূন|নূর|ফুরকান|শুআরা|নামল|কাসাস|আনকাবূত|রূম|লুকমান|সাজদা|আহযাব|সাবা|ফাতির|ইয়াসীন|সাফফাত|সোয়াদ|যুমার|মুমিন|হা-মীম সাজদা|শূরা|যুখরুফ|দুখান|জাসিয়া|আহকাফ|মুহাম্মাদ|ফাতহ|হুজুরাত|ক্বাফ|যারিয়াত|তূর|নাজম|কামার|আর-রাহমান|ওয়াকিয়া|হাদীদ|মুজাদালা|হাশর|মুমতাহিনা|সাফ|জুমুআ|মুনাফিকূন|তাগাবুন|তালাক|তাহরীম|মুলক|কলম|হাক্কা|মাআরিজ|নূহ|জিন|মুযযাম্মিল|মুদ্দাসসির|কিয়ামাহ|দাহর|মুরসালাত|নাবা|নাযিআত|আবাসা|তাকভীর|ইনফিতার|মুতাফফিফীন|ইনশিকাক|বুরূজ|তারিক|আলা|গাশিয়া|ফাজর|বালাদ|শামস|লাইল|দুহা|ইনশিরাহ|তীন|আলাক|কদর|বাইয়্যিনা|যিলযাল|আদিয়াত|কারিআ|তাকাসুর|আসর|হুমাযা|ফীল|কুরাইশ|মাউন|কাওসার|কাফিরূন|নাসর|লাহাব|ইখলাস|ফালাক|নাস'.split('|');
export type Version = 'hifz' | 'noorani';
// A place to open: 's:2:255' is surah 2 ayah 255, 'p:3' is para 3, 'g:12' is page 12.
type Spot = string;
const LINES = { hifz: 15, noorani: 9 };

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

export default function Mushaf() {
  const { c, t, data, update, onBack } = useApp();
  const field = useField();
  const saved = data.mushaf ?? { version: 'hifz' as Version, marks: [] as Spot[] };
  const set = (x: Partial<typeof saved>) => update(d => ({ ...d, mushaf: { ...saved, ...x } }));
  const [list, setList] = useState<'surah' | 'para' | 'saved'>('surah');
  const [find, setFind] = useState('');
  const [open, setOpen] = useState<Spot | null>(null);
  const [night, setNight] = useState(false);
  const [big, setBig] = useState(false);
  // Back closes the page first.
  useEffect(() => {
    if (!open) return;
    onBack.current = () => { setOpen(null); return true; };
    return () => { onBack.current = null; };
  }, [open, onBack]);

  const bangla = data.lang === 'bn';
  const num = (n: number) => (bangla ? n.toLocaleString('bn-BD', { useGrouping: false }) : String(n));
  const surah = (n: number) => (bangla ? BN[n - 1] : SURAHS[n - 1]);
  const title = (spot: Spot) => {
    const [kind, n, a] = spot.split(':');
    if (kind === 'p') return `${t('paraWord')} ${num(+n)}`;
    if (kind === 'g') return `${t('page')} ${num(+n)}`;
    return `${surah(+n)}${a ? ` · ${t('ayah')} ${num(+a)}` : ''}`;
  };
  const show = (spot: Spot) => { setFind(''); setOpen(spot); set({ last: spot }); };

  if (open) {
    const [kind, n] = open.split(':');
    const max = kind === 's' ? 114 : kind === 'p' ? 30 : 610;
    const step = (by: number) => show(`${kind}:${+n + by}`);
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
            <T size={12} color={c.muted}>{t(saved.version === 'hifz' ? 'mushafHifz' : 'mushafNoorani')}</T>
          </View>
          <Tap label={t('textSize')} accessibilityState={{ selected: big }} onPress={() => setBig(!big)} style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }}><Icon name={big ? 'magnify-minus-outline' : 'magnify-plus-outline'} /></Tap>
          <Tap label={t('nightRead')} accessibilityState={{ selected: night }} onPress={() => setNight(!night)} style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }}><Icon name={night ? 'white-balance-sunny' : 'weather-night'} /></Tap>
          <Tap label={t('bookmark')} accessibilityState={{ selected: marked }} onPress={() => set({ last: open, marks: marked ? saved.marks.filter(x => x !== open) : [open, ...saved.marks] })} style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }}><Icon name={marked ? 'bookmark' : 'bookmark-outline'} color={marked ? c.gold : c.green} /></Tap>
        </View>
        {/* The page itself: empty lines until the Quran is added. */}
        <View style={{ backgroundColor: paper, borderRadius: 8, borderWidth: 2, borderColor: '#B89B4F', padding: 5 }}>
          <View style={{ borderWidth: 1, borderColor: '#B89B4F', borderRadius: 4, paddingHorizontal: 16, paddingVertical: 10 }}>
            {Array.from({ length: LINES[saved.version] }, (_, i) => (
              <View key={i} style={{ height: (saved.version === 'hifz' ? 28 : 46) * (big ? 1.3 : 1), justifyContent: 'center', borderBottomWidth: 1, borderColor: ink }} />
            ))}
            <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ backgroundColor: paper, paddingHorizontal: 14, paddingVertical: 8 }}><T w="bold" color={night ? '#B9D5C8' : '#8A6D2F'}>{t('quranLater')}</T></View>
            </View>
          </View>
        </View>
        {saved.version === 'noorani' && <T size={12} color={c.muted} style={{ textAlign: 'center' }}>{t('tajweedLater')}</T>}
        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderRadius: 18, borderWidth: 1, borderColor: c.line }}>
          <Tool icon="chevron-left" label={t('prevOne')} off={+n <= 1} onPress={() => step(-1)} />
          <Tool icon="repeat" label={t('repeatWord')} off />
          <Tool icon="play-circle" label={t('playWord')} off />
          <Tool icon="check-circle-outline" label={t('readWord')} off />
          <Tool icon="chevron-right" label={t('nextOne')} off={+n >= max} onPress={() => step(1)} />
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
      <Segments value={saved.version} options={[{ id: 'hifz', name: t('mushafHifz') }, { id: 'noorani', name: t('mushafNoorani') }]} onChange={version => set({ version })} />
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
          <Segments value={list} options={[{ id: 'surah', name: t('surahWord') }, { id: 'para', name: t('paraWord') }, { id: 'saved', name: t('savedWord') }]} onChange={setList} />
          {list === 'para' ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {Array.from({ length: 30 }, (_, i) => (
                <Tap key={i} label={`${t('paraWord')} ${i + 1}`} onPress={() => show(`p:${i + 1}`)} style={{ flexBasis: '15%', flexGrow: 1, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.card, borderWidth: 1, borderColor: c.line }}>
                  <T w="black" color={c.green}>{num(i + 1)}</T>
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
    </View>
  );
}
