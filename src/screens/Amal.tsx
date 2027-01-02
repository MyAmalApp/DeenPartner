import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { CATS, daysIn, Item, ITEMS, monthDays, ownItem, Plan, planned, Reflection, score, today as todayOf, write } from '../amal';
import { offset, dayKey, useApp } from '../store';
import { Bar, Card, Chip, Icon, Segments, T, Tap } from '../ui';
import { useField } from './Worship';

type Pane = 'today' | 'month' | 'plan' | 'self';

export default function Amal() {
  const { c, t, data, today, update, go } = useApp();
  const field = useField();
  const [pane, setPane] = useState<Pane>('today');
  const [own, setOwn] = useState('');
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
  const Step = ({ icon, label, onPress }: { icon: 'plus' | 'minus'; label: string; onPress: () => void }) => (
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

      {(pane === 'today' || pane === 'month') && !items.length && (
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

      {pane === 'month' && items.length > 0 && grouped(items, (x, i) => {
        const values = monthDays(data, month, x.id), sum = values.reduce((a, b) => a + b, 0), target = plan!.targets[x.id];
        return (
          <View key={x.id} style={{ gap: 5, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6 }}>
              <T w="bold" style={{ flex: 1 }}>{name(x)}</T>
              <T size={12} w="black" color={sum >= target ? c.green : c.muted}>{num(sum)}/{num(target)}</T>
            </View>
            {/* One square a day: full colour for a good share, light for something, empty for nothing. */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3 }}>
              {values.map((v, d) => {
                const share = x.check ? 1 : Math.min(x.cap ?? Infinity, Math.ceil(target / daysIn(month)));
                return <View key={d} style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: v >= share ? c.green : v > 0 ? c.gold : c.soft, borderWidth: d + 1 === dayNo ? 1 : 0, borderColor: c.text }} />;
              })}
            </View>
          </View>
        );
      })}

      {pane === 'plan' && (
        <>
          <Card style={{ gap: 8 }}>
            <T size={12} color={c.muted}>{t('planHow')}</T>
            {presets}
          </Card>
          {grouped([...ITEMS, ...(plan?.own ?? []).map(ownItem)], (x, i) => {
            const value = plan?.targets[x.id] ?? 0;
            const step = x.id === 'salah' || x.id === 'jamaat' ? 10 : x.cat === 'zikr' && !x.check ? 300 : x.step ? x.step * 6 : x.check ? 1 : 5;
            const set = (v: number) => savePlan(p => ({ ...p, targets: { ...p.targets, [x.id]: Math.max(0, v) } }));
            return (
              <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
                <T w={value ? 'bold' : 'med'} color={value ? c.text : c.muted} style={{ flex: 1 }}>{name(x)}</T>
                <Step icon="minus" label={`${name(x)} −`} onPress={() => set(value - step)} />
                <T w="black" color={value ? c.green : c.muted} style={{ width: 44, textAlign: 'center' }}>{num(value)}</T>
                <Step icon="plus" label={`${name(x)} +`} onPress={() => set(value + step)} />
              </View>
            );
          })}
          <Card style={{ gap: 8 }}>
            <T w="black">{t('addOwn')}</T>
            <TextInput {...field} accessibilityLabel={t('addOwn')} value={own} onChangeText={setOwn} placeholder={t('addOwn')} maxLength={40} />
            <Chip label={t('saveName')} on onPress={() => {
              if (!own.trim()) return;
              const id = `own${Date.now()}`;
              savePlan(p => ({ targets: { ...p.targets, [id]: 10 }, own: [...p.own, { id, name: own.trim() }] }));
              setOwn('');
            }} />
          </Card>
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
  return (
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
  );
}
