import { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Polygon } from 'react-native-svg';
import { useApp } from '../store';
import { Icon, T, Tap } from '../ui';

export type Entry = { key: string; name: string; sub?: string; score: number | null; rank: number; me?: boolean; team?: boolean; action?: ReactNode };
const AVATAR = ['#1F7A5C', '#8A6D2F', '#2F6F8A', '#7A4B8A', '#8A4B4B'];
// 1,000,000 -> 1.0M, 857100 -> 857.1K. Always rounds down, so a score never looks higher than it is.
export const short = (n: number) => (n >= 1e6 ? `${(Math.floor(n / 1e5) / 10).toFixed(1)}M` : n >= 1e4 ? `${(Math.floor(n / 100) / 10).toFixed(1)}K` : Number(n).toLocaleString('en-US'));

// Metal for 1st, 2nd and 3rd: edge, face, then the card behind it (light and dark).
const METAL = [
  { edge: '#B7860B', face: '#F4C430', card: ['#FFF4CC', '#F5DC85'], dark: ['#4A3B0E', '#2E260F'] },
  { edge: '#7C8A96', face: '#B9C4CE', card: ['#F3F6F9', '#D5DEE7'], dark: ['#3A4752', '#232C33'] },
  { edge: '#96572A', face: '#D28A52', card: ['#FDEBDD', '#EFC3A0'], dark: ['#4E311C', '#2F2116'] },
] as const;
const metalOf = (e: Entry) => (e.rank <= 3 && e.score !== 0 ? METAL[e.rank - 1] : null);
const ORDINAL = { en: ['1st', '2nd', '3rd'], bn: ['১ম', '২য়', '৩য়'] };

// A hexagon medal showing the place.
function Badge({ rank, size }: { rank: number; size: number }) {
  const { data } = useApp();
  const m = METAL[rank - 1];
  return (
    <View style={{ width: size, height: size * 1.1, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size * 1.1} viewBox="0 0 40 44" style={{ position: 'absolute' }}>
        <Polygon points="20,1 38.5,11.5 38.5,32.5 20,43 1.5,32.5 1.5,11.5" fill={m.edge} stroke="#FFFFFF" strokeWidth={2} />
        <Polygon points="20,7 33,14.5 33,29.5 20,37 7,29.5 7,14.5" fill={m.face} />
      </Svg>
      <T size={size * 0.34} w="black" color="#2B2005">{ORDINAL[data.lang][rank - 1]}</T>
    </View>
  );
}

export function Avatar({ e, size }: { e: Entry; size: number }) {
  const { c } = useApp();
  const metal = metalOf(e);
  return (
    <View style={{ width: size + 14, alignItems: 'center', paddingTop: metal && e.rank === 1 ? size * 0.3 : 0 }}>
      {metal && e.rank === 1 && <View style={{ position: 'absolute', top: -size * 0.04 }}><Icon name="crown" size={size * 0.5} color="#E0A800" /></View>}
      <View style={{ width: size, height: size, borderRadius: size / 2, padding: metal ? 3 : 0, backgroundColor: metal?.edge ?? 'transparent' }}>
        <View style={{ flex: 1, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', borderWidth: metal ? 2 : 0, borderColor: '#FFFFFF', backgroundColor: AVATAR[(e.name.codePointAt(0) ?? 0) % AVATAR.length] }}>
          <T size={size * 0.36} w="black" color="#fff">{[...e.name.trim()].slice(0, 1).join('').toUpperCase()}</T>
        </View>
      </View>
      {metal ? (
        <View style={{ marginTop: -size * 0.24 }}><Badge rank={e.rank} size={Math.max(24, size * 0.52)} /></View>
      ) : (
        <View style={{ marginTop: -10, minWidth: 24, paddingHorizontal: 6, borderRadius: 10, alignItems: 'center', backgroundColor: c.soft, borderWidth: 1, borderColor: c.card }}>
          <T size={12} w="black" color={c.green}>{e.rank}</T>
        </View>
      )}
    </View>
  );
}

function Score({ n, size, color }: { n: number | null; size: number; color?: string }) {
  const { c, t } = useApp();
  return n === null ? <T size={13} w="bold" color={c.muted}>🔒 {t('hiddenWord')}</T> : <T size={size} w="black" color={color}>{short(n)}</T>;
}

function Name({ e, size }: { e: Entry; size: number }) {
  const { c, t } = useApp();
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <T size={size} w="black" numberOfLines={1}>{e.name}{e.me ? ` (${t(e.team ? 'yours' : 'you')})` : ''}</T>
      {!!e.sub && <T size={12} color={c.muted} numberOfLines={1}>{e.sub}</T>}
    </View>
  );
}

// The first three get large cards, everyone else a plain row.
export function Ranks({ entries }: { entries: Entry[] }) {
  const { c } = useApp();
  const top = entries.slice(0, 3), rest = entries.slice(3);
  return (
    <View style={{ gap: 10 }}>
      {top.map(e => {
        const metal = metalOf(e), first = e.rank === 1;
        return (
          <LinearGradient key={e.key} colors={metal ? (c.dark ? metal.dark : metal.card) : [c.card, c.card]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: first && metal ? 16 : 10, borderRadius: 24, borderWidth: e.me ? 3 : 1.5, borderColor: e.me ? c.green : metal?.face ?? c.line }}>
            <Avatar e={e} size={first ? 66 : 54} />
            <Name e={e} size={first ? 18 : 16} />
            <View style={{ minWidth: 64, alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: c.card, borderWidth: 1.5, borderColor: metal?.face ?? c.line }}>
              <Score n={e.score} size={first ? 20 : 17} />
            </View>
            {e.action}
          </LinearGradient>
        );
      })}
      {rest.length > 0 && (
        <View style={{ borderRadius: 22, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, paddingHorizontal: 12 }}>
          {rest.map((e, i) => (
            <View key={e.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
              <Avatar e={e} size={38} />
              <Name e={e} size={14} />
              <Score n={e.score} size={16} color={c.green} />
              {e.action}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

// A scrolling page with your own place pinned at the bottom.
export function Pane({ children, pinned, onCount }: { children: ReactNode; pinned?: Entry; onCount?: () => void }) {
  const { c, t } = useApp();
  return (
    <View style={{ flex: 1 }}>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ width: '100%', maxWidth: 600, alignSelf: 'center', padding: 16, gap: 14 }}>
        {children}
      </ScrollView>
      {pinned && (
        <View style={{ backgroundColor: c.soft, borderTopWidth: 2, borderColor: c.green }}>
          <View style={{ width: '100%', maxWidth: 600, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8 }}>
            <Avatar e={pinned} size={38} />
            <Name e={{ ...pinned, me: false }} size={14} />
            <Score n={pinned.score} size={17} color={c.green} />
            {onCount && (
              <Tap label={t('countNow')} onPress={onCount} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.green, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" color={c.onGreen} /></Tap>
            )}
          </View>
        </View>
      )}
    </View>
  );
}
