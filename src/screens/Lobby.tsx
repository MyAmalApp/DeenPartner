import { useContext, useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { hasSession, rpc, signIn } from '../api';
import { useRecitation } from '../audio';
import { AYAHS, SURAHS } from '../data';
import { HIFZ } from '../quran/source';
import { Top, useApp } from '../store';
import { Bar, Card, Chip, Icon, Segments, Select, T, Tap } from '../ui';
import HifzPage, { PARA_PAGE } from './HifzPage';
import HifzRecord from './HifzRecord';
import { BN } from './Mushaf';
import { useField } from './Worship';

type Lobby = { kind: 'p' | 's'; num: number };
// null is the card on the Competition screen.
export type View_ = null | 'pick' | 'journey' | Lobby;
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
  const { c, t, data, update, today, onBack } = useApp();
  const toTop = useContext(Top);
  const field = useField();
  const [mine, setMine] = useState<Mine>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [members, setMembers] = useState<Member[]>([]);
  const [tab, setTab] = useState<'p' | 's'>('p');
  const [find, setFind] = useState('');
  const [pane, setPane] = useState<'all' | 'read'>('all');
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
  const lobby = view && typeof view === 'object' ? view : null;
  const load = async () => {
    if (!(await hasSession())) return;
    setMine(await rpc<Mine>('hifz_mine'));
    const rows = await rpc<(Lobby & { members: number })[]>('hifz_counts');
    setCounts(Object.fromEntries(rows.map(x => [`${x.kind}${x.num}`, Number(x.members)])));
    if (lobby) setMembers(await rpc<Member[]>('hifz_lobby', { p_kind: lobby.kind, p_num: lobby.num }));
  };
  useEffect(() => { setError(''); setMembers([]); setPane('all'); load().catch(fail); if (view) toTop(); }, [view]);
  useEffect(() => {
    if (!view) return;
    onBack.current = () => { setView(lobby ? 'pick' : null); return true; };
    return () => { onBack.current = null; };
  }, [view, onBack]);

  const here = !!lobby && mine?.kind === lobby.kind && mine.num === lobby.num;
  const act = (work: () => Promise<unknown>) => { setError(''); work().then(load).catch(fail); };
  // What is sent is also kept on this phone, so it stays after the month ends.
  const keep = (done: number) => {
    const { kind, num: n } = lobby!, month = today.slice(0, 7);
    update(d => {
      const m = d.mushaf ?? { version: 'hifz' as const, marks: [] as string[] };
      return { ...d, mushaf: { ...m, months: { ...m.months, [month]: { kind, num: n, done, total: total(lobby!) } }, ...(kind === 's' ? { surahs: { ...m.surahs, [n]: done } } : {}) } };
    });
  };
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
      <Chip label={`${t('myHifz')} →`} onPress={() => setView('journey')} />
      {note}
    </Card>
  );

  const people = (x: Lobby) => counts[`${x.kind}${x.num}`] ?? 0;
  const joined = (x: Lobby) => mine?.kind === x.kind && mine.num === x.num;
  if (view === 'journey') return <HifzRecord />;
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

  const me = members.find(m => m.is_me);
  return (
    <View style={{ gap: 12 }}>
      {head(title(lobby), month)}
      {note}
      {!here && (mine ? <Card style={{ gap: 8 }}><T color={c.muted}>{t('lobbyOne')}</T><Chip label={`${t('lobbyOpen')}: ${title(mine)}`} onPress={() => setView({ kind: mine.kind, num: mine.num })} /></Card>
        : <Chip label={t('lobbyJoin')} on onPress={join} />)}
      <Segments value={pane} options={[{ id: 'all', name: t('competitorsWord') }, { id: 'read', name: t('memoriseWord') }]} onChange={setPane} />
      {/* Kept while the list is shown, so the page and the recitation stay where they were. */}
      <View style={{ display: pane === 'read' ? 'flex' : 'none', gap: 12 }}>
        <LobbyPages key={`${lobby.kind}${lobby.num}`} lobby={lobby} pages={pagesOf(lobby)} num={num} surah={surah} />
        {here && <MyProgress lobby={lobby} done={mine!.done} total={total(lobby)} pages={pagesOf(lobby)} num={num} send={done => act(async () => { await rpc('hifz_progress', { p_done: done }); keep(done); })} />}
      </View>
      {pane === 'all' && (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[[t('peopleWord'), num(people(lobby))], [t('lobbyDone'), num(members.filter(m => m.finished).length)], [t('myPlace'), me ? num(Number(me.place)) : '—']].map(([label, value]) => (
              <Card key={label} style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 10, paddingHorizontal: 4 }}>
                <T size={22} w="black" color={c.green}>{value}</T>
                <T size={11} w="bold" color={c.muted} numberOfLines={1}>{label}</T>
              </Card>
            ))}
          </View>
          <Card style={{ paddingVertical: 4, gap: 0 }}>
            {!members.length && <T size={12} color={c.muted} style={{ textAlign: 'center', paddingVertical: 16 }}>{t('lobbyNone')}</T>}
            {members.map((m, i) => {
              const medal = m.done > 0 ? ['#B8902F', '#8E999F', '#A86F42'][Number(m.place) - 1] : undefined;
              return (
                <View key={m.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: i === members.length - 1 ? 0 : 1, borderColor: c.line }}>
                  <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: medal ?? c.soft }}>
                    <T size={13} w="black" color={medal ? '#FFFFFF' : c.green}>{num(Number(m.place))}</T>
                  </View>
                  <View style={{ flex: 1, gap: 5 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <T w={m.is_me ? 'black' : 'bold'} numberOfLines={1} color={m.is_me ? c.green : undefined} style={{ flex: 1 }}>{m.name}</T>
                      {m.finished && <Icon name="check-decagram" size={16} color={c.gold} />}
                      <T size={13} w="black">{num(Math.round((m.done / total(lobby)) * 100))}%</T>
                    </View>
                    <Bar value={m.done} max={total(lobby)} />
                    <T size={11} color={c.muted}>{num(m.done)}/{num(total(lobby))} {unit(lobby)}</T>
                  </View>
                </View>
              );
            })}
          </Card>
          {here && <Leave onLeave={() => act(() => rpc('hifz_leave'))} />}
        </>
      )}
    </View>
  );
}

