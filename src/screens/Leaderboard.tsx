import { ReactNode, useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Cat, CATS, friendScore, myScores, PERIODS } from '../compete';
import { useApp } from '../store';
import { Chip, Icon, Select, T, Tap } from '../ui';
import Public from './Public';
import { useFriends } from './Friends';
import { from, useAction } from './Groups';
import { db, Group, groupRanking, hasSession, Row, rpc, sync } from '../api';
import { Entry, Pane, Ranks } from './Board';
import GroupRecord from './GroupRecord';
import PersonRecord from './PersonRecord';
import { usePhotos } from '../photos';
import { KINDS, kindKey } from './GroupCard';

const TYPES = ['individual', 'group'] as const;
const TYPE_KEY = { individual: 'individual', group: 'groupRank' } as const;
type Type = (typeof TYPES)[number];
// Everything together first, then one activity at a time.
export type Ranked = 'all' | Cat;
const RANKED: Ranked[] = ['all', ...CATS];
// An older database has no overall ranking, and would silently show zeros.
export const needOverall = async (cat: Ranked, message: string) => { if (cat === 'all') await rpc('has_overall').catch(() => { throw new Error(message); }); };
const total = (x: number[]) => x[0] + x[1] + x[2] + x[3] * 100 + x[4] * 10;
type Where = 'world' | 'country' | 'district';
const WHERE = [['world', 'global'], ['country', 'country'], ['district', 'city']] as const;
// Remembered while the app is open, so Back from counting returns to the same list.
const last = { type: 'individual' as Type, person: 'friends', group: 'world', kind: '', cat: 'all' as Ranked, period: 2 };

// The database sends the place. The count is only for a database without the update SQL.
const place = (all: { total: number | null }[], r: { total: number | null; place?: number }) => Number(r.place ?? all.filter(x => Number(x.total) > Number(r.total)).length + 1);
const score = (n: number | null) => (n === null ? null : Number(n));

// Ranking between groups, or between the members of one of yours.
function TeamPane({ kind, setKind, where, setWhere, cat, period, filters, onCount }: { kind: string; setKind: (k: string) => void; where: string; setWhere: (w: string) => void; cat: Ranked; period: number; filters: ReactNode; onCount: () => void }) {
  const { c, t, data } = useApp();
  const { error, run } = useAction();
  const [groups, setGroups] = useState<Group[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [viewing, setViewing] = useState('');
  const { onBack } = useApp();
  // Back closes the record first.
  useEffect(() => {
    if (!viewing) return;
    onBack.current = () => { setViewing(''); return true; };
    return () => { onBack.current = null; };
  }, [viewing, onBack]);
  const area = WHERE.find(w => w[0] === where)?.[0];
  const photos = usePhotos(area ? [] : entries.map(e => e.key));
  const shown = entries.map(e => ({ ...e, photo: photos[e.key] }));
  const load = useCallback(() => run(async () => {
    if (!(await hasSession())) return setLoaded(true);
    await sync(data);
    await needOverall(cat, t('newNeedSql'));
    setGroups((await rpc<Group[]>('my_groups')).filter(g => g.status === 'active'));
    const args = { p_category: cat, p_from: from(period) };
    if (!area) {
      const rows = await rpc<Row[]>('group_board', { p_group: where, ...args });
      const sum = Number(rows[0]?.group_total ?? rows.reduce((a, r) => a + Number(r.total), 0));
      setEntries(rows.map(r => ({ key: r.user_id, name: r.name, sub: sum && r.total !== null ? `${Math.round((Number(r.total) / sum) * 100)}% ${t('ofTotal')}` : undefined, score: score(r.total), me: r.is_me, rank: place(rows, r) })));
    } else {
      const rows = await groupRanking(kind, area, args);
      setEntries(rows.map((r, i) => ({ key: `${i}`, name: r.name, sub: [r.level ? `${t('levelWord')} ${r.level}` : '', r.type ? t(kindKey(r.type)) : '', r.district, `${r.members} ${t('membersWord')}`].filter(Boolean).join(' · '), score: score(r.total), me: r.is_mine, team: true, rank: place(rows, r),
        action: r.id ? <Tap label={`View ${r.name}`} onPress={() => setViewing(r.id!)} style={{ padding: 4 }}><Icon name="eye-outline" size={20} color={c.muted} /></Tap> : undefined })));
    }
    setLoaded(true);
  }), [run, data, cat, period, where, area, kind]);
  useEffect(() => { load(); }, [load]);
  const options = [...WHERE.map(([id, key]) => ({ id: id as string, name: t(key) })), ...groups.map(g => ({ id: g.id, name: `${t('membersOf')}: ${g.name}` }))];
  if (viewing) return (
    <Pane onCount={onCount}>
      <Chip label={t('back')} onPress={() => setViewing('')} />
      <GroupRecord id={viewing} />
    </Pane>
  );
  return (
    <Pane pinned={shown.find(e => e.me)} onCount={onCount}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'flex-start' }}>
        <Select label={t('area')} value={where} options={options} onChange={w => { setEntries([]); setLoaded(false); setWhere(w); }} />
        {!!area && <Select label={t('groupKind')} value={kind} options={[{ id: '', name: t('allTypes') }, ...KINDS.map(x => ({ id: x as string, name: t(kindKey(x)) }))]} onChange={k => { setEntries([]); setLoaded(false); setKind(k); }} />}
      </View>
      {filters}
      {!db && <T size={12} color={c.goldText}>{t('testMode')}</T>}
      {!!error && <T w="bold" color={c.goldText}>{error}</T>}
      {!error && loaded && entries.length === 0 && <T color={c.muted}>{t('noVersus')}</T>}
      <Ranks entries={shown} />
      {area && <T size={12} color={c.muted}>{t('groupHow')} {t('monthlyNote')}</T>}
    </Pane>
  );
}

