import { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { AYAHS, SURAHS } from '../data';
import { useApp } from '../store';
import { Bar, Card, Chip, Icon, T, Tap } from '../ui';
import { useField } from './Worship';

// 1 = learning, 2 = memorised. Chapters and juz are marked separately.
export default function Hifz() {
  const { c, t, data, update } = useApp();
  const field = useField();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'surah' | 'juz'>('surah');
  const [find, setFind] = useState('');
  const marks = data.hifz[mode];
  const done = (m: Record<string, number>) => Object.keys(m).filter(k => m[k] === 2);
  const surahs = done(data.hifz.surah), juz = done(data.hifz.juz).length;
  const ayahs = surahs.reduce((a, k) => a + AYAHS[Number(k) - 1], 0);
  const cycle = (n: number) => update(d => ({ ...d, hifz: { ...d.hifz, [mode]: { ...d.hifz[mode], [n]: ((d.hifz[mode][n] ?? 0) + 1) % 3 } } }));
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
  const items = mode === 'surah'
    ? SURAHS.map((name, i) => ({ n: i + 1, name, sub: `${AYAHS[i]} ${t('ayah')}` })).filter(x => norm(`${x.n}${x.name}`).includes(norm(find) || find.trim()))
    : Array.from({ length: 30 }, (_, i) => ({ n: i + 1, name: `${t('juz')} ${i + 1}`, sub: '' }));
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Icon name="head-heart-outline" size={28} color={c.gold} /><T size={17} w="black">{t('hifz')}</T></View>
      <T color={c.muted}>{t('chapters')}: {surahs.length}/114 · {t('juz')}: {juz}/30 · {t('ayah')}: {ayahs}/6236</T>
      <Bar value={ayahs} max={6236} />
      <Chip label={t(open ? 'close' : 'openHifz')} on={open} onPress={() => setOpen(!open)} />
      {open && (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>{(['surah', 'juz'] as const).map(m => <View key={m} style={{ flex: 1 }}><Chip grow label={t(m === 'surah' ? 'byChapter' : 'byJuz')} on={m === mode} onPress={() => setMode(m)} /></View>)}</View>
          <T size={12} color={c.muted}>{t('hifzHow')}</T>
          {mode === 'surah' && <TextInput {...field} value={find} onChangeText={setFind} placeholder={t('search')} />}
          <ScrollView nestedScrollEnabled style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
            {items.map(x => {
              const v = marks[x.n] ?? 0;
              return (
                <Tap key={x.n} label={`${x.name}: ${t(v === 2 ? 'memorised' : v === 1 ? 'hifzLearning' : 'notStarted')}`} onPress={() => cycle(x.n)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderColor: c.line }}>
                  <Icon name={v === 2 ? 'check-circle' : v === 1 ? 'progress-clock' : 'circle-outline'} color={v === 2 ? c.green : v === 1 ? c.gold : c.muted} />
                  <View style={{ flex: 1 }}><T w="bold">{mode === 'surah' ? `${x.n}. ${x.name}` : x.name}</T>{!!x.sub && <T size={11} color={c.muted}>{x.sub}</T>}</View>
                  {v > 0 && <T size={11} w="bold" color={v === 2 ? c.green : c.goldText}>{t(v === 2 ? 'memorised' : 'hifzLearning')}</T>}
                </Tap>
              );
            })}
          </ScrollView>
        </View>
      )}
    </Card>
  );
}
