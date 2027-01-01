import { useContext, useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { hasSession, rpc, signIn } from '../api';
import { useRecitation } from '../audio';
import { AYAHS, SURAHS } from '../data';
import { HIFZ } from '../quran/source';
import { Top, useApp } from '../store';
import { Bar, Card, Chip, Icon, Segments, T, Tap } from '../ui';
import HifzPage, { PARA_PAGE } from './HifzPage';
import { BN } from './Mushaf';
import { useField } from './Worship';

type Lobby = { kind: 'p' | 's'; num: number };
// null is the card on the Competition screen.
export type View_ = null | 'pick' | Lobby;
export type { View_ as View };

type Mine = (Lobby & { done: number }) | null;
type Member = { user_id: string; name: string; done: number; finished: boolean; is_me: boolean; place: number };

// The printed pages a lobby covers.
const pagesOf = ({ kind, num }: Lobby) => {
  if (!HIFZ) return [];
  if (kind === 'p') return Array.from({ length: (PARA_PAGE[num] ?? 611) - PARA_PAGE[num - 1] }, (_, i) => PARA_PAGE[num - 1] + i);
  return HIFZ.ayahs.flatMap((page, i) => (page.some(x => x[0] === num) ? [i + 1] : []));
};

export default function HifzLobby({ view, setView }: { view: View_; setView: (v: View_) => void }) {
  const { c, t, data, today, onBack } = useApp();
  const toTop = useContext(Top);
  const field = useField();
  const [mine, setMine] = useState<Mine>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [members, setMembers] = useState<Member[]>([]);
  const [tab, setTab] = useState<'p' | 's'>('p');
  const [find, setFind] = useState('');
  const [pane, setPane] = useState<'read' | 'all'>('read');
  const [error, setError] = useState('');
  const bangla = data.lang === 'bn';
  const num = (n: number) => (bangla ? n.toLocaleString('bn-BD', { useGrouping: false }) : String(n));
  const surah = (n: number) => (bangla ? BN[n - 1] : SURAHS[n - 1]);
  const title = (x: Lobby) => (x.kind === 'p' ? `${t('paraWord')} ${num(x.num)}` : surah(x.num));
  const total = (x: Lobby) => (x.kind === 'p' ? (PARA_PAGE[x.num] ?? 611) - PARA_PAGE[x.num - 1] : AYAHS[x.num - 1]);
  const unit = (x: Lobby) => (x.kind === 'p' ? t('page') : t('uAyahs'));
  const month = new Date(`${today}T00:00:00`).toLocaleDateString(bangla ? 'bn-BD' : 'en-GB', { month: 'long', year: 'numeric' });
  const fail = (e: unknown) => {
    const m = (e as Error).message;
    setError(m === 'HIFZ_ONE' ? t('lobbyOne') : /hifz_/.test(m) ? t('lobbySql') : m);
  };
  const lobby = view && view !== 'pick' ? view : null;
  const load = async () => {
    if (!(await hasSession())) return;
    setMine(await rpc<Mine>('hifz_mine'));
    const rows = await rpc<(Lobby & { members: number })[]>('hifz_counts');
    setCounts(Object.fromEntries(rows.map(x => [`${x.kind}${x.num}`, Number(x.members)])));
    if (lobby) setMembers(await rpc<Member[]>('hifz_lobby', { p_kind: lobby.kind, p_num: lobby.num }));
  };
  useEffect(() => { setError(''); setMembers([]); load().catch(fail); if (view) toTop(); }, [view]);
  useEffect(() => {
    if (!view) return;
    onBack.current = () => { setView(lobby ? 'pick' : null); return true; };
    return () => { onBack.current = null; };
  }, [view, onBack]);

  const here = !!lobby && mine?.kind === lobby.kind && mine.num === lobby.num;
  const act = (work: () => Promise<unknown>) => { setError(''); work().then(load).catch(fail); };
  const join = () => {
    if (!data.name.trim()) return setError(t('needName'));
    act(async () => { await signIn(data.name.trim()); await rpc('hifz_join', { p_kind: lobby!.kind, p_num: lobby!.num }); });
  };

  const note = !!error && <T w="bold" color={c.goldText}>{error}</T>;
  // The app's own Back button, above, steps out of a lobby.
  const head = (heading: string, sub: string) => (
    <View>
      <T size={20} w="black">{heading}</T>
      <T size={12} color={c.muted}>{sub}</T>
    </View>
  );

  if (!view) return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icon name="head-heart-outline" size={28} color={c.gold} />
        <View style={{ flex: 1 }}><T size={17} w="black">{t('lobbyTitle')}</T><T size={12} color={c.muted}>{month}</T></View>
      </View>
      {mine ? (
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T w="black">{title(mine)}</T>
            <T w="black" color={c.green}>{num(mine.done)}/{num(total(mine))} {unit(mine)}</T>
          </View>
          <Bar value={mine.done} max={total(mine)} />
          <Chip label={t('lobbyOpen')} on onPress={() => setView({ kind: mine.kind, num: mine.num })} />
        </>
      ) : <T size={12} color={c.muted}>{t('lobbyHow')}</T>}
      <Chip label={t('lobbyChoose')} on={!mine} onPress={() => setView('pick')} />
      {note}
    </Card>
  );

  const people = (x: Lobby) => counts[`${x.kind}${x.num}`] ?? 0;
  const joined = (x: Lobby) => mine?.kind === x.kind && mine.num === x.num;
  if (!lobby) {
    const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
    const typed = find.trim();
    const surahs = SURAHS.map((name, i) => i + 1).filter(n => !typed || BN[n - 1].includes(typed) || String(n) === typed || (!!norm(typed) && norm(SURAHS[n - 1]).includes(norm(typed))));
    return (
      <View style={{ gap: 12 }}>
        {head(t('lobbyTitle'), month)}
        {note}
        <Segments value={tab} options={[{ id: 'p', name: t('paraWord') }, { id: 's', name: t('surahWord') }]} onChange={setTab} />
        {tab === 'p' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {Array.from({ length: 30 }, (_, i) => {
              const x: Lobby = { kind: 'p', num: i + 1 };
              return (
                <Tap key={i} label={title(x)} onPress={() => setView(x)} style={{ flexBasis: '18%', flexGrow: 1, height: 54, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: joined(x) ? c.soft : c.card, borderWidth: joined(x) ? 2 : 1, borderColor: joined(x) ? c.green : c.line }}>
                  <T w="black" color={c.green}>{num(x.num)}</T>
                  {people(x) > 0 && <T size={10} w="bold" color={c.goldText}>{num(people(x))} {t('lobbyMembers')}</T>}
                </Tap>
              );
            })}
          </View>
        ) : (
          <>
            <TextInput {...field} accessibilityLabel={t('quranFind')} value={find} onChangeText={setFind} placeholder={t('quranFind')} autoCorrect={false} />
            <Card style={{ paddingVertical: 4, gap: 0 }}>
              {surahs.map(n => {
                const x: Lobby = { kind: 's', num: n };
                return (
                  <Tap key={n} label={surah(n)} onPress={() => setView(x)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, borderBottomWidth: 1, borderColor: c.line }}>
                    <T w="black" color={c.gold} style={{ width: 34 }}>{num(n)}</T>
                    <T w={joined(x) ? 'black' : 'bold'} numberOfLines={1} color={joined(x) ? c.green : undefined} style={{ flex: 1 }}>{surah(n)}</T>
                    <T size={12} color={c.muted}>{people(x) ? `${num(people(x))} ${t('lobbyMembers')}` : `${num(AYAHS[n - 1])} ${t('uAyahs')}`}</T>
                    <Icon name="chevron-right" size={18} color={c.muted} />
                  </Tap>
                );
              })}
            </Card>
          </>
        )}
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      {head(title(lobby), `${month} · ${num(people(lobby))} ${t('lobbyMembers')}`)}
      {note}
      {here ? <MyProgress lobby={lobby} done={mine!.done} total={total(lobby)} pages={pagesOf(lobby)} num={num} send={done => act(() => rpc('hifz_progress', { p_done: done }))} />
        : mine ? <Card><T color={c.muted}>{t('lobbyOne')}</T><Chip label={`${t('lobbyOpen')}: ${title(mine)}`} onPress={() => setView({ kind: mine.kind, num: mine.num })} /></Card>
        : <Chip label={t('lobbyJoin')} on onPress={join} />}
      <Segments value={pane} options={[{ id: 'read', name: t('lobbyRead') }, { id: 'all', name: t('lobbyList') }]} onChange={setPane} />
      {/* Kept while the list is shown, so the page and the recitation stay where they were. */}
      <View style={{ display: pane === 'read' ? 'flex' : 'none' }}><LobbyPages key={`${lobby.kind}${lobby.num}`} lobby={lobby} pages={pagesOf(lobby)} num={num} surah={surah} /></View>
      {pane === 'all' && <Card style={{ gap: 10 }}>
        {!members.length && <T size={12} color={c.muted}>{t('lobbyNone')}</T>}
        {members.map(m => (
          <View key={m.user_id} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T w="black" color={c.gold} style={{ width: 28 }}>{num(Number(m.place))}</T>
              <T w={m.is_me ? 'black' : 'bold'} numberOfLines={1} color={m.is_me ? c.green : undefined} style={{ flex: 1 }}>{m.name}</T>
              {m.finished && <Icon name="check-decagram" size={18} color={c.gold} />}
              <T size={12} w="bold" color={c.muted}>{m.finished ? t('lobbyDone') : `${num(m.done)}/${num(total(lobby))}`}</T>
            </View>
            <Bar value={m.done} max={total(lobby)} />
          </View>
        ))}
      </Card>}
      {here && pane === 'all' && <Leave onLeave={() => act(() => rpc('hifz_leave'))} />}
    </View>
  );
}

