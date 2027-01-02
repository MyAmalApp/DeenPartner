import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Platform, ScrollView, ScrollViewInstance, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';
import { Amiri_400Regular } from '@expo-google-fonts/amiri/400Regular';
import { Group, joinRanking, sync } from './src/api';
import { QURAN_FONT } from './src/quran/source';
import { account, dropDeadSession, returned, taken, who, Who } from './src/auth';
import { restore } from './src/restore';
import Welcome from './src/screens/Welcome';
import GroupRoom from './src/screens/GroupRoom';
import { tr } from './src/i18n';
import Amal from './src/screens/Amal';
import Home from './src/screens/Home';
import WorshipScreen from './src/screens/Worship';
import Planner from './src/screens/Planner';
import FridayChallenge from './src/screens/FridayChallenge';
import Compete from './src/screens/Compete';
import Leaderboard from './src/screens/Leaderboard';
import { Deeds, Profile } from './src/screens/Other';
import Mushaf from './src/screens/Mushaf';
import { useLockCounts } from './src/lockCounter';
import { Badge, useInbox } from './src/inbox';
import { AppContext, End, Top, dayKey, emptyDay, offset, Tab, useApp, useStore, Worship, Follow } from './src/store';
import { darkColors, light } from './src/theme';
import { Icon, IconName, T, Tap } from './src/ui';

const SCREENS = { home: Home, worship: WorshipScreen, planner: Planner, community: Compete, board: Leaderboard, friday: FridayChallenge, profile: Profile, deeds: Deeds, mushaf: Mushaf, amal: Amal };
const TABS: [Exclude<Tab, 'deeds' | 'friday' | 'profile' | 'amal'>, IconName, IconName][] = [
  ['home', 'home-outline', 'home'], ['worship', 'moon-waning-crescent', 'moon-waning-crescent'], ['mushaf', 'book-open-outline', 'book-open'],
  ['community', 'sword-cross', 'sword-cross'], ['board', 'trophy-outline', 'trophy'],
];

function Shell({ tab }: { tab: Tab }) {
  const { c, t, go, group, back, inbox } = useApp();
  const inset = useSafeAreaInsets();
  const Screen = SCREENS[tab], home = tab === 'home';
  const scroller = useRef<ScrollViewInstance>(null);
  const nearEnd = useRef<null | (() => void)>(null);
  // An open group is its own space, with its own header and tabs.
  if (group && tab === 'community') return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <StatusBar style="light" />
      <GroupRoom key={group.id} />
    </KeyboardAvoidingView>
  );
  return (
    <Top.Provider value={() => scroller.current?.scrollTo({ y: 0, animated: false })}>
    <Follow.Provider value={view => {
      const v = view as any, page = scroller.current as any;
      if (!v) return;
      if (Platform.OS === 'web') v.scrollIntoView({ behavior: 'smooth', block: 'start' });
      else v.measureLayout(page?.getInnerViewRef?.(), (_x: number, y: number) => page.scrollTo({ y: Math.max(0, y - 12), animated: true }), () => {});
    }}>
    <End.Provider value={nearEnd}>
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={home || c.dark ? 'light' : 'dark'} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        {tab === 'board' ? <Screen /> : <View style={{ flex: 1, paddingTop: home ? 0 : inset.top }}>
        <ScrollView ref={scroller} key={tab} scrollEventThrottle={100}
          onScroll={({ nativeEvent: e }) => { if (e.contentOffset.y + e.layoutMeasurement.height > e.contentSize.height - 700) nearEnd.current?.(); }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
          contentContainerStyle={[{ width: '100%', maxWidth: 600, alignSelf: 'center', paddingBottom: 24 }, !home && { padding: 16 }]}>
          {!home && (
            <Tap label={t('back')} onPress={back} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 40, paddingRight: 14, marginBottom: 6 }}>
              <Icon name="arrow-left" /><T w="bold" color={c.green}>{t('back')}</T>
            </Tap>
          )}
          <Screen />
        </ScrollView>
        {/* Keeps scrolled text from running under the clock and battery. */}
        {home && <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: inset.top, backgroundColor: c.hero[0] }} />}
        </View>}
      </KeyboardAvoidingView>
      <View style={{ flexDirection: 'row', backgroundColor: c.card, borderTopWidth: 1, borderColor: c.line, paddingTop: 8, paddingBottom: Math.max(8, inset.bottom) }}>
        {TABS.map(([id, off, on]) => {
          const sel = id === tab || (id === 'community' && tab === 'friday') || (id === 'home' && (tab === 'deeds' || tab === 'planner' || tab === 'amal' || tab === 'profile'));
          return (
            <Tap key={id} accessibilityRole="tab" accessibilityState={{ selected: sel }} label={t(id === 'community' ? 'compete' : id === 'board' ? 'leaderboard' : id === 'mushaf' ? 'quran' : id)} onPress={() => go(id)} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
              <View style={{ paddingHorizontal: 16, paddingVertical: 4, borderRadius: 16, backgroundColor: sel ? c.soft : 'transparent' }}><Icon name={sel ? on : off} size={23} color={sel ? c.green : c.muted} /></View>
              {id === 'community' && <Badge count={inbox.total} style={{ position: 'absolute', top: -4, left: '56%' }} />}
              <T size={11} w={sel ? 'black' : 'med'} color={sel ? c.green : c.muted}>{t(id === 'community' ? 'compete' : id === 'board' ? 'leaderboard' : id === 'mushaf' ? 'quran' : id)}</T>
            </Tap>
          );
        })}
      </View>
    </View>
    </End.Provider>
    </Follow.Provider>
    </Top.Provider>
  );
}

