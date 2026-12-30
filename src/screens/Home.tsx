import { Image, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { PRAYERS } from '../data';
import { Alerts } from '../inbox';
import { offset, streak, toggle, total, useApp, Worship, Tab } from '../store';
import { Bar, Card, Check, Icon, IconName, Section, T, Tap } from '../ui';

const Star = () => (
  <Svg width={230} height={230} viewBox="0 0 100 100" style={{ position: 'absolute', right: -60, top: 70 }}>
    {['M20 20H80V80H20Z', 'M50 8L92 50L50 92L8 50Z', 'M32 32H68V68H32Z', 'M50 24L76 50L50 76L24 50Z'].map(d => <Path key={d} d={d} stroke="#fff" strokeOpacity={0.09} strokeWidth={0.8} fill="none" />)}
  </Svg>
);

export default function Home() {
  const { c, t, data, day, update, updateDay, go, inbox } = useApp();
  const waiting = inbox.friends.length + inbox.invites.length > 0;
  const top = useSafeAreaInsets().top;
  const now = offset(0);
  const items = [...data.routines, ...day.tasks];
  const done = items.filter(x => day.done.includes(x.id)).length;
  const gold = '#E9CD85';
  const round = { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: '#ffffff33', alignItems: 'center', justifyContent: 'center' } as const;
  const quick: [Worship, IconName][] = [['istighfar', 'water-outline'], ['durood', 'heart-outline'], ['zikr', 'star-four-points-outline'], ['quran', 'book-open-page-variant-outline']];
  const tiles: [string, string, IconName, Tab, Worship?, boolean?][] = [
    [t('quran'), t('quranSub'), 'book-open-variant', 'mushaf'], [t('salah'), t('salahSub'), 'mosque', 'worship', 'salah'],
    [t('planner'), t('plannerSub'), 'calendar-check-outline', 'planner'], [t('deeds'), t('deedsSub'), 'hand-heart-outline', 'deeds'],
    [t('learning'), t('learningSub'), 'school-outline', 'community', undefined, true], [t('compete'), t('groupsSub'), 'sword-cross', 'community'],
  ];
  return (
    <View>
      <LinearGradient colors={c.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingTop: top + 18, paddingHorizontal: 20, paddingBottom: 64, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' }}>
        <Star />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <T size={20} w="black" color="#fff" style={{ letterSpacing: 3 }}>DEENPARTNER</T>
            <T size={10} w="bold" color="#B9D5C8" style={{ letterSpacing: 2 }}>{t('live')}</T>
          </View>
          <Tap label={t('profile')} style={round} onPress={() => go('profile')}>
            {data.photo ? <Image source={{ uri: data.photo }} style={{ width: 42, height: 42, borderRadius: 21 }} /> : <Icon name="account-outline" color="#fff" />}
          </Tap>
          <Tap label="Language" style={round} onPress={() => update(d => ({ ...d, lang: d.lang === 'en' ? 'bn' : 'en' }))}><T w="bold" color="#fff">{data.lang === 'en' ? 'বাং' : 'EN'}</T></Tap>
          <Tap label={t('darkMode')} style={round} onPress={() => update(d => ({ ...d, dark: !d.dark }))}><Icon name={c.dark ? 'white-balance-sunny' : 'weather-night'} color="#fff" /></Tap>
        </View>
        <T size={12} w="bold" color={gold} style={{ letterSpacing: 2, textTransform: 'uppercase', marginTop: 28 }}>{t('greeting')}</T>
        <T size={31} w="black" color="#fff" style={{ lineHeight: data.lang === 'en' ? 39 : 46, marginTop: 6 }}>{t('tagline')}</T>
        <T color="#B9D5C8" style={{ marginTop: 6 }}>{now.toLocaleDateString(data.lang === 'en' ? 'en-US' : 'bn-BD', { weekday: 'long', month: 'long', day: 'numeric' })}</T>
      </LinearGradient>

      <View style={{ paddingHorizontal: 16, gap: 12 }}>
        <Alerts style={{ marginTop: -42 }} />
        <Card style={{ marginTop: waiting ? 0 : -42 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T w="black" size={15}>{t('prayers')}</T><T w="bold" color={c.gold}>{day.prayers.length}/5</T>
          </View>
          <View style={{ flexDirection: 'row' }}>
            {PRAYERS.map((p, i) => {
              const on = day.prayers.includes(p);
              return (
                <Tap key={p} label={t(p)} accessibilityState={{ selected: on }} onPress={() => updateDay(d => ({ ...d, prayers: toggle(d.prayers, p) }))} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.green : c.soft }}>
                    <Icon name={on ? 'check' : (['weather-sunset-up', 'white-balance-sunny', 'weather-partly-cloudy', 'weather-sunset-down', 'weather-night'] as IconName[])[i]} color={on ? c.onGreen : c.green} />
                  </View>
                  <T size={11} w="bold" color={on ? c.text : c.muted}>{t(p)}</T>
                </Tap>
              );
            })}
          </View>
          <T size={12} color={c.muted}>{t('tapPrayer')}</T>
        </Card>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          {([['fire', streak(data), t('streak')], ['check-all', `${done}/${items.length}`, t('intentionsDone')], ['counter', total(day), t('dhikr')]] as [IconName, string | number, string][]).map(([icon, v, label]) => (
            <Card key={label} style={{ flex: 1, padding: 14, gap: 4 }}>
              <Icon name={icon} color={c.gold} /><T size={24} w="black">{v}</T><T size={11} color={c.muted}>{label}</T>
            </Card>
          ))}
        </View>

        <Section title={t('quick')} action={t('all')} onPress={() => go('worship')} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {quick.map(([w, icon]) => (
            <Tap key={w} onPress={() => go('worship', w)} style={{ flex: 1, alignItems: 'center', gap: 8, paddingVertical: 14, borderRadius: 20, backgroundColor: c.card, borderWidth: 1, borderColor: c.line }}>
              <View style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={25} /></View>
              <T size={12} w="bold">{t(w as 'zikr')}</T>
            </Tap>
          ))}
        </View>

        <Section title={t('intentions')} action={t('view')} onPress={() => go('planner')} />
        <Card>
          <Bar value={done} max={items.length} />
          <View>
            {items.length === 0 && <T color={c.muted}>{t('empty')}</T>}
            {items.map((x, i) => <Check key={x.id} label={x.title} sub={x.time} last={i === items.length - 1} on={day.done.includes(x.id)} onPress={() => updateDay(d => ({ ...d, done: toggle(d.done, x.id) }))} />)}
          </View>
        </Card>

        <Section title={t('explore')} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {tiles.map(([title, sub, icon, tab, w, soon]) => (
            <Tap key={title} onPress={() => go(tab, w)} style={{ flexBasis: '47%', flexGrow: 1, padding: 16, borderRadius: 22, backgroundColor: c.card, borderWidth: 1, borderColor: c.line, gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <View style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: soon ? c.goldSoft : c.soft, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={25} color={soon ? c.gold : c.green} /></View>
                {soon && <T size={10} w="black" color={c.goldText}>{t('soon')}</T>}
              </View>
              <T size={15} w="black">{title}</T><T size={12} color={c.muted}>{sub}</T>
            </Tap>
          ))}
        </View>

        <Card style={{ backgroundColor: c.goldSoft, borderColor: c.goldSoft, gap: 6, marginTop: 6 }}>
          <T size={11} w="black" color={c.goldText} style={{ letterSpacing: 1.4, textTransform: 'uppercase' }}>{t('gentleT')}</T>
          <T color={c.goldText} style={{ lineHeight: 21 }}>{t('gentle')}</T>
        </Card>
      </View>
    </View>
  );
}
