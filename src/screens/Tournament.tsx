import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { db, Group, hasSession, rpc, sync } from '../api';
import { useApp } from '../store';
import { Card, Chip, Icon, T, Tap } from '../ui';
import { useAction } from './Groups';
import { fridayWindow } from '../friday';

type State = { week: string; open: boolean; done: string; kahf: boolean };
type Line = { group_id: string; name: string; points: number; kahf: number; place: number; is_mine: boolean; big: boolean };
export const MEDAL = ['🥇', '🥈', '🥉'];

const TITLE = ['champion', 'runnerUp', 'runnerUp2'] as const;

// Bangladesh is always 6 hours ahead of UTC. Milliseconds until the next given weekday at 6 pm there.
function until(weekday: number) {
  const now = new Date(Date.now() + 6 * 3600000);
  const at = new Date(now);
  at.setUTCHours(18, 0, 0, 0);
  at.setUTCDate(at.getUTCDate() + ((weekday - at.getUTCDay() + 7) % 7));
  if (at <= now) at.setUTCDate(at.getUTCDate() + 7);
  return at.getTime() - now.getTime();
}

export function Countdown({ open, dark }: { open: boolean; dark?: boolean }) {
  const { c, t } = useApp();
  const [, tick] = useState(0);
  useEffect(() => { const timer = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(timer); }, []);
  const s = Math.floor(until(open ? 5 : 4) / 1000);
  const parts = [[Math.floor(s / 86400), 'tDay'], [Math.floor(s / 3600) % 24, 'tHour'], [Math.floor(s / 60) % 60, 'tMin'], [s % 60, 'tSec']] as const;
  return (
    <View style={{ gap: 6 }}>
      <T w="black" color={dark ? '#fff' : open ? c.green : c.goldText} style={dark ? { textAlign: 'center' } : undefined}>{open ? `${t('tourneyOpen')} · ${t('endsIn')}` : t('startsIn')}</T>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {parts.map(([n, unit]) => (
          <View key={unit} style={{ flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 10, backgroundColor: c.goldSoft }}>
            <T size={18} w="black" color={c.goldText}>{n}</T>
            <T size={10} color={c.goldText}>{t(unit)}</T>
          </View>
        ))}
      </View>
    </View>
  );
}

export function useTournament() {
  const { data } = useApp();
  const { busy, error, run } = useAction();
  const [state, setState] = useState<State | null>(null);
  const [rows, setRows] = useState<Line[]>([]);
  const [past, setPast] = useState<Line[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [needSql, setNeedSql] = useState(false);
  const load = useCallback(() => run(async () => {
    if (!(await hasSession())) return;
    try {
      await sync(data);
      let s = (await rpc<State[]>('tournament_state'))[0];
      let lines = s.open ? await rpc<Line[]>('tournament_divisions', { p_week: s.week }) : [];
      // Al-Kahf marked before the group joined is passed on once it has.
      if (s.open && !s.kahf && data.friday?.[fridayWindow().week]?.kahf && lines.some(r => r.is_mine)) {
        await rpc('set_kahf', { p_done: true }).catch(() => {});
        s = { ...s, kahf: true };
        lines = await rpc<Line[]>('tournament_divisions', { p_week: s.week });
      }
      setState(s);
      setRows(lines);
      setPast(await rpc<Line[]>('tournament_divisions', { p_week: s.done }));
      setGroups((await rpc<Group[]>('my_groups')).filter(g => g.status === 'active'));
    } catch (e) {
      if (!/tournament_/.test((e as Error).message)) throw e;
      setNeedSql(true);
    }
  }), [run, data]);
  useEffect(() => { load(); const timer = setInterval(load, 30000); return () => clearInterval(timer); }, [load]);
  const act = (fn: string, args: Record<string, unknown>) => run(async () => { await sync(data); await rpc(fn, args); await load(); });
  return { state, rows, past, groups, needSql, busy, error, load, act };
}

// Groups against each other: joining, this week's ranking and last week's champions.
export function GroupBoard({ board }: { board: ReturnType<typeof useTournament> }) {
  const { c, t } = useApp();
  const { state, rows, past, groups, needSql, busy, error, act } = board;
  const entered = (id: string) => rows.some(r => r.group_id === id);
  const open = !!state?.open;
  // Starts on the division the person's own group is in.
  const [picked, setPicked] = useState<boolean | null>(null);
  const big = picked ?? (rows.find(r => r.is_mine) ?? past.find(r => r.is_mine))?.big ?? false;
  const ranked = rows.filter(r => !!r.big === big);
  const winners = past.filter(r => !!r.big === big && r.place <= 3 && Number(r.points) > 0);
  const points = (r: Line) => <T size={17} w="black" color={c.green}>{Number(r.points).toLocaleString('en-US')}</T>;
  return (
    <>
      <T size={12} color={c.muted}>{t('tourneyWhen')}</T>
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
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[false, true].map(x => <View key={String(x)} style={{ flex: 1 }}><Chip grow on={big === x} label={t(x ? 'upTo50' : 'upTo25')} onPress={() => setPicked(x)} /></View>)}
      </View>
      <T size={11} color={c.muted}>{t('divisionNote')}</T>
      {ranked.length > 0 && <T w="black">{t('ranking')}</T>}
      {ranked.map(r => (
        <View key={r.group_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: r.is_mine ? c.soft : 'transparent' }}>
          <T size={18} w="black" style={{ width: 30 }}>{MEDAL[r.place - 1] ?? r.place}</T>
          <View style={{ flex: 1 }}><T w="bold">{r.name}</T>{Number(r.kahf) > 0 && <T size={11} color={c.muted}>{t('kahfCount')}: {r.kahf}</T>}</View>
          {points(r)}
        </View>
      ))}
      <T w="black" color={c.goldText}>{t('lastChampions')}</T>
      {!winners.length && <T size={12} color={c.muted}>{t('noWinners')}</T>}
      {winners.map(r => (
        <View key={r.group_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: c.goldSoft }}>
          <T size={24} style={{ width: 34 }}>{MEDAL[r.place - 1]}</T>
          <View style={{ flex: 1 }}><T w="black">{r.name}</T><T size={11} color={c.goldText}>{t(TITLE[r.place - 1])}</T></View>
          {points(r)}
        </View>
      ))}
      {!!error && <T w="bold" color={c.goldText}>{error}</T>}
    </>
  );
}

// The doorway on the Competition page. Everything else is on its own screen.
export default function Tournament() {
  const { c, t, go } = useApp();
  return (
    <Card style={{ borderColor: c.gold, borderWidth: 1.5 }}>
      <Tap label={t('challenge')} onPress={() => go('friday')} style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Icon name="trophy" size={28} color={c.gold} />
          <T size={18} w="black" style={{ flex: 1 }}>{t('challenge')}</T>
          <Icon name="chevron-right" color={c.muted} />
        </View>
        <Countdown open={fridayWindow().open} />
      </Tap>
    </Card>
  );
}