export default function App() {
  const store = useStore();
  const [tab, setTab] = useState<Tab>('home');
  const [group, openGroup] = useState<Group | null>(null);
  const [section, setSection] = useState<Worship>('istighfar');
  const [fontsReady, fontError] = useFonts({ Manrope_500Medium, Manrope_700Bold, Manrope_800ExtraBold, Amiri_400Regular, ...(QURAN_FONT ? { Quran: QURAN_FONT } : {}) });
  const { data, today } = store;
  const [me, setMe] = useState<Who>({ signedIn: false, google: false, email: '' });
  const [ready, setReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const refreshMe = () => who().then(setMe, () => {});
  // On opening: finish a Google sign-in (web), forget a removed guest, then bring the account's records.
  const loaded = !!data;
  useEffect(() => {
    if (!loaded) return;
    (async () => {
      let back = false;
      try { back = await returned(); } catch (e) {
        const m = (e as Error).message;
        setAuthError(taken(m) ? 'taken' : m);
        if (data?.place) setTab('profile');
      }
      await dropDeadSession().catch(() => {});
      const now = await who();
      setMe(now);
      if (!now.signedIn) return;
      // This call also marks the account as in use. A guest has one phone, so only a Google account,
      // a sign-in that just happened, or a phone with no profile yet takes numbers from the database.
      const a = await account();
      if (a && (back || now.google || !data?.place)) store.replace(d => restore(d, a));
    })().catch(() => {}).finally(() => setReady(true));
  }, [loaded]);
  useLockCounts(!!data, store.update);
  const inbox = useInbox(`${tab}|${group?.id ?? ''}|${data?.name ? 1 : 0}`);
  // Keep the ranking up to date in the background. Offline, it tries again next time.
  const listing = data ? `${data.name}|${data.place?.country}|${data.place?.district}|${data.hidden?.join()}` : '';
  const counted = JSON.stringify(data?.days[today] ?? {});
  useEffect(() => {
    if (!ready || !data?.place) return;
    const timer = setTimeout(() => { joinRanking(data).then(() => sync(data, dayKey(offset(-7)))).catch(() => {}); }, 3000);
    return () => clearTimeout(timer);
  }, [listing, counted, ready]);
  // Where Back should go: inside a group first, then the screen you came from, then Home.
  const history = useRef<Tab[]>([]);
  const onBack = useRef<null | (() => boolean)>(null);
  const [tick, setTick] = useState(0);
  const go = (next: Tab, w?: Worship) => {
    // Quran counting lives in the Quran section.
    if (next === 'worship' && w === 'quran') next = 'mushaf';
    if (w) setSection(w);
    else if (next === 'mushaf') setSection('istighfar');
    if (next === 'home') history.current = [];
    else if (next !== tab) history.current.push(tab);
    setTab(next);
  };
  const back = () => {
    if (onBack.current?.()) return;
    if (group && tab === 'community') openGroup(null);
    else setTab(history.current.pop() ?? 'home');
  };
  const latest = useRef(back);
  latest.current = back;
  const canBack = tab !== 'home';
  // Android back button.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (!canBack) return false; latest.current(); return true; });
    return () => sub.remove();
  }, [canBack]);
  // In a phone browser, keep one history entry so Back stays inside the app.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const pop = () => { latest.current(); setTick(n => n + 1); };
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);
  useEffect(() => {
    if (Platform.OS === 'web' && canBack && !window.history.state?.inApp) window.history.pushState({ inApp: true }, '');
  }, [canBack, tab, group, tick]);
  if (!data || !ready || (!fontsReady && !fontError)) return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: light.bg }}><ActivityIndicator color={light.green} /></View>;
  return (
    <SafeAreaProvider>
      <AppContext.Provider value={{ ...store, data, day: { ...emptyDay(), ...data.days[today] }, t: tr(data.lang), c: data.dark ? darkColors : light, go, section, group, openGroup, back, onBack, inbox, me, refreshMe, authError }}>
        {data.place ? <Shell tab={tab} /> : <Welcome />}
      </AppContext.Provider>
    </SafeAreaProvider>
  );
}
