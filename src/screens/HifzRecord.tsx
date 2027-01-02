import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { AYAHS, SURAHS } from '../data';
import { HIFZ } from '../quran/source';
import { useApp } from '../store';
import { Bar, Card, Chip, Icon, Segments, Select, T, Tap } from '../ui';
import { PARA_PAGE } from './HifzPage';
import { BN } from './Mushaf';
import { useField } from './Worship';

const paraPages = (n: number) => Array.from({ length: (PARA_PAGE[n] ?? 611) - PARA_PAGE[n - 1] }, (_, i) => PARA_PAGE[n - 1] + i);

// Everything memorised so far, kept for good: it does not start afresh with the monthly competition.
export default function HifzRecord() {
  const { c, t, data, update, today } = useApp();
  const field = useField();
  const [pick, setPick] = useState('');
  const [upTo, setUpTo] = useState('');
  const [para, setPara] = useState(0);
  const [tab, setTab] = useState<'surah' | 'para' | 'month'>('surah');
  const [adding, setAdding] = useState(false);
  if (!HIFZ) return null;
  const saved = data.mushaf ?? { version: 'hifz' as const, marks: [] as string[] };
  const pages = saved.memorised ?? {};
  const bangla = data.lang === 'bn';
  const num = (n: number) => (bangla ? n.toLocaleString('bn-BD', { useGrouping: false }) : String(n));
  const surah = (n: number) => (bangla ? BN[n - 1] : SURAHS[n - 1]);

  // An ayah counts once, whether it came from a ticked page or from a surah.
  const known = new Set<string>();
  const add = (p: number) => HIFZ!.ayahs[p - 1].forEach(([s, a]) => known.add(`${s}:${a}`));
  const upToSurah = (n: number, last: number) => { for (let a = 1; a <= last; a++) known.add(`${n}:${a}`); };
  Object.keys(pages).forEach(p => add(+p));
  Object.entries(saved.surahs ?? {}).forEach(([n, last]) => upToSurah(+n, last));
  // Marks made with the earlier tracker are still counted.
  Object.entries(data.hifz.surah).forEach(([n, x]) => x === 2 && upToSurah(+n, AYAHS[+n - 1]));
  Object.entries(data.hifz.juz).forEach(([n, x]) => x === 2 && paraPages(+n).forEach(add));

  const inSurah = AYAHS.map((max, i) => Array.from({ length: max }, (_, a) => known.has(`${i + 1}:${a + 1}`)).filter(Boolean).length);
  const inPara = PARA_PAGE.map((_, i) => {
    const all = new Set(paraPages(i + 1).flatMap(p => HIFZ!.ayahs[p - 1].map(([s, a]) => `${s}:${a}`)));
    let have = 0;
    all.forEach(x => known.has(x) && have++);
    return Math.floor((have / all.size) * 100);
  });
  const started = inSurah.map((have, i) => ({ n: i + 1, have })).filter(x => x.have > 0);

  const digits = (v: string) => +v.replace(/[০-৯]/g, d => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/\D/g, '');
  const edit = (n: number, have: number) => { setAdding(true); setPick(String(n)); setUpTo(String(saved.surahs?.[n] ?? have)); };
  const save = () => {
    const n = +pick, last = Math.min(AYAHS[n - 1], digits(upTo));
    update(d => {
      const m = d.mushaf ?? saved, surahs = { ...m.surahs }, old = { ...d.hifz.surah };
      delete old[n];
      if (last) surahs[n] = last; else delete surahs[n];
      return { ...d, mushaf: { ...m, surahs }, hifz: { ...d.hifz, surah: old } };
    });
    setPick(''); setUpTo(''); setAdding(false);
  };
  const wholePara = (n: number, on: boolean) => {
    update(d => {
      const m = d.mushaf ?? saved, memorised = { ...m.memorised }, juz = { ...d.hifz.juz };
      paraPages(n).forEach(p => { if (on) memorised[p] ??= today; else delete memorised[p]; });
      delete juz[n];
      return { ...d, mushaf: { ...m, memorised }, hifz: { ...d.hifz, juz } };
    });
    setPara(0);
  };

  const Count = ({ value, label }: { value: string; label: string }) => (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <T size={20} w="black" color={c.green}>{value}</T>
      <T size={11} w="bold" color={c.muted}>{label}</T>
    </View>
  );
  const full = started.filter(x => x.have === AYAHS[x.n - 1]), partial = started.filter(x => x.have < AYAHS[x.n - 1]);
  const months = Object.entries(saved.months ?? {}).sort((a, b) => b[0].localeCompare(a[0]));
  return (
    <View style={{ gap: 12 }}>
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name="head-heart-outline" size={28} color={c.gold} /><T size={17} w="black">{t('myHifz')}</T></View>
        <View style={{ flexDirection: 'row' }}>
          <Count value={num(known.size)} label={`${t('ayah')} / ${num(6236)}`} />
          <Count value={num(inSurah.filter((have, i) => have === AYAHS[i]).length)} label={`${t('surahWord')} / ${num(114)}`} />
          <Count value={num(inPara.filter(x => x === 100).length)} label={`${t('paraWord')} / ${num(30)}`} />
        </View>
        <Bar value={known.size} max={6236} />
        <T size={11} color={c.muted}>{t('onThisPhone')}</T>
      </Card>

      <Segments value={tab} options={[{ id: 'surah', name: t('surahWord') }, { id: 'para', name: t('paraWord') }, { id: 'month', name: t('monthlyShort') }]} onChange={setTab} />

      {tab === 'para' && (
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {inPara.map((pct, i) => (
              <Tap key={i} label={`${t('paraWord')} ${i + 1}`} accessibilityState={{ selected: para === i + 1 }} onPress={() => setPara(para === i + 1 ? 0 : i + 1)} style={{ flexBasis: '15%', flexGrow: 1, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: pct === 100 ? c.green : pct ? c.soft : c.card, borderWidth: para === i + 1 ? 2 : 1, borderColor: para === i + 1 ? c.gold : c.line }}>
                <T w="black" color={pct === 100 ? c.onGreen : c.green}>{num(i + 1)}</T>
                {pct > 0 && pct < 100 && <T size={9} w="bold" color={c.goldText}>{num(pct)}%</T>}
              </Tap>
            ))}
          </View>
          {para > 0 && (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Chip grow on label={`${t('paraWord')} ${num(para)}: ${t('allMemorised')}`} onPress={() => wholePara(para, true)} />
              <Chip grow label={t('remove')} onPress={() => wholePara(para, false)} />
            </View>
          )}
        </Card>
      )}

      {tab === 'surah' && (
        <>
          <Chip label={`+ ${t('addMemorised')}`} on={adding} onPress={() => { setAdding(!adding); setPick(''); }} />
          {adding && (
            <Card style={{ gap: 10 }}>
              <Select label={t('surahWord')} value={pick} placeholder="—" search={t('findWord')} anywhere options={SURAHS.map((_, i) => ({ id: String(i + 1), name: `${num(i + 1)}. ${surah(i + 1)}` }))}
                onChange={v => { setPick(v); setUpTo(String(inSurah[+v - 1] || AYAHS[+v - 1])); }} />
              {!!pick && (
                <>
                  <T size={12} color={c.muted}>{t('lobbyUpTo')} (0-{num(AYAHS[+pick - 1])})</T>
                  <TextInput {...field} accessibilityLabel={t('lobbyUpTo')} value={upTo} onChangeText={setUpTo} keyboardType="number-pad" />
                  <Chip label={t('saveName')} on onPress={save} />
                </>
              )}
            </Card>
          )}
          {([['memorisedSurahs', full], ['learningSurahs', partial]] as const).map(([heading, list]) => (heading === 'memorisedSurahs' || list.length > 0) && (
            <Card key={heading} style={{ gap: 0, paddingVertical: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 6 }}>
                <T w="black">{t(heading)}</T>
                <T w="black" color={c.green}>{num(list.length)}</T>
              </View>
              {!list.length && <T size={12} color={c.muted}>{t('noneYet')}</T>}
              {list.map(x => (
                <Tap key={x.n} label={surah(x.n)} onPress={() => edit(x.n, x.have)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, borderTopWidth: 1, borderColor: c.line }}>
                  <T w="black" color={c.gold} style={{ width: 30 }}>{num(x.n)}</T>
                  <T w="bold" numberOfLines={1} style={{ flex: 1 }}>{surah(x.n)}</T>
                  <T size={12} color={c.muted}>{heading === 'memorisedSurahs' ? `${num(x.have)} ${t('uAyahs')}` : `${num(x.have)}/${num(AYAHS[x.n - 1])}`}</T>
                  {heading === 'memorisedSurahs' ? <Icon name="check-circle" size={18} /> : <View style={{ width: 44 }}><Bar value={x.have} max={AYAHS[x.n - 1]} /></View>}
                </Tap>
              ))}
            </Card>
          ))}
        </>
      )}

      {tab === 'month' && (
        <Card style={{ gap: 8 }}>
          {!months.length && <T size={12} color={c.muted}>{t('noneYet')}</T>}
          {months.map(([month, m]) => (
            <View key={month} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <T size={13} style={{ flex: 1 }}>{new Date(`${month}-01T00:00:00`).toLocaleDateString(bangla ? 'bn-BD' : 'en-GB', { month: 'short', year: 'numeric' })} · {m.kind === 'p' ? `${t('paraWord')} ${num(m.num)}` : surah(m.num)}</T>
              <T size={13} w="black" color={m.done === m.total ? c.green : c.muted}>{m.done === m.total ? '✓ ' : ''}{num(m.done)}/{num(m.total)}</T>
            </View>
          ))}
        </Card>
      )}
    </View>
  );
}