type FriendRow = { user_id: string; name: string; total: number | null; is_me: boolean; place: number };
// Friends who accepted a request, ranked by the database.
function FriendPane({ cat, period, top, onCount, onAdd, onView }: { cat: Ranked; period: number; top: ReactNode; onCount: () => void; onAdd: () => void; onView: (id: string) => void }) {
  const { c, t, data } = useApp();
  const { error, run } = useAction();
  const [rows, setRows] = useState<FriendRow[]>([]);
  const load = useCallback(() => run(async () => {
    await sync(data);
    await needOverall(cat, t('newNeedSql'));
    setRows(await rpc<FriendRow[]>('friend_board', { p_category: cat, p_from: from(period) }));
  }), [run, data, cat, period]);
  useEffect(() => { load(); }, [load]);
  const photos = usePhotos(rows.map(r => r.user_id));
  const entries = rows.map(r => ({ key: r.user_id, photo: photos[r.user_id], name: r.name, score: score(r.total), rank: Number(r.place), me: r.is_me,
    action: <Tap label={`View ${r.name}`} onPress={() => onView(r.user_id)} style={{ padding: 4 }}><Icon name="eye-outline" size={20} color={c.muted} /></Tap> }));
  return (
    <Pane pinned={entries.find(e => e.me)} onCount={onCount}>
      {top}
      {!!error && <T w="bold" color={c.goldText}>{error}</T>}
      <Ranks entries={entries} />
      <T size={12} color={c.muted}>{t('activityOnly')}</T>
      <Chip label={t('addFriends')} on onPress={onAdd} />
    </Pane>
  );
}

