import AsyncStorage from '@react-native-async-storage/async-storage';
import { ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { rpc, signIn } from '../api';
import { useApp } from '../store';
import { Chip, Icon, T, Tap } from '../ui';
import { useField } from './Worship';

export type Message = { id: number; user_id: string; name: string; body: string; sent_at: string; is_me: boolean; can_delete: boolean };
const seenKey = (group: string) => `chat.seen.${group}`;

// How many messages from others arrived since this chat was last open. Drives the red number on the Chat tab.
export function useUnread(group: string, open: boolean) {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (open) return setUnread(0);
    let live = true;
    const load = async () => {
      try {
        const [list, seen] = [await rpc<Message[]>('group_chat', { p_group: group }), Number(await AsyncStorage.getItem(seenKey(group)).catch(() => 0))];
        if (live) setUnread((list ?? []).filter(m => !m.is_me && Number(m.id) > seen).length);
      } catch { /* older database or offline */ }
    };
    load();
    const timer = setInterval(load, 20000);
    return () => { live = false; clearInterval(timer); };
  }, [group, open]);
  return unread;
}

// The group's own chat. Bad words are already *** when they arrive: the database replaces them before saving.
export default function GroupChat({ group }: { group: string }) {
  const { c, t, data } = useApp();
  const field = useField();
  const [list, setList] = useState<Message[] | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [chosen, setChosen] = useState(0);
  const [reported, setReported] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const fail = useCallback((e: unknown) => {
    const m = (e as Error).message;
    setError(/group_chat|send_message/.test(m) ? t('chatNeedSql') : m);
  }, [t]);
  const load = useCallback(async () => {
    try {
      const next = (await rpc<Message[]>('group_chat', { p_group: group })) ?? [];
      setList(next); setError('');
      if (next.length) AsyncStorage.setItem(seenKey(group), String(next[next.length - 1].id)).catch(() => {});
    } catch (e) { fail(e); }
  }, [group, fail]);
  useEffect(() => { load(); const timer = setInterval(load, 4000); return () => clearInterval(timer); }, [load]);

  const send = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    try {
      await signIn(data.name.trim());
      await rpc('send_message', { p_group: group, p_body: text });
      setText(''); await load();
    } catch (e) { fail(e); }
    setBusy(false);
  };
  const act = async (fn: 'delete_message' | 'report_message', id: number) => {
    try { await rpc(fn, { p_id: id }); if (fn === 'report_message') setReported(x => [...x, id]); else setChosen(0); await load(); } catch (e) { fail(e); }
  };
  const time = (at: string) => new Date(at).toLocaleString(data.lang === 'en' ? 'en-US' : 'bn-BD', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

  return (
    <View style={{ flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' }}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 10 }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
        <T size={11} color={c.muted} style={{ textAlign: 'center' }}>{t('chatNote')}</T>
        {list?.length === 0 && <T color={c.muted} style={{ textAlign: 'center', marginTop: 24 }}>{t('chatEmpty')}</T>}
        {list?.map(m => (
          <View key={m.id} style={{ alignSelf: m.is_me ? 'flex-end' : 'flex-start', maxWidth: '82%', gap: 4 }}>
            <Tap label={`Message from ${m.name}`} onPress={() => setChosen(chosen === m.id ? 0 : m.id)} style={{ padding: 11, borderRadius: 16, backgroundColor: m.is_me ? c.soft : c.card, borderWidth: 1, borderColor: c.line, gap: 3 }}>
              {!m.is_me && <T size={12} w="black" color={c.green}>{m.name}</T>}
              <T style={{ lineHeight: 21 }}>{m.body}</T>
              <T size={10} color={c.muted} style={{ alignSelf: 'flex-end' }}>{time(m.sent_at)}</T>
            </Tap>
            {chosen === m.id && (
              <View style={{ flexDirection: 'row', gap: 8, justifyContent: m.is_me ? 'flex-end' : 'flex-start' }}>
                {m.can_delete && <Chip label={t('chatDelete')} onPress={() => act('delete_message', m.id)} />}
                {!m.is_me && !!m.user_id && (reported.includes(m.id) ? <T size={12} w="bold" color={c.goldText}>{t('chatReported')}</T> : <Chip label={t('chatReport')} onPress={() => act('report_message', m.id)} />)}
              </View>
            )}
          </View>
        ))}
      </ScrollView>
      {!!error && <T size={12} w="bold" color={c.goldText} style={{ paddingHorizontal: 16 }}>{error}</T>}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 }}>
        <View style={{ flex: 1 }}><TextInput {...field} value={text} onChangeText={setText} placeholder={t('chatWrite')} maxLength={500} multiline /></View>
        <Tap label={t('chatSend')} onPress={send} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: c.green, alignItems: 'center', justifyContent: 'center', opacity: busy || !text.trim() ? 0.5 : 1 }}>
          <Icon name="send" color={c.onGreen} />
        </Tap>
      </View>
    </View>
  );
}
