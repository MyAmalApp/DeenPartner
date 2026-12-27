import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { db, rpc, sync } from '../api';
import { AYAHS, PHRASES, SURAHS } from '../data';
import { AYAH_POINTS, badges, completed, emptyWeek, fridayWindow, GOAL, KAHF_POINTS, PAGE_POINTS, points } from '../friday';
import { useApp, Worship } from '../store';
import { Bar, Card, Chip, Icon, IconName, Select, T, Tap } from '../ui';
import { GroupBoard, Countdown, useTournament } from './Tournament';
import { Pledge, useField } from './Worship';

const DHIKR = [['istighfar', 'water-outline'], ['durood', 'heart-outline'], ['zikr', 'star-four-points-outline']] as const;
const num = (n: number) => n.toLocaleString('en-US');

export default function FridayChallenge() {
  const { c, t, data, day, update, updateDay, go } = useApp();
  const field = useField();
  const board = useTournament();
  const [tab, setTab] = useState<'mine' | 'groups'>('mine');
  const [surah, setSurah] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [pledge, setPledge] = useState<'' | 'ayahs' | 'kahf'>('');
  const local = fridayWindow();
  // With a database, its clock decides. Without one, the phone's does.
  const open = board.state ? board.state.open : local.open;
  const week = { ...emptyWeek(), ...data.friday?.[local.week] };
  if (open && board.state?.kahf) week.kahf = true;
  const mine = badges(data);
  const max = surah ? AYAHS[Number(surah) - 1] : 0;
  const a = Number(from), b = Number(to);
  const ayahs = surah && a >= 1 && b >= a && b <= max ? b - a + 1 : 0;

  const count = (group: string, n: number) => {
    const id = PHRASES.find(p => p.group === group)!.id;
    updateDay(d => ({ ...d, counts: { ...d.counts, [id]: (d.counts[id] ?? 0) + n } }));
  };
  const pages = (n: number) => updateDay(d => ({ ...d, pages: Math.max(0, d.pages + n) }));
  const kahf = (done: boolean) => {
    update(d => ({ ...d, friday: { ...d.friday, [local.week]: { ...emptyWeek(), ...d.friday?.[local.week], kahf: done } } }));
    // A group that joined gets the points too; without one there is nothing to tell the database.
    if (db) sync(data).then(() => rpc('set_kahf', { p_done: done })).then(board.load, () => {});
  };
  const addAyahs = () => {
    updateDay(d => ({ ...d, ayahs: (d.ayahs ?? 0) + ayahs }));
    setPledge(''); setFrom(''); setTo('');
  };
  const step = (label: string, onPress: () => void, name: string) => (
    <View style={{ flex: 1 }}>
      <Tap label={`${label} ${name}`} disabled={!open} onPress={onPress} style={{ minHeight: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: c.soft, opacity: open ? 1 : 0.45 }}><T w="black" color={c.green}>{label}</T></Tap>
    </View>
  );
  const head = (icon: IconName, title: string, value: string, note: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} /></View>
      <View style={{ flex: 1 }}><T size={15} w="black">{title}</T><T size={11} color={c.muted}>{note}</T></View>
      <T size={24} w="black" color={c.green}>{value}</T>
    </View>
  );

  return (
    <View style={{ gap: 12 }}>
      <LinearGradient colors={c.hero} style={{ borderRadius: 26, padding: 18, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name="trophy" size={26} color={c.gold} />
          <T size={19} w="black" color="#fff">{t('challenge')}</T>
        </View>
        <View style={{ alignItems: 'center' }}>
          <T size={46} w="black" color="#fff">{num(points(week))}</T>
          <T size={12} w="bold" color="#ffffffcc">{t('myPoints')}</T>
        </View>
        <Countdown open={open} dark />
      </LinearGradient>

      <View style={{ flexDirection: 'row', padding: 4, gap: 4, borderRadius: 24, backgroundColor: c.soft }}>
        {(['mine', 'groups'] as const).map(x => (
          <Tap key={x} accessibilityRole="tab" accessibilityState={{ selected: tab === x }} label={t(x === 'mine' ? 'myChallenge' : 'groupRanking')} onPress={() => setTab(x)} style={{ flex: 1, minHeight: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === x ? c.green : 'transparent' }}>
            <T w="black" color={tab === x ? c.onGreen : c.green}>{t(x === 'mine' ? 'myChallenge' : 'groupRanking')}</T>
          </Tap>
        ))}
      </View>

      {tab === 'groups' ? <Card><GroupBoard board={board} /></Card> : <>
        {!open && <T size={12} w="bold" color={c.goldText} style={{ textAlign: 'center' }}>{t('challengeClosed')}</T>}

        <Card style={{ borderColor: c.gold, borderWidth: completed(week) ? 2 : 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Icon name={completed(week) ? 'medal' : 'medal-outline'} size={36} color={c.gold} />
            <View style={{ flex: 1 }}>
              <T w="black">{t(completed(week) ? 'badgeWon' : 'badgeGoal')}</T>
              <T size={11} color={c.muted}>{t('istighfar')} {GOAL} · {t('durood')} {GOAL} · {t('kahfName')}</T>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {([['badgeTotal', mine.total], ['badgeStreak', mine.streak]] as const).map(([k, v]) => (
              <View key={k} style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 14, backgroundColor: c.goldSoft }}>
                <T size={22} w="black" color={c.goldText}>{v}</T><T size={11} color={c.goldText}>{t(k)}</T>
              </View>
            ))}
          </View>
        </Card>

        <Card style={{ backgroundColor: week.kahf ? c.soft : c.goldSoft, borderColor: c.gold }}>
          {head('book-open-page-variant', t('kahfName'), `+${num(KAHF_POINTS)}`, t('kahfOnce'))}
          {pledge === 'kahf'
            ? <Pledge amount={KAHF_POINTS} onYes={() => { kahf(true); setPledge(''); }} onNo={() => setPledge('')} />
            : <Tap label={t('kahfDone')} disabled={!open} onPress={() => (week.kahf ? kahf(false) : setPledge('kahf'))} style={{ minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.green, opacity: open ? 1 : 0.45 }}>
              <T w="black" color={c.onGreen}>{week.kahf ? '✓ ' : ''}{t('kahfDone')}</T>
            </Tap>}
        </Card>

        {DHIKR.map(([cat, icon]) => (
          <Card key={cat}>
            {head(icon, t(cat), num(week[cat]), t('onePoint'))}
            {cat !== 'zikr' && <Bar value={week[cat]} max={GOAL} />}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[10, 33, 100].map(n => <View key={n} style={{ flex: 1, flexDirection: 'row' }}>{step(`+${n}`, () => count(cat, n), t(cat))}</View>)}
              <Tap label={`${t('openCounter')}: ${t(cat)}`} onPress={() => go('worship', cat as Worship)} style={{ width: 46, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: c.green }}><Icon name="gesture-tap" color={c.onGreen} /></Tap>
            </View>
          </Card>
        ))}

        <Card>
          {head('book-open-variant', t('quran'), num(Math.max(week.quran * PAGE_POINTS, week.ayahs * AYAH_POINTS)), `${t('page')} = ${PAGE_POINTS} · ${t('ayah')} = ${AYAH_POINTS}`)}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="bold">{t('byPage')}</T><T w="black" color={c.green}>{week.quran} {t('page')}</T></View>
          <View style={{ flexDirection: 'row', gap: 8 }}>{[-1, 1, 5].map(n => <View key={n} style={{ flex: 1, flexDirection: 'row' }}>{step(`${n > 0 ? '+' : ''}${n}`, () => pages(n), t('page'))}</View>)}</View>
          <View style={{ height: 1, backgroundColor: c.line }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="bold">{t('bySurah')}</T><T w="black" color={c.green}>{week.ayahs} {t('ayah')}</T></View>
          <Select label={t('chooseSurah')} value={surah} placeholder={t('chooseSurah')} search={t('search')} anywhere options={SURAHS.map((n, i) => ({ id: String(i + 1), name: `${i + 1}. ${n}` }))} onChange={x => { setSurah(x); setFrom('1'); setTo(''); setPledge(''); }} />
          {!!surah && <>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput {...field} accessibilityLabel={t('fromAyah')} value={from} onChangeText={v => { setFrom(v.replace(/\D/g, '').slice(0, 3)); setPledge(''); }} keyboardType="number-pad" placeholder={t('fromAyah')} />
              <TextInput {...field} accessibilityLabel={t('toAyah')} value={to} onChangeText={v => { setTo(v.replace(/\D/g, '').slice(0, 3)); setPledge(''); }} keyboardType="number-pad" placeholder={`${t('toAyah')} (${max})`} />
            </View>
            {surah === '18' && <T size={11} color={c.goldText}>{t('kahfHint')}</T>}
            {pledge === 'ayahs'
              ? <Pledge amount={ayahs} onYes={addAyahs} onNo={() => setPledge('')} />
              : <Tap label={t('addReading')} disabled={!open || !ayahs} onPress={() => setPledge('ayahs')} style={{ minHeight: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: c.green, opacity: open && ayahs ? 1 : 0.45 }}>
                <T w="black" color={c.onGreen}>{ayahs ? `${ayahs} ${t('ayah')} · +${num(ayahs * AYAH_POINTS)}` : t('addReading')}</T>
              </Tap>}
          </>}
          <T size={11} color={c.muted}>{t('readOnce')}</T>
        </Card>
        <T size={11} color={c.muted} style={{ textAlign: 'center' }}>{t('pointsNote')}</T>
      </>}
    </View>
  );
}
