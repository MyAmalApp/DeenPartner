import { useCallback, useEffect, useState } from 'react';
import { Share, TextInput, View } from 'react-native';
import { db, rpc, signIn } from '../api';
import { useApp } from '../store';
import { Card, Chip, Icon, T, Tap } from '../ui';
import { useField } from './Worship';
import { useAction } from './Groups';

export type Friend = { user_id: string; name: string; state: 'friend' | 'sent' | 'received' };

// Online friends need a database with supabase/update.sql. 'off' means the score codes are used instead.
export function useFriends() {
  const { data } = useApp();
  const [status, setStatus] = useState<'loading' | 'on' | 'off'>(db ? 'loading' : 'off');
  const [list, setList] = useState<Friend[]>([]);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    if (!db || !data.name.trim()) return setStatus('off');
    try {
      await signIn(data.name.trim());
      setList(await rpc<Friend[]>('my_friends'));
      setCode(await rpc<string>('my_friend_code'));
      setStatus('on'); setError('');
    } catch (e) {
      const m = (e as Error).message;
      if (/my_friend/.test(m)) return setStatus('off');
      setError(m); setStatus('on');
    }
  }, [data.name]);
  useEffect(() => { reload(); const timer = setInterval(reload, 30000); return () => clearInterval(timer); }, [reload]);
  return { status, list, code, error, reload };
}

export function FriendsCard({ friends }: { friends: ReturnType<typeof useFriends> }) {
  const { c, t } = useApp();
  const field = useField();
  const { busy, error, run } = useAction();
  const [code, setCode] = useState('');
  const [removing, setRemoving] = useState('');
  const [sent, setSent] = useState('');
  const act = (fn: string, args: Record<string, unknown>) => run(async () => { await rpc(fn, args); setRemoving(''); await friends.reload(); });
  const of = (state: Friend['state']) => friends.list.filter(f => f.state === state);
  const Person = ({ f, children }: { f: Friend; children: React.ReactNode }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46 }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}><T w="black" color={c.green}>{f.name.slice(0, 1).toUpperCase()}</T></View>
      <T w="bold" style={{ flex: 1 }} numberOfLines={1}>{f.name}</T>
      {children}
    </View>
  );
  return (
    <Card>
      <T w="black">{t('gFriendsShort')} ({of('friend').length})</T>
      {of('received').length > 0 && (
        <View style={{ gap: 8, padding: 12, borderRadius: 16, borderWidth: 1.5, borderColor: c.gold }}>
          <T w="black" color={c.goldText}>{t('friendRequests')} ({of('received').length})</T>
          {of('received').map(f => (
            <Person key={f.user_id} f={f}>
              <Chip label={t('accept')} on onPress={() => act('answer_friend', { p_user: f.user_id, p_accept: true })} />
              <Chip label={t('decline')} onPress={() => act('answer_friend', { p_user: f.user_id, p_accept: false })} />
            </Person>
          ))}
        </View>
      )}
      {of('friend').map(f => (
        <View key={f.user_id} style={{ gap: 6 }}>
          <Person f={f}>
            <Tap label={`Remove ${f.name}`} onPress={() => setRemoving(removing === f.user_id ? '' : f.user_id)} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><Icon name="account-remove-outline" size={20} color={c.muted} /></Tap>
          </Person>
          {removing === f.user_id && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <T w="bold">{t('removeFriendAsk')}</T>
              <Chip label={t('cancel')} on onPress={() => setRemoving('')} />
              <Chip label={t('remove')} onPress={() => act('remove_friend', { p_user: f.user_id })} />
            </View>
          )}
        </View>
      ))}
      {of('sent').map(f => (
        <Person key={f.user_id} f={f}>
          <T size={12} color={c.muted}>{t('requestSent')}</T>
          <Chip label={t('cancel')} onPress={() => act('remove_friend', { p_user: f.user_id })} />
        </Person>
      ))}
      <View style={{ padding: 12, borderRadius: 16, backgroundColor: c.soft, gap: 6 }}>
        <T size={12} color={c.muted}>{t('myFriendCode')}</T>
        <T selectable size={22} w="black" style={{ letterSpacing: 3 }}>{friends.code}</T>
        <Chip label={t('sendInvite')} onPress={() => { Share.share({ message: `${t('friendMsg')}: ${friends.code}` }).catch(() => {}); }} />
      </View>
      <TextInput {...field} value={code} onChangeText={v => { setCode(v); setSent(''); }} placeholder={t('friendCode')} autoCapitalize="characters" autoCorrect={false} />
      <Chip label={busy ? '…' : t('sendRequest')} on onPress={() => run(async () => {
        if (!code.trim()) return;
        const name = await rpc<string>('request_friend_code', { p_code: code });
        setSent(name); setCode(''); await friends.reload();
      })} />
      {!!sent && <T w="bold" color={c.green}>{t('requestSent')}: {sent}</T>}
      {!!(error || friends.error) && <T w="bold" color={c.goldText}>{error || friends.error}</T>}
    </Card>
  );
}

// A small "add friend" button for people seen on a ranking or in a group.
export function AddFriend({ userId, name }: { userId: string; name: string }) {
  const { c, t } = useApp();
  const [state, setState] = useState<'' | 'sent' | 'off'>('');
  if (!db) return null;
  return (
    <Tap label={`Add friend ${name}`} onPress={async () => {
      if (state) return;
      try { await rpc('request_friend', { p_user: userId }); setState('sent'); } catch { setState('off'); }
    }} style={{ padding: 4 }}>
      {state === 'off' ? <T size={10} color={c.goldText}>{t('notYet')}</T> : <Icon name={state === 'sent' ? 'account-check' : 'account-plus-outline'} size={18} color={state === 'sent' ? c.green : c.muted} />}
    </Tap>
  );
}
