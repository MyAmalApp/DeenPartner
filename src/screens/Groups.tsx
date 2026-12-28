import { useCallback, useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { db, Group, hasSession, rpc, signIn, sync } from '../api';
import { weekStart } from '../compete';
import { dayKey, offset, useApp } from '../store';
import { Card, Chip, Icon, Select, T, Tap } from '../ui';
import { LevelBadge } from '../badges';
import { useField } from './Worship';
import { FindGroups, useFind } from './Find';
import { Badge } from '../inbox';
import { KINDS, kindKey, useCards } from './GroupCard';

export const from = (period: number) => { const today = dayKey(offset(0)); return [today, weekStart(), `${today.slice(0, 7)}-01`, '2000-01-01'][period]; };

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = useCallback(async (fn: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await fn(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }, []);
  return { busy, error, setError, run };
}

export default function Groups() {
  const { c, t, data, update, openGroup, inbox } = useApp();
  // Only one form is open at a time, so the page stays short.
  const [form, setForm] = useState<'' | 'create' | 'join'>('');
  const field = useField();
  const { busy, error, setError, run } = useAction();
  const [groups, setGroups] = useState<Group[]>([]);
  const [name, setName] = useState('');
  const [type, setType] = useState<(typeof KINDS)[number]>('community');
  const [about, setAbout] = useState('');
  const [code, setCode] = useState('');
  // Family and friends groups ask the admin first unless the creator chooses otherwise.
  const [joining, setJoining] = useState<'open' | 'ask' | null>(null);
  const join = joining ?? (type === 'community' ? 'open' : 'ask');
  const load = useCallback(() => run(async () => { if (await hasSession()) setGroups(await rpc<Group[]>('my_groups')); }), [run]);
  useEffect(() => { load(); }, [load, inbox.version]);
  const cards = useCards(groups.map(g => g.id), groups);
  const enter = (make: () => Promise<string>) => {
    if (!data.name.trim()) return setError(t('needName'));
    run(async () => {
      await signIn(data.name.trim());
      const id = await make();
      await sync(data);
      const list = await rpc<Group[]>('my_groups');
      setGroups(list); setName(''); setCode(''); setAbout(''); setForm('');
      openGroup(list.find(g => g.id === id && g.status === 'active') ?? null);
    });
  };
  const find = useFind(data.name, async () => { if (await hasSession()) setGroups(await rpc<Group[]>('my_groups')); });
  return (
    <Card style={{ borderColor: c.gold, borderWidth: 1.5 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icon name="account-group" size={28} color={c.gold} />
        <T size={18} w="black" style={{ flex: 1 }}>{t('groupComp')}</T>
        {!db && <View style={{ backgroundColor: c.goldSoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 }}><T size={11} w="black" color={c.goldText}>{t('testBadge')}</T></View>}
      </View>
      {groups.map(g => (
        <Tap key={g.id} onPress={() => (g.status === 'active' ? openGroup(g) : load())} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: c.soft }}>
          {!!cards[g.id] && <LevelBadge level={cards[g.id].level} size={50} icon={cards[g.id].icon} color={cards[g.id].color} />}
          <View style={{ flex: 1 }}><T w="black">{g.name}</T><T size={12} color={c.muted}>{t(kindKey(g.type))} · {g.status === 'active' ? `${g.members} ${t('membersWord')}` : t('waiting')}</T></View>
          <Badge count={inbox.joins[g.id] ?? 0} />
          <Icon name="chevron-right" />
        </Tap>
      ))}
      {/* One group per account. A request still waiting counts, so it can be taken back here. */}
      {groups.filter(g => g.status !== 'active').map(g => <Chip key={g.id} label={t('cancelRequest')} onPress={() => run(async () => { await rpc('leave_group', { p_group: g.id }); setGroups(await rpc<Group[]>('my_groups')); })} />)}
      {groups.length > 0 && <T size={12} color={c.muted}>{t('oneGroup')}</T>}
      {!groups.length && form === '' && <>
        <Chip on label={t('createGroup')} onPress={() => { setForm('create'); setError(''); }} />
        <Chip label={t('joinGroup')} onPress={() => { setForm('join'); setError(''); }} />
        {!db && <T size={12} color={c.muted}>{t('testMode')}</T>}
      </>}
      {!groups.length && form !== '' && (
        <View style={{ gap: 10 }}>
          <T size={12} color={c.muted}>{t(db ? 'shareNote' : 'testMode')}</T>
          <TextInput {...field} value={data.name} onChangeText={v => update(d => ({ ...d, name: v.slice(0, 24) }))} placeholder={t('yourName')} />
          {form === 'create' ? <>
            <TextInput {...field} value={name} onChangeText={setName} placeholder={t('groupName')} maxLength={40} />
            <Select label={t('groupKind')} value={type} options={KINDS.map(x => ({ id: x, name: t(kindKey(x)) }))} onChange={setType} />
            <TextInput {...field} value={about} onChangeText={setAbout} placeholder={t('aboutGroup')} maxLength={150} multiline />
            <Select label={t('whoJoins')} value={join} options={[{ id: 'open', name: t('joinOpen') }, { id: 'ask', name: t('joinAsk') }]} onChange={setJoining} />
            <Chip on label={busy ? '…' : t('createGroup')} onPress={() => enter(async () => {
              const id = await rpc<string>('create_group', { p_name: name, p_type: type });
              // An older database has no description; the group is still created.
              if (about.trim()) await rpc('set_group_info', { p_group: id, p_type: type, p_description: about }).catch(() => {});
              if (join === 'ask') await rpc('set_group_options', { p_group: id, p_approval: true, p_versus: false });
              return id;
            })} />
          </> : <>
            <TextInput {...field} value={code} onChangeText={setCode} placeholder={t('inviteCode')} autoCapitalize="characters" autoCorrect={false} />
            <Chip on label={t('joinGroup')} onPress={() => enter(() => rpc<string>('join_group', { p_code: code }))} />
          </>}
          <Chip label={t('cancel')} onPress={() => { setForm(''); setError(''); }} />
          {form === 'join' && <FindGroups find={find} />}
        </View>
      )}
      {!!error && <T w="bold" color={c.goldText}>{error}</T>}
    </Card>
  );
}
