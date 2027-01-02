import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { CATS, daysIn, Item, everything, ITEMS, monthDays, Own, Plan, planned, Reflection, score, report, today as todayOf, write } from '../amal';
import { offset, dayKey, useApp } from '../store';
import { Bar, Card, Chip, Icon, Segments, Select, T, Tap } from '../ui';
import { useField } from './Worship';
import { BN } from './Mushaf';
import { AYAHS, SURAHS } from '../data';

const HADITH: [string, string][] = [['Riyad as-Salihin', 'রিয়াদুস সালিহীন'], ['Forty Hadith (Nawawi)', 'ইমাম নববীর ৪০ হাদিস'], ['Sahih al-Bukhari', 'সহীহ বুখারী'], ['Sahih Muslim', 'সহীহ মুসলিম'], ['Sunan Abi Dawud', 'সুনান আবু দাউদ'], ['Jami at-Tirmidhi', 'জামে তিরমিযী']];
const SEERAH: [string, string][] = [['The Sealed Nectar', 'আর-রাহীকুল মাখতূম'], ['Sirat Ibn Hisham', 'সীরাতে ইবনে হিশাম']];
// Kinds of reading rather than particular authors, since people follow different ones.
const LITERATURE: [string, string][] = [['Aqidah', 'আকীদা'], ['Fiqh and rulings', 'ফিকহ ও মাসায়েল'], ['Purification of the heart', 'আত্মশুদ্ধি'], ['Lives of the Companions', 'সাহাবীদের জীবনী'], ['Islamic history', 'ইসলামের ইতিহাস'], ['Family and character', 'পরিবার ও আখলাক']];
// The plan is laid out by subject, each holding what to read and how much.
const PLAN: [string, [string, string], (x: Item) => boolean][] = [
  ['namaz', ['Prayer', 'নামাজ'], x => x.cat === 'namaz'],
  ['quran', ['Quran', 'কুরআন'], x => x.cat === 'quran'],
  ['hadith', ['Hadith', 'হাদিস'], x => x.id === 'hadith'],
  ['book', ['Islamic literature', 'ইসলামি সাহিত্য'], x => x.id === 'book'],
  ['seerah', ['Seerah', 'সীরাহ'], x => x.id === 'seerah'],
  ['zikr', ['Dhikr', 'যিকির'], x => x.cat === 'zikr'],
  ['roza', ['Fasting', 'রোজা'], x => x.cat === 'roza'],
  ['amal', ['Good deeds', 'আমল'], x => x.cat === 'amal'],
  ['own', ['My own', 'নিজের'], x => x.cat === 'own'],
];

type Pane = 'today' | 'month' | 'plan' | 'self';
// Set by the Home card when last month's result is tapped.
let reportAsked = '';

