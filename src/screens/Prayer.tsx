import * as Location from 'expo-location';
import { ReactNode, useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path } from 'react-native-svg';
import { PRAYERS } from '../data';
import { bangla, clock, digits, Five, hanafiFor, hijri, hijriShift, Loc, METHOD_NAMES, METHODS, methodFor, moment, nearest, Period, placeFor, PrayerPrefs, searchPlaces } from '../prayer';
import { toggle, useApp } from '../store';
import { Card, Chip, Icon, IconName, Segments, Select, T, Tap } from '../ui';
import { useField } from './Worship';

const SKY: Record<Period, readonly [string, string, string]> = {
  fajr: ['#141E3C', '#353A6E', '#7E5470'], sunrise: ['#3B2B55', '#8A4A5C', '#B4703C'], morning: ['#0E4566', '#17678A', '#1F7F78'],
  noon: ['#0B5468', '#11737A', '#1B8064'], dhuhr: ['#0B5468', '#11737A', '#1B8064'], asr: ['#3F3A1E', '#6F5A22', '#97702A'],
  sunset: ['#4A2338', '#86364A', '#A9572F'], maghrib: ['#231743', '#52275A', '#8C3F50'], isha: ['#07121F', '#0E2238', '#15344A'],
};
const ICONS: IconName[] = ['weather-sunset-up', 'white-balance-sunny', 'weather-partly-cloudy', 'weather-sunset-down', 'weather-night'];
const BAD: Period[] = ['sunrise', 'noon', 'sunset'];

