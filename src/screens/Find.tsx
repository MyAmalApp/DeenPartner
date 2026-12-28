import { useCallback, useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { db, memberLimit, rpc, signIn, sync } from '../api';
import { useApp } from '../store';
import { Card, Chip, T } from '../ui';
import { LevelBadge } from '../badges';
import { useField } from './Worship';
import { useAction } from './Groups';
import type { Friend } from './Friends';
import { GroupInfo, kindKey, useCards } from './GroupCard';

type Found = { id: string; name: string; type: string; code: string; members: number; friends: number; district: string | null; approval: boolean };

// Group search, suggestions and invites. All of it needs supabase/update.sql.
export function useFind(name: string, onJoined: () => Promise<void>) {
  const { data, inbox } = useApp();
  const [ready, setReady] = useState<boolean | null>(null);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Found[]>([]);
  const { busy, error, run } = useAction();
  const load = useCallback(async () => {
    if (!db || !name.trim()) return;
    try {
      await signIn(name.trim());
      setFound(await rpc<Found[]>('search_groups', { p_query: query }));
      setReady(true);
    } catch (e) {
      if (/search_groups/.test((e as Error).message)) setReady(false);
    }
  }, [name, query, inbox.version]);
  // Waits for typing to pause before asking again.
  useEffect(() => { const first = setTimeout(load, 500), timer = setInterval(load, 30000); return () => { clearTimeout(first); clearInterval(timer); }; }, [load]);
  const act = (fn: string, args: Record<string, unknown>) => run(async () => {
    await signIn(data.name.trim());
    await rpc(fn, args);
    await sync(data);
    await onJoined();
    await load();
  });
  return { ready, query, setQuery, found, busy, error, act };
}

export function FindGroups({ find }: { find: ReturnType<typeof useFind> }) {
  const { c, t } = useApp();
  const field = useField();
  const [opened, setOpened] = useState('');
  const cards = useCards(find.found.map(g => g.id), find.found);
  if (!db) return null;
  return (
    <View style={{ gap: 10, paddingTop: 12, borderTopWidth: 1, borderColor: c.line }}>
      <T w="black">{t('findGroups')}</T>
      {find.ready === false ? <T size={12} color={c.muted}>{t('findNeedSql')}</T> : <>
        <TextInput {...field} value={find.query} onChangeText={find.setQuery} placeholder={t('searchGroups')} maxLength={40} />
        {!find.query.trim() && find.found.length > 0 && <T size={12} w="bold" color={c.goldText}>{t('suggested')}</T>}
        {find.found.map(g => {
          const info = cards[g.id], shown = opened === g.id;
          return (
            <View key={g.id} style={{ gap: 10, padding: 12, borderRadius: 16, backgroundColor: c.soft }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                {!!info && <LevelBadge level={info.level} size={56} icon={info.icon} color={info.color} />}
                <View style={{ flex: 1, gap: 2 }}>
                  <T w="black">{g.name}</T>
                  <T size={12} color={c.muted}>{t(kindKey(g.type))} · {g.members}/{memberLimit(info?.level)} {t('membersWord')}{g.district ? ` · ${g.district}` : ''}</T>
                  <T size={12} color={c.muted}>{t(g.approval ? 'joinAsk' : 'joinOpen')}</T>
                  {g.friends > 0 && <T size={12} w="bold" color={c.green}>{g.friends} {t('friendsThere')}</T>}
                </View>
              </View>
              {shown && <>
                {!!info && <GroupInfo info={info} bare />}
                <T selectable size={13} w="black" style={{ letterSpacing: 2 }}>{g.code}</T>
              </>}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Chip grow label={t(shown ? 'hideDetails' : 'viewDetails')} onPress={() => setOpened(shown ? '' : g.id)} /></View>
                <View style={{ flex: 1 }}>{g.members >= memberLimit(info?.level)
                  ? <T size={12} w="black" color={c.goldText}>{t('full')}</T>
                  : <Chip grow label={find.busy ? '…' : t(g.approval ? 'askJoin' : 'join')} on onPress={() => find.act('join_group', { p_code: g.code })} />}</View>
              </View>
            </View>
          );
        })}
        {find.ready && !find.found.length && <T size={12} color={c.muted}>{t('noGroups')}</T>}
      </>}
      {!!find.error && <T w="bold" color={c.goldText}>{find.error}</T>}
    </View>
  );
}

// On a group's Members page: the friends who are not in this group yet.
export function InviteFriends({ group, members }: { group: string; members: string[] }) {
  const { c, t } = useApp();
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [sent, setSent] = useState<string[]>([]);
  const { error, run } = useAction();
  useEffect(() => {
    if (db) rpc<Friend[]>('my_friends').then(list => setFriends(list.filter(f => f.state === 'friend')), () => setFriends(null));
  }, []);
  if (!friends) return null;
  const others = friends.filter(f => !members.includes(f.user_id));
  return (
    <Card>
      <T w="black">{t('inviteFriends')}</T>
      {!friends.length && <T size={12} color={c.muted}>{t('noInvite')}</T>}
      {others.map(f => (
        <View key={f.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T w="bold" style={{ flex: 1 }} numberOfLines={1}>{f.name}</T>
          {sent.includes(f.user_id)
            ? <T size={12} w="bold" color={c.green}>{t('invited')}</T>
            : <Chip label={t('invite')} onPress={() => run(async () => { await rpc('invite_friend', { p_group: group, p_user: f.user_id }); setSent(x => [...x, f.user_id]); })} />}
        </View>
      ))}
      {!!error && <T w="bold" color={c.goldText}>{error}</T>}
    </Card>
  );
}
