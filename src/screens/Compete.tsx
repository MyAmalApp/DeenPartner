import Tournament from './Tournament';
import { useState } from 'react';
import { Share, TextInput, View } from 'react-native';
import { bestDay, CATS, makeCode, myScores, readCode } from '../compete';
import { useApp } from '../store';
import { Bar, Card, Chip, Icon, T, Tap } from '../ui';
import { useField } from './Worship';
import Groups from './Groups';
import { db } from '../api';
import HifzLobby, { View as LobbyView } from './Lobby';
import { FriendsCard, useFriends } from './Friends';
import { Alerts } from '../inbox';

const CAT_ICON = ['water-outline', 'heart-outline', 'star-four-points-outline', 'book-open-variant-outline', 'format-list-numbered'] as const;

// Where you take part: your groups and friend challenges. Rankings are on the Leaderboard.
export default function Compete() {
  const { c, t, data, update, go } = useApp();
  const field = useField();
  const [paste, setPaste] = useState('');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<'badCode' | 'added' | 'needName' | 'ownName' | ''>('');
  const scores = myScores(data);
  const friends = useFriends();
  const [lobby, setLobby] = useState<LobbyView>(null);
  const share = () => {
    if (!data.name.trim()) return setMsg('needName');
    const text = makeCode(data);
    setCode(text); setMsg('');
    Share.share({ message: text }).catch(() => {});
  };
  const add = () => {
    const f = readCode(paste);
    if (!f) return setMsg('badCode');
    if (f.name.toLowerCase() === data.name.trim().toLowerCase()) return setMsg('ownName');
    update(d => ({ ...d, friends: [...d.friends.filter(x => x.name.toLowerCase() !== f.name.toLowerCase()), f] }));
    setPaste(''); setMsg('added');
  };
  // A lobby takes the whole screen.
  if (lobby) return <HifzLobby view={lobby} setView={setLobby} />;
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name="sword-cross" size={26} color={c.gold} /><T size={26} w="black">{t('compete')}</T></View>
      <Alerts />
      <Tournament />
      <Groups />
      <HifzLobby view={null} setView={setLobby} />
      <Card>
        <T w="black">{t('todayScore')}</T>
        {CATS.map((x, i) => {
          const all = scores[i][3], next = [100, 1000, 10000, 100000, 1000000].find(n => n > all) ?? 1000000;
          return (
            <View key={x} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Icon name={CAT_ICON[i]} />
              <View style={{ flex: 1, gap: 4 }}>
                <T w="bold">{t(x)}</T>
                <Bar value={all} max={next} />
                <T size={11} color={c.muted}>{t('milestones')}: {all} / {next} · {t('bestDay')}: {bestDay(data, x)}</T>
              </View>
              <T size={18} w="black">{scores[i][0]}</T>
              <Tap label={`${t('countNow')}: ${t(x)}`} onPress={() => go('worship', x === 'ayahs' ? 'quran' : x)} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c.green, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" color={c.onGreen} /></Tap>
            </View>
          );
        })}
      </Card>
      {friends.status === 'on' && <FriendsCard friends={friends} />}
      {friends.status === 'off' && (
      <Card>
        <T w="black">{t('challengeFriends')}</T>
        {!!db && <T size={12} color={c.goldText}>{t('friendsNeedSql')}</T>}
        <T size={12} color={c.muted}>{t('howCode')}</T>
        <Chip label={t('shareScore')} onPress={share} />
        {!!code && <T selectable size={11} color={c.muted}>{code}</T>}
        <TextInput {...field} value={paste} onChangeText={setPaste} placeholder={t('pasteCode')} autoCapitalize="none" autoCorrect={false} />
        <Chip label={t('addFriend')} onPress={add} />
        {!!msg && <T w="bold" color={msg === 'added' ? c.green : c.goldText}>{t(msg)}</T>}
      </Card>
      )}
      <Chip label={`${t('leaderboard')} →`} onPress={() => go('board')} />
    </View>
  );
}
