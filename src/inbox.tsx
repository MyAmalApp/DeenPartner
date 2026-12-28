import { useCallback, useEffect, useState } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { db, Group, hasSession, rpc, signIn, sync } from './api';
import { useApp } from './store';
import { Card, Chip, T } from './ui';
import type { Friend } from './screens/Friends';

type Invite = { group_id: string; name: string; type: string; by_name: string };

// Everything that is waiting for an answer: friend requests, group invites,
// and (for admins) join requests in each group. It drives the red numbers.
export function useInbox(where: string) {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [joins, setJoins] = useState<Record<string, number>>({});
  // Goes up after an answer, so lists elsewhere on the screen load again.
  const [version, setVersion] = useState(0);
  const load = useCallback(async () => {
    if (!db) return;
    try {
      if (!(await hasSession())) return;
      // Each part is separate: an older database may lack one of them.
      await Promise.all([
        rpc<Friend[]>('my_friends').then(list => setFriends(list.filter(f => f.state === 'received')), () => {}),
        rpc<Invite[]>('my_invites').then(setInvites, () => {}),
        rpc<Group[]>('my_groups').then(async groups => {
          const mine = groups.filter(g => (g.role === 'admin' || g.role === 'co') && g.status === 'active');
          const counts = await Promise.all(mine.map(async g => [g.id, (await rpc<unknown[]>('pending_members', { p_group: g.id })).length] as const));
          setJoins(Object.fromEntries(counts));
        }).catch(() => {}),
      ]);
    } catch { /* offline: try again next time */ }
  }, []);
  useEffect(() => { load(); }, [load, where]);
  useEffect(() => { const timer = setInterval(load, 30000); return () => clearInterval(timer); }, [load]);
  const changed = useCallback(async () => { await load(); setVersion(v => v + 1); }, [load]);
  const total = friends.length + invites.length + Object.values(joins).reduce((a, n) => a + n, 0);
  return { friends, invites, joins, total, version, reload: load, changed };
}

export function Badge({ count, style }: { count: number; style?: StyleProp<ViewStyle> }) {
  if (!count) return null;
  return (
    <View style={[{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: '#C62828', alignItems: 'center', justifyContent: 'center' }, style]}>
      <T size={11} w="black" color="#fff">{count > 99 ? '99+' : count}</T>
    </View>
  );
}

// Shown at the very top of Home and Competition.
export function Alerts({ style }: { style?: StyleProp<ViewStyle> }) {
  const { c, t, data, inbox } = useApp();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!inbox.friends.length && !inbox.invites.length) return null;
  const answer = async (fn: string, args: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true); setError('');
    try { await signIn(data.name.trim()); await rpc(fn, args); await sync(data); } catch (e) { setError((e as Error).message); }
    await inbox.changed();
    setBusy(false);
  };
  const row = (key: string, name: string, sub: string, yes: () => void, no: () => void) => (
    <View key={key} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
      <View style={{ flexGrow: 1, minWidth: 130 }}><T w="bold">{name}</T>{!!sub && <T size={12} color={c.muted}>{sub}</T>}</View>
      <Chip label={t('accept')} on onPress={yes} />
      <Chip label={t('decline')} onPress={no} />
    </View>
  );
  return (
    <Card style={[{ borderColor: c.gold, borderWidth: 1.5 }, style]}>
      {inbox.friends.length > 0 && <T w="black" color={c.goldText}>{t('friendRequests')} ({inbox.friends.length})</T>}
      {inbox.friends.map(f => row(f.user_id, f.name, '', () => answer('answer_friend', { p_user: f.user_id, p_accept: true }), () => answer('answer_friend', { p_user: f.user_id, p_accept: false })))}
      {inbox.invites.length > 0 && <T w="black" color={c.goldText}>{t('invites')} ({inbox.invites.length})</T>}
      {inbox.invites.map(i => row(i.group_id, i.name, `${t('invitedBy')} ${i.by_name}`, () => answer('answer_invite', { p_group: i.group_id, p_accept: true }), () => answer('answer_invite', { p_group: i.group_id, p_accept: false })))}
      {!!error && <T w="bold" color={c.goldText}>{error}</T>}
    </Card>
  );
}
