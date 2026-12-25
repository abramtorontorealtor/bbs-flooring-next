// Server only: is the person making this request an approved trade account?
//
// Read from the signed-in session (the auth cookie, checked with Supabase) and then from
// public.users.role with the service role. Nothing from the request body or a header is
// trusted, so a shopper cannot post their way to a trade price. users.role can only be set
// by Abram's Approve (app/api/trade/decide), the Admin switch, or the activation link he
// approved: the browser cannot write it (role lock, Dec 22 2026).
//
// Any failure reads as 'not trade': the order is then billed at the regular price, never less.

import { getSessionUser } from '../api-auth';
import { getSupabaseAdminClient } from '../supabase';

/** @returns {Promise<{ trade: boolean, userId: string|null, email: string|null }>} */
export async function getTradeSession() {
  const none = { trade: false, userId: null, email: null };
  try {
    const user = await getSessionUser();
    if (!user?.id) return none;
    const { data, error } = await getSupabaseAdminClient().from('users').select('role').eq('id', user.id).maybeSingle();
    if (error || !data) return { ...none, userId: user.id, email: user.email || null };
    return { trade: data.role === 'trade', userId: user.id, email: user.email || null };
  } catch {
    return none;
  }
}