export default function Amal() {
  const { c, t, data, today, update, go } = useApp();
  const field = useField();
  const [pane, setPane] = useState<Pane>(() => (reportAsked ? 'month' : 'today'));
  const [own, setOwn] = useState('');
  const [typed, setTyped] = useState<Record<string, boolean>>({});
  // The month being looked back on; empty means this one.
  const [seen, setSeen] = useState(() => { const m = reportAsked; reportAsked = ''; return m; });
  const bn = data.lang === 'bn';
  const num = (n: number) => (bn ? n.toLocaleString('bn-BD', { useGrouping: false }) : String(n));
  const name = (x: Item) => (bn ? x.bn : x.en);
  const month = today.slice(0, 7), dayNo = +today.slice(8);
  const monthName = new Date(`${today}T12:00:00`).toLocaleDateString(bn ? 'bn-BD' : 'en-GB', { month: 'long', year: 'numeric' });
  const plan = data.plans?.[month];
  const last = Object.keys(data.plans ?? {}).filter(m => m < month).sort().pop();
  const items = planned(plan);
  const savePlan = (fn: (p: Plan) => Plan) => update(d => ({ ...d, plans: { ...d.plans, [month]: fn(d.plans?.[month] ?? { targets: {}, own: [] }) } }));
  const preset = (i: number) => savePlan(p => ({ ...p, targets: { ...p.targets, ...Object.fromEntries(ITEMS.map(x => [x.id, x.presets[i]])) } }));
  const presets = (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {(['light', 'medium', 'heavy'] as const).map((k, i) => <Chip key={k} grow label={t(k)} onPress={() => preset(i)} />)}
    </View>
  );
  const surahs = SURAHS.map((s, i) => ({ id: String(i + 1), name: `${num(i + 1)}. ${bn ? BN[i] : s}` }));
  // A surah to recite is ticked day by day; one to study is shared out ayah by ayah over the month.
  const addSurah = (kind: 'tr' | 'mn', n: number) => {
    const id = `${kind}${n}`, study = kind === 'mn';
    const entry: Own = { id, cat: 'quran', check: !study, step: study ? 5 : 1, name: `${study ? 'অর্থ ও ব্যাখ্যা' : 'তিলাওয়াত'}: সূরা ${BN[n - 1]}`, en: `${study ? 'Meaning and tafsir' : 'Recite'}: ${SURAHS[n - 1]}` };
    savePlan(p => ({ ...p, own: [...p.own.filter(o => o.id !== id), entry], targets: { ...p.targets, [id]: study ? AYAHS[n - 1] : 30 } }));
  };
  const Step = ({ icon, label, onPress }: { icon: 'plus' | 'minus' | 'chevron-left' | 'chevron-right'; label: string; onPress: () => void }) => (
    <Tap label={label} onPress={onPress} style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={18} /></Tap>
  );
  const grouped = (list: Item[], row: (x: Item, i: number) => React.ReactNode) => Object.keys(CATS).map(cat => {
    const inside = list.filter(x => x.cat === cat);
    return inside.length > 0 && (
      <Card key={cat} style={{ gap: 0, paddingVertical: 8 }}>
        <T size={12} w="black" color={c.goldText} style={{ paddingVertical: 4 }}>{CATS[cat][bn ? 1 : 0]}</T>
        {inside.map(row)}
      </Card>
    );
  });

  const bookPick = (id: string, label: 'hadithBook' | 'seerahBook' | 'litBook', known: [string, string][], start: number) => {
    const value = plan?.picks?.[id] ?? '';
    const choose = (v: string) => savePlan(p => ({ ...p, picks: { ...p.picks, [id]: v }, targets: { ...p.targets, [id]: p.targets[id] || (v ? start : 0) } }));
    // A saved name that is not among the suggestions is one the person typed.
    const at = known.findIndex(k => k.includes(value));
    const typing = typed[id] || (!!value && at < 0);
    // Typing one's own comes first, so a long list never hides it.
    const options = [{ id: 'other', name: t('otherName') }, ...known.map(([en, b], i) => ({ id: String(i), name: bn ? b : en })), ...(value || typing ? [{ id: 'none', name: t('clearChoice') }] : [])];
    return (
      <View style={{ gap: 6 }}>
        <Select label={t(label)} value={typing ? 'other' : at >= 0 ? String(at) : ''} placeholder={t('chooseOne')} options={options} onChange={v => {
          setTyped(x => ({ ...x, [id]: v === 'other' }));
          if (v === 'other') { if (at >= 0) choose(''); }
          else choose(v === 'none' ? '' : known[+v][bn ? 1 : 0]);
        }} />
        {typing && <TextInput {...field} accessibilityLabel={`${t(label)}: ${t('typeBook')}`} value={value} onChangeText={choose} placeholder={t('typeBook')} maxLength={60} />}
      </View>
    );
  };
  const target = (x: Item, i: number) => {
    const value = plan?.targets[x.id] ?? 0;
    const step = x.id === 'salah' || x.id === 'jamaat' ? 10 : x.cat === 'zikr' && !x.check ? 300 : x.step ? x.step * 6 : x.check ? 1 : 5;
    const set = (v: number) => savePlan(p => ({ ...p, targets: { ...p.targets, [x.id]: Math.max(0, v) } }));
    return (
      <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
      <T w={value ? 'bold' : 'med'} color={value ? c.text : c.muted} style={{ flex: 1 }}>{name(x)}</T>
      <Step icon="minus" label={`${name(x)} −`} onPress={() => set(value - step)} />
      <T w="black" color={value ? c.green : c.muted} style={{ width: 44, textAlign: 'center' }}>{num(value)}</T>
      <Step icon="plus" label={`${name(x)} +`} onPress={() => set(value + step)} />
      {!!plan?.own.some(o => o.id === x.id) && (
        <Tap label={`${t('remove')} ${name(x)}`} onPress={() => savePlan(p => ({ ...p, own: p.own.filter(o => o.id !== x.id), targets: { ...p.targets, [x.id]: 0 } }))} style={{ width: 24, height: 34, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={18} color={c.muted} /></Tap>
      )}
      </View>
    );
  };
  const row = (x: Item, i: number) => {
    const s = todayOf(data, x, plan!.targets[x.id], today);
    const set = (v: number) => update(d => write(d, today, x.id, Math.max(0, v)));
    const line = { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderTopWidth: i ? 1 : 0, borderColor: c.line } as const;
    if (x.check) return (
      <Tap key={x.id} label={name(x)} accessibilityRole="checkbox" accessibilityState={{ checked: s.value > 0 }} onPress={() => set(s.value ? 0 : 1)} style={line}>
        <Icon name={s.value ? 'check-circle' : 'circle-outline'} size={24} color={s.value ? c.green : s.goal ? c.gold : c.muted} />
        <T w="bold" style={{ flex: 1 }}>{name(x)}</T>
        <T size={11} color={c.muted}>{t('thisMonth')} {num(s.total)}/{num(plan!.targets[x.id])}</T>
      </Tap>
    );
    const goal = s.goal || 0;
    return (
      <View key={x.id} style={[line, { paddingVertical: 6 }]}>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6 }}>
            <T w="bold" style={{ flex: 1 }}>{name(x)}</T>
            <T size={13} w="black" color={s.met ? c.green : c.text}>{s.met ? '✓ ' : ''}{num(s.value)}{goal ? `/${num(goal)}` : ''}</T>
          </View>
          <Bar value={Math.min(s.value, goal || 1)} max={goal || 1} />
        </View>
        {x.auto ? (
          <Tap label={`${name(x)} ${t('open')}`} onPress={() => (x.id === 'salah' ? go('home') : go('worship', x.id as 'zikr'))} style={{ width: 74, height: 34, alignItems: 'flex-end', justifyContent: 'center' }}><Icon name="chevron-right" size={20} color={c.muted} /></Tap>
        ) : (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Step icon="minus" label={`${name(x)} −`} onPress={() => set(s.value - (x.step ?? 1))} />
            <Step icon="plus" label={`${name(x)} +`} onPress={() => set(s.value + (x.step ?? 1))} />
          </View>
        )}
      </View>
    );
  };

  const now = score(data, today);
  const months = [...new Set([...Object.keys(data.plans ?? {}), month])].sort();
  const view = seen || month;
  const done = report(data, view);
  const earlier = months[months.indexOf(view) - 1];
  const before = earlier ? report(data, earlier).pct : undefined;
  const ranked = [...done.rows].sort((a, b) => b.pct - a.pct), best = ranked[0], worst = ranked.length > 1 ? ranked[ranked.length - 1] : undefined;
  const reflected = Object.entries(data.muhasaba ?? {}).filter(([d, r]) => d.startsWith(view) && (r.good || r.short || r.next)).length;
  const titleOf = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString(bn ? 'bn-BD' : 'en-GB', { month: 'long', year: 'numeric' });
  const note: Reflection = data.muhasaba?.[today] ?? { good: '', short: '', next: '' };
  const write_ = (k: keyof Reflection, v: string) => update(d => ({ ...d, muhasaba: { ...d.muhasaba, [today]: { ...note, [k]: v } } }));
  const past = Object.entries(data.muhasaba ?? {}).filter(([d, r]) => d !== today && (r.good || r.short || r.next)).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 7);

  return (
    <View style={{ gap: 12 }}>
      <View>
        <T size={24} w="black">{t('amalTracker')}</T>
        <T size={12} color={c.muted}>{monthName} · {t('private')}</T>
      </View>
      <Segments value={pane} options={[{ id: 'today', name: t('todayWord') }, { id: 'month', name: t('monthWord') }, { id: 'plan', name: t('planWord') }, { id: 'self', name: t('selfShort') }]} onChange={setPane} />

      {(pane === 'today' || (pane === 'month' && view === month)) && !items.length && (
        <Card style={{ gap: 10 }}>
          <T w="black">{t('noPlan')}</T>
          <T size={12} color={c.muted}>{t('noPlanHow')}</T>
          {presets}
          {!!last && <Chip label={t('lastPlan')} on onPress={() => savePlan(() => data.plans![last])} />}
          <Chip label={t('makeOwn')} onPress={() => setPane('plan')} />
        </Card>
      )}

      {pane === 'today' && items.length > 0 && (
        <>
          <Card style={{ gap: 8, borderColor: c.green }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T w="black">{t('todayGoals')}</T>
              <T size={18} w="black" color={c.green}>{num(now.done)}/{num(now.of)}</T>
            </View>
            <Bar value={now.done} max={Math.max(1, now.of)} />
          </Card>
          {grouped(items, row)}
        </>
      )}

      {pane === 'month' && (
        <>
          {months.length > 1 && (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Step icon="chevron-left" label={t('prevOne')} onPress={() => setSeen(months[Math.max(0, months.indexOf(view) - 1)])} />
              <T w="black" style={{ flex: 1, textAlign: 'center' }}>{titleOf(view)}</T>
              <Step icon="chevron-right" label={t('nextOne')} onPress={() => setSeen(months[Math.min(months.length - 1, months.indexOf(view) + 1)])} />
            </View>
          )}
          {done.rows.length > 0 && (
            <Card style={{ gap: 8, borderColor: c.green }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <T w="black" style={{ flex: 1 }}>{t(view < month ? 'monthResult' : 'soFar')}</T>
                <T size={30} w="black" color={c.green} style={{ lineHeight: 40 }}>{num(done.pct)}%</T>
              </View>
              <Bar value={done.pct} max={100} />
              <T size={12} color={c.muted}>{t('goalsMet')}: {num(done.rows.filter(r => r.pct === 100).length)}/{num(done.rows.length)}{before !== undefined ? ` · ${t('monthBefore')}: ${num(before)}%` : ''} · {t('selfDays')}: {num(reflected)}</T>
              {view < month && !!best && best.pct > 0 && <T size={13}>✓ {t('bestDeed')}: {name(best.item)} ({num(best.pct)}%)</T>}
              {view < month && !!worst && worst.pct < 100 && <T size={13} color={c.goldText}>△ {t('weakDeed')}: {name(worst.item)} ({num(worst.pct)}%)</T>}
            </Card>
          )}
          {grouped(done.rows.map(r => r.item), (x, i) => {
            const r = done.rows.find(y => y.item.id === x.id)!, values = monthDays(data, view, x.id);
            return (
              <View key={x.id} style={{ gap: 5, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6 }}>
                  <T w="bold" style={{ flex: 1 }}>{name(x)}</T>
                  <T size={12} w="black" color={r.pct === 100 ? c.green : c.muted}>{num(r.sum)}/{num(r.target)} · {num(r.pct)}%</T>
                </View>
                {/* One square a day: full colour for a good share, light for something, empty for nothing. */}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3 }}>
                  {values.map((v, d) => {
                    const share = x.check ? 1 : Math.min(x.cap ?? Infinity, Math.ceil(r.target / daysIn(view)));
                    return <View key={d} style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: v >= share ? c.green : v > 0 ? c.gold : c.soft, borderWidth: view === month && d + 1 === dayNo ? 1 : 0, borderColor: c.text }} />;
                  })}
                </View>
              </View>
            );
          })}
        </>
      )}

      {pane === 'plan' && (
        <>
          <Card style={{ gap: 8 }}>
            <T size={12} color={c.muted}>{t('planHow')}</T>
            {presets}
          </Card>
          {PLAN.map(([id, title, has]) => {
            const inside = everything(plan).filter(has);
            const book = id === 'hadith' ? bookPick('hadith', 'hadithBook', HADITH, 30) : id === 'book' ? bookPick('book', 'litBook', LITERATURE, 60) : id === 'seerah' ? bookPick('seerah', 'seerahBook', SEERAH, 60) : null;
            return (
              <Card key={id} style={{ gap: 0, paddingVertical: 10 }}>
                <T size={13} w="black" color={c.goldText} style={{ paddingVertical: 4 }}>{title[bn ? 1 : 0]}</T>
                {id === 'quran' && (
                  <View style={{ gap: 8, paddingVertical: 4 }}>
                    <Select label={t('reciteSurah')} value="" placeholder="+" options={surahs} search={t('findWord')} anywhere onChange={v => addSurah('tr', +v)} />
                    <Select label={t('meaningSurah')} value="" placeholder="+" options={surahs} search={t('findWord')} anywhere onChange={v => addSurah('mn', +v)} />
                  </View>
                )}
                {!!book && <View style={{ paddingVertical: 4 }}>{book}</View>}
                {inside.map(target)}
                {id === 'own' && (
                  <View style={{ gap: 8, paddingVertical: 4 }}>
                    <TextInput {...field} accessibilityLabel={t('addOwn')} value={own} onChangeText={setOwn} placeholder={t('addOwn')} maxLength={40} />
                    <Chip label={t('saveName')} on onPress={() => {
                      if (!own.trim()) return;
                      const id = `own${Date.now()}`;
                      savePlan(p => ({ targets: { ...p.targets, [id]: 10 }, own: [...p.own, { id, name: own.trim() }], picks: p.picks }));
                      setOwn('');
                    }} />
                  </View>
                )}
              </Card>
            );
          })}
        </>
      )}

      {pane === 'self' && (
        <>
          <Card style={{ gap: 10 }}>
            <T size={12} color={c.muted}>{t('selfHow')}</T>
            {([['good', 'selfGood'], ['short', 'selfShortfall'], ['next', 'selfNext']] as const).map(([k, label]) => (
              <View key={k} style={{ gap: 4 }}>
                <T size={13} w="bold">{t(label)}</T>
                <TextInput {...field} accessibilityLabel={t(label)} value={note[k]} onChangeText={v => write_(k, v)} multiline maxLength={500} />
              </View>
            ))}
          </Card>
          {past.map(([d, r]) => (
            <Card key={d} style={{ gap: 4 }}>
              <T size={12} w="black" color={c.goldText}>{new Date(`${d}T12:00:00`).toLocaleDateString(bn ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'long' })}</T>
              {!!r.good && <T size={13}>✓ {r.good}</T>}
              {!!r.short && <T size={13} color={c.muted}>△ {r.short}</T>}
              {!!r.next && <T size={13}>→ {r.next}</T>}
            </Card>
          ))}
        </>
      )}
    </View>
  );
}

