import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useApp } from './store';
import { Chip, T } from './ui';

// Recitation is streamed one ayah per file; the addresses come from the QUL recitation lists.
export const RECITERS = [
  { id: 'afasy', en: 'Alafasy', bn: 'আফাসি', base: 'https://audio-cdn.tarteel.ai/quran/alafasy/' },
  { id: 'sudais', en: 'Sudais', bn: 'সুদাইস', base: 'https://audio.qurancdn.com/Sudais/mp3/' },
];
export type Ayah = [number, number]; // surah, ayah
const TIMES = [1, 3, 5, 10];

// Plays a list of ayahs: each one `each` times, then the whole list `loop` times.
export function useRecitation() {
  const { data, update, t } = useApp();
  const mushaf = data.mushaf ?? { version: 'hifz' as const, marks: [] as string[] };
  const reciter = RECITERS.find(r => r.id === mushaf.reciter) ?? RECITERS[0];
  const each = mushaf.each ?? 3, loop = mushaf.loop ?? 1;
  const set = (x: { reciter?: string; each?: number; loop?: number }) => update(d => ({ ...d, mushaf: { ...mushaf, ...d.mushaf, ...x } }));

  const [now, setNow] = useState<{ ayah: Ayah; time: number; round: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const player = useRef<AudioPlayer | null>(null);
  const job = useRef<{ list: Ayah[]; i: number; time: number; round: number } | null>(null);
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The latest choices, for the listener that outlives a render.
  const opts = useRef({ each, loop, base: reciter.base });
  opts.current = { each, loop, base: reciter.base };

  const stop = () => { job.current = null; clearTimeout(wait.current); player.current?.pause(); setNow(null); };
  const start = () => {
    const j = job.current!, [s, a] = j.list[j.i];
    const url = `${opts.current.base}${String(s).padStart(3, '0')}${String(a).padStart(3, '0')}.mp3`;
    player.current!.replace({ uri: url });
    player.current!.play();
    setNow({ ayah: [s, a], time: j.time, round: j.round });
    // Nothing starts without a connection: say so instead of waiting for ever.
    clearTimeout(wait.current);
    wait.current = setTimeout(() => { if (job.current && !player.current?.isLoaded) { stop(); setFailed(true); } }, 15000);
  };
  const next = () => {
    const j = job.current;
    if (!j) return;
    if (j.time < opts.current.each) { j.time++; player.current!.seekTo(0).then(() => job.current === j && player.current!.play()); setNow({ ayah: j.list[j.i], time: j.time, round: j.round }); return; }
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
  // Reciter and repeat choices, and what is playing now.
  const bar = (pages: boolean) => (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
        <Chip label={`${bn ? reciter.bn : reciter.en} ▾`} onPress={() => { stop(); set({ reciter: RECITERS[(RECITERS.indexOf(reciter) + 1) % RECITERS.length].id }); }} />
        <Chip label={`${t('perAyah')} ×${num(each)}`} onPress={() => set({ each: step(each) })} />
        {pages && <Chip label={`${t('wholePage')} ×${num(loop)}`} onPress={() => set({ loop: step(loop) })} />}
      </View>
      {!!now && <T size={12} w="bold" style={{ textAlign: 'center' }}>{num(now.ayah[0])}:{num(now.ayah[1])} · {num(now.time)}/{num(each)}{pages && loop > 1 ? ` · ${t('wholePage')} ${num(now.round)}/${num(loop)}` : ''}</T>}
      {failed && <T size={12} style={{ textAlign: 'center' }}>{t('audioNet')}</T>}
    </View>
  );
  return { play, stop, now, bar };
}
