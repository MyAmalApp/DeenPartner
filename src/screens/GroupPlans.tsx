import { useCallback, useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { rpc } from '../api';
import { useApp } from '../store';
import { Bar, Card, Chip, Icon, T, Tap } from '../ui';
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
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <T w="black">{t('khatmTitle')}</T>
        {!!data?.finished && <T size={12} w="bold" color={c.goldText}>{t('khatmFinished')}: {data.finished}</T>}
      </View>
      {data && !data.active && <>
        <T color={c.muted}>{t(staff ? 'khatmNoneAdmin' : 'khatmNone')}</T>
        {staff && <Chip on label={t('khatmStart')} onPress={() => { setChosen(0); act('start_khatm', { p_group: group }); }} />}
      </>}
      {data?.active && <>
        <Bar value={whole} max={100} />
        <T size={12} color={c.muted}>{whole}% · {done}/30 {t('khatmRead')} · {30 - parts.length} {t('khatmFree')}</T>
        {!!mine.length && <T size={13} w="bold" color={c.goldText}>{t('khatmMine')}: {mine.map(x => x.para).join(', ')}</T>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {Array.from({ length: 30 }, (_, i) => i + 1).map(n => {
            const p = at(n);
            const bg = p?.done ? c.green : p ? c.goldSoft : c.soft;
            const ink = p?.done ? c.onGreen : p ? c.goldText : c.text;
            return (
              <Tap key={n} label={`${t('paraWord')} ${n}`} accessibilityState={{ selected: chosen === n }} onPress={() => setChosen(chosen === n ? 0 : n)}
                style={{ flexBasis: '14%', flexGrow: 1, height: 54, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, borderWidth: chosen === n || p?.mine ? 2 : 0, borderColor: chosen === n ? c.text : c.gold }}>
                <T size={15} w="black" color={ink}>{n}</T>
                {!!p && !p.done && <T size={9} w="bold" color={ink} numberOfLines={1}>{p.name.split(' ')[0]}</T>}
                {!!p && <T size={9} w="black" color={ink}>{p.pct}%</T>}
              </Tap>
            );
          })}
        </View>
        {!chosen && <T size={12} color={c.muted}>{t('khatmTap')}</T>}
        {!!chosen && (
          <View style={{ padding: 12, borderRadius: 14, backgroundColor: c.soft, gap: 8 }}>
            <T w="black">{t('paraWord')} {chosen} · {one ? `${one.name} · ${one.pct}%` : t('paraOpen')}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {!one && <Chip on label={t('paraTake')} onPress={() => act('take_para', { p_group: group, p_para: chosen })} />}
              {one?.mine && <>
                <T size={12} color={c.muted} style={{ flexBasis: '100%' }}>{t('paraHow')}</T>
                {[0, 25, 50, 75, 100].map(n => <Chip key={n} grow on={one.pct === n} label={`${n}%`} onPress={() => act('set_para', { p_group: group, p_para: chosen, p_pct: n })} />)}
              </>}
              {one && !one.done && (one.mine || staff) && <Chip label={t(one.mine ? 'paraDrop' : 'paraFreeUp')} onPress={() => act('drop_para', { p_group: group, p_para: chosen })} />}
            </View>
          </View>
        )}
        {admin && (cancelling
          ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <T size={12} w="bold" style={{ flexBasis: '100%' }}>{t('khatmCancelAsk')}</T>
              <Chip on label={t('khatmCancel')} onPress={() => { setCancelling(false); setChosen(0); act('cancel_khatm', { p_group: group }); }} />
              <Chip label={t('close')} onPress={() => setCancelling(false)} />
            </View>
          : <Tap onPress={() => setCancelling(true)}><T size={12} color={c.muted} style={{ textAlign: 'center' }}>{t('khatmCancel')}</T></Tap>)}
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
      {staff && !writing && <Chip on label={t('pollNew')} onPress={() => setWriting(true)} />}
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
          <Card key={p.id}>
            <T size={15} w="black">📊 {p.question}</T>
            {p.options.map((o, i) => {
              const n = p.votes?.[i] ?? 0;
              const pct = total ? Math.round((n / total) * 100) : 0;
              const picked = p.mine === i + 1;
              return (
                <Tap key={i} label={o} accessibilityState={{ selected: picked, disabled: !p.open }} onPress={() => { if (p.open) act('vote_poll', { p_id: p.id, p_choice: i + 1 }); }}
                  style={{ borderRadius: 12, borderWidth: picked ? 2 : 1, borderColor: picked ? c.green : c.line, overflow: 'hidden', minHeight: 44, justifyContent: 'center' }}>
                  <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct}%`, backgroundColor: c.soft }} />
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 }}>
                    <Icon name={picked ? 'check-circle' : 'circle-outline'} size={18} color={picked ? c.green : c.muted} />
                    <T w="bold" style={{ flex: 1 }}>{o}</T>
                    <T size={12} w="black" color={c.muted}>{n} · {pct}%</T>
                  </View>
                </Tap>
              );
            })}
            <T size={11} color={c.muted}>{total} {t('pollVotes')} · {t(p.open ? 'pollSecret' : 'pollClosed')}</T>
            {staff && (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {p.open && <Chip label={t('pollClose')} onPress={() => act('end_poll', { p_id: p.id, p_remove: false })} />}
                <Chip label={t('chatDelete')} onPress={() => act('end_poll', { p_id: p.id, p_remove: true })} />
              </View>
            )}
          </Card>
        );
      })}
    </>
  );
}
