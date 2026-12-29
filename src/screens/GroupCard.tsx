import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { memberLimit, rpc } from '../api';
import { useApp } from '../store';
import { Bar, T, Tap } from '../ui';
import { BADGE_COLORS, BADGE_ICONS, LevelBadge, Tip, useMeaning, useTip } from '../badges';

export type Info = { id: string; name: string; type: string; description: string; level: number; points: number | null; members: number; approval: boolean; district: string | null; icon?: string | null; color?: number | null };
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
    const ids = key.split(',');
    // The badge is asked for separately: an older database has the card but no badges.
    Promise.all([
      rpc<Info[]>('group_cards', { p_ids: ids }),
      rpc<{ id: string; icon: string; color: number }[]>('group_badges', { p_ids: ids }).catch(() => []),
    ]).then(([list, badges]) => {
      if (!live || !list) return;
      setCards(Object.fromEntries(list.map(x => { const b = (badges ?? []).find(y => y.id === x.id); return [x.id, { ...x, icon: b?.icon, color: b?.color }]; })));
    }, () => {});
    return () => { live = false; };
  }, [key, again]);
  return cards;
}

// Everything about one group: who it is for, how to join and how far it has come.
export function GroupInfo({ info, bare }: { info: Info; bare?: boolean }) {
  const [tip, setTip] = useTip();
  const meaning = useMeaning();
  const chosen = BADGE_ICONS.find(x => x.id === info.icon);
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
      {!bare && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, zIndex: 10 }}>
        <Tap label={t('badgeWord')} onPress={() => setTip(tip ? null : {
          id: 'card', text: [chosen ? meaning(chosen) : t('noIcon'), info.color != null && BADGE_COLORS[info.color] && meaning(BADGE_COLORS[info.color])].filter(Boolean).join('\n'),
        })}><LevelBadge level={info.level} size={72} icon={info.icon} color={info.color} /></Tap>
        <View style={{ flex: 1 }}>
          <T size={18} w="black">{info.name}</T>
          <T size={12} color={c.muted}>{t('levelWord')} {info.level}</T>
        </View>
        {!!tip && <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 76, width: 230, zIndex: 30, elevation: 30 }}><Tip text={tip.text} arrow={36} up /></View>}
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
