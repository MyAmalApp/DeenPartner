import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { memberLimit, rpc } from '../api';
import { useApp } from '../store';
import { Bar, Icon, T } from '../ui';

export type Info = { id: string; name: string; type: string; description: string; level: number; points: number | null; members: number; approval: boolean; district: string | null };
export const KIND = { community: 'tCommunity', family: 'tFamily', friends: 'tFriends' } as const;
export const KINDS = ['community', 'family', 'friends'] as const;
export const kindKey = (type: string) => KIND[type as keyof typeof KIND] ?? 'tCommunity';

// Level and description of the listed groups. Empty until supabase/update.sql has been run.
export function useCards(ids: string[], again?: unknown) {
  const [cards, setCards] = useState<Record<string, Info>>({});
  const key = ids.join(',');
  useEffect(() => {
    if (!key) return;
    let live = true;
    rpc<Info[]>('group_cards', { p_ids: key.split(',') }).then(list => { if (live && list) setCards(Object.fromEntries(list.map(x => [x.id, x]))); }, () => {});
    return () => { live = false; };
  }, [key, again]);
  return cards;
}

export function LevelBadge({ level, size = 44 }: { level: number; size?: number }) {
  const { c } = useApp();
  return (
    <View accessibilityLabel={`Level ${level}`} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute' }}><Icon name="shield" size={size} color={c.gold} /></View>
      <T size={size * 0.34} w="black" color="#fff">{level}</T>
    </View>
  );
}

// Everything about one group: who it is for, how to join and how far it has come.
export function GroupInfo({ info, bare }: { info: Info; bare?: boolean }) {
  const { c, t } = useApp();
  const from = 500 * info.level * (info.level - 1), next = 500 * info.level * (info.level + 1);
  const rows = [
    [t('groupKind'), t(kindKey(info.type))],
    [t('whoJoins'), t(info.approval ? 'joinAsk' : 'joinOpen')],
    [t('membersTab'), `${info.members}/${memberLimit(info.level)}`],
    ...(info.district ? [[t('districtWord'), info.district]] : []),
  ];
  return (
    <View style={{ gap: 8 }}>
      {!bare && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <LevelBadge level={info.level} size={52} />
        <View style={{ flex: 1 }}>
          <T size={18} w="black">{info.name}</T>
          <T size={12} color={c.muted}>{t('levelWord')} {info.level}</T>
        </View>
      </View>}
      {!!info.description && <T style={{ lineHeight: 21 }}>{info.description}</T>}
      {rows.map(([k, v]) => (
        <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, borderBottomWidth: 1, borderColor: c.line, paddingBottom: 4 }}>
          <T size={12} color={c.muted}>{k}</T><T size={12} w="bold" style={{ flexShrink: 1, textAlign: 'right' }}>{v}</T>
        </View>
      ))}
      {info.level < 50 && info.points !== null && <>
        <Bar value={Number(info.points) - from} max={next - from} />
        <T size={11} color={c.muted}>{(next - Number(info.points)).toLocaleString('en-US')} {t('toNextLevel')}</T>
      </>}
      <T size={11} color={c.muted}>{t('levelHow')}</T>
      <T size={11} color={c.muted}>{t('limitHow')}</T>
    </View>
  );
}
