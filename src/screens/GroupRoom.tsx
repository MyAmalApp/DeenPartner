import { useCallback, useEffect, useState } from 'react';
import { Image, ScrollView, Share, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { db, Group, groupRanking, memberLimit, TeamRow, Milestone, Row, rpc, sync } from '../api';
import { CATS, Cat, PERIODS } from '../compete';
import { dayKey, offset, useApp } from '../store';
import { Bar, Card, Chip, Icon, IconName, Select, T, Tap } from '../ui';
import { BADGE_COLORS, BADGE_ICONS, LevelBadge, useMeaning } from '../badges';
import { ICONS } from '../badgeArt';
import { useField } from './Worship';
import { from, useAction } from './Groups';
import { Avatar } from './Board';
import { AddFriend } from './Friends';
import GroupRecord from './GroupRecord';
import { InviteFriends } from './Find';
import { Badge } from '../inbox';
import GroupChat, { useUnread } from './GroupChat';
import { GroupInfo, KINDS, kindKey, useCards } from './GroupCard';

type Versus = TeamRow;
type Page = 'ranking' | 'goal' | 'members' | 'chat' | 'more';
const PAGES: [Page, IconName][] = [['members', 'account-multiple'], ['chat', 'chat-outline'], ['ranking', 'podium'], ['goal', 'target'], ['more', 'cog-outline']];
const PAGE_KEY = { ranking: 'ranking', goal: 'goalTab', members: 'membersTab', chat: 'chatTab', more: 'moreTab' } as const;
const Line = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;
const num = (n: number) => Number(n).toLocaleString('en-US');

// A question with two clear answers, so nothing is removed by a single touch.
function Confirm({ text, yes, onYes, onNo }: { text: string; yes: string; onYes: () => void; onNo: () => void }) {
  const { c, t } = useApp();
  return (
    <View style={{ gap: 8, padding: 12, borderRadius: 14, borderWidth: 1.5, borderColor: c.gold }}>
      <T w="bold">{text}</T>
      <Line><Chip label={t('cancel')} on onPress={onNo} /><Chip label={yes} onPress={onYes} /></Line>
    </View>
  );
}

export default function GroupRoom() {
  const { c, t, data, go, group, openGroup, onBack, inbox } = useApp();
  const g = group as Group;
  const inset = useSafeAreaInsets();
  const field = useField();
  const { busy, error, run } = useAction();
  const admin = g.role === 'admin';
  // A co-admin can do the day-to-day things: requests, removing members, pinning and deleting messages.
  const staff = admin || g.role === 'co';
  const allowed = g.categories;
  const [page, setPage] = useState<Page>('members');
  const [opened, setOpened] = useState('');
  const unread = useUnread((group as Group).id, page === 'chat');
  const [picked, setCat] = useState<Cat>(allowed[0]);
  const cat = allowed.includes(picked) ? picked : allowed[0];
  const [period, setPeriod] = useState(2);
  const [rows, setRows] = useState<Row[]>([]);
  const [goals, setGoals] = useState<Milestone[] | null>(null);
  const [pending, setPending] = useState<{ user_id: string; name: string }[]>([]);
  const [versus, setVersus] = useState<Versus[]>([]);
  const [removing, setRemoving] = useState('');
  const [viewing, setViewing] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [goalCat, setGoalCat] = useState<Cat>(allowed[0]);
  const gCat = allowed.includes(goalCat) ? goalCat : allowed[0];
  const [saved, setSaved] = useState(false);

  const load = useCallback(() => run(async () => {
    await sync(data);
    setRows(await rpc<Row[]>('group_board', { p_group: g.id, p_category: cat, p_from: from(period) }));
    setGoals(await rpc<Milestone[]>('group_milestones', { p_group: g.id }));
    if (staff) setPending(await rpc('pending_members', { p_group: g.id }));
    setVersus(await groupRanking('', 'world', { p_category: cat, p_from: from(2) }).catch(() => rpc<Versus[]>('group_versus', { p_category: cat, p_from: from(2) })));
  }), [run, data, g.id, g.type, admin, staff, cat, period]);
  useEffect(() => { load(); const timer = setInterval(load, 30000); return () => clearInterval(timer); }, [load]);
  // Back goes to the members page first, then leaves the group.
  useEffect(() => {
    onBack.current = () => { if (page === 'members') return false; setPage('members'); return true; };
    return () => { onBack.current = null; };
  }, [page, onBack]);

  // Members page: what each person has counted, one number per category.
  const [since, setSince] = useState(2);
  const [counts, setCounts] = useState<Record<string, Partial<Record<Cat, number | null>>>>({});
  const [totals, setTotals] = useState<Partial<Record<Cat, number>>>({});
  const cats = allowed.join(',');
  useEffect(() => {
    if (page !== 'members') return;
    let live = true;
    run(async () => {
      await sync(data);
      const list = cats.split(',') as Cat[];
      const boards = await Promise.all(list.map(x => rpc<Row[]>('group_board', { p_group: g.id, p_category: x, p_from: from(since) })));
      const next: Record<string, Partial<Record<Cat, number | null>>> = {};
      boards.forEach((board, i) => board.forEach(r => { (next[r.user_id] ??= {})[list[i]] = r.total === null ? null : Number(r.total); }));
      if (live) { setCounts(next); setTotals(Object.fromEntries(list.map((x, i) => [x, Number(boards[i][0]?.group_total ?? boards[i].reduce((a, r) => a + Number(r.total), 0))]))); }
    });
    return () => { live = false; };
  }, [page, since, cats, g.id, data, run, rows.length]);
  // Quran pages and ayahs are different units, so only dhikr is added together.
  const dhikr = allowed.filter(x => x !== 'quran' && x !== 'ayahs');
  const dhikrOf = (m?: Partial<Record<Cat, number | null>>) => (dhikr.some(x => m?.[x] === null) ? null : dhikr.reduce((a, x) => a + (m?.[x] ?? 0), 0));
  const show = (n: number | null | undefined) => (n === null ? '🔒' : num(n ?? 0));
  const breakdown = (m?: Partial<Record<Cat, number | null>>) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {allowed.map(x => (
        <View key={x} style={{ flexGrow: 1, flexBasis: '30%', backgroundColor: c.soft, borderRadius: 10, paddingVertical: 6, alignItems: 'center' }}>
          <T size={11} color={c.muted}>{t(x)}{x === 'quran' ? ` (${t('uPages')})` : ''}</T>
          <T size={16} w="black">{show(m?.[x])}</T>
        </View>
      ))}
    </View>
  );

  const [detailsAt, setDetailsAt] = useState(0);
  const [badgeError, setBadgeError] = useState('');
  const [peek, setPeek] = useState('');
  const meaning = useMeaning();
  const info = useCards([g.id], `${detailsAt}|${rows.length}|${Number(rows[0]?.group_total ?? 0)}`)[g.id];
  const [about, setAbout] = useState<string | null>(null);
  const [kind, setKind] = useState(g.type);
  const [detailsSaved, setDetailsSaved] = useState(false);
  const [newName, setNewName] = useState(g.name);
  const saveDetails = () => run(async () => {
    const name = newName.trim().replace(/\s+/g, ' ');
    if (name !== g.name) {
      try { await rpc('rename_group', { p_group: g.id, p_name: name }); } catch (e) {
        throw /rename_group/.test((e as Error).message) ? new Error(t('renameNeedSql')) : e;
      }
    }
    await rpc('set_group_info', { p_group: g.id, p_type: kind, p_description: about ?? info?.description ?? '' });
    openGroup({ ...g, name, type: kind });
    setDetailsSaved(true); setDetailsAt(n => n + 1);
  });

  const [showCard, setShowCard] = useState(false);

  // Tapping says what it stands for; an open one is also saved.
  const pick = (x: { level: number; en: string[]; bn: string[] }, level: number, icon: string | null, color: number | null) => {
    setBadgeError('');
    if (x.level > level) return setPeek(`🔒 ${meaning(x)}\n${t('opensAt')} ${x.level}`);
    setPeek(meaning(x));
    run(async () => {
      try { await rpc('set_group_badge', { p_group: g.id, p_icon: icon, p_color: color }); } catch (e) {
        const m = (e as Error).message;
        return setBadgeError(/set_group_badge/.test(m) ? t('newNeedSql') : m);
      }
      setDetailsAt(n => n + 1);
    });
  };

  const goal = goals?.[0];
  const left = goal ? Math.max(0, goal.target - Number(goal.done)) : 0;
  const pct = goal ? Math.min(100, Math.floor((Number(goal.done) / goal.target) * 100)) : 0;
  const sum = Number(rows[0]?.group_total ?? rows.reduce((a, r) => a + Number(r.total), 0));
  const top = Math.max(0, ...rows.map(r => Number(r.total)));
  // The database sends each place, so hidden numbers keep their rank.
  const rankOf = (r: Row) => Number(r.place ?? rows.filter(x => Number(x.total) > Number(r.total)).length + 1);
  const me = rows.find(r => r.is_me);
  // Only the person directly above, and only if their number is not hidden.
  const above = me ? rows.filter(r => rankOf(r) < rankOf(me)).sort((a, b) => rankOf(b) - rankOf(a))[0]?.total ?? undefined : undefined;
  const invite = () => { Share.share({ message: `${t('joinMsg')} "${g.name}": ${g.code}` }).catch(() => {}); };
  const unit = (x: string) => t(x === 'quran' ? 'uPages' : x === 'ayahs' ? 'uAyahs' : 'uTimes');
  const catOptions = (list: Cat[]) => list.map(x => ({ id: x, name: t(x) }));
  const count = () => go('worship', cat === 'ayahs' ? 'quran' : (cat as 'zikr'));

  const save = () => run(async () => {
    const target = Number(amount.replace(/[^0-9]/g, ''));
    if (!(target >= 10 && target <= 100000000)) throw new Error(t('targetRange'));
    await rpc('add_milestone', { p_group: g.id, p_title: title.trim().length >= 2 ? title : `${t(gCat)} ${t('goalTab')}`, p_category: gCat, p_target: target, p_starts: dayKey(offset(0)) });
    setTitle(''); setAmount(''); setSaved(true);
    setGoals(await rpc<Milestone[]>('group_milestones', { p_group: g.id }));
  });

  const invitation = !!db && (
    <Card>
      <T color={c.muted}>{t('inviteCode')}</T>
      <T selectable size={24} w="black" style={{ letterSpacing: 3 }}>{g.code}</T>
      <Chip label={t('sendInvite')} on onPress={invite} />
    </Card>
  );
  const filters = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'flex-start' }}>
      <Select label={t('category')} value={cat} options={catOptions(allowed)} onChange={setCat} />
      <Select label={t('range')} value={PERIODS[period]} options={PERIODS.slice(0, 3).map(x => ({ id: x, name: t(x) }))} onChange={x => setPeriod(PERIODS.indexOf(x))} />
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      {/* Fixed header: the group and its target stay visible on every page. */}
      <View style={{ backgroundColor: c.hero[1], paddingTop: inset.top + 10, paddingBottom: 14 }}>
        <View style={{ width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 16, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Tap label="Back" onPress={() => openGroup(null)} style={{ width: 40, height: 40, justifyContent: 'center' }}><Icon name="arrow-left" color="#fff" /></Tap>
            {!!info && <Tap label={t('badgeWord')} onPress={() => setShowCard(!showCard)} style={{ marginRight: 4 }}><LevelBadge level={info.level} size={46} icon={info.icon} color={info.color} /></Tap>}
            <Tap label={t('groupDetails')} accessibilityState={{ expanded: showCard }} onPress={() => setShowCard(!showCard)} style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <T size={19} w="black" color="#fff" numberOfLines={1} style={{ flexShrink: 1 }}>{g.name}</T>
                <Icon name={showCard ? 'chevron-up' : 'information-outline'} size={18} color="#E9CD85" />
              </View>
              <T size={11} color="#B9D5C8">{info ? `${t('levelWord')} ${info.level} · ` : ''}{t(kindKey(g.type))} · {rows.length || g.members}/{memberLimit(info?.level)} {t('membersWord')}{staff ? ` · ${t(admin ? 'adminWord' : 'coWord')}` : ''}</T>
            </Tap>
            <Tap label={t('refresh')} onPress={load} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><Icon name={busy ? 'progress-clock' : 'refresh'} color="#fff" /></Tap>
          </View>
          {/* The chat needs the room, so the target is left out there. */}
          {page === 'chat' ? null : goal ? (
            <Tap label={t('goalTab')} onPress={() => setPage('goal')} style={{ gap: 8 }}>
              <View>
                <T size={12} w="bold" color="#E9CD85">{t('goalSentence')}</T>
                <T size={21} w="black" color="#fff">{num(goal.target)} {unit(goal.category)} · {t(goal.category as Cat)}</T>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {([['done', goal.done], ['remaining', left], ['yourPart', goal.mine]] as const).map(([k, v]) => (
                  <View key={k} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 12, paddingVertical: 6, alignItems: 'center' }}>
                    <T size={11} color="#D5E8DF">{t(k)}</T>
                    <T size={17} w="black" color="#fff">{num(v)}</T>
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1 }}><Bar value={Number(goal.done)} max={goal.target} /></View>
                <T size={12} w="black" color="#fff">{pct}%</T>
              </View>
              {!left && <T w="black" color="#E9CD85">{t('goalDone')}</T>}
            </Tap>
          ) : (
            <Tap onPress={() => setPage('goal')}><T color="#B9D5C8">{goals ? t(admin ? 'setFirstGoal' : 'noGoals') : '…'}</T></Tap>
          )}
        </View>
      </View>

      {page === 'chat' ? <GroupChat group={g.id} staff={staff} /> : <ScrollView key={page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        contentContainerStyle={{ width: '100%', maxWidth: 600, alignSelf: 'center', padding: 16, gap: 14 }}>
        {!db && <T w="bold" color={c.goldText}>{t('testMode')}</T>}
        {showCard && (
          <Card style={{ borderColor: c.gold, borderWidth: 1.5 }}>
            {info ? <GroupInfo info={info} /> : <T color={c.goldText}>{t('cardNeedSql')}</T>}
            <Chip label={t('hideDetails')} onPress={() => setShowCard(false)} />
          </Card>
        )}
        {!!error && <T w="bold" color={c.goldText}>{error}</T>}
        {pending.length > 0 && page !== 'members' && (
          <Tap onPress={() => setPage('members')} style={{ padding: 12, borderRadius: 14, backgroundColor: c.goldSoft }}><T w="black" color={c.goldText}>{t('requests')}: {pending.length} →</T></Tap>
        )}

        {page === 'ranking' && <>
          {filters}
          {cat === 'quran' && <T size={12} color={c.muted}>{t('quranPages')}</T>}
          {me && (
            <Card style={{ borderColor: c.gold, borderWidth: 1.5 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View><T color={c.muted}>{t('rank')}</T><T size={30} w="black">{rankOf(me)}<T size={14} color={c.muted}> / {rows.length}</T></T></View>
                <View style={{ alignItems: 'flex-end' }}><T color={c.muted}>{t('yourScore')}</T><T size={30} w="black" color={c.green}>{num(Number(me.total))}</T></View>
              </View>
              {above !== undefined && <T w="bold" color={c.goldText}>{num(Number(above) - Number(me.total) + 1)} {t('toPass')}</T>}
              <Chip label={t('countNow')} on onPress={count} />
            </Card>
          )}
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="black">{t('leaderboard')}</T><T w="bold" color={c.gold}>{t('total')} {num(sum)}</T></View>
            {rows.map(r => {
              const n = Number(r.total), place = rankOf(r), secret = r.total === null;
              return (
                <View key={r.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: r.is_me ? c.soft : 'transparent' }}>
                  <Avatar e={{ key: r.user_id, name: r.name, score: secret ? null : n, rank: place }} size={44} />
                  <View style={{ flex: 1, gap: 5 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                      <T w="bold" numberOfLines={1} style={{ flex: 1 }}>{r.name}{r.is_me ? ` (${t('you')})` : ''}</T>
                      <T size={secret ? 13 : 16} w="black" color={secret ? c.muted : c.green}>{secret ? `🔒 ${t('hiddenWord')}` : num(n)}</T>
                    </View>
                    <Bar value={n} max={top} />
                    {sum > 0 && !secret && <T size={11} color={c.muted}>{Math.round((n / sum) * 100)}% {t('ofTotal')}</T>}
                  </View>
                </View>
              );
            })}
            <T size={12} color={c.muted}>{t('activityOnly')}{period === 1 ? ` ${t('weekSat')}` : ''}</T>
          </Card>
          {rows.length === 1 && invitation}
          {versus.length > 0 && (
            <Card>
              <T w="black">{t('groupRank')} · {t('thisMonthCol')}</T>
              {versus.map((r, i) => (
                <Tap key={i} label={`View ${r.name}`} onPress={() => setViewing(viewing === r.id ? '' : r.id ?? '')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 14, backgroundColor: r.is_mine ? c.soft : 'transparent' }}>
                  <T w="bold" color={c.muted} style={{ width: 24 }}>{r.place ?? versus.filter(x => Number(x.total) > Number(r.total)).length + 1}</T>
                  <View style={{ flex: 1 }}><T w="bold">{r.name}</T><T size={11} color={c.muted}>{r.members} {t('membersWord')}</T></View>
                  <T size={16} w="black" color={c.green}>{r.total === null ? `🔒 ${t('hiddenWord')}` : num(r.total)}</T>
                </Tap>
              ))}
              <T size={12} color={c.muted}>{t('monthlyNote')}</T>
            </Card>
          )}
          {!!viewing && viewing !== g.id && <GroupRecord key={viewing} id={viewing} />}
          <GroupRecord id={g.id} />
        </>}

        {page === 'goal' && <>
          {!!goals?.length && (
            <Card>
              <T w="black">{t('groupGoals')}</T>
              {goals.map((x, i) => (
                <View key={i} style={{ gap: 6 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <T w="bold" style={{ flex: 1 }}>{x.title}</T>
                    {i === 0 && <T size={11} w="black" color={c.gold}>{t('current')}</T>}
                  </View>
                  <Bar value={Number(x.done)} max={x.target} />
                  <T size={12} color={c.muted}>{t(x.category as Cat)} · {t('done')} {num(x.done)} / {num(x.target)} {unit(x.category)} · {t('yourPart')}: {num(x.mine)}</T>
                </View>
              ))}
              {left > 0 && rows.length > 1 && <T size={12} color={c.goldText}>{t('perMember')}: {num(Math.ceil(left / rows.length))}</T>}
              <Chip label={t('countNow')} on onPress={count} />
            </Card>
          )}
          {!goals?.length && !admin && <T color={c.muted}>{t('noGoals')}</T>}
          {admin && (
            <Card>
              <T w="black">{t('setGoal')}</T>
              <Select label={t('category')} value={gCat} options={catOptions(allowed)} onChange={setGoalCat} />
              <TextInput {...field} value={amount} onChangeText={v => { setAmount(v); setSaved(false); }} placeholder={t('goalAmount')} keyboardType="number-pad" maxLength={9} />
              <Line>{(gCat === 'quran' ? [100, 604, 1000] : gCat === 'ayahs' ? [1000, 6236, 10000] : [1000, 10000, 100000]).map(n => <Chip key={n} label={num(n)} on={amount === String(n)} onPress={() => { setAmount(String(n)); setSaved(false); }} />)}</Line>
              <TextInput {...field} value={title} onChangeText={setTitle} placeholder={t('goalName')} maxLength={60} />
              <Chip label={busy ? '…' : t('newGoal')} on onPress={save} />
              {saved && <T w="bold" color={c.green}>{t('goalSaved')}</T>}
              <T size={12} color={c.muted}>{t('goalNote')}</T>
            </Card>
          )}
        </>}

        {page === 'members' && <>
          {pending.length > 0 && (
            <Card style={{ borderColor: c.gold }}>
              <T w="black" color={c.goldText}>{t('requests')} ({pending.length})</T>
              {pending.map(p => (
                <View key={p.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T w="bold" style={{ flex: 1 }}>{p.name}</T>
                  {[true, false].map(ok => <Chip key={String(ok)} label={t(ok ? 'accept' : 'decline')} on={ok} onPress={() => run(async () => {
                    await rpc('decide_member', { p_group: g.id, p_user: p.user_id, p_accept: ok });
                    setPending(list => list.filter(x => x.user_id !== p.user_id));
                    inbox.reload();
                    setRows(await rpc<Row[]>('group_board', { p_group: g.id, p_category: cat, p_from: from(period) }));
                  })} />)}
                </View>
              ))}
            </Card>
          )}
          {!!info?.description && <Card><T style={{ lineHeight: 21 }}>{info.description}</T></Card>}
          <View style={{ flexDirection: 'row' }}><Select label={t('range')} value={PERIODS[since]} options={PERIODS.slice(0, 3).map(x => ({ id: x, name: t(x) }))} onChange={x => setSince(PERIODS.indexOf(x))} /></View>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T w="black">{t('groupTotal')}</T>
              {dhikr.length > 0 && <T w="black" color={c.gold}>{t('dhikrTotal')} {show(dhikrOf(totals))}</T>}
            </View>
            {breakdown(totals)}
          </Card>
          <Card>
            <T w="black">{t('membersTab')} ({rows.length})</T>
            {[...rows].sort((a, b) => a.name.localeCompare(b.name)).map(r => (
              <View key={r.user_id} style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
                  <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}><T w="black" color={c.green}>{r.name.slice(0, 1).toUpperCase()}</T></View>
                  <View style={{ flex: 1 }}><T w="bold">{r.name}{r.is_me ? ` (${t('you')})` : ''}</T>{(r.role === 'admin' || r.role === 'co') && <T size={11} color={r.role === 'co' ? c.green : c.gold} w="bold">{t(r.role === 'admin' ? 'adminWord' : 'coWord')}</T>}</View>
                  {dhikr.length > 0 && <View style={{ alignItems: 'flex-end' }}><T size={11} color={c.muted}>{t('total')}</T><T size={17} w="black" color={c.green}>{show(dhikrOf(counts[r.user_id]))}</T></View>}
                  <Tap label={`${t(opened === r.user_id ? 'hideDetails' : 'viewDetails')} ${r.name}`} accessibilityState={{ expanded: opened === r.user_id }} onPress={() => setOpened(opened === r.user_id ? '' : r.user_id)} style={{ minHeight: 36, paddingHorizontal: 10, borderRadius: 18, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}>
                    <T size={12} w="bold" color={c.green}>{t(opened === r.user_id ? 'hideDetails' : 'viewDetails')}</T>
                  </Tap>
                  {!r.is_me && <AddFriend userId={r.user_id} name={r.name} />}
                  {(admin ? r.role !== 'admin' : staff && r.role === 'member') && !r.is_me && (
                    <Tap label={`Manage ${r.name}`} onPress={() => setRemoving(removing === r.user_id ? '' : r.user_id)} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><Icon name="dots-vertical" color={c.muted} /></Tap>
                  )}
                </View>
                {opened === r.user_id && breakdown(counts[r.user_id])}
                {removing === r.user_id && admin && <Line><Chip label={t(r.role === 'co' ? 'coDrop' : 'coMake')} onPress={() => run(async () => {
                  const role = r.role === 'co' ? 'member' : 'co';
                  try { await rpc('set_member_role', { p_group: g.id, p_user: r.user_id, p_role: role }); } catch (e) {
                    throw /set_member_role/.test((e as Error).message) ? new Error(t('newNeedSql')) : e;
                  }
                  setRows(list => list.map(x => (x.user_id === r.user_id ? { ...x, role } : x))); setRemoving('');
                })} /></Line>}
                {removing === r.user_id && <Confirm text={`${r.name}: ${t('removeAsk')}`} yes={t('remove')} onNo={() => setRemoving('')} onYes={() => run(async () => {
                  await rpc('decide_member', { p_group: g.id, p_user: r.user_id, p_accept: false });
                  setRows(list => list.filter(x => x.user_id !== r.user_id)); setRemoving('');
                })} />}
              </View>
            ))}
          </Card>
          <InviteFriends group={g.id} members={rows.map(x => x.user_id)} />
          {invitation}
        </>}

        {page === 'more' && <>
          {admin && !!info && (
            <Card>
              <T w="black">{t('badgeWord')}</T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <LevelBadge level={info.level} size={88} icon={info.icon} color={info.color} />
                <T size={12} color={c.muted} style={{ flex: 1 }}>{t('badgePick')}</T>
              </View>
              {!!peek && <View style={{ padding: 10, borderRadius: 12, backgroundColor: c.goldSoft }}><T size={13} w="bold" color={c.goldText}>{peek}</T></View>}
              <Line>{BADGE_ICONS.map(x => {
                const locked = x.level > info.level;
                return (
                  <Tap key={x.id} label={`${t('badgeWord')} ${x.id}`} accessibilityState={{ selected: info.icon === x.id }} onPress={() => pick(x, info.level, info.icon === x.id ? null : x.id, info.color ?? null)}
                    style={{ width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#15503D', borderWidth: info.icon === x.id ? 3 : 0, borderColor: c.gold }}>
                    <Image source={{ uri: ICONS[x.id] }} style={{ width: 34, height: 34, opacity: locked ? 0.25 : 1 }} />
                    {locked && <View style={{ position: 'absolute' }}><Icon name="lock" size={18} color="#fff" /></View>}
                  </Tap>
                );
              })}</Line>
              <Line>{BADGE_COLORS.map((x, i) => (
                <Tap key={x.hex} label={`${t('badgeColor')} ${i + 1}`} accessibilityState={{ selected: info.color === i }} onPress={() => pick(x, info.level, info.icon ?? null, info.color === i ? null : i)}
                  style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: x.hex, borderWidth: info.color === i ? 3 : 0, borderColor: c.gold, alignItems: 'center', justifyContent: 'center' }}>
                  {x.level > info.level && <Icon name="lock" size={16} color="#fff" />}
                </Tap>
              ))}</Line>
              {!!badgeError && <T size={12} w="bold" color={c.goldText}>{badgeError}</T>}
            </Card>
          )}
          {admin && !!info && (
            <Card>
              <T w="black">{t('groupDetails')}</T>
              <T size={11} w="bold" color={c.muted}>{t('groupNameLabel')}</T>
              <TextInput {...field} accessibilityLabel={t('groupNameLabel')} value={newName} onChangeText={v => { setNewName(v); setDetailsSaved(false); }} maxLength={40} />
              <Select label={t('groupKind')} value={kind} options={KINDS.map(x => ({ id: x as string, name: t(kindKey(x)) }))} onChange={x => { setKind(x); setDetailsSaved(false); }} />
              <TextInput {...field} value={about ?? info.description} onChangeText={v => { setAbout(v); setDetailsSaved(false); }} placeholder={t('aboutGroup')} maxLength={150} multiline />
              <Chip on label={busy ? '…' : t('saveDetails')} onPress={saveDetails} />
              {detailsSaved && <T w="bold" color={c.green}>{t('detailsSaved')}</T>}
            </Card>
          )}
          {admin && (
            <Card>
              <T w="black">{t('adminSettings')}</T>
              <T size={12} color={c.muted}>{t('chooseCats')}</T>
              <Line>{CATS.map(x => <Chip key={x} on={allowed.includes(x)} label={`${allowed.includes(x) ? '✓ ' : ''}${t(x)}`} onPress={() => run(async () => {
                const next = CATS.filter(y => (y === x ? !allowed.includes(x) : allowed.includes(y)));
                if (!next.length) return;
                await rpc('set_group_categories', { p_group: g.id, p_categories: next });
                openGroup({ ...g, categories: next });
              })} />)}</Line>
              <Select label={t('whoJoins')} value={g.approval ? 'ask' : 'open'} options={[{ id: 'open', name: t('joinOpen') }, { id: 'ask', name: t('joinAsk') }]} onChange={x => run(async () => {
                await rpc('set_group_options', { p_group: g.id, p_approval: x === 'ask', p_versus: g.versus });
                openGroup({ ...g, approval: x === 'ask' });
              })} />
            </Card>
          )}
          <Card>
            {leaving
              ? <Confirm text={t('leaveAsk')} yes={t('leave')} onNo={() => setLeaving(false)} onYes={() => run(async () => { await rpc('leave_group', { p_group: g.id }); openGroup(null); })} />
              : <Chip label={t('leave')} onPress={() => setLeaving(true)} />}
          </Card>
        </>}
      </ScrollView>}

      <View style={{ flexDirection: 'row', backgroundColor: c.card, borderTopWidth: 1, borderColor: c.line, paddingTop: 8, paddingBottom: Math.max(8, inset.bottom) }}>
        {PAGES.map(([id, icon]) => (
          <Tap key={id} accessibilityRole="tab" accessibilityState={{ selected: id === page }} label={t(PAGE_KEY[id])} onPress={() => setPage(id)} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
            <View style={{ paddingHorizontal: 16, paddingVertical: 4, borderRadius: 16, backgroundColor: id === page ? c.soft : 'transparent' }}><Icon name={icon} size={23} color={id === page ? c.green : c.muted} /></View>
            {id === 'chat' && <Badge count={unread} style={{ position: 'absolute', top: -4, left: '56%' }} />}
            {id === 'members' && <Badge count={pending.length} style={{ position: 'absolute', top: -4, left: '56%' }} />}
            <T size={11} w={id === page ? 'black' : 'med'} color={id === page ? c.green : c.muted}>{t(PAGE_KEY[id])}</T>
          </Tap>
        ))}
      </View>
    </View>
  );
}
