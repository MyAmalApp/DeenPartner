import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Cat, CATS, dayCount } from './compete';
import { localRpc } from './local';
import type { Data } from './store';

// Put the Project URL and publishable key in a file named .env (see README). Never use a secret key.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';
export const db: SupabaseClient | null = url && key ? createClient(url, key, { auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' } }) : null;

export type Group = { id: string; name: string; type: string; code: string; role: string; status: string; approval: boolean; versus: boolean; members: number; categories: Cat[] };
// total is null when that member hides it. place, hidden and group_total arrive after supabase/update.sql.
// A group takes 25 members, and 50 from level 5. Also enforced in supabase/update.sql.
export const memberLimit = (level?: number) => ((level ?? 1) >= 5 ? 50 : 25);
export type Row = { user_id: string; name: string; total: number | null; is_me: boolean; role: string; place?: number; hidden?: boolean; group_total?: number };
export type Milestone = { title: string; category: string; target: number; done: number; mine: number };

export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  // Without a database, groups run in test mode on this phone only.
  if (!db) return (await localRpc(fn, args ?? {})) as T;
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}
export type TeamRow = { id?: string; name: string; total: number | null; members: number; is_mine: boolean; district?: string; country?: string; place?: number; type?: string; level?: number };
// Needs supabase/update.sql. Until it is run, say so instead of showing the database's own error.
// type '' ranks every group together.
export async function groupRanking(type: string, scope: string, args: { p_category: string; p_from: string }) {
  try {
    return await rpc<TeamRow[]>('group_ranks', { p_type: type, p_scope: scope, ...args });
  } catch (e) {
    if (/group_ranks/.test((e as Error).message)) throw new Error('Run the update SQL in Supabase to see this ranking.');
    throw e;
  }
}
export async function signIn(name: string) {
  if (!db) return void (await rpc('set_name', { p_name: name }));
  const { data } = await db.auth.getSession();
  if (!data.session) {
    const { error } = await db.auth.signInAnonymously();
    if (error) throw new Error(error.message);
  }
  await rpc('set_name', { p_name: name });
}
export const hasSession = async () => !db || !!(await db.auth.getSession()).data.session;
// Sends daily totals only. Planner, prayers, deeds and reflections never leave the phone.
export function sync(data: Data, since = '') {
  const rows = Object.entries(data.days).filter(([day]) => day >= since).flatMap(([day, d]) => CATS.map(category => ({
    day, category, count: dayCount(d, category),
  })));
  return rpc('sync_activity', { p_rows: rows });
}
// Puts this person on the ranking. The hide choice is saved first, so hidden numbers are never shown.
export async function joinRanking(data: Data) {
  if (!data.place || !data.name.trim()) return;
  await signIn(data.name.trim());
  try {
    await rpc('set_hidden', { p_categories: data.hidden ?? [] });
  } catch (e) {
    if (!/set_hidden/.test((e as Error).message)) throw e;
    // Without the update SQL numbers cannot be hidden, so someone who hides stays off the public board.
    if (data.hidden?.length) { await rpc('leave_public'); throw new Error('Run the update SQL in Supabase to join the ranking with hidden numbers.'); }
  }
  await rpc('set_public', { p_country: data.place.country, p_district: data.place.district });
}
export async function deleteAccount() {
  if (!db) return AsyncStorage.removeItem('amalora.testGroups');
  if (!(await hasSession())) return;
  await rpc('delete_account');
  await db!.auth.signOut({ scope: 'local' });
}
