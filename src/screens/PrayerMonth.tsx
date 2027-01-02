import { useState } from 'react';
import { View } from 'react-native';
import { clock, digits, hijri, Loc, PrayerPrefs, timesFor } from '../prayer';
import { useApp } from '../store';
import { Card, Icon, T, Tap } from '../ui';

// A whole month at a glance, one line a day; a tap opens the rest of that day.
export default function PrayerMonth({ loc, prefs, now }: { loc: Loc; prefs: PrayerPrefs; now: Date }) {
  const { c, t, data } = useApp();
  const bn = data.lang === 'bn';
  const [shift, setShift] = useState(0);
  const [open, setOpen] = useState(0);
  const first = new Date(now.getFullYear(), now.getMonth() + shift, 1);
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const locale = bn ? 'bn-BD' : 'en-GB';
  const at = (x: Date) => clock(x, loc.tz, bn);
  const plus = (d: Date, min: number) => new Date(d.getTime() + min * 60000);
  const span = (a: Date, b: Date) => `${at(a)}–${at(b)}`;
  const cell = { flex: 1, textAlign: 'center', fontVariant: ['tabular-nums' as const] } as const;
  const Arrow = ({ by, icon, label }: { by: number; icon: 'chevron-left' | 'chevron-right'; label: string }) => (
    <Tap label={label} onPress={() => { setShift(shift + by); setOpen(0); }} style={{ width: 40, height: 36, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={24} /></Tap>
  );
  return (
    <Card style={{ gap: 0, paddingHorizontal: 8, paddingVertical: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Arrow by={-1} icon="chevron-left" label={t('prevOne')} />
        <T w="black" style={{ flex: 1, textAlign: 'center' }}>{first.toLocaleDateString(locale, { month: 'long', year: 'numeric' })}</T>
        <Arrow by={1} icon="chevron-right" label={t('nextOne')} />
      </View>
      <View style={{ flexDirection: 'row', paddingVertical: 6, borderBottomWidth: 1, borderColor: c.line }}>
        <T size={10} w="bold" color={c.muted} style={{ width: 40 }}> </T>
        {(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const).map(p => <T key={p} size={10} w="black" color={c.muted} numberOfLines={1} style={cell}>{t(p)}</T>)}
      </View>
      {Array.from({ length: days }, (_, i) => i + 1).map(d => {
        const date = new Date(first.getFullYear(), first.getMonth(), d, 12);
        // The row's own date is meant, whatever the hour is at that place.
        const times = timesFor(loc, prefs, date);
        const today = !shift && d === now.getDate(), shown = open === d, friday = date.getDay() === 5;
        return (
          <View key={d} style={{ borderRadius: 10, backgroundColor: today ? c.soft : 'transparent', borderBottomWidth: 1, borderColor: c.line }}>
            <Tap label={`${d}`} accessibilityState={{ expanded: shown }} onPress={() => setOpen(shown ? 0 : d)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 38 }}>
              <View style={{ width: 40, alignItems: 'center' }}>
                <T size={13} w="black" color={friday ? c.gold : today ? c.green : c.text}>{digits(d, bn)}</T>
                <T size={8} color={c.muted}>{date.toLocaleDateString(locale, { weekday: 'short' })}</T>
              </View>
              {[times.fajr, times.dhuhr, times.asr, times.maghrib, times.isha].map((x, j) => <T key={j} size={12} w={today ? 'black' : 'med'} style={cell}>{at(x)}</T>)}
            </Tap>
            {shown && (
              <View style={{ paddingHorizontal: 10, paddingBottom: 8, gap: 2 }}>
                <T size={12} w="black" color={c.goldText}>{hijri({ ...loc, tz: undefined }, prefs, date, bn)}</T>
                <T size={11} color={c.muted}>{t('sehriEnds')} {at(plus(times.fajr, -1))} · {t('iftar')} {at(times.maghrib)} · {t('time_sunrise')} {at(times.sunrise)}</T>
                <T size={11} color={c.muted}>{t('forbiddenTimes')}: {span(times.sunrise, plus(times.sunrise, 15))} · {span(plus(times.dhuhr, -7), times.dhuhr)} · {span(plus(times.maghrib, -15), times.maghrib)}</T>
              </View>
            )}
          </View>
        );
      })}
    </Card>
  );
}
