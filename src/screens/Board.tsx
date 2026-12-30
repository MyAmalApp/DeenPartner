import { ReactNode } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { HOLE, RANK_FRAMES } from '../rankArt';
import { useApp } from '../store';
import { Icon, T, Tap } from '../ui';

export type Entry = { key: string; name: string; sub?: string; score: number | null; rank: number; me?: boolean; team?: boolean; action?: ReactNode; photo?: string };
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

const initial = (name: string) => [...name.trim()].slice(0, 1).join('').toUpperCase();
const tint = (name: string) => AVATAR[(name.codePointAt(0) ?? 0) % AVATAR.length];

// 1st, 2nd and 3rd stand inside their own frame.
function Framed({ e, width }: { e: Entry; width: number }) {
  const { data } = useApp();
  const hole = HOLE.size * width;
  return (
    <View accessible accessibilityLabel={ORDINAL[data.lang][e.rank - 1]} style={{ width, height: width }}>
      <View style={{ position: 'absolute', left: HOLE.left * width - 1, top: HOLE.top * width - 1, width: hole + 2, height: hole + 2, borderRadius: hole, alignItems: 'center', justifyContent: 'center', paddingBottom: e.photo ? 0 : hole * 0.14, backgroundColor: tint(e.name) }}>
        {e.photo ? <Image source={{ uri: e.photo }} style={{ width: hole + 2, height: hole + 2, borderRadius: hole }} /> : <T size={hole * 0.44} w="black" color="#fff">{initial(e.name)}</T>}
      </View>
      <Image source={{ uri: RANK_FRAMES[e.rank - 1] }} style={{ width, height: width }} />
    </View>
  );
}

export function Avatar({ e, size }: { e: Entry; size: number }) {
  const { c } = useApp();
  if (metalOf(e)) return <Framed e={e} width={Math.round(size * 1.4)} />;
  return (
    <View style={{ width: size + 14, alignItems: 'center' }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: tint(e.name) }}>
        {e.photo ? <Image source={{ uri: e.photo }} style={{ width: size, height: size, borderRadius: size / 2 }} /> : <T size={size * 0.36} w="black" color="#fff">{initial(e.name)}</T>}
      </View>
      <View style={{ marginTop: -10, minWidth: 24, paddingHorizontal: 6, borderRadius: 10, alignItems: 'center', backgroundColor: c.soft, borderWidth: 1, borderColor: c.card }}>
        <T size={12} w="black" color={c.green}>{e.rank}</T>
      </View>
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

function Who({ e, size }: { e: Entry; size: number }) {
  const { c, t } = useApp();
  return (
    <>
      <T size={size} w="black" numberOfLines={1} style={{ textAlign: 'center' }}>{e.name}</T>
      {e.me && <T size={10} w="black" color={c.green}>{t(e.team ? 'yours' : 'you')}</T>}
      {!!e.sub && <T size={10} color={c.muted} numberOfLines={2} style={{ textAlign: 'center' }}>{e.sub}</T>}
    </>
  );
}

// The first three stand on a podium, 1st in the middle; everyone else gets a plain row.
export function Ranks({ entries }: { entries: Entry[] }) {
  const { c } = useApp();
  const top = entries.slice(0, 3).filter(e => metalOf(e)), rest = entries.filter(e => !top.includes(e));
  return (
    <View style={{ gap: 10 }}>
      {top.length > 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 6 }}>
          {[top[1], top[0], top[2]].map((e, i) => {
            if (!e) return <View key={i} style={{ flex: 1 }} />;
            const metal = metalOf(e)!;
            return (
              <LinearGradient key={e.key} colors={c.dark ? metal.dark : metal.card} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
                style={{ flex: 1, minWidth: 0, marginTop: i === 1 ? 0 : 24, marginBottom: i === 1 ? 24 : 0, alignItems: 'center', gap: 3, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 18, borderWidth: e.me ? 3 : 1.5, borderColor: e.me ? c.green : metal.face }}>
                <Framed e={e} width={96} />
                <View style={{ alignSelf: 'stretch', alignItems: 'center' }}>
                  <Who e={e} size={14} />
                </View>
                {/* score and buttons line up along the bottom of all three */}
                <View style={{ flexGrow: 1, justifyContent: 'flex-end', alignItems: 'center', gap: 3 }}>
                  <Score n={e.score} size={18} />
                  {e.action}
                </View>
              </LinearGradient>
            );
          })}
        </View>
      )}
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
