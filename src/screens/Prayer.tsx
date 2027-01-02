import * as Location from 'expo-location';
import { ReactNode, useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { PRAYERS } from '../data';
import { bangla, clock, digits, Five, hanafiFor, hijri, hijriShift, Loc, METHOD_NAMES, METHODS, methodFor, moment, nearest, Period, placeFor, PrayerPrefs, searchPlaces } from '../prayer';
import { toggle, useApp } from '../store';
import { Card, Chip, Icon, IconName, Segments, Select, T, Tap } from '../ui';
import { useField } from './Worship';
import PrayerMonth from './PrayerMonth';
import { Alert, askAlerts, canAlert, scheduleAlerts } from '../prayer/alerts';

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
  const [month, setMonth] = useState(false);
  const [bell, setBell] = useState('');
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id); }, []);

  const prefs: PrayerPrefs = data.prayer ?? {};
  const set = (x: Partial<PrayerPrefs>) => update(d => ({ ...d, prayer: { ...d.prayer, ...x } }));
  const loc = placeFor(prefs, data.place);
  const bn = data.lang === 'bn';
  const m = moment(loc, prefs, now);
  const at = (x: Date) => clock(x, loc.tz, bn);

  const secs = Math.max(0, Math.floor((m.ends.getTime() - now.getTime()) / 1000));
  const left = digits([secs / 3600, (secs / 60) % 60, secs % 60].map(x => String(Math.floor(x)).padStart(2, '0')).join(':'), bn);

  // The day as one line from dawn to the last of the night; each stop sits in its place on it.
  const after = (d: Date, min: number) => new Date(d.getTime() + min * 60000);
  const span = (a: Date, b: Date) => `${at(a)}–${at(b)}`;
  const stops: { id: string; name: string; time: Date; note: string; prayer?: Five; icon: IconName }[] = [
    { id: 'fajr', name: t('fajr'), time: m.t.fajr, prayer: 'fajr', icon: ICONS[0], note: `${t('sehriEnds')} ${at(after(m.t.fajr, -1))}` },
    { id: 'morning', name: t('time_morning'), time: after(m.t.sunrise, 15), icon: 'white-balance-sunny', note: `${t('time_sunrise')} ${at(m.t.sunrise)} · ${t('avoidWord')} ${span(m.t.sunrise, after(m.t.sunrise, 15))}` },
    { id: 'dhuhr', name: t('dhuhr'), time: m.t.dhuhr, prayer: 'dhuhr', icon: ICONS[1], note: `${t('avoidWord')} ${span(after(m.t.dhuhr, -7), m.t.dhuhr)}` },
    { id: 'asr', name: t('asr'), time: m.t.asr, prayer: 'asr', icon: ICONS[2], note: `${t('makruhWord')} ${span(after(m.t.maghrib, -15), m.t.maghrib)}` },
    { id: 'maghrib', name: t('maghrib'), time: m.t.maghrib, prayer: 'maghrib', icon: ICONS[3], note: t('iftar') },
    { id: 'isha', name: t('isha'), time: m.t.isha, prayer: 'isha', icon: ICONS[4], note: '' },
    { id: 'tahajjud', name: t('tahajjud'), time: m.lastThird, icon: 'star-four-points-outline', note: t('lastThird') },
  ];
  const current = m.period === 'sunrise' ? 'fajr' : m.period === 'noon' ? 'morning' : m.period === 'sunset' ? 'asr' : m.period === 'isha' && now >= m.lastThird ? 'tahajjud' : m.period;
  // Sunrise closes the time for fajr, so nothing is running on the line until ishraq.
  const live = m.period === 'sunrise' ? '' : current;
  const here = stops.findIndex(x => x.id === current);
  const gone = Math.min(1, Math.max(0, (now.getTime() - m.starts.getTime()) / (m.ends.getTime() - m.starts.getTime())));

  // Alerts are set again whenever the day, the place or a choice changes.
  const key = JSON.stringify([prefs, loc, data.lang, now.toDateString()]);
  useEffect(() => {
    const label = (a: Alert) => (a === 'tahajjud' ? t('tahajjud') : t(a));
    scheduleAlerts(loc, prefs, a => `${label(a)} · ${t('timeStarted')}`, (a, min) => `${label(a)} · ${digits(min, bn)} ${t('minLeft')}`).catch(() => {});
  }, [key]);
  const ring = async (a: Alert) => {
    const on = !prefs.alert?.[a];
    if (on && !(await askAlerts().catch(() => false))) return setBell(t('alertsOff'));
    setBell(on && !canAlert ? t('alertsPhone') : '');
    set({ alert: { ...prefs.alert, [a]: on } });
  };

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
      <LinearGradient colors={SKY[m.period]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingTop: top + 14, paddingHorizontal: 18, paddingBottom: 18, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 }}>
        {header}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 18 }}>
          <View style={{ flex: 1 }}>
            <T size={12} color={faint}>{t(BAD.includes(m.period) ? 'noPrayerNow' : 'nowWord')}</T>
            <T size={26} w="black" color={white}>{t(`time_${m.period}` as 'time_fajr')}</T>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T size={12} color={faint}>{t('endsIn')}</T>
            <T size={26} w="black" color="#F3D27A" style={{ fontVariant: ['tabular-nums'] }}>{left}</T>
          </View>
        </View>
        <View style={{ height: 5, borderRadius: 3, backgroundColor: '#ffffff2e', overflow: 'hidden', marginTop: 8 }}><View style={{ width: `${gone * 100}%`, height: 5, backgroundColor: '#F3D27A' }} /></View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 14 }}>
          <View style={{ flex: 1 }}>
            <T size={13} w="black" color={white}>{hijri(loc, prefs, now, bn)}</T>
            <T size={11} color={faint}>{now.toLocaleDateString(bn ? 'bn-BD' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: loc.tz })}{bn && loc.cc === 'BD' ? ` · ${bangla(loc, now)}` : ''}</T>
          </View>
          <Tap label={t('prayerSettings')} accessibilityState={{ expanded: panel }} onPress={() => setPanel(!panel)} style={pill}>
            <Icon name="map-marker" size={16} color="#fff" /><T size={12} w="black" color={white}>{loc.name}</T><Icon name={panel ? 'chevron-up' : 'chevron-down'} size={16} color="#fff" />
          </Tap>
        </View>
      </LinearGradient>

      <View style={{ paddingHorizontal: 16, marginTop: 12, gap: 12 }}>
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
            <Select label={t('remindBefore')} value={String(prefs.before ?? 0)} options={[0, 10, 15, 30].map(n => ({ id: String(n), name: n ? `${digits(n, bn)} ${t('minBefore')}` : t('atTimeOnly') }))} onChange={v => set({ before: +v })} />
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

        {month && (
          <>
            <Chip label={`← ${t('myDay')}`} on onPress={() => setMonth(false)} />
            <PrayerMonth loc={loc} prefs={prefs} now={now} />
          </>
        )}
        {!month && <Card style={{ gap: 0, paddingVertical: 10, paddingHorizontal: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 8 }}>
            <T w="black" size={15} style={{ flex: 1 }}>{t('myDay')}</T><T w="black" color={c.gold}>{t('prayers')} {digits(day.prayers.length, bn)}/{digits(5, bn)}</T>
            <Tap label={t('monthTimes')} onPress={() => setMonth(true)} style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name="calendar-month-outline" size={20} /></Tap>
          </View>
          {!!bell && <T size={11} color={c.goldText} style={{ paddingBottom: 8 }}>{bell}</T>}
          {stops.map((x, i) => {
            const done = !!x.prayer && day.prayers.includes(x.prayer), on = x.id === live, past = i < here;
            return (
              <View key={x.id} style={{ flexDirection: 'row', gap: 10 }}>
                <T size={12} w={on ? 'black' : 'bold'} color={on ? c.green : c.muted} style={{ width: 40, textAlign: 'right', paddingTop: 7, fontVariant: ['tabular-nums'] }}>{at(x.time)}</T>
                {/* The line and its stop: filled once prayed, ringed where the day now stands. */}
                <View style={{ width: 32, alignItems: 'center' }}>
                  <View style={{ width: 2, height: 2, backgroundColor: i ? (past || on ? c.gold : c.line) : 'transparent' }} />
                  <Tap label={x.prayer ? t(x.prayer) : x.name} disabled={!x.prayer} accessibilityState={{ selected: done }} onPress={() => x.prayer && updateDay(d => ({ ...d, prayers: toggle(d.prayers, x.prayer!) }))} style={{ width: x.prayer ? 30 : 22, height: x.prayer ? 30 : 22, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? c.green : on ? c.goldSoft : c.card, borderWidth: on ? 2.5 : done ? 0 : 1.5, borderColor: on ? c.gold : c.line }}>
                    <Icon name={done ? 'check' : x.icon} size={x.prayer ? 16 : 12} color={done ? c.onGreen : on ? c.gold : c.muted} />
                  </Tap>
                  {i < stops.length - 1 && <View style={{ width: 2, flex: 1, backgroundColor: past ? c.gold : c.line }} />}
                </View>
                <View style={{ flex: 1, paddingTop: 5, paddingBottom: 12 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <T size={x.prayer ? 15 : 13} w={x.prayer || on ? 'black' : 'bold'} color={on ? c.green : x.prayer ? c.text : c.muted}>{x.name}</T>
                    {on && x.prayer && !done && <T size={11} w="bold" color={c.goldText} style={{ flex: 1, textAlign: 'right' }}>{t('tapCircle')}</T>}
                    {(x.prayer || x.id === 'tahajjud') && (() => {
                      const a = (x.prayer ?? 'tahajjud') as Alert, set_ = !!prefs.alert?.[a];
                      return <Tap label={`${t('alertFor')} ${x.name}`} accessibilityState={{ selected: set_ }} onPress={() => ring(a)} style={{ width: 34, height: 30, alignItems: 'center', justifyContent: 'center' }}><Icon name={set_ ? 'bell-ring' : 'bell-off-outline'} size={18} color={set_ ? c.gold : c.muted} /></Tap>;
                    })()}
                  </View>
                  {!!x.note && <T size={11} color={c.muted}>{x.note}</T>}
                </View>
              </View>
            );
          })}
        </Card>}
      </View>
    </View>
  );
}
