import { ReactNode, useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { db, joinRanking, rpc, sync } from '../api';
import { needOverall, Ranked } from './Leaderboard';
import { useApp } from '../store';
import { Chip, Icon, T, Tap } from '../ui';
import { from, useAction } from './Groups';
import { Pane, Ranks } from './Board';
import { flag } from './Welcome';
import { AddFriend } from './Friends';

// total is null when that person hides it. country and hidden are sent after supabase/update.sql.
type Row = { user_id: string; name: string; district: string; country?: string; total: number | null; hidden?: boolean; is_me: boolean; place: number };
export type Scope = 'district' | 'country' | 'world';
const ISO3: Record<string, string> = { BD: 'BGD', IN: 'IND', PK: 'PAK', SA: 'SAU', AE: 'ARE', MY: 'MYS', GB: 'GBR', US: 'USA' };
const label = (code: string) => `${flag(code)} ${ISO3[code] ?? code}`;

export default function Public({ scope, cat, period, filters, onCount, onView }: { scope: Scope; cat: Ranked; period: number; filters: ReactNode; onCount: () => void; onView: (id: string) => void }) {
  const { c, t, data, go } = useApp();
  const { busy, error, run } = useAction();
  const [rows, setRows] = useState<Row[]>([]);
  const [reporting, setReporting] = useState('');
  const [reported, setReported] = useState<string[]>([]);
  const load = useCallback(() => run(async () => {
    await joinRanking(data);
    await sync(data);
    await needOverall(cat, t('newNeedSql'));
    setRows(await rpc<Row[]>('public_board', { p_scope: scope, p_category: cat, p_from: from(period) }));
  }), [run, data, scope, cat, period]);
  useEffect(() => { load(); }, [load]);
  const sub = (r: Row) => {
    const code = r.country ?? (scope === 'world' && !r.is_me ? undefined : data.place?.country);
    return [code && label(code), r.district, r.is_me && r.hidden ? `🔒 ${t('onlyYou')}` : ''].filter(Boolean).join('  ');
  };
  const entries = rows.map(r => ({
    key: r.user_id, name: r.name, sub: sub(r), score: r.total === null ? null : Number(r.total), rank: Number(r.place), me: r.is_me,
    action: (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      <Tap label={`View ${r.name}`} onPress={() => onView(r.user_id)} style={{ padding: 4 }}><Icon name="eye-outline" size={18} color={c.muted} /></Tap>
      {!r.is_me && <>
      <AddFriend userId={r.user_id} name={r.name} />
      <Tap label={`Report ${r.name}`} onPress={() => {
        if (reported.includes(r.user_id)) return;
        if (reporting !== r.user_id) return setReporting(r.user_id);
        run(async () => { await rpc('report_player', { p_user: r.user_id }); setReported(x => [...x, r.user_id]); setReporting(''); });
      }} style={{ padding: 4 }}>
        {reporting === r.user_id ? <T size={11} w="black" color={c.goldText}>{t('reportAsk')}</T> : <Icon name={reported.includes(r.user_id) ? 'flag' : 'flag-outline'} size={16} color={c.muted} />}
      </Tap>
      </>}
      </View>
    ),
  }));
  return (
    <Pane pinned={entries.find(e => e.me)} onCount={onCount}>
      {filters}
      {!db && <T size={12} color={c.goldText}>{t('testPublic')}</T>}
      {!!error && <T w="bold" color={c.goldText}>{error}</T>}
      <T size={13} w="bold" color={c.muted}>{scope === 'world' ? `🌍 ${t('global')}` : scope === 'country' ? label(data.place?.country ?? 'BD') : `📍 ${data.place?.district ?? ''}`}</T>
      <Ranks entries={entries} />
      <T size={12} color={c.muted}>{t('publicRules')}</T>
      <Chip label={t('privacyTitle')} onPress={() => go('profile')} />
      <Chip label={busy ? '…' : t('refresh')} onPress={load} />
    </Pane>
  );
}
