import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { db, memberLimit, rpc, signIn, sync } from '../api';
import { Cat } from '../compete';
import { useApp } from '../store';
import { Card, Chip, T } from '../ui';
import { from, useAction } from './Groups';
import { MEDAL } from './Tournament';
import { GroupInfo, useCards } from './GroupCard';

type Line = { name: string; members: number; since: string | null; category: Cat; this_month: number | null; best: number | null; best_month: string | null; total: number | null; code: string; approval: boolean; joined: boolean; shown: boolean; admin: boolean };
const num = (n: number | null) => (n === null ? '🔒' : Number(n).toLocaleString('en-US'));

// What a group has done: this month, its best month and everything since it opened. No member names.
export default function GroupRecord({ id }: { id: string }) {
  const { c, t, data } = useApp();
  const { busy, error: joinError, run } = useAction();
  const [asked, setAsked] = useState(false);
  const [changed, setChanged] = useState(0);
  const [lines, setLines] = useState<Line[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    rpc<Line[]>('group_record', { p_group: id, p_month: from(2) }).then(setLines,
      e => setError(/group_record/.test(e.message) ? t('recordNeedSql') : e.message));
  }, [id, t, asked, changed]);
  const [badges, setBadges] = useState<{ week: string; place: number }[]>([]);
  useEffect(() => { rpc<{ week: string; place: number }[]>('tournament_badges', { p_group: id }).then(setBadges, () => {}); }, [id]);
  const head = lines?.[0];
  const info = useCards([id], asked)[id];
  return (
    <Card>
      {!!info && <GroupInfo info={info} />}
      <T w="black">{t('record')}{head ? ` · ${head.name}` : ''}</T>
      {head && <T size={12} color={c.muted}>{head.members} {t('membersWord')}{head.since ? ` · ${t('openedOn')} ${head.since.slice(0, 10)}` : ''}</T>}
      {!!error && <T size={12} color={c.goldText}>{error}</T>}
      {head?.admin && (
        <>
          <Chip on={head.shown} label={`${head.shown ? '✓ ' : ''}${t('showRecord')}`} onPress={() => run(async () => { await rpc('set_group_record_shown', { p_group: id, p_show: !head.shown }); setChanged(n => n + 1); })} />
          {!head.shown && <T size={12} color={c.goldText}>{t('recordHidden')}</T>}
          {!!joinError && <T w="bold" color={c.goldText}>{joinError}</T>}
        </>
      )}
      {!!db && !!head?.code && (
        <View style={{ gap: 8, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: c.gold }}>
          <T size={12} color={c.muted}>{t('inviteCode')} · {t(head.approval ? 'joinAsk' : 'joinOpen')}</T>
          <T selectable size={20} w="black" style={{ letterSpacing: 3 }}>{head.code}</T>
          {!head.joined && (head.members >= memberLimit(info?.level)
            ? <T w="black" color={c.goldText}>{t('full')}</T>
            : <Chip label={busy ? '…' : t(head.approval ? 'askJoin' : 'join')} on onPress={() => run(async () => {
                if (!data.name.trim()) throw new Error(t('needName'));
                await signIn(data.name.trim());
                await rpc('join_group', { p_code: head.code });
                await sync(data);
                setAsked(true);
              })} />)}
          {asked && head.approval && <T w="bold" color={c.green}>{t('waiting')}</T>}
          {!!joinError && <T w="bold" color={c.goldText}>{joinError}</T>}
        </View>
      )}
      {badges.length > 0 && (
        <View style={{ gap: 4 }}>
          <T w="black">{t('badges')}</T>
          <T size={18} w="black">{[0, 1, 2].map(i => { const n = badges.filter(b => Number(b.place) === i + 1).length; return n ? `${MEDAL[i]} × ${n}` : ''; }).filter(Boolean).join('   ')}</T>
        </View>
      )}
      {lines?.map(x => (
        <View key={x.category} style={{ gap: 6, padding: 10, borderRadius: 14, backgroundColor: c.soft }}>
          <T w="black">{t(x.category)}{x.category === 'quran' ? ` (${t('uPages')})` : ''}</T>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {([['thisMonthCol', x.this_month], ['bestMonth', x.best], ['sinceStart', x.total]] as const).map(([k, v]) => (
              <View key={k} style={{ flex: 1, alignItems: 'center' }}>
                <T size={11} color={c.muted}>{t(k)}</T>
                <T size={17} w="black" color={c.green}>{num(v)}</T>
                {k === 'bestMonth' && !!x.best_month && <T size={10} color={c.muted}>{x.best_month.slice(0, 7)}</T>}
              </View>
            ))}
          </View>
        </View>
      ))}
    </Card>
  );
}