// The Home screen's way in: today's goals at a glance, and what was resolved last night.
export function AmalCard() {
  const { c, t, data, today, go } = useApp();
  const now = score(data, today);
  const resolve = data.muhasaba?.[dayKey(offset(-1))]?.next;
  const num = (n: number) => (data.lang === 'bn' ? n.toLocaleString('bn-BD') : String(n));
  // For the first week of a month, last month's result is put forward.
  const d = new Date(`${today}T12:00:00`), prev = dayKey(new Date(d.getFullYear(), d.getMonth() - 1, 15)).slice(0, 7);
  const result = d.getDate() <= 7 && data.plans?.[prev] ? report(data, prev) : null;
  return (
    <View style={{ gap: 12 }}>
    {result && result.rows.length > 0 && (
      <Tap label={t('monthResult')} onPress={() => { reportAsked = prev; go('amal'); }}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderColor: c.gold }}>
          <Icon name="flag-checkered" size={24} color={c.gold} />
          <T w="black" style={{ flex: 1 }}>{t('lastMonthResult')}</T>
          <T w="black" color={c.green}>{num(result.pct)}%</T>
          <Icon name="chevron-right" size={18} color={c.muted} />
        </Card>
      </Tap>
    )}
    <Tap label={t('amalTracker')} onPress={() => go('amal')}>
      <Card style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name="clipboard-check-outline" size={24} color={c.gold} />
          <T w="black" style={{ flex: 1 }}>{t('amalTracker')}</T>
          {now.of > 0 ? <T w="black" color={c.green}>{num(now.done)}/{num(now.of)}</T> : <T size={12} color={c.muted}>{t('makePlan')}</T>}
          <Icon name="chevron-right" size={18} color={c.muted} />
        </View>
        {now.of > 0 && <Bar value={now.done} max={now.of} />}
        {!!resolve && <T size={12} color={c.muted} numberOfLines={2}>→ {resolve}</T>}
      </Card>
    </Tap>
    </View>
  );
}
