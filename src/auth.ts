import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { db, rpc } from './api';

// Google sign-in goes through Supabase. A guest who adds Google keeps the same account and all records.
export const canGoogle = !!db;
export type Who = { signedIn: boolean; google: boolean; email: string };
export const redirectTo = () => (Platform.OS === 'web' ? window.location.origin + window.location.pathname : 'deenpartner://auth');

// What Google sent back, read from the address before anything else touches it.
const params = (url: string) => {
  const out: Record<string, string> = {};
  for (const part of url.split(/[?#&]/).slice(1)) {
    const [k, v = ''] = part.split('=');
    try { out[k] = decodeURIComponent(v.replace(/\+/g, ' ')); } catch { out[k] = v; }
  }
  return out;
};
export const taken = (message: string) => /identity_already_exists|already linked/i.test(message);
const failure = (p: Record<string, string>) => (p.error || p.error_code ? `${p.error_code ?? p.error}: ${p.error_description ?? ''}` : '');

async function finish(url: string) {
  const p = params(url), bad = failure(p);
  if (bad) throw new Error(bad);
  if (!p.code) return false;
  const { error } = await db!.auth.exchangeCodeForSession(p.code);
  if (error) throw new Error(error.message);
  return true;
}

// link: add Google to the guest account on this phone. Otherwise: sign in to the Google account.
// Returns false when the person closed the window. On the web the page leaves and comes back instead.
export async function google(link: boolean) {
  const options = { redirectTo: redirectTo(), skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } };
  const { data, error } = link ? await db!.auth.linkIdentity({ provider: 'google', options }) : await db!.auth.signInWithOAuth({ provider: 'google', options });
  if (error) throw new Error(error.message);
  if (Platform.OS === 'web') { window.location.assign(data.url!); return false; }
  const result = await WebBrowser.openAuthSessionAsync(data.url!, redirectTo());
  return result.type === 'success' ? finish(result.url) : false;
}

// Web only: the page has just come back from Google.
export async function returned(): Promise<boolean> {
  if (!db || Platform.OS !== 'web') return false;
  const url = window.location.href, p = params(url);
  if (!p.code && !failure(p)) return false;
  window.history.replaceState(null, '', window.location.pathname);
  return finish(url);
}

export async function who(): Promise<Who> {
  if (!db) return { signedIn: false, google: false, email: '' };
  const { data } = await db.auth.getSession();
  const user = data.session?.user;
  return { signedIn: !!user, google: !!user && !user.is_anonymous, email: user?.email ?? '' };
}

// A guest removed for being unused is signed out here, so a new guest account can be made.
export async function dropDeadSession() {
  if (!db || !(await who()).signedIn) return;
  const { error } = await db.auth.getUser();
  if (error && ((error as { code?: string }).code === 'user_not_found' || /sub claim.*does not exist/i.test(error.message))) await db.auth.signOut({ scope: 'local' });
}

export const signOut = async () => { if (db) await db.auth.signOut({ scope: 'local' }); };

export type Account = { name: string; photo?: string | null; hidden: string[]; country: string | null; district: string | null; activity: { day: string; category: string; count: number }[] };
// null: a new account with nothing saved, or a database without the update SQL.
export const account = () => rpc<Account | null>('my_account').catch(() => null);