// What is sent is the reader's own word, so it is asked for with a promise first.
function MyProgress({ lobby, done, total, pages, num, send }: { lobby: Lobby; done: number; total: number; pages: number[]; num: (n: number) => string; send: (done: number) => void }) {
  const { c, t, data } = useApp();
  const field = useField();
  const marked = pages.filter(p => data.mushaf?.memorised?.[p]).length;
  // A surah already known from before starts filled in.
  const start = done || (lobby.kind === 's' ? data.mushaf?.surahs?.[lobby.num] : 0);
  const [text, setText] = useState(start ? String(start) : '');
  const [asking, setAsking] = useState(false);
  useEffect(() => { setText(start ? String(start) : ''); setAsking(false); }, [done]);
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
  // The chosen stretch of ayahs, by place in this lobby's list; without one, the open page is recited.
  const [range, setRange] = useState<[number, number] | null>(null);
  const sound = useRecitation();
  // A surah's lobby leaves out its neighbours on the same page.
  const ours = (x: number[]) => lobby.kind === 'p' || x[0] === lobby.num;
  const list: { ayah: [number, number]; at: number }[] = [];
  pages.forEach((p, i) => HIFZ?.ayahs[p - 1].forEach(x => {
    if (ours(x) && !list.some(y => y.ayah[0] === x[0] && y.ayah[1] === x[1])) list.push({ ayah: [x[0], x[1]], at: i });
  }));
  // The page turns with the recitation.
  const heardNow = sound.now ? `${sound.now.ayah[0]}:${sound.now.ayah[1]}` : '';
  useEffect(() => {
    const found = list.find(x => x.ayah.join(':') === heardNow);
    if (found) setAt(found.at);
  }, [heardNow]);
  const turn = (i: number) => { sound.stop(); setRange(null); setAt(i); };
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
  const heard = range ? list.slice(range[0], range[1] + 1).map(x => x.ayah) : HIFZ.ayahs[sheet - 1].filter(ours) as [number, number][];
  const ayahName = ([s, a]: [number, number]) => (lobby.kind === 'p' ? `${surah(s)} · ${num(a)}` : `${t('ayah')} ${num(a)}`);
  const choices = list.map((x, i) => ({ id: String(i), name: ayahName(x.ayah) }));
  const from = (v: string) => {
    const i = +v, page = list[i].at;
    let last = i;
    while (list[last + 1]?.at === page) last++;
    sound.stop(); setAt(page); setRange([i, range && range[1] >= i && list[range[1]].at >= page ? range[1] : last]);
  };
  const to = (v: string) => {
    const i = +v, first = range && range[0] <= i ? range[0] : i;
    sound.stop(); setAt(list[first].at); setRange([first, i]);
  };
  return (
    <View style={{ gap: 8 }}>
      <Card style={{ gap: 10 }}>
        <Select label={`${t('wholePage')} (${num(at + 1)}/${num(pages.length)})`} value={String(at)} options={pages.map((p, i) => ({ id: String(i), name: `${t('wholePage')} ${num(p)}` }))} onChange={v => turn(+v)} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Select label={t('fromAyah')} value={range ? String(range[0]) : ''} placeholder="—" options={choices} onChange={from} search={t('findWord')} anywhere />
          <Select label={t('toAyah')} value={range ? String(range[1]) : ''} placeholder="—" options={choices} onChange={to} search={t('findWord')} anywhere />
        </View>
      </Card>
      <View style={{ backgroundColor: '#FFFBEF', borderRadius: 8, borderWidth: 2, borderColor: '#B89B4F', padding: 5 }}>
        <View style={{ borderWidth: 1, borderColor: '#B89B4F', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 10 }}>
          <HifzPage n={sheet} ink="#14241D" rule="#E4D9B8" big={false} surah={surah} hidden={hidden} reveal={t('showLine')} />
        </View>
      </View>
      {sound.bar(true)}
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.card, borderRadius: 18, borderWidth: 1, borderColor: c.line }}>
        <Tool icon="chevron-left" label={t('prevOne')} off={!at} onPress={() => turn(at - 1)} />
        <Tool icon={hidden ? 'eye-outline' : 'eye-off-outline'} label={t(hidden ? 'showText' : 'hideText')} on={hidden} onPress={() => setHidden(!hidden)} />
        {sound.loopAyah}
        <Tool icon={sound.now ? 'stop-circle' : 'play-circle'} label={sound.now ? t('stopWord') : t('playWord')} on={!!sound.now} onPress={() => (sound.now ? sound.stop() : sound.play(heard))} />
        {sound.loopPage}
        <Tool icon={memorised[sheet] ? 'check-circle' : 'check-circle-outline'} label={t('memorisedWord')} on={!!memorised[sheet]} onPress={mark} />
        <Tool icon="chevron-right" label={t('nextOne')} off={at >= pages.length - 1} onPress={() => turn(at + 1)} />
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
