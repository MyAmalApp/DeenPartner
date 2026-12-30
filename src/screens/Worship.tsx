import { useEffect, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Svg, { Circle } from 'react-native-svg';
import { AYAHS, Group, PHRASES, PRAYERS, SURAHS } from '../data';
import { toggle, useApp, Worship as W } from '../store';
import { F } from '../theme';
import Hifz from './Hifz';
import LockCounter from './LockCounter';
import VoiceCounter from './VoiceCounter';
import { Bar, Card, Check, Chip, Icon, Select, T, Tap } from '../ui';

const digits = (v: string) => v.replace(/[০-৯]/g, c => String('০১২৩৪৫৬৭৮৯'.indexOf(c))).replace(/\D/g, '');
export const useField = () => {
  const { c } = useApp();
  return { placeholderTextColor: c.muted, style: { minHeight: 46, borderRadius: 14, paddingHorizontal: 14, backgroundColor: c.soft, color: c.text, fontFamily: F.med, flexGrow: 1, flexShrink: 1, minWidth: 70 } };
};

// Typed numbers are confirmed with a promise before they are added.
export function Pledge({ amount, onYes, onNo }: { amount: number; onYes: () => void; onNo: () => void }) {
  const { c, t } = useApp();
  return (
    <View style={{ gap: 10, padding: 14, borderRadius: 16, borderWidth: 1.5, borderColor: c.gold }}>
      <T w="black" style={{ textAlign: 'center', lineHeight: 24 }}>{t('pledge')}</T>
      <T size={24} w="black" color={c.green} style={{ textAlign: 'center' }}>+{amount}</T>
      <Chip label={t('pledgeYes')} on onPress={onYes} />
      <Chip label={t('cancel')} onPress={onNo} />
    </View>
  );
}

// A 33-bead tasbih ring: one bead lights for each count.
function Beads({ count }: { count: number }) {
  const { c } = useApp();
  const lit = count === 0 ? 0 : ((count - 1) % 33) + 1;
  return (
    <Svg width={260} height={260} style={{ position: 'absolute' }}>
      {Array.from({ length: 33 }, (_, i) => {
        const a = (i / 33) * 2 * Math.PI - Math.PI / 2;
        return <Circle key={i} cx={130 + 118 * Math.cos(a)} cy={130 + 118 * Math.sin(a)} r={8} fill={i < lit ? c.gold : c.soft} />;
      })}
    </Svg>
  );
}

function Counter({ group }: { group: Group }) {
  const { c, t, data, day, update, updateDay } = useApp();
  const field = useField();
  const list = PHRASES.filter(x => x.group === group);
  const [id, setId] = useState(list[0].id);
  const [custom, setCustom] = useState('');
  const [pledge, setPledge] = useState(0);
  const ph = list.find(x => x.id === id)!;
  const count = day.counts[id] ?? 0;
  const target = data.targets[id] ?? 100;
  // A negative number corrects a mistake. The count never goes below zero.
  const add = (value: number) => {
    const n = Math.max(value, -count);
    if (!n) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    updateDay(d => ({ ...d, counts: { ...d.counts, [id]: (d.counts[id] ?? 0) + n }, log: [...d.log, { id, n }].slice(-200) }));
  };
  const undo = () => updateDay(d => {
    const i = d.log.map(x => x.id).lastIndexOf(id);
    if (i < 0) return d;
    return { ...d, counts: { ...d.counts, [id]: Math.max(0, (d.counts[id] ?? 0) - d.log[i].n) }, log: d.log.filter((_, j) => j !== i) };
  });
  return (
    <View style={{ gap: 12 }}>
      {list.length > 1 && <Select label={t('dhikrPick')} value={id} options={list.map(x => ({ id: x.id, name: x[data.lang] }))} onChange={x => { setId(x); setPledge(0); }} />}
      <Card style={{ alignItems: 'stretch' }}>
        <T style={{ fontFamily: F.ar, fontSize: 32, lineHeight: 62, textAlign: 'center', writingDirection: 'rtl' }}>{ph.ar}</T>
        <T color={c.muted} style={{ textAlign: 'center' }}>{ph[data.lang]}</T>
        <View style={{ width: 260, height: 260, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' }}>
          <Beads count={count} />
          <Tap onPress={() => add(1)} label={`+1 ${ph.en}`} style={{ width: 196, height: 196, borderRadius: 98, backgroundColor: c.green, alignItems: 'center', justifyContent: 'center' }}>
            <T size={52} w="black" color={c.onGreen}>{count}</T>
            <T size={12} w="bold" color={c.onGreen}>{t('rounds')}: {Math.floor(count / 33)}</T>
          </Tap>
        </View>
        <T size={12} color={c.muted} style={{ textAlign: 'center' }}>{t('tapCount')}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[1, 5, 10, 15, 50, 100].map(n => <View key={n} style={{ flexBasis: '30%', flexGrow: 1 }}><Chip grow label={`+${n}`} onPress={() => add(n)} /></View>)}</View>
        <View style={{ flexDirection: 'row', gap: 8 }}>{[1, 10, 100].map(n => <View key={n} style={{ flex: 1 }}><Tap label={`−${n}`} onPress={() => add(-n)} style={{ minHeight: 40, borderRadius: 20, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}><T w="bold" color={c.muted}>−{n}</T></Tap></View>)}</View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput {...field} value={custom} onChangeText={v => { setCustom(digits(v).slice(0, 5)); setPledge(0); }} keyboardType="number-pad" placeholder={t('custom')} />
          <Chip label={t('add')} onPress={() => setPledge(Number(custom))} />
          <Chip label="−" onPress={() => { add(-Number(custom)); setCustom(''); }} />
          <Chip label={t('undo')} onPress={undo} />
        </View>
        {pledge > 0 && <Pledge amount={pledge} onYes={() => { add(pledge); setPledge(0); setCustom(''); }} onNo={() => setPledge(0)} />}
      </Card>
      <VoiceCounter key={`voice-${id}`} onAdd={add} />
      <LockCounter key={id} id={id} label={ph[data.lang]} count={count} />
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="black">{t('target')}</T><T w="bold" color={c.gold}>{count}/{target}</T></View>
        <Bar value={count} max={target} />
        <View style={{ flexDirection: 'row', gap: 8 }}>{[33, 100, 500, 1000].map(n => <View key={n} style={{ flex: 1 }}><Chip grow label={String(n)} on={target === n} onPress={() => update(d => ({ ...d, targets: { ...d.targets, [id]: n } }))} /></View>)}</View>
      </Card>
    </View>
  );
}

// A number for today that can be added to or corrected.
function DayNumber({ field: key, title, note }: { field: 'ayahs' | 'nafl'; title: string; note: string }) {
  const { c, t, day, updateDay } = useApp();
  const field = useField();
  const [value, setValue] = useState('');
  const [pledge, setPledge] = useState(0);
  const change = (sign: number) => {
    const n = Number(value) * sign;
    if (n) updateDay(d => ({ ...d, [key]: Math.max(0, Math.min(10000, (d[key] ?? 0) + n)) }));
    setValue('');
  };
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="black">{title}</T><T size={22} w="black" color={c.green}>{day[key] ?? 0}</T></View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput {...field} accessibilityLabel={title} value={value} onChangeText={v => { setValue(digits(v).slice(0, 4)); setPledge(0); }} keyboardType="number-pad" placeholder={t('custom')} />
        <Chip label={t('add')} onPress={() => (key === 'ayahs' && Number(value) > 0 ? setPledge(Number(value)) : change(1))} /><Chip label="−" onPress={() => change(-1)} />
      </View>
      {pledge > 0 && <Pledge amount={pledge} onYes={() => { change(1); setPledge(0); }} onNo={() => setPledge(0)} />}
      <T size={12} color={c.muted}>{note}</T>
    </Card>
  );
}

function Quran() {
  const { c, t, data, day, update, updateDay, go } = useApp();
  const field = useField();
  const q = data.quran, max = AYAHS[q.surah - 1];
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState('');
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
  const matches = SURAHS.map((name, i) => ({ name, n: i + 1 })).filter(x => norm(`${x.n}${x.name}`).includes(norm(digits(find) || find)));
  const setAyah = (a: number) => update(d => ({ ...d, quran: { ...d.quran, ayah: Math.min(max, Math.max(1, a)) } }));
  const pages = (n: number) => updateDay(d => ({ ...d, pages: Math.max(0, d.pages + n) }));
  return (
    <View style={{ gap: 12 }}>
      <Tap label={t('readQuran')} onPress={() => go('mushaf')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: c.green }}>
        <Icon name="book-open-page-variant-outline" size={26} color={c.onGreen} />
        <T size={16} w="black" color={c.onGreen} style={{ flex: 1 }}>{t('readQuran')}</T>
        <Icon name="chevron-right" color={c.onGreen} />
      </Tap>
      <Card>
        <T size={11} w="black" color={c.gold} style={{ letterSpacing: 1.4, textTransform: 'uppercase' }}>{t('cont')}</T>
        <T size={28} w="black">{SURAHS[q.surah - 1]}</T>
        <T color={c.muted}>{t('ayah')} {q.ayah} {t('of')} {max}</T>
        <Bar value={q.ayah} max={max} />
        <View style={{ flexDirection: 'row', gap: 8 }}>{[-1, 1, 5, 10].map(n => <View key={n} style={{ flex: 1 }}><Chip grow label={`${n > 0 ? '+' : ''}${n}`} onPress={() => setAyah(q.ayah + n)} /></View>)}</View>
        <Chip label={t('chooseSurah')} on={open} onPress={() => setOpen(!open)} />
        {open && (
          <View style={{ gap: 8 }}>
            <TextInput {...field} value={find} onChangeText={setFind} placeholder={t('search')} />
            <ScrollView nestedScrollEnabled style={{ maxHeight: 260 }} keyboardShouldPersistTaps="handled">
              {matches.map(x => (
                <Tap key={x.n} onPress={() => { update(d => ({ ...d, quran: { surah: x.n, ayah: 1 } })); setOpen(false); setFind(''); }} style={{ flexDirection: 'row', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderColor: c.line }}>
                  <T w="bold" color={c.gold} style={{ width: 34 }}>{x.n}</T><T w="bold" style={{ flex: 1 }}>{x.name}</T><T color={c.muted}>{AYAHS[x.n - 1]}</T>
                </Tap>
              ))}
            </ScrollView>
          </View>
        )}
      </Card>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="black">{t('pages')}</T><T size={22} w="black" color={c.green}>{day.pages}</T></View>
        <View style={{ flexDirection: 'row', gap: 8 }}>{[-1, 1, 5].map(n => <View key={n} style={{ flex: 1 }}><Chip grow label={`${n > 0 ? '+' : ''}${n}`} onPress={() => pages(n)} /></View>)}</View>
      </Card>
      <DayNumber field="ayahs" title={t('ayahsToday')} note={t('ayahsNote')} />
      <Hifz />
    </View>
  );
}

function Salah() {
  const { t, day, updateDay } = useApp();
  const flip = (p: string) => updateDay(d => ({ ...d, prayers: toggle(d.prayers, p) }));
  return (
    <View style={{ gap: 12 }}>
      <Card><T w="black">{t('fard')}</T><View>{PRAYERS.map((p, i) => <Check key={p} label={t(p)} on={day.prayers.includes(p)} last={i === 4} onPress={() => flip(p)} />)}</View></Card>
      <DayNumber field="nafl" title={t('naflCount')} note={t('private')} />
      <Card>
        <T w="black">{t('nafl')}</T>
        <View>
          {(['tahajjud', 'duha'] as const).map(p => <Check key={p} label={t(p)} on={day.deeds.includes(p)} onPress={() => updateDay(d => ({ ...d, deeds: toggle(d.deeds, p) }))} />)}
          <Check label={t('fasting')} last on={day.fast} onPress={() => updateDay(d => ({ ...d, fast: !d.fast }))} />
        </View>
      </Card>
    </View>
  );
}

export default function Worship() {
  const { t, c, section } = useApp();
  const [tab, setTab] = useState<W>(section);
  useEffect(() => setTab(section), [section]);
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name="star-crescent" size={28} color={c.gold} /><T size={26} w="black">{t('worship')}</T></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(['istighfar', 'durood', 'zikr', 'quran', 'salah'] as W[]).map(x => <Chip key={x} label={t(x)} on={tab === x} onPress={() => setTab(x)} />)}
      </View>
      {tab === 'quran' ? <Quran /> : tab === 'salah' ? <Salah /> : <Counter key={tab} group={tab} />}
    </View>
  );
}
