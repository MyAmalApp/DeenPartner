// Test mode: the same calls as the database, kept on this phone. Only you are a member, and no data is invented.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AYAHS } from './data';

type Goal = { title: string; category: string; target: number; starts: string };
type LocalGroup = { id: string; name: string; type: string; description?: string; approval: boolean; versus: boolean; categories?: string[]; goals: Goal[] };
type Activity = { day: string; category: string; count: number };
type State = { chat?: { id: number; group: string; body: string; at: string }[]; name: string; groups: LocalGroup[]; rows: Activity[]; place?: { country: string; district: string; joined: string }; hideRecord?: boolean; photo?: string | null; alias?: string | null; aliasMonth?: string; tour?: { entered: string[]; kahf: boolean; base: number } };
const KEY = 'amalora.testGroups';

export async function localRpc(fn: string, a: Record<string, any>): Promise<unknown> {
  const s: State = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{"name":"","groups":[],"rows":[]}');
  const one = (category: string, from: string) => s.rows.filter(r => r.category === category && r.day >= from).reduce((n, r) => n + r.count, 0);
  const sum = (category: string, from: string): number => (category === 'all' ? one('istighfar', from) + one('durood', from) + one('zikr', from) + one('quran', from) * 100 + one('ayahs', from) * 10 : one(category, from));
  const group = s.groups.find(g => g.id === a.p_group);
  let out: unknown = null;
  if (fn === 'set_name') s.name = a.p_name;
  else if (fn === 'sync_activity') s.rows = a.p_rows;
  else if (fn === 'create_group') {
    if (s.groups.length) throw new Error('You can be in only one group. Leave it first.');
    if (String(a.p_name).trim().length < 2) throw new Error('Enter a group name');
    const id = `local-${Date.now()}`;
    s.groups.push({ id, name: a.p_name.trim(), type: a.p_type, approval: false, versus: false, goals: [] });
    out = id;
  } else if (fn === 'join_group') throw new Error('Joining with a code works after the database is connected');
  else if (fn === 'my_groups') out = s.groups.map(g => ({ ...g, categories: g.categories ?? ['istighfar', 'durood', 'zikr', 'quran', 'ayahs'], code: '', role: 'admin', status: 'active', members: 1 }));
  else if (fn === 'group_board') out = [{ user_id: 'me', name: s.name, total: sum(a.p_category, a.p_from), is_me: true, role: 'admin' }];
  else if (fn === 'pending_members' || fn === 'search_groups' || fn === 'my_invites') out = [];
  else if (fn === 'group_versus') out = s.groups.filter(g => g.versus && (a.p_category === 'all' || (g.categories?.includes(a.p_category) ?? true))).map(g => ({ name: g.name, total: sum(a.p_category, a.p_from), members: 1, is_mine: true }));
  // Test mode only has you in the group. The full word list lives in the database.
  else if (fn === 'set_group_badge') Object.assign(group ?? {}, { icon: a.p_icon, color: a.p_color });
  else if (fn === 'group_badges') out = (s.groups as any[]).filter(g => (g.icon || g.color != null) && a.p_ids.includes(g.id)).map(g => ({ id: g.id, icon: g.icon, color: g.color }));
  else if (fn === 'pin_message') (s as any).pin = a.p_id;
  else if (fn === 'pinned_message') out = (s.chat ?? []).filter(m => m.id === (s as any).pin && m.group === a.p_group).map(m => ({ id: m.id, name: s.name, body: m.body }));
  else if (fn === 'group_chat' || fn === 'group_feed') out = (s.chat ?? []).filter(m => m.group === a.p_group).map(m => ({ id: m.id, user_id: 'me', name: s.name, body: m.body, sent_at: m.at, is_me: true, can_delete: true }));
  else if (fn === 'send_message') (s.chat ??= []).push({ id: Date.now(), group: a.p_group, at: new Date().toISOString(), body: String(a.p_body).trim().slice(0, 500).replace(/\S*(fuck|shit|bitch|মাদারচোদ|খানকি|হারামি)\S*/gi, '***') });
  else if (fn === 'delete_message') s.chat = (s.chat ?? []).filter(m => m.id !== a.p_id);
  else if (fn === 'rename_group') Object.assign(group ?? {}, { name: String(a.p_name).trim().slice(0, 40) });
  else if (fn === 'khatm_state') { const k = ((s as any).khatm ??= {})[a.p_group] ??= { active: false, finished: 0, parts: [] }; out = k; }
  else if (fn === 'start_khatm') Object.assign(((s as any).khatm ??= {})[a.p_group] ??= { finished: 0 }, { active: true, parts: [] });
  else if (/^(cancel_khatm|take_para|drop_para|set_para)$/.test(fn)) {
    const k = (s as any).khatm?.[a.p_group];
    if (!k?.active) throw new Error('No khatm is running');
    const at = k.parts.findIndex((x: any) => x.para === a.p_para);
    if (fn === 'cancel_khatm') Object.assign(k, { active: false, parts: [] });
    else if (fn === 'take_para') { if (at >= 0) throw new Error('Someone already took that para'); if (k.parts.filter((x: any) => !x.done).length >= 5) throw new Error('Finish one of your paras first'); k.parts.push({ para: a.p_para, name: s.name, mine: true, done: false, pct: 0 }); }
    else if (fn === 'drop_para') { if (at >= 0 && !k.parts[at].done) k.parts.splice(at, 1); }
    else { if (at < 0) throw new Error('That para is not yours'); Object.assign(k.parts[at], { pct: a.p_pct, done: a.p_pct === 100 }); if (k.parts.filter((x: any) => x.done).length === 30) Object.assign(k, { active: false, finished: k.finished + 1, parts: [] }); }
  } else if (fn === 'create_poll') {
    const options = (a.p_options as string[]).map(x => x.trim()).filter(Boolean);
    if (String(a.p_question).trim().length < 3) throw new Error('Write a question');
    if (options.length < 2) throw new Error('Give 2 to 4 choices');
    ((s as any).polls ??= []).unshift({ id: Date.now(), group: a.p_group, question: String(a.p_question).trim(), options, votes: options.map(() => 0), mine: null, open: true });
  } else if (fn === 'poll_list') out = ((s as any).polls ?? []).filter((p: any) => p.group === a.p_group).slice(0, 6);
  else if (fn === 'vote_poll') { const p = (s as any).polls?.find((x: any) => x.id === a.p_id); if (p?.open) { p.mine = a.p_choice; p.votes = p.options.map((_: string, i: number) => (i + 1 === a.p_choice ? 1 : 0)); } }
  else if (fn === 'end_poll') { const all = (s as any).polls ?? []; if (a.p_remove) (s as any).polls = all.filter((x: any) => x.id !== a.p_id); else all.filter((x: any) => x.id === a.p_id).forEach((x: any) => (x.open = false)); }
  else if (fn === 'set_group_info') Object.assign(group ?? {}, { type: a.p_type, description: String(a.p_description ?? '').trim().slice(0, 150) });
  else if (fn === 'group_cards') out = s.groups.filter(g => a.p_ids.includes(g.id)).map(g => {
    const points = s.rows.reduce((n, r) => n + (r.category === 'quran' ? r.count * 10 : r.count), 0);
    return { id: g.id, name: g.name, type: g.type, description: g.description ?? '', points, level: Math.min(50, Math.floor((1 + Math.sqrt(1 + points / 125)) / 2)), members: 1, approval: g.approval, district: s.place?.district ?? null };
  });
  else if (fn === 'has_overall') out = true;
  else if (fn === 'group_ranks') out = s.groups.filter(g => (!a.p_type || g.type === a.p_type) && (a.p_category === 'all' || (g.categories?.includes(a.p_category) ?? true)) && (a.p_scope === 'world' || s.place))
    .map(g => ({ id: g.id, name: g.name, type: g.type, total: sum(a.p_category, a.p_from), members: 1, is_mine: true, district: s.place?.district, country: s.place?.country }));
  else if (fn === 'group_record') {
    const of = s.groups.find(g => g.id === a.p_group);
    out = of ? (of.categories ?? ['istighfar', 'durood', 'zikr', 'quran', 'ayahs']).map(category => {
      const total = sum(category, '2000-01-01'), month = sum(category, a.p_month);
      return { name: of.name, code: '', approval: false, joined: true, admin: true, shown: !(of as { hideRecord?: boolean }).hideRecord, members: 1, since: null, category, this_month: month, best: month, best_month: month ? a.p_month : null, total };
    }) : [];
  }
  else if (fn === 'set_record_shown') s.hideRecord = !a.p_show;
  else if (fn === 'set_group_record_shown') Object.assign(group ?? {}, { hideRecord: !a.p_show });
  else if (fn === 'tournament_state') { const n = new Date(Date.now() + 6 * 3600000), d = n.getUTCDay(), h = n.getUTCHours(); out = [{ week: 'test', open: (d === 4 && h >= 18) || (d === 5 && h < 18), done: 'none', kahf: !!s.tour?.kahf }]; }
  else if (fn === 'join_tournament') s.tour = { entered: [...(s.tour?.entered ?? []), a.p_group], kahf: !!s.tour?.kahf, base: s.tour?.base ?? ['istighfar', 'durood', 'zikr'].reduce((n, x) => n + sum(x, '2000-01-01'), 0) };
  else if (fn === 'set_kahf') { if (s.tour) s.tour.kahf = a.p_done; }
  else if (fn === 'tournament_divisions') out = a.p_week === 'none' ? [] : s.groups.filter(g => s.tour?.entered.includes(g.id)).map(g => ({ group_id: g.id, name: g.name, place: 1, is_mine: true, big: false, kahf: s.tour!.kahf ? 1 : 0,
    points: Math.max(0, ['istighfar', 'durood', 'zikr'].reduce((n, x) => n + sum(x, '2000-01-01'), 0) - s.tour!.base) + (s.tour!.kahf ? 2000 : 0) }));
  else if (fn === 'tournament_badges') out = [];
  else if (fn === 'person_record') out = ['istighfar', 'durood', 'zikr', 'quran', 'ayahs'].map(category => {
    const month = sum(category, a.p_month);
    return { name: s.name, category, this_month: month, best: month, best_month: month ? a.p_month : null, total: sum(category, '2000-01-01'), shown: !s.hideRecord };
  });
  else if (fn === 'group_milestones') out = (group?.goals ?? []).map(g => ({ ...g, done: sum(g.category, g.starts), mine: sum(g.category, g.starts) })).reverse();
  else if (fn === 'add_milestone') {
    if (String(a.p_title).trim().length < 2) throw new Error('Enter a milestone name');
    group?.goals.push({ title: a.p_title.trim(), category: a.p_category, target: a.p_target, starts: a.p_starts });
  } else if (fn === 'set_group_options') Object.assign(group ?? {}, { approval: a.p_approval, versus: a.p_versus });
  else if (fn === 'set_group_categories') Object.assign(group ?? {}, { categories: a.p_categories });
  else if (fn === 'leave_group') s.groups = s.groups.filter(g => g.id !== a.p_group);
  else if (fn === 'set_public') { const n = new Date(); s.place = { country: a.p_country, district: a.p_district, joined: s.place?.joined ?? `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}` }; }
  else if (fn === 'set_alias') {
    const name = String(a.p_alias ?? '').trim() || null, month = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 7);
    if (name !== (s.alias ?? null)) {
      if (s.aliasMonth === month) throw new Error('ALIAS_MONTH');
      if (name && name.length < 2) throw new Error('ALIAS_BAD');
      s.alias = name; s.aliasMonth = month;
    }
  }
  else if (fn === 'set_photo') s.photo = a.p_photo;
  else if (fn === 'my_profile') out = { alias: s.alias ?? null, photo: s.photo ?? null, can_change: s.aliasMonth !== new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 7) };
  else if (fn === 'photos') out = s.photo && a.p_ids.includes('me') ? [{ user_id: 'me', photo: s.photo }] : [];
  else if (/^hifz_/.test(fn)) {
    const month = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 7);
    const x = s as any, mine = x.lobby?.month === month ? x.lobby : null;
    const total = (kind: string, n: number) => (kind === 'p' ? (n === 30 ? 25 : n === 29 ? 24 : n === 1 ? 21 : 20) : AYAHS[n - 1]);
    if (fn === 'hifz_mine') out = mine ? { kind: mine.kind, num: mine.num, done: mine.done } : null;
    else if (fn === 'hifz_counts') out = mine ? [{ kind: mine.kind, num: mine.num, members: 1 }] : [];
    else if (fn === 'hifz_join') { if (mine) throw new Error('HIFZ_ONE'); x.lobby = { month, kind: a.p_kind, num: a.p_num, done: 0 }; }
    else if (fn === 'hifz_leave') delete x.lobby;
    else if (fn === 'hifz_progress') { if (!mine) throw new Error('Join a lobby first'); mine.done = Math.max(0, Math.min(a.p_done, total(mine.kind, mine.num))); }
    else out = mine && mine.kind === a.p_kind && mine.num === a.p_num ? [{ user_id: 'me', name: s.alias || s.name, done: mine.done, finished: mine.done === total(mine.kind, mine.num), is_me: true, place: 1 }] : [];
  }
  else if (fn === 'leave_public') delete s.place;
  else if (fn === 'my_public') out = s.place ? [s.place] : [];
  else if (fn === 'public_board') {
    const since = s.place && s.place.joined > a.p_from ? s.place.joined : a.p_from;
    const total = sum(a.p_category, since);
    out = s.place ? [{ user_id: 'me', name: s.alias || s.name, district: s.place.district, total, is_me: true, place: 1 }] : [];
  }
  await AsyncStorage.setItem(KEY, JSON.stringify(s));
  return out;
}
