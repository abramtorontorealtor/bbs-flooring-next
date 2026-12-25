// Trade account applications: the DB steps, written against a Supabase service-role client passed
// in (`sb`), so tests run them on a fake. Table `trade_applications` is service role only.
//
// The ONLY code that sets users.role = 'trade' is setTradeRole below. It filters on the current
// role, so an admin account is never touched, and it runs with the service client only
// (browser sessions cannot write `role`: DB trigger users_guard_role, Dec 22 2026).
import { TRADE_DECISIONS, isUuid, tradeStatus } from './application.js';

const now = () => new Date().toISOString();

/** member -> trade (on) or trade -> member (off). True when the account ends in the wanted state. */
export async function setTradeRole(sb, userId, on, companyName = null) {
  if (!isUuid(userId)) return false;
  const patch = on ? { role: 'trade', ...(companyName ? { company_name: companyName } : {}) } : { role: 'member' };
  const { data, error } = await sb.from('users').update(patch).eq('id', userId).eq('role', on ? 'member' : 'trade').select('id');
  if (error) throw error;
  if (Array.isArray(data) && data.length > 0) return true;
  const { data: row, error: readErr } = await sb.from('users').select('role').eq('id', userId).maybeSingle();
  if (readErr) throw readErr;
  return row?.role === (on ? 'trade' : 'member');
}

async function loadApplication(sb, id) {
  if (!isUuid(id)) return { app: null, error: 'not_found' };
  const { data, error } = await sb.from('trade_applications').select('*').eq('id', id).maybeSingle();
  if (error) return { app: null, error: 'db' };
  return { app: data || null, error: data ? null : 'not_found' };
}

/**
 * Abram's decision. Idempotent: deciding the same way twice changes nothing and reports `already`
 * (the caller then sends no second email).
 *   approved + the applicant was signed in  -> that account becomes trade now (attached)
 *   approved + no account on the application -> needsActivation: the applicant gets the link
 *   declined                                 -> an account this application had made trade goes back to member
 */
export async function decideApplication(sb, { id, decision, via }) {
  if (!TRADE_DECISIONS.includes(decision)) return { ok: false, error: 'bad_decision' };
  const { app, error } = await loadApplication(sb, id);
  if (!app) return { ok: false, error };

  const already = app.status === decision;
  const patch = already ? {} : { status: decision, decided_at: now(), decided_via: via || null };

  let attached = false;
  if (decision === 'approved') {
    if (app.user_id) attached = await setTradeRole(sb, app.user_id, true, app.company_name);
    if (attached && !app.activated_at) patch.activated_at = now();
  } else if (app.user_id && app.status === 'approved') {
    // Only an account THIS application had turned on goes back to member.
    await setTradeRole(sb, app.user_id, false);
    if (app.activated_at) patch.activated_at = null;
  }

  if (Object.keys(patch).length) {
    const { error: upErr } = await sb.from('trade_applications').update(patch).eq('id', app.id);
    if (upErr) return { ok: false, error: 'db' };
  }
  return {
    ok: true,
    already,
    attached,
    needsActivation: decision === 'approved' && !attached,
    app: { ...app, ...patch },
  };
}

/**
 * The applicant opened the emailed link and is signed in as `userId`. One application turns on
 * one account: the claim is taken first (only while unclaimed), then the role is set; a role that
 * cannot be set (an admin account) releases the claim.
 */
export async function activateApplication(sb, { id, userId }) {
  if (!isUuid(userId)) return { ok: false, error: 'no_user' };
  const { app, error } = await loadApplication(sb, id);
  if (!app) return { ok: false, error };
  if (app.status !== 'approved') return { ok: false, error: 'not_approved' };
  if (app.activated_at) {
    if (app.user_id !== userId) return { ok: false, error: 'already_used' };
    const still = await setTradeRole(sb, userId, true, app.company_name);
    return still ? { ok: true, already: true } : { ok: false, error: 'role' };
  }
  const { data: claimed, error: claimErr } = await sb.from('trade_applications')
    .update({ user_id: userId, activated_at: now() })
    .eq('id', app.id).eq('status', 'approved').is('activated_at', null)
    .select('id');
  if (claimErr) return { ok: false, error: 'db' };
  if (!Array.isArray(claimed) || claimed.length === 0) return { ok: false, error: 'already_used' };

  let on = false;
  try { on = await setTradeRole(sb, userId, true, app.company_name); } catch { on = false; }
  if (!on) {
    await sb.from('trade_applications').update({ user_id: app.user_id || null, activated_at: null }).eq('id', app.id);
    return { ok: false, error: 'role' };
  }
  return { ok: true, already: false };
}

/** approved | pending | declined | none, for the signed-in account `userId`. */
export async function tradeStatusForUser(sb, userId) {
  if (!isUuid(userId)) return { status: 'none', company_name: null };
  const { data: profile, error: pErr } = await sb.from('users').select('role, company_name').eq('id', userId).maybeSingle();
  if (pErr) throw pErr;
  const { data: apps, error: aErr } = await sb.from('trade_applications')
    .select('status, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(5);
  if (aErr) throw aErr;
  return { status: tradeStatus({ role: profile?.role, applications: apps || [] }), company_name: profile?.company_name || null };
}