export default function Leaderboard() {
  const { c, t, data, update, go, back } = useApp();
  const inset = useSafeAreaInsets();
  const [type, setType] = useState(last.type);
  const [person, setPerson] = useState(last.person);
  const [groupWhere, setGroupWhere] = useState(last.group);
  const [kind, setKind] = useState(last.kind);
  const [cat, setCat] = useState(last.cat);
  const [period, setPeriod] = useState(last.period);
  Object.assign(last, { type, person, group: groupWhere, kind, cat, period });
  const [removing, setRemoving] = useState('');
  const friends = useFriends();
  const [viewing, setViewing] = useState('');
  const { onBack } = useApp();
  // Back closes a person's record first.
  useEffect(() => {
    if (!viewing) return;
    onBack.current = () => { setViewing(''); return true; };
    return () => { onBack.current = null; };
  }, [viewing, onBack]);
  const scores = myScores(data);
  const mine = cat === 'all' ? PERIODS.map((_, p) => total(scores.map(x => x[p]))) : scores[CATS.indexOf(cat)];
  const theirs = (f: (typeof data.friends)[number]) => (cat === 'all' ? total(CATS.map((_, i) => friendScore(f, i, period))) : friendScore(f, CATS.indexOf(cat), period));
  const rows = [
    { name: data.name.trim() || t('you'), score: mine[period], me: true, date: '' },
    ...data.friends.map(f => ({ name: f.name, score: theirs(f), me: false, date: f.date })),
  ].sort((a, b) => b.score - a.score);
  const rank = (score: number) => rows.filter(r => r.score > score).length + 1;
  const count = () => go('worship', cat === 'ayahs' ? 'quran' : ((cat === 'all' ? 'zikr' : cat) as 'zikr'));
  const entries = rows.map(r => ({
    key: r.me ? 'me' : r.name, photo: r.me ? data.photo : undefined, name: r.name, sub: r.date ? `${t('updated')} ${r.date}` : undefined, score: r.score, rank: rank(r.score), me: r.me && !!data.name.trim(),
    action: r.me ? undefined : (
      <Tap label={`Remove ${r.name}`} onPress={() => { if (removing !== r.name) return setRemoving(r.name); update(d => ({ ...d, friends: d.friends.filter(x => x.name !== r.name) })); setRemoving(''); }} style={{ padding: 4 }}>
        {removing === r.name ? <T size={11} w="black" color={c.goldText}>{t('remove')}?</T> : <Icon name="close" size={16} color={c.muted} />}
      </Tap>
    ),
  }));
  const filters = (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'flex-start' }}>
        <Select label={t('category')} value={cat} options={RANKED.map(x => ({ id: x, name: t(x === 'all' ? 'overall' : x) }))} onChange={setCat} />
        <Select label={t('range')} value={PERIODS[period]} options={PERIODS.slice(0, 3).map(x => ({ id: x, name: t(x) }))} onChange={x => setPeriod(PERIODS.indexOf(x))} />
      </View>
      {cat === 'quran' && <T size={12} color={c.muted}>{t('quranPages')}</T>}
      {cat === 'all' && <T size={11} color={c.muted}>{t('overallHow')}</T>}
    </>
  );
  const personSelect = (
    <View style={{ flexDirection: 'row' }}>
      <Select label={t('area')} value={person} onChange={setPerson} options={[{ id: 'friends', name: t('gFriendsShort') }, ...WHERE.map(([id, key]) => ({ id: id as string, name: t(key) }))]} />
    </View>
  );
  return (
    <View style={{ flex: 1 }}>
      <View style={{ backgroundColor: c.hero[1], paddingTop: inset.top + 8, paddingBottom: 12 }}>
        <View style={{ width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 12, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Tap label={t('back')} onPress={back} style={{ width: 40, height: 40, justifyContent: 'center' }}><Icon name="arrow-left" color="#fff" /></Tap>
            <T size={20} w="black" color="#fff" style={{ flex: 1, textAlign: 'center' }}>{t('leaderboard')}</T>
            <View style={{ width: 40, alignItems: 'flex-end' }}><Icon name="trophy" color="#E9CD85" /></View>
          </View>
          <View style={{ flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: 24, padding: 4 }}>
            {TYPES.map(id => (
              <Tap key={id} label={t(TYPE_KEY[id])} accessibilityState={{ selected: id === type }} onPress={() => { setViewing(''); setType(id); }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderRadius: 20, backgroundColor: id === type ? '#fff' : 'transparent' }}>
                <T size={14} w="black" numberOfLines={1} color={id === type ? '#135C45' : '#D5E8DF'}>{t(TYPE_KEY[id])}</T>
              </Tap>
            ))}
          </View>
        </View>
      </View>

      {type === 'individual' && !!viewing && (
        <Pane onCount={count}>
          <Chip label={t('back')} onPress={() => setViewing('')} />
          <PersonRecord id={viewing} />
        </Pane>
      )}
      {type === 'individual' && !viewing && person === 'friends' && friends.status === 'on' && (
        <FriendPane cat={cat} period={period} top={<>{personSelect}{filters}</>} onCount={count} onAdd={() => go('community')} onView={setViewing} />
      )}
      {type === 'individual' && !viewing && person === 'friends' && friends.status !== 'on' && (
        <Pane pinned={entries.find(e => e.key === 'me')} onCount={count}>
          {personSelect}
          {filters}
          <Ranks entries={entries} />
          <T size={12} color={c.muted}>{t('activityOnly')}{period === 1 ? ` ${t('weekSat')}` : ''}</T>
          <Chip label={t('addFriends')} on onPress={() => go('community')} />
        </Pane>
      )}
      {type === 'individual' && !viewing && person !== 'friends' && (
        <Public key={person} scope={person as Where} cat={cat} period={period} filters={<>{personSelect}{filters}</>} onCount={count} onView={setViewing} />
      )}
      {type === 'group' && <TeamPane kind={kind} setKind={setKind} where={groupWhere} setWhere={setGroupWhere} cat={cat} period={period} filters={filters} onCount={count} />}
    </View>
  );
}
