import type {SupabaseClient} from '@supabase/supabase-js';

export const PUBLIC_APP_URL = 'https://luch-ans.github.io/trip-together/';
export const MIN_PASSWORD_LENGTH = 12;

export function authReturnURL(href: string, recovery = false): string {
  const current = new URL(href);
  // Do not derive email redirects from query parameters or an arbitrary host.
  const base = current.origin === 'http://localhost:5181' ? 'http://localhost:5181/dist/' :
    current.origin === 'http://127.0.0.1:5181' ? 'http://127.0.0.1:5181/dist/' : PUBLIC_APP_URL;
  return base + (recovery ? '?auth=recovery' : '');
}

export function cleanAuthURL(href: string): string {
  const url = new URL(href);
  for (const key of ['code', 'auth', 'error', 'error_code', 'error_description']) url.searchParams.delete(key);
  if (/access_token=|refresh_token=|error=/.test(url.hash)) url.hash = '';
  return url.href;
}

export function hasAuthReturn(href: string): boolean {
  const url = new URL(href);
  return url.searchParams.has('code') || url.searchParams.has('error') ||
    url.searchParams.get('auth') === 'recovery' || /access_token=|error=/.test(url.hash);
}

export async function restoreAuth(auth: Pick<SupabaseClient['auth'], 'getSession' | 'exchangeCodeForSession'>, href: string) {
  const url = new URL(href);
  if (hasAuthReturn(href)) {
    const code = url.searchParams.get('code');
    if (!code || url.searchParams.has('error') || /error=/.test(url.hash)) {
      throw {code: 'invalid_auth_return'};
    }
    const {data, error} = await auth.exchangeCodeForSession(code);
    if (error || !data.session) throw {code: 'invalid_auth_return'};
    // Recovery requires a successful PKCE code exchange, not just a query flag.
    // A forged ?auth=recovery or an existing unrelated session is not sufficient.
    return {session: data.session, recovery: url.searchParams.get('auth') === 'recovery'};
  }
  const {data, error} = await auth.getSession();
  if (error) throw error;
  return {session: data.session, recovery: false};
}