// What is sent is the reader's own word, so it is asked for with a promise first.
function MyProgress({ lobby, done, total, pages, num, send }: { lobby: Lobby; done: number; total: number; pages: number[]; num: (n: number) => string; send: (done: number) => void }) {
  const { c, t, data } = useApp();
  const field = useField();
  const marked = pages.filter(p => data.mushaf?.memorised?.[p]).length;
  const [text, setText] = useState(done ? String(done) : '');
  const [asking, setAsking] = useState(false);
  useEffect(() => { setText(done ? String(done) : ''); setAsking(false); }, [done]);
  const typed = +text.replace(/[০-৯]/g, d => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/\D/g, '');
  const next = lobby.kind === 'p' ? marked : Math.min(total, typed);
  return (
    <Card style={{ gap: 10, borderColor: c.green }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T w="black">{t('lobbyMine')}</T>
        <T w="black" color={c.green}>{num(done)}/{num(total)} {lobby.kind === 'p' ? t('page') : t('uAyahs')}</T>
      </View>
      <Bar value={done} max={total} />
      {lobby.kind === 'p' ? <T size={12} color={c.muted}>{t('lobbyFromMarks')}: {num(marked)}</T>
        : <><T size={12} color={c.muted}>{t('lobbyUpTo')}</T><TextInput {...field} accessibilityLabel={t('lobbyUpTo')} value={text} onChangeText={setText} keyboardType="number-pad" placeholder={`0-${total}`} /></>}
      {asking ? (
        <View style={{ gap: 8, padding: 12, borderRadius: 14, backgroundColor: c.soft }}>
          <T w="bold">{t('lobbyPledge')}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip grow label={t('lobbyAgree')} on onPress={() => { setAsking(false); send(next); }} />
            <Chip grow label={t('cancel')} onPress={() => setAsking(false)} />
          </View>
        </View>
      ) : next !== done ? <Chip label={`${t('lobbySubmit')}: ${num(next)}/${num(total)}`} on onPress={() => setAsking(true)} />
        : done > 0 && <T size={12} w="bold" color={c.green}>✓ {t('lobbySent')}</T>}
    </Card>
  );
}

// This lobby's part of the Quran, page by page, with the same recitation and memorised mark as the Quran tab.
function LobbyPages({ lobby, pages, num, surah }: { lobby: Lobby; pages: number[]; num: (n: number) => string; surah: (n: number) => string }) {
  const { c, t, data, update, today } = useApp();
  const [at, setAt] = useState(0);
  const [hidden, setHidden] = useState(false);
  const sound = useRecitation();
  useEffect(() => () => sound.stop(), [at]);
  if (!HIFZ || !pages.length) return null;
  const sheet = pages[at];
  const memorised = data.mushaf?.memorised ?? {};
  const mark = () => {
    const next = { ...memorised };
    if (next[sheet]) delete next[sheet]; else next[sheet] = today;
    update(d => ({ ...d, mushaf: { ...(d.mushaf ?? { version: 'hifz', marks: [] }), memorised: next } }));
  };
  const Tool = ({ icon, label, onPress, off, on }: { icon: React.ComponentProps<typeof Icon>['name']; label: string; onPress: () => void; off?: boolean; on?: boolean }) => (
    <Tap label={label} disabled={off} accessibilityState={{ disabled: off, selected: on }} onPress={onPress} style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.3 : 1 }}>
      <Icon name={icon} size={24} color={on ? c.gold : c.green} />
    </Tap>
  );
  // A surah's recitation leaves out its neighbours on the same page.
  const heard = HIFZ.ayahs[sheet - 1].filter(x => lobby.kind === 'p' || x[0] === lobby.num);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T size={12} color={c.muted}>{t('page')} {num(sheet)}</T>
        <T size={12} color={c.muted}>{num(at + 1)}/{num(pages.length)}</T>
      </View>
      <View style={{ backgroundColor: '#FFFBEF', borderRadius: 8, borderWidth: 2, borderColor: '#B89B4F', padding: 5 }}>
        <View style={{ borderWidth: 1, borderColor: '#B89B4F', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 10 }}>
          <HifzPage n={sheet} ink="#14241D" rule="#E4D9B8" big={false} surah={surah} hidden={hidden} reveal={t('showLine')} />
        </View>
      </View>
      {sound.bar(true)}
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderRadius: 18, borderWidth: 1, borderColor: c.line }}>
        <Tool icon="chevron-left" label={t('prevOne')} off={!at} onPress={() => setAt(at - 1)} />
        <Tool icon={hidden ? 'eye-outline' : 'eye-off-outline'} label={t(hidden ? 'showText' : 'hideText')} on={hidden} onPress={() => setHidden(!hidden)} />
        {sound.loopAyah}
        <Tool icon={sound.now ? 'stop-circle' : 'play-circle'} label={sound.now ? t('stopWord') : t('playWord')} on={!!sound.now} onPress={() => (sound.now ? sound.stop() : sound.play(heard))} />
        {sound.loopPage}
        <Tool icon={memorised[sheet] ? 'check-circle' : 'check-circle-outline'} label={t('memorisedWord')} on={!!memorised[sheet]} onPress={mark} />
        <Tool icon="chevron-right" label={t('nextOne')} off={at >= pages.length - 1} onPress={() => setAt(at + 1)} />
      </View>
    </View>
  );
}

function Leave({ onLeave }: { onLeave: () => void }) {
  const { c, t } = useApp();
  const [asking, setAsking] = useState(false);
  if (!asking) return <Chip label={t('lobbyLeave')} onPress={() => setAsking(true)} />;
  return (
    <Card style={{ gap: 8 }}>
      <T w="bold" color={c.goldText}>{t('lobbyLeaveSure')}</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip grow label={t('lobbyLeave')} onPress={() => { setAsking(false); onLeave(); }} />
        <Chip grow label={t('cancel')} onPress={() => setAsking(false)} />
      </View>
    </Card>
  );
}
