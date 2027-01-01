import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useApp } from './store';
import { Chip, Icon, IconName, T, Tap } from './ui';

// Recitation is streamed one ayah per file; the addresses come from the QUL recitation lists.
export const RECITERS = [
  { id: 'afasy', en: 'Alafasy', bn: 'আফাসি', base: 'https://audio-cdn.tarteel.ai/quran/alafasy/' },
  { id: 'sudais', en: 'Sudais', bn: 'সুদাইস', base: 'https://audio.qurancdn.com/Sudais/mp3/' },
];
export type Ayah = [number, number]; // surah, ayah
const TIMES = [1, 3, 5, 10];

// Plays a list of ayahs: each one `each` times, then the whole list `loop` times.
export function useRecitation() {
  const { c, data, update, t } = useApp();
  const mushaf = data.mushaf ?? { version: 'hifz' as const, marks: [] as string[] };
  const reciter = RECITERS.find(r => r.id === mushaf.reciter) ?? RECITERS[0];
  const each = mushaf.each ?? 1, loop = mushaf.loop ?? 1;
  const set = (x: { reciter?: string; each?: number; loop?: number }) => update(d => ({ ...d, mushaf: { ...mushaf, ...d.mushaf, ...x } }));

  const [now, setNow] = useState<{ ayah: Ayah; time: number; round: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const player = useRef<AudioPlayer | null>(null);
  const job = useRef<{ list: Ayah[]; i: number; time: number; round: number } | null>(null);
  const began = useRef(0);
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The latest choices, for the listener that outlives a render.
  const opts = useRef({ each, loop, base: reciter.base });
  opts.current = { each, loop, base: reciter.base };

  const stop = () => { job.current = null; clearTimeout(wait.current); player.current?.pause(); setNow(null); };
  const start = () => {
    const j = job.current!, [s, a] = j.list[j.i];
    const url = `${opts.current.base}${String(s).padStart(3, '0')}${String(a).padStart(3, '0')}.mp3`;
    began.current = Date.now();
    player.current!.replace({ uri: url });
    player.current!.play();
    setNow({ ayah: [s, a], time: j.time, round: j.round });
    // Nothing starts without a connection: say so instead of waiting for ever.
    clearTimeout(wait.current);
    wait.current = setTimeout(() => { if (job.current && !player.current?.isLoaded) { stop(); setFailed(true); } }, 15000);
  };
  const next = () => {
    const j = job.current;
    // Android can report one ending twice: a second one straight after a start is not real.
    if (!j || Date.now() - began.current < 250) return;
    if (j.time < opts.current.each) { j.time++; began.current = Date.now(); player.current!.seekTo(0).then(() => job.current === j && player.current!.play()); setNow({ ayah: j.list[j.i], time: j.time, round: j.round }); return; }
    j.time = 1;
    if (++j.i >= j.list.length) {
      j.i = 0;
      if (++j.round > opts.current.loop) return stop();
    }
    start();
  };
  const play = (list: Ayah[]) => {
    if (!list.length) return;
    if (!player.current) {
      player.current = createAudioPlayer(null);
      player.current.addListener('playbackStatusUpdate', s => { if (s.didJustFinish) after.current(); });
    }
    setFailed(false);
    job.current = { list, i: 0, time: 1, round: 1 };
    start();
  };
  const after = useRef(next);
  after.current = next;
  // Leaving the screen ends the recitation.
  useEffect(() => () => { job.current = null; clearTimeout(wait.current); player.current?.remove(); player.current = null; }, []);

  const bn = data.lang === 'bn';
  const num = (n: number) => (bn ? n.toLocaleString('bn-BD', { useGrouping: false }) : String(n));
  const step = (x: number) => TIMES[(TIMES.indexOf(x) + 1) % TIMES.length];
  // A loop button: the icon with its count on the corner; each tap goes 1, 3, 5, 10.
  const Loop = ({ icon, label, value, onPress }: { icon: IconName; label: string; value: number; onPress: () => void }) => (
    <Tap label={`${label} ×${value}`} onPress={onPress} style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center' }}>
      <View>
        <Icon name={icon} size={26} color={value > 1 ? c.green : c.muted} />
        <View style={{ position: 'absolute', top: -7, right: -13, minWidth: 18, height: 16, paddingHorizontal: 3, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: value > 1 ? c.gold : c.line }}>
          <T size={10} w="black" color={value > 1 ? '#FFFFFF' : c.muted}>{num(value)}</T>
        </View>
      </View>
    </Tap>
  );
  const loopAyah = <Loop icon="repeat" label={t('perAyah')} value={each} onPress={() => set({ each: step(each) })} />;
  const loopPage = <Loop icon="book-sync-outline" label={t('wholePage')} value={loop} onPress={() => set({ loop: step(loop) })} />;
  // Reciter and repeat choices, and what is playing now.
  const bar = (pages: boolean) => (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', alignItems: 'center' }}>
        <Chip label={`${bn ? reciter.bn : reciter.en} ▾`} onPress={() => { stop(); set({ reciter: RECITERS[(RECITERS.indexOf(reciter) + 1) % RECITERS.length].id }); }} />
        {!pages && <View style={{ width: 64 }}>{loopAyah}</View>}
      </View>
      {!!now && <T size={12} w="bold" style={{ textAlign: 'center' }}>{num(now.ayah[0])}:{num(now.ayah[1])} · {num(now.time)}/{num(each)}{pages && loop > 1 ? ` · ${t('wholePage')} ${num(now.round)}/${num(loop)}` : ''}</T>}
      {failed && <T size={12} style={{ textAlign: 'center' }}>{t('audioNet')}</T>}
    </View>
  );
  return { play, stop, now, bar, loopAyah, loopPage };
}
