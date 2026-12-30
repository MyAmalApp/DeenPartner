import { useCallback, useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { rpc } from '../api';
import { useApp } from '../store';
import { Bar, Card, Chip, Icon, Segments, T, Tap } from '../ui';
import { useField } from './Worship';

type Part = { para: number; name: string; mine: boolean; done: boolean; pct: number };
type Khatm = { active: boolean; finished: number; parts: Part[] };
type Poll = { id: number; question: string; options: string[]; votes: number[]; mine: number | null; open: boolean };

// Loads one thing and reloads it after each change.
function useShared<R>(fn: string, group: string, pattern: RegExp) {
  const { t } = useApp();
  const [data, setData] = useState<R | null>(null);
  const [error, setError] = useState('');
  const fail = useCallback((e: unknown) => {
    const m = (e as Error).message;
    setError(pattern.test(m) && /function|schema cache/i.test(m) ? t('newNeedSql') : m);
  }, [t]);
  const load = useCallback(async () => { try { setData(await rpc<R>(fn, { p_group: group })); } catch (e) { fail(e); } }, [fn, group, fail]);
  useEffect(() => { load(); const timer = setInterval(load, 8000); return () => clearInterval(timer); }, [load]);
  const act = async (name: string, args: Record<string, unknown>) => {
    setError('');
    try { await rpc(name, args); await load(); return true; } catch (e) { await load(); fail(e); return false; }
  };
  return { data, error, act };
}

// The thirty paras, shared out between members. Only the numbers are shown, never the text.
export function GroupKhatm({ group, staff, admin }: { group: string; staff: boolean; admin: boolean }) {
  const { c, t } = useApp();
  const { data, error, act } = useShared<Khatm>('khatm_state', group, /khatm/);
  const [chosen, setChosen] = useState(0);
  const [cancelling, setCancelling] = useState(false);
  const parts = data?.parts ?? [];
  const at = (n: number) => parts.find(x => x.para === n);
  const done = parts.filter(x => x.done).length;
  // The whole khatm, counting half-read paras as well.
  const whole = Math.floor(parts.reduce((a, x) => a + x.pct, 0) / 30);
  const mine = parts.filter(x => x.mine && !x.done);
  const one = at(chosen);
  const link = (label: string, onPress: () => void) => <Tap onPress={onPress} style={{ paddingVertical: 4 }}><T size={12} w="bold" color={c.goldText}>{label}</T></Tap>;
  return (
    <Card style={{ padding: 14, gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <T w="black">{t('khatmTitle')}</T>
        {data?.active ? <T w="black" color={c.green}>{whole}%</T> : !!data?.finished && <T size={12} w="bold" color={c.goldText}>{t('khatmFinished')}: {data.finished}</T>}
      </View>
      {data && !data.active && <>
        <T size={13} color={c.muted}>{t(staff ? 'khatmNoneAdmin' : 'khatmNone')}</T>
        {staff && <Chip on label={t('khatmStart')} onPress={() => { setChosen(0); act('start_khatm', { p_group: group }); }} />}
      </>}
      {data?.active && <>
        <Bar value={whole} max={100} />
        <T size={11} color={c.muted}>{done}/30 {t('khatmRead')} · {30 - parts.length} {t('khatmFree')}{mine.length ? ` · ${t('khatmMine')}: ${mine.map(x => x.para).join(', ')}` : ''}</T>
        <View style={{ gap: 5 }}>
          {[0, 1, 2, 3, 4].map(row => (
            <View key={row} style={{ flexDirection: 'row', gap: 5 }}>
              {[1, 2, 3, 4, 5, 6].map(col => {
                const n = row * 6 + col;
                const p = at(n);
                const bg = p?.done ? c.green : p ? c.goldSoft : c.soft;
                const ink = p?.done ? c.onGreen : p ? c.goldText : c.text;
                return (
                  <Tap key={n} label={`${t('paraWord')} ${n}`} accessibilityState={{ selected: chosen === n }} onPress={() => setChosen(chosen === n ? 0 : n)}
                    style={{ flex: 1, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, borderWidth: 2, borderColor: chosen === n ? c.text : p?.mine ? c.gold : 'transparent' }}>
                    <T size={13} w="black" color={ink} style={{ lineHeight: 16 }}>{n}</T>
                    {!!p && <T size={9} w="bold" color={ink} style={{ lineHeight: 11 }}>{p.pct}%</T>}
                  </Tap>
                );
              })}
            </View>
          ))}
        </View>
        {!chosen && <T size={11} color={c.muted}>{t('khatmTap')}</T>}
        {!!chosen && (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 }}>
              <T size={13} w="black" numberOfLines={1} style={{ flex: 1 }}>{t('paraWord')} {chosen} · {one ? one.name : t('paraOpen')}{one && !one.mine ? ` · ${one.pct}%` : ''}</T>
              {!one && <Tap onPress={() => act('take_para', { p_group: group, p_para: chosen })} style={{ paddingHorizontal: 14, height: 32, borderRadius: 16, justifyContent: 'center', backgroundColor: c.green }}><T size={12} w="bold" color={c.onGreen}>{t('paraTake')}</T></Tap>}
              {one && !one.done && (one.mine || staff) && link(t(one.mine ? 'paraDrop' : 'paraFreeUp'), () => act('drop_para', { p_group: group, p_para: chosen }))}
            </View>
            {one?.mine && <Segments value={one.pct} options={[0, 25, 50, 75, 100].map(n => ({ id: n, name: `${n}%` }))} onChange={n => act('set_para', { p_group: group, p_para: chosen, p_pct: n })} />}
          </View>
        )}
        {admin && (cancelling
          ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <T size={11} style={{ flex: 1 }}>{t('khatmCancelAsk')}</T>
              {link(t('khatmCancel'), () => { setCancelling(false); setChosen(0); act('cancel_khatm', { p_group: group }); })}
              {link(t('close'), () => setCancelling(false))}
            </View>
          : <Tap onPress={() => setCancelling(true)} style={{ alignSelf: 'flex-end' }}><T size={11} color={c.muted}>{t('khatmCancel')}</T></Tap>)}
      </>}
      {!!error && <T size={12} w="bold" color={c.goldText}>{error}</T>}
    </Card>
  );
}

export function GroupPolls({ group, staff }: { group: string; staff: boolean }) {
  const { c, t } = useApp();
  const field = useField();
  const { data, error, act } = useShared<Poll[]>('poll_list', group, /poll/);
  const [writing, setWriting] = useState(false);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const publish = async () => {
    if (await act('create_poll', { p_group: group, p_question: question, p_options: options })) { setWriting(false); setQuestion(''); setOptions(['', '']); }
  };
  return (
    <>
      {staff && !writing && <Tap onPress={() => setWriting(true)} style={{ alignSelf: 'flex-end', paddingVertical: 2 }}><T w="bold" color={c.green}>+ {t('pollNew')}</T></Tap>}
      {staff && writing && (
        <Card>
          <T w="black">{t('pollNew')}</T>
          <TextInput {...field} accessibilityLabel={t('pollQuestion')} value={question} onChangeText={setQuestion} placeholder={t('pollQuestion')} maxLength={150} />
          {options.map((o, i) => (
            <TextInput key={i} {...field} accessibilityLabel={`${t('pollOption')} ${i + 1}`} value={o} onChangeText={v => setOptions(options.map((x, j) => (j === i ? v : x)))} placeholder={`${t('pollOption')} ${i + 1}`} maxLength={60} />
          ))}
          {options.length < 4 && <Tap onPress={() => setOptions([...options, ''])}><T w="bold" color={c.green}>+ {t('pollMore')}</T></Tap>}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip on grow label={t('pollPublish')} onPress={publish} />
            <Chip label={t('close')} onPress={() => setWriting(false)} />
          </View>
        </Card>
      )}
      {!!error && <T size={12} w="bold" color={c.goldText}>{error}</T>}
      {data?.length === 0 && <T color={c.muted}>{t('pollNone')}</T>}
      {data?.map(p => {
        const total = (p.votes ?? []).reduce((a, b) => a + b, 0);
        return (
          <Card key={p.id} style={{ padding: 14, gap: 6 }}>
            <T size={14} w="black">📊 {p.question}</T>
            {p.options.map((o, i) => {
              const n = p.votes?.[i] ?? 0;
              const pct = total ? Math.round((n / total) * 100) : 0;
              const picked = p.mine === i + 1;
              return (
                <Tap key={i} label={o} accessibilityState={{ selected: picked, disabled: !p.open }} onPress={() => { if (p.open) act('vote_poll', { p_id: p.id, p_choice: i + 1 }); }}
                  style={{ borderRadius: 12, borderWidth: picked ? 2 : 1, borderColor: picked ? c.green : c.line, overflow: 'hidden', minHeight: 36, justifyContent: 'center' }}>
                  <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct}%`, backgroundColor: c.soft }} />
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 5 }}>
                    <Icon name={picked ? 'check-circle' : 'circle-outline'} size={18} color={picked ? c.green : c.muted} />
                    <T w="bold" style={{ flex: 1 }}>{o}</T>
                    <T size={12} w="black" color={c.muted}>{n} · {pct}%</T>
                  </View>
                </Tap>
              );
            })}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
              <T size={11} color={c.muted} style={{ flex: 1 }}>{total} {t('pollVotes')} · {t(p.open ? 'pollSecret' : 'pollClosed')}</T>
              {staff && p.open && <Tap onPress={() => act('end_poll', { p_id: p.id, p_remove: false })}><T size={12} w="bold" color={c.goldText}>{t('pollClose')}</T></Tap>}
              {staff && <Tap label={t('chatDelete')} onPress={() => act('end_poll', { p_id: p.id, p_remove: true })}><Icon name="trash-can-outline" size={18} color={c.muted} /></Tap>}
            </View>
          </Card>
        );
      })}
    </>
  );
}
