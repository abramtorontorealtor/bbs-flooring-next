// Trade account applications: the pure part (links, status, wording). No DB, no network, so the
// repo's node tests import it directly. Abram, Dec 23 2026 (trade plan, Step 0 + 1): an approved
// account is the gate. Nothing here sets a price; `users.role = 'trade'` stays a label until the
// price step is built.
//
// Two signed links, both HMAC-SHA256 under TRADE_LINK_SECRET (falls back to CRON_SECRET):
//   decide   : sent ONLY to Abram's Telegram. Opens the review page; the decision itself is a
//              second tap (POST), so a link preview or prefetch can never approve anything.
//   activate : sent ONLY to the applicant's email, after approval. Opening it from the inbox is the
//              proof that the person holding the account also holds the address that applied
//              (public.users.email and is_verified are editable by the user, so neither is proof).
import { createHmac, timingSafeEqual } from 'node:crypto';

export const TRADE_DECISIONS = ['approved', 'declined'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PATHS = { decide: '/trade/decide', activate: '/trade/activate' };

function secret() {
  return process.env.TRADE_LINK_SECRET || process.env.CRON_SECRET || '';
}

export function isUuid(v) {
  return typeof v === 'string' && UUID_RE.test(v);
}

export function tradeToken(purpose, id) {
  const s = secret();
  if (!s || !PATHS[purpose] || !isUuid(id)) return null;
  return 'v1.' + createHmac('sha256', s).update(`trade:${purpose}:${id.toLowerCase()}`).digest('base64url');
}

export function verifyTradeToken(purpose, id, token) {
  const expected = tradeToken(purpose, id);
  if (!expected || typeof token !== 'string') return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(token);
  if (a.length !== b.length) return false;
  try { return timingSafeEqual(a, b); } catch { return false; }
}

/** Full link, or null when no secret is configured (the caller then sends no link at all). */
export function tradeLink(origin, purpose, id) {
  const token = tradeToken(purpose, id);
  if (!token || !origin) return null;
  return `${String(origin).replace(/\/$/, '')}${PATHS[purpose]}?a=${id}&t=${encodeURIComponent(token)}`;
}

/**
 * Where links point. Production never reads the request's Host header. A Vercel preview does, so a
 * link made on a preview opens that preview.
 */
export function siteOrigin(requestUrl) {
  if (process.env.VERCEL_ENV === 'preview' && requestUrl) {
    try { return new URL(requestUrl).origin; } catch { /* fall through */ }
  }
  return (process.env.NEXT_PUBLIC_SITE_URL || 'https://bbsflooring.ca').replace(/\/$/, '');
}

const clean = (v, max) => {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\s+/g, ' ').trim();
  return s ? s.slice(0, max) : null;
};

/** The row stored for one application. `userId` = the account signed in while applying, if any. */
export function applicationRow({ form = {}, userId = null, leadId = null }) {
  return {
    email: String(form.email || '').trim().toLowerCase().slice(0, 254),
    contact_name: clean(form.contact_name, 120) || 'Unknown',
    phone: clean(form.phone, 40),
    company_name: clean(form.company_name, 160),
    trade_type: clean(form.trade_type, 60),
    monthly_volume: clean(form.monthly_volume, 20),
    hst_number: clean(form.hst_number, 40),
    message: typeof form.message === 'string' ? form.message.trim().slice(0, 2000) || null : null,
    user_id: isUuid(userId) ? userId : null,
    lead_id: isUuid(leadId) ? leadId : null,
    status: 'pending',
  };
}

/**
 * What an account page shows. The role is the truth for 'approved' (it is what a price will read
 * later); an application only explains a state the role does not carry yet.
 *   approved | pending | declined | none
 */
export function tradeStatus({ role, applications = [] } = {}) {
  if (role === 'trade') return 'approved';
  if (role === 'admin') return 'none';
  const latest = [...applications]
    .filter((a) => a && a.status)
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))[0];
  if (!latest) return 'none';
  if (latest.status === 'pending') return 'pending';
  if (latest.status === 'declined') return 'declined';
  // approved on paper, role not trade = it was taken off the account afterwards.
  return 'none';
}

const firstName = (name) => {
  const s = String(name || '').trim().split(/\s+/)[0] || '';
  return /^[\p{L}'-]{2,30}$/u.test(s) ? s : '';
};

/**
 * The approval email, as plain lines ('' = paragraph break) + one button. Sent when Abram approves.
 * It promises what is true today: signed in, the trade price shows on regular-price floors and is
 * what checkout charges (lib/trade-price.js). The rate itself is not named.
 */
export function tradeApprovedEmail({ name, company, activateUrl = null, accountUrl }) {
  const hi = firstName(name);
  const lines = [
    hi ? `Hi ${hi},` : 'Hi,',
    '',
    `Your BBS Flooring trade account${company ? ` for ${company}` : ''} is approved.`,
    '',
    activateUrl
      ? 'One step left: open the button below, then sign in or create your free account. That turns trade on for that account.'
      : 'It is already on for the account you applied from.',
    '',
    'Sign in and your trade price shows on our regular-price floors: it is the price you pay at checkout. Sale and clearance floors are already at their lowest price. For a large job, reply to this email or call (647) 428-1111 and we price the whole job.',
    '',
    'Payment is due before pickup or delivery. There are no net terms and no annual fee.',
    '',
    'Abram',
    'BBS Flooring',
  ];
  return {
    subject: 'Your BBS Flooring trade account is approved',
    lines,
    button: activateUrl
      ? { label: 'Turn on my trade account', url: activateUrl }
      : { label: 'Go to my account', url: accountUrl },
  };
}

/** One line for Abram's Telegram alert, under the application. */
export function tradeAlertHint(hasLink) {
  return hasLink
    ? 'Nothing is approved until you tap Review below. Approve emails the applicant; Decline sends nothing.'
    : 'No review link could be made (link secret missing). Approve or decline in Admin, Customers.';
}