export default function Prayer({ header, top, children }: { header: ReactNode; top: number; children?: ReactNode }) {
  const { c, t, data, day, update, updateDay } = useApp();
  const field = useField();
  const [now, setNow] = useState(() => new Date());
  const [panel, setPanel] = useState(false);
  const [find, setFind] = useState('');
  const [note, setNote] = useState('');
  const [width, setWidth] = useState(340);
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id); }, []);

  const prefs: PrayerPrefs = data.prayer ?? {};
  const set = (x: Partial<PrayerPrefs>) => update(d => ({ ...d, prayer: { ...d.prayer, ...x } }));
  const loc = placeFor(prefs, data.place);
  const bn = data.lang === 'bn';
  const m = moment(loc, prefs, now);
  const at = (x: Date) => clock(x, loc.tz, bn);
  const range = (a: Date, b: Date) => `${at(a)} – ${at(new Date(b.getTime() - 60000))}`;

  const secs = Math.max(0, Math.floor((m.ends.getTime() - now.getTime()) / 1000));
  const left = digits([secs / 3600, (secs / 60) % 60, secs % 60].map(x => String(Math.floor(x)).padStart(2, '0')).join(':'), bn);

  // The sky's arc: the sun by day and the moon by night sit where they are on their way across.
  const w = Math.min(width, 360), r = w / 2 - 16, cx = w / 2, cy = r + 16;
  const on = (f: number) => ({ x: cx - r * Math.cos(Math.PI * f), y: cy - r * Math.sin(Math.PI * f) });
  const sun = on(m.at);

  const rows: [Five, Date, Date][] = [['fajr', m.t.fajr, m.t.sunrise], ['dhuhr', m.t.dhuhr, m.t.asr], ['asr', m.t.asr, m.t.maghrib], ['maghrib', m.t.maghrib, m.t.isha], ['isha', m.t.isha, m.next.fajr]];
  const current = m.period === 'sunset' ? 'asr' : m.period;

  const locate = async () => {
    setNote(t('locating'));
    try {
      const ok = await Location.requestForegroundPermissionsAsync();
      if (!ok.granted) return setNote(t('locationOff'));
      const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
      set({ loc: nearest(p.coords.latitude, p.coords.longitude) }); setNote(''); setPanel(false);
    } catch { setNote(t('locationOff')); }
  };
  const choose = (x: Loc) => { set({ loc: { name: x.name, lat: x.lat, lon: x.lon, cc: x.cc, tz: x.tz }, method: undefined, hanafi: undefined }); setFind(''); setPanel(false); };
  const pill = { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 34, borderRadius: 17, backgroundColor: '#ffffff22' } as const;
  const white = '#FFFFFF', faint = '#ffffffb8';

  return (
    <View>
      <LinearGradient colors={SKY[m.period]} start={{ x: 0, y: 0 }} end={{ x: 0.4, y: 1 }} style={{ paddingTop: top + 14, paddingHorizontal: 16, paddingBottom: 44 }}>
        {header}
        <View style={{ alignItems: 'center', marginTop: 12 }}>
          <T size={13} w="black" color={white}>{hijri(loc, prefs, now, bn)}</T>
          <T size={11} color={faint}>{now.toLocaleDateString(bn ? 'bn-BD' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: loc.tz })}{bn && loc.cc === 'BD' ? ` · ${bangla(loc, now)}` : ''}</T>
        </View>
        <View onLayout={e => setWidth(e.nativeEvent.layout.width)} style={{ alignItems: 'center', marginTop: 8 }}>
          <View style={{ width: w, height: cy + 14 }}>
            <Svg width={w} height={cy + 14}>
              <Path d={`M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy}`} stroke="#ffffff38" strokeWidth={3} strokeDasharray="2 7" strokeLinecap="round" fill="none" />
              <Path d={`M${cx - r} ${cy} A${r} ${r} 0 0 1 ${sun.x} ${sun.y}`} stroke="#F3D27A" strokeWidth={4} strokeLinecap="round" fill="none" />
              {m.dots.map((f, i) => <Circle key={i} cx={on(f).x} cy={on(f).y} r={4} fill="#FFFFFF" />)}
              <Circle cx={sun.x} cy={sun.y} r={13} fill={m.day ? '#FFD66B' : '#E7ECF5'} fillOpacity={0.3} />
              <Circle cx={sun.x} cy={sun.y} r={8} fill={m.day ? '#FFD66B' : '#E7ECF5'} />
            </Svg>
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 4, alignItems: 'center' }}>
              <T size={24} w="black" color={white}>{t(`time_${m.period}` as 'time_fajr')}</T>
              <T size={12} color={faint}>{t(BAD.includes(m.period) ? 'noPrayerNow' : 'endsIn')}</T>
              <T size={34} w="black" color={white} style={{ fontVariant: ['tabular-nums'], lineHeight: 46 }}>{left}</T>
            </View>
          </View>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
          <Tap label={t('prayerSettings')} accessibilityState={{ expanded: panel }} onPress={() => setPanel(!panel)} style={pill}>
            <Icon name="map-marker" size={16} color="#fff" /><T size={12} w="black" color={white}>{loc.name}</T><Icon name={panel ? 'chevron-up' : 'chevron-down'} size={16} color="#fff" />
          </Tap>
          <View style={pill}><Icon name="weather-sunset-up" size={16} color="#fff" /><T size={12} w="bold" color={white}>{at(m.t.sunrise)}</T><Icon name="weather-sunset-down" size={16} color="#fff" /><T size={12} w="bold" color={white}>{at(m.t.maghrib)}</T></View>
        </View>
      </LinearGradient>

      <View style={{ paddingHorizontal: 16, marginTop: -28, gap: 12 }}>
        {children}
        {panel && (
          <Card style={{ gap: 10 }}>
            <Chip label={`◎ ${t('useLocation')}`} on onPress={locate} />
            {!!note && <T size={12} color={c.goldText}>{note}</T>}
            <TextInput {...field} accessibilityLabel={t('findCity')} value={find} onChangeText={setFind} placeholder={t('findCity')} autoCorrect={false} />
            {searchPlaces(find).map(x => (
              <Tap key={`${x.name}${x.lat}`} label={`${x.name}, ${x.country}`} onPress={() => choose(x)} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, minHeight: 40, alignItems: 'center', borderBottomWidth: 1, borderColor: c.line }}>
                <T w="bold">{x.name}</T><T size={12} color={c.muted} numberOfLines={1}>{x.country}</T>
              </Tap>
            ))}
            <Select label={t('calcMethod')} value={methodFor(prefs, loc.cc)} options={METHODS.map(id => ({ id, name: METHOD_NAMES[id] }))} onChange={method => set({ method })} />
            <T size={11} w="bold" color={c.muted}>{t('asrRule')}</T>
            <Segments value={hanafiFor(prefs, loc.cc) ? 'h' : 's'} options={[{ id: 'h', name: t('hanafi') }, { id: 's', name: t('shafi') }]} onChange={x => set({ hanafi: x === 'h' })} />
            <T size={11} w="bold" color={c.muted}>{t('matchMosque')}</T>
            {[...PRAYERS, 'hijri' as const].map(p => {
              const value = p === 'hijri' ? hijriShift(prefs, loc.cc) : prefs.adj?.[p as Five] ?? 0;
              const move = (by: number) => set(p === 'hijri' ? { hijri: Math.max(-2, Math.min(2, value + by)) } : { adj: { ...prefs.adj, [p]: Math.max(-30, Math.min(30, value + by)) } });
              const name = p === 'hijri' ? t('hijriDate') : t(p);
              return (
                <View key={p} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T w="bold" style={{ flex: 1 }}>{name}</T>
                  <Tap label={`${name} −`} onPress={() => move(-1)} style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="minus" size={18} /></Tap>
                  <T w="black" style={{ width: 34, textAlign: 'center' }}>{value > 0 ? '+' : value < 0 ? '−' : ''}{digits(Math.abs(value), bn)}</T>
                  <Tap label={`${name} +`} onPress={() => move(1)} style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" size={18} /></Tap>
                </View>
              );
            })}
          </Card>
        )}

        <Card style={{ gap: 0, paddingVertical: 8, paddingHorizontal: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6, paddingVertical: 6 }}>
            <T w="black" size={15}>{t('prayers')}</T><T w="black" color={c.gold}>{digits(day.prayers.length, bn)}/{digits(5, bn)}</T>
          </View>
          {rows.map(([p, from, to], i) => {
            const done = day.prayers.includes(p), live = current === p;
            return (
              <Tap key={p} label={t(p)} accessibilityState={{ selected: done }} onPress={() => updateDay(d => ({ ...d, prayers: toggle(d.prayers, p) }))} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingHorizontal: 8, borderRadius: 14, backgroundColor: live ? c.soft : 'transparent' }}>
                <Icon name={ICONS[i]} size={22} color={live ? c.green : c.muted} />
                <T w={live ? 'black' : 'bold'} color={live ? c.green : c.text} style={{ flex: 1 }}>{t(p)}</T>
                <T size={13} w={live ? 'black' : 'med'} color={live ? c.green : c.muted} style={{ fontVariant: ['tabular-nums'] }}>{range(from, to)}</T>
                <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: done ? 0 : 2, borderColor: c.line, backgroundColor: done ? c.green : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{done && <Icon name="check" size={16} color={c.onGreen} />}</View>
              </Tap>
            );
          })}
        </Card>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          {([['food-apple-outline', t('sehriEnds'), at(new Date((m.day || now >= m.t.maghrib ? m.next.fajr : m.t.fajr).getTime() - 60000))], ['silverware-fork-knife', t('iftar'), at(m.t.maghrib)], ['moon-waning-crescent', t('tahajjud'), at(m.lastThird)]] as [IconName, string, string][]).map(([icon, label, value]) => (
            <Card key={label} style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 10, paddingHorizontal: 4 }}>
              <Icon name={icon} size={20} color={c.gold} />
              <T size={16} w="black">{value}</T>
              <T size={10} w="bold" color={c.muted} numberOfLines={1}>{label}</T>
            </Card>
          ))}
        </View>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 }}>
          <Icon name="hand-back-left-off-outline" size={22} color={c.gold} />
          <View style={{ flex: 1 }}>
            <T size={12} w="black">{t('forbiddenTimes')}</T>
            <T size={11} color={c.muted}>{[[m.t.sunrise, new Date(m.t.sunrise.getTime() + 15 * 60000)], [new Date(m.t.dhuhr.getTime() - 7 * 60000), m.t.dhuhr], [new Date(m.t.maghrib.getTime() - 15 * 60000), m.t.maghrib]].map(([a, b]) => `${at(a)}–${at(b)}`).join('  ·  ')}</T>
          </View>
        </Card>
      </View>
    </View>
  );
}
