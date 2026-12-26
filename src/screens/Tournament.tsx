import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { db, Group, hasSession, rpc, sync } from '../api';
import { useApp } from '../store';
import { Card, Chip, Icon, T } from '../ui';
import { useAction } from './Groups';

type State = { week: string; open: boolean; done: string; kahf: boolean };
type Line = { group_id: string; name: string; points: number; kahf: number; place: number; is_mine: boolean };
export const MEDAL = ['🥇', '🥈', '🥉'];

// The weekly tournament between groups. The database decides when it is open and who has joined.
export default function Tournament() {
  const { c, t, data, go } = useApp();
  const { busy, error, run } = useAction();
  const [state, setState] = useState<State | null>(null);
  const [rows, setRows] = useState<Line[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [needSql, setNeedSql] = useState(false);
  const load = useCallback(() => run(async () => {
    if (!(await hasSession())) return;
    try {
      await sync(data);
      const s = (await rpc<State[]>('tournament_state'))[0];
      setState(s);
      setRows(await rpc<Line[]>('tournament_board', { p_week: s.open ? s.week : s.done }));
      setGroups((await rpc<Group[]>('my_groups')).filter(g => g.status === 'active'));
    } catch (e) {
      if (!/tournament_/.test((e as Error).message)) throw e;
      setNeedSql(true);
    }
  }), [run, data]);
  useEffect(() => { load(); const timer = setInterval(load, 30000); return () => clearInterval(timer); }, [load]);
  const act = (fn: string, args: Record<string, unknown>) => run(async () => { await sync(data); await rpc(fn, args); await load(); });
  const entered = (id: string) => rows.some(r => r.group_id === id);
  const open = !!state?.open;

  return (
    <Card style={{ borderColor: c.gold, borderWidth: 1.5 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icon name="trophy" size={28} color={c.gold} />
        <View style={{ flex: 1 }}>
          <T size={18} w="black">{t('tourney')}</T>
          <T size={12} color={c.muted}>{t('tourneyWhen')}</T>
        </View>
      </View>
      <T w="black" color={open ? c.green : c.goldText}>{t(open ? 'tourneyOpen' : 'tourneyClosed')}</T>
      {needSql && <T size={12} color={c.goldText}>{t('tourneyNeedSql')}</T>}
      {!db && <T size={12} color={c.goldText}>{t('testMode')}</T>}
      <T size={12} color={c.muted}>{t('tourneyRule')}</T>

      {open && groups.map(g => (
        <View key={g.id} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <T w="bold" style={{ flexGrow: 1 }}>{g.name}</T>
          {entered(g.id) ? <T size={13} w="black" color={c.green}>✓ {t('inTourney')}</T>
            : g.role === 'admin' ? <Chip label={busy ? '…' : t('joinTourney')} on onPress={() => act('join_tournament', { p_group: g.id })} />
              : <T size={12} color={c.muted}>{t('adminJoins')}</T>}
        </View>
      ))}
      {!needSql && groups.length === 0 && <T size={12} color={c.muted}>{t('tourneyNoGroup')}</T>}
      {open && groups.some(g => entered(g.id)) && (
        <>
          <Chip on={state.kahf} label={`${state.kahf ? '✓ ' : ''}${t('kahfDone')}`} onPress={() => act('set_kahf', { p_done: !state.kahf })} />
          <Chip label={t('countNow')} onPress={() => go('worship', 'zikr')} />
        </>
      )}

      {rows.length > 0 && <T w="black">{t(open ? 'ranking' : 'lastWinners')}</T>}
      {(open ? rows : rows.filter(r => r.place <= 3 && Number(r.points) > 0)).map(r => (
        <View key={r.group_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: r.is_mine ? c.soft : 'transparent' }}>
          <T size={18} w="black" style={{ width: 30 }}>{MEDAL[r.place - 1] ?? r.place}</T>
          <View style={{ flex: 1 }}><T w="bold">{r.name}</T>{Number(r.kahf) > 0 && <T size={11} color={c.muted}>{t('kahfCount')}: {r.kahf}</T>}</View>
          <T size={17} w="black" color={c.green}>{Number(r.points).toLocaleString('en-US')}</T>
        </View>
      ))}
      {!!error && <T w="bold" color={c.goldText}>{error}</T>}
    </Card>
  );
}
