import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { HIFZ, QURAN, basmala } from '../quran/source';
import { T, Tap } from '../ui';

// The page each para opens on in the 15-line print.
export const PARA_PAGE = [1, 22, 42, 62, 82, 102, 122, 142, 162, 182, 202, 222, 242, 262, 282, 302, 322, 342, 362, 382, 402, 422, 442, 462, 482, 502, 522, 542, 562, 586];

export const surahPage = (n: number) => (HIFZ ? HIFZ.pages.findIndex(p => p.some(l => l[0] === 's' && l[2] === n)) + 1 : 0);

// One printed page: the same words on the same line as the book, set as large as the longest line allows.
export default function HifzPage({ n, ink, rule, big, surah, hidden, reveal }: { hidden?: boolean; reveal: string; n: number; ink: string; rule: string; big: boolean; surah: (n: number) => string }) {
  const [width, setWidth] = useState(0);
  // Lines the reader has uncovered while testing themselves; covering again starts afresh.
  const [shown, setShown] = useState<number[]>([]);
  useEffect(() => setShown([]), [n, hidden]);
  if (!HIFZ || !QURAN) return null;
  const size = width ? Math.min(30, Math.floor((width / HIFZ.wide[n - 1]) * 10) / 10) : 0;
  const scale = big ? 1.25 : 1;
  const font = { fontFamily: 'Quran', fontSize: size * scale, lineHeight: size * scale * 2.1, color: ink } as const;
  return (
    <View onLayout={e => setWidth(e.nativeEvent.layout.width)} style={{ overflow: 'hidden' }}>
      {!!size && HIFZ.pages[n - 1].map((line, i) => (
        <View key={i} style={{ minHeight: size * scale * 2.1, borderBottomWidth: 1, borderColor: rule, justifyContent: 'center' }}>
          {line[0] === 's' ? (
            <View style={{ borderWidth: 1, borderColor: '#B89B4F', borderRadius: 6, alignItems: 'center', marginVertical: 2 }}>
              <T w="black" color={ink}>{surah(line[2])}</T>
            </View>
          ) : line[0] === 'b' ? (
            <Text style={[font, { textAlign: 'center', writingDirection: 'rtl' }]}>{basmala(QURAN!, 2).line}</Text>
          ) : hidden && !shown.includes(i) ? (
            <Tap label={`${reveal} ${i + 1}`} onPress={() => setShown([...shown, i])} style={{ minHeight: size * scale * 2.1, justifyContent: 'center' }}>
              <View style={{ height: size * 0.9, borderRadius: 6, backgroundColor: rule }} />
            </Tap>
          ) : (
            // Larger type no longer fits the printed line, so it wraps.
            <View style={{ flexDirection: 'row-reverse', flexWrap: big ? 'wrap' : 'nowrap', justifyContent: line[1] || big ? 'center' : 'space-between', columnGap: size * 0.18 }}>
              {line[2].map((w, k) => <Text key={k} style={font}>{w}</Text>)}
            </View>
          )}
        </View>
      ))}
    </View>
  );
}
