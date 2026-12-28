import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getServiceClientOrNull } from '@/lib/supabase';
import { previewFollowUpTemplate, sendAbandonedCheckoutEmail, sendFollowUpEmail } from '@/lib/email';
import { sendTelegramAlert, formatAbandonedCartAlert } from '@/lib/telegram';
import { normalizeEmail, unsubscribeUrl } from '@/lib/followup/unsubscribe';
import { NOTE_AFTER_EMAIL, NOTE_AFTER_TEXT, QUOTE_STAGES, commsMeaning, digits10, isQuoteEmail, nextQuoteEmail, quoteCovers } from '@/lib/followup/quote-flow';
import { isCartQuote, CART_QUOTE_NOTE } from '@/lib/cart-quote';
import { cartQuoteHeldTo, holdState, holdDateLabel } from '@/lib/cart-quote-hold';
import { getMonthlyPayment, PAY_MONTHLY_MIN } from '@/lib/financing';
import { torontoToday } from '@/lib/promo-price';
import { followUpHidesTotal } from '@/lib/quote-price-check';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Cron: automated web-lead follow-up (email only). Hourly via vercel.json; sends only 9am–7pm ET.
// Approved by Abram Nov 13 2026 — EMAIL layer only. Never texts, never calls, never commitments.
//
//   • Instant quotes (`quotes`)         → day 1, day 3, day 7 after the quote (3 touches max). When the
//     shop texted them and nobody replied for 2 business days: email A instead, then day 3 and day 7
//     (Abram Dec 28 2026). The rules are in lib/followup/quote-flow.js, per person, newest quote only.
//   • Cart quotes (`quotes`, notes start 'CART QUOTE') → the same three touches with their own
//     wording (cart_day1 / 3 / 7: materials only, button = the cart). Approved by Abram Dec 20 2026.
//     The last one goes out on the hold's last day when it can. Only a shopper's NEWEST cart quote
//     is followed up.
//   • Abandoned checkout (contact_leads) → ~1h, ~48h (2 touches max)
//
// One thing here is not an email and runs at any hour, before the send window is looked at:
// alertMissedLeaves(), the owner's 'Abandoned Cart' Telegram alert for a checkout whose browser
// never told us the shopper left (Dec 26 2026).
//
// Stage tracking: every automated send is a `lead_follow_ups` row with sent_by='auto', written before the
// email leaves and at most one per lead and template, so the CRM
// shows the history and the count IS the stage (no schema change). A send that is refused or cannot connect takes its
// row back and is tried again next hour. No answer from the mail service in time: the row stays (the email has probably
// left), that email is never tried again, and the run stops for the hour. contact_leads additionally keep
// the legacy metadata.followup_stage so the pre-existing abandoned-cart logic stays idempotent.
//
// Suppression (any one of these = leave the lead alone):
//   - email in `email_suppressions` (unsubscribed)
//   - lead no longer `new` (won / lost / booked / contacted). Quotes: any quote of that person in the last 45 days
//   - an order exists for the email (quotes: or phone)
//   - a booking exists for the email or phone (they already booked a measure)
//   - Abram has already followed up manually on this lead (lead_follow_ups.sent_by='admin').
//     Quotes: an email from his own mailbox (outbound `emails`) counts the same
//   - the phone has any text/call in `comms_events` since the lead came in (already in conversation).
//     A call only the phone AI answered does not count, nor does the line's own missed-call text.
//     Instant quotes: a text from the shop does not stop them, it moves them to email A.
//   - quotes: the person already got quote_day7 or cart_day7 ('Last note from me'), or 3 of these emails
//   - an email came in from their address since the lead came in
//   - quotes: they filled in a form on the site (`contact_leads`) after their first quote
//   Quotes: all of these run over every phone and address the person used on the quotes read here.
//   - the same email got an automated send in the last 20h (one touch per day per person)
//   - lead older than MAX_START_AGE with no touches yet (too stale to open a sequence on)

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const BATCH = 25;
const SEND_WINDOW_ET = { start: 9, end: 19 }; // 9:00 ≤ hour < 19:00 America/Toronto
const MAX_START_AGE_MS = 14 * DAY;
const PER_PERSON_GAP_MS = 20 * HOUR;
// How long one email may wait for the mail service's answer. Well inside maxDuration: a run that is cut off cannot say what happened.
const SEND_LIMIT_MS = 15 * 1000;

// Instant quotes are read this far back, so email A and the two after it can finish across a closure.
const QUOTE_LOOKBACK_MS = 45 * DAY;
const CART_TEMPLATES = ['cart_day1', 'cart_day3', 'cart_day7'];
const ABANDON_FIRST_DELAY_MS = 1 * HOUR;
const ABANDON_SECOND_DELAY_MS = 48 * HOUR;
// Alert backstop: younger than this they may still be filling in the form, older is no news.
const ALERT_MIN_AGE_MS = 15 * 60 * 1000;
const ALERT_MAX_AGE_MS = 24 * HOUR;

function hourInToronto(d = new Date()) {
  const h = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', hour: 'numeric', hour12: false }).format(d);
  return parseInt(h, 10);
}

function firstName(name, email) {
  const n = String(name || '').trim();
  if (n && !n.includes('@')) return n.split(/\s+/)[0];
  return 'there';
}

function money(n) {
  const v = Number(n);
  return Number.isFinite(v) && v > 0 ? v.toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : null;
}

function shortProduct(name) {
  // "Hazelnut - 6\" White Oak - Northernest Engineered Hardwood Flooring" → "Hazelnut White Oak"
  // "Cinnamon - Sherwood ... Kensington Maple Solid Hardwood Floor"        → "Cinnamon Maple"
  const raw = String(name || '').trim();
  if (!raw) return null;
  const parts = raw.split(' - ').map(s => s.trim()).filter(Boolean);
  const colour = parts[0];
  const m = raw.match(/\b(white oak|red oak|oak|maple|walnut|hickory|birch|ash|laminate|vinyl|spc|carpet|tile)\b/i);
  const kind = m ? m[1].replace(/\b\w/g, c => c.toUpperCase()).replace(/\bSpc\b/, 'SPC') : null;
  if (parts.length === 1 && !kind) return raw.length > 40 ? raw.slice(0, 40) : raw;
  if (!kind) return colour;
  if (new RegExp(`\\b${kind}\\b`, 'i').test(colour)) return colour;
  return `${colour} ${kind}`;
}

function fmtDate(iso) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric' }).format(new Date(iso));
  } catch { return null; }
}

// ── Suppression helpers ──────────────────────────────────────────────────────

const rowsOf = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`); // a guard that cannot be read must not send
  return data || [];
};
const countOf = ({ count, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message || 'read failed'}`);
  return count || 0;
};

async function loadSuppressions(supabase) {
  const rows = rowsOf(await supabase.from('email_suppressions').select('email'), 'email_suppressions');
  return new Set(rows.map(r => normalizeEmail(r.email)));
}

async function hasOrdered(supabase, email) {
  if (!email) return false;
  return countOf(await supabase.from('orders').select('id', { count: 'exact', head: true }).ilike('customer_email', email), 'orders') > 0;
}

let orderPhones = null; // per-run: Set. Phones are stored as typed, so they are compared here and not in the query.
async function hasOrderedByPhone(supabase, phones) {
  if (!phones.length) return false;
  orderPhones ||= new Set(rowsOf(await supabase.from('orders').select('customer_phone').order('created_at', { ascending: false }).limit(1000), 'orders').map((o) => digits10(o.customer_phone)));
  return phones.some((p) => orderPhones.has(p));
}

let bookingCache = null; // per-run: { emails:Set, phones:Set }
async function hasBooking(supabase, { emails, phones }) {
  if (!bookingCache) {
    const since = new Date(Date.now() - 90 * DAY).toISOString();
    const data = rowsOf(await supabase.from('bookings').select('customer_email, customer_phone').gte('created_at', since).limit(1000), 'bookings');
    bookingCache = {
      emails: new Set(data.map(b => normalizeEmail(b.customer_email)).filter(Boolean)),
      phones: new Set(data.map(b => digits10(b.customer_phone)).filter(Boolean)),
    };
  }
  return emails.some((e) => bookingCache.emails.has(e)) || phones.some((p) => bookingCache.phones.has(p));
}

// The checkout writes this lead by itself while the shopper types (/api/tracking/abandoned). Every other kind of
// contact_leads row is a form somebody sent; the quote submit writes none (checked on the real rows, Dec 28 2026).
const NOT_A_FORM = 'abandoned_checkout';
let formCache = null; // per-run: [{ emails, phones, at }]
async function filledInAForm(supabase, { emails, phones }, sinceMs) {
  if (!formCache) {
    const since = new Date(Date.now() - QUOTE_LOOKBACK_MS).toISOString();
    const data = rowsOf(await supabase.from('contact_leads').select('source, created_at, email, customer_email, phone, customer_phone')
      .gte('created_at', since).order('created_at', { ascending: false }).limit(1000), 'contact_leads');
    formCache = data.filter((r) => r.source !== NOT_A_FORM).map((r) => ({
      emails: [r.email, r.customer_email].map(normalizeEmail), phones: [r.phone, r.customer_phone].map(digits10), at: new Date(r.created_at).getTime(),
    }));
  }
  return formCache.some((f) => f.at > sinceMs && (emails.some((e) => f.emails.includes(e)) || phones.some((p) => f.phones.includes(p))));
}

const likeExact = (v) => v.replace(/[\\%_]/g, (c) => `\\${c}`);
const sentAt = (r) => new Date(r.sent_at || r.created_at).getTime();

// Calls and texts on this phone since `sinceIso`, each with what it means (lib/followup/quote-flow.js).
async function commsOn(supabase, phone, sinceIso) {
  const d = digits10(phone);
  if (!d) return [];
  const rows = rowsOf(await supabase.from('comms_events')
    .select('id, event_type, event_subtype, direction, is_missed, is_voicemail, transcription, event_time')
    .gte('event_time', sinceIso)
    .or(`from_number.ilike.%${d},to_number.ilike.%${d}`)
    .order('event_time', { ascending: false })
    .limit(200), 'comms_events');
  const calls = rows.filter((r) => Number(r.event_type) !== 1).map((r) => r.id);
  const ai = calls.length
    ? rowsOf(await supabase.from('phone_ai_calls').select('comms_event_id').in('comms_event_id', calls), 'phone_ai_calls')
    : [];
  const aiIds = new Set(ai.map((r) => r.comms_event_id));
  return rows.map((r) => ({ meaning: commsMeaning(r, aiIds), at: new Date(r.event_time).getTime() })).filter((c) => c.meaning);
}

const inConversation = async (supabase, phone, sinceIso) => (await commsOn(supabase, phone, sinceIso)).length > 0;

async function emailCameIn(supabase, email, sinceIso) {
  return rowsOf(await supabase.from('emails').select('id').eq('direction', 'inbound')
    .ilike('from_address', likeExact(email)).gte('received_at', sinceIso).limit(1), 'emails').length > 0;
}

// Emails from the shop's own mailbox to any of these addresses, shaped like a CRM email. Outbound rows are its Sent
// folder: what the site sends by itself goes out through Brevo and never lands there (checked, Dec 28 2026).
async function shopEmails(supabase, emails, sinceIso) {
  const list = `{${emails.map((e) => JSON.stringify(e)).join(',')}}`; // a Postgres array, each address quoted; stored in lower case
  return rowsOf(await supabase.from('emails').select('received_at').eq('direction', 'outbound')
    .filter('to_addresses', 'ov', list).gte('received_at', sinceIso).order('received_at', { ascending: false }).limit(50), 'emails')
    .map((r) => ({ method: 'email', at: new Date(r.received_at).getTime() }));
}

const uniq = (list) => [...new Set(list.filter(Boolean))];

// One person's quotes (oldest first) -> what they and the shop did, over every phone and address on those quotes.
// A reply counts from their first quote on; what the shop did counts from the quote at `createdMs`.
async function contactWith(supabase, person, theirs, createdMs) {
  const first = theirs[0];
  const comms = [];
  for (const phone of person.phones) comms.push(...await commsOn(supabase, phone, first.q.created_at));
  let wroteIn = await filledInAForm(supabase, person, first.createdMs);
  for (const email of person.emails) wroteIn ||= await emailCameIn(supabase, email, first.q.created_at);
  return {
    comms: comms.filter((c) => c.meaning === 'reply' || c.at >= createdMs),
    wroteIn,
    emailed: await shopEmails(supabase, person.emails, new Date(createdMs).toISOString()),
  };
}

async function followupHistory(supabase, leadId) {
  const rows = rowsOf(await supabase.from('lead_follow_ups')
    .select('sent_by, sent_at, created_at, template')
    .eq('lead_id', leadId)
    .order('created_at', { ascending: true }), 'lead_follow_ups');
  const auto = rows.filter(r => r.sent_by === 'auto');
  const manual = rows.some(r => r.sent_by !== 'auto');
  const last = auto.length ? sentAt(auto[auto.length - 1]) : null;
  return { autoCount: auto.length, manual, lastAutoAt: last };
}

// Everything already sent to this PERSON: on any of their quotes, or to any of their addresses.
async function personHistory(supabase, emails, leadIds) {
  const cols = 'id, lead_id, sent_by, method, sent_at, created_at, template';
  const byLead = rowsOf(await supabase.from('lead_follow_ups').select(cols).in('lead_id', leadIds), 'lead_follow_ups');
  const all = [...byLead];
  for (const email of emails) all.push(...rowsOf(await supabase.from('lead_follow_ups').select(cols).eq('sent_by', 'auto').ilike('recipient_email', likeExact(email)), 'lead_follow_ups'));
  const rows = [...new Map(all.map((r) => [r.id, r])).values()];
  return {
    autos: rows.filter((r) => r.sent_by === 'auto' && isQuoteEmail(r.template))
      .map((r) => ({ template: r.template, at: sentAt(r) })).sort((x, y) => x.at - y.at),
    manual: rows.filter((r) => r.sent_by !== 'auto').map((r) => ({ method: r.method || 'email', at: sentAt(r) })),
  };
}

async function recentAutoToEmail(supabase, email) {
  const since = new Date(Date.now() - PER_PERSON_GAP_MS).toISOString();
  return countOf(await supabase.from('lead_follow_ups').select('id', { count: 'exact', head: true })
    .eq('sent_by', 'auto').ilike('recipient_email', email).gte('created_at', since), 'lead_follow_ups') > 0;
}

// Written BEFORE the email leaves (deliver below). Returns the row's id; throws when the database did not confirm it, a
// second automatic row for the same lead and template included (unique index, migrations/20261228_lead_follow_ups_auto_once.sql).
async function logAuto(supabase, { leadId, leadSource, template, subject, email }) {
  const id = randomUUID();
  const { error } = await supabase.from('lead_follow_ups').insert({
    id,
    lead_id: leadId,
    lead_source: leadSource,
    method: 'email',
    template,
    subject,
    body: `Automated follow-up (${template})`,
    recipient_email: email,
    sent_at: new Date().toISOString(),
    sent_by: 'auto',
    notes: 'lead-followup cron',
  });
  if (error) {
    // It may be saved with only the answer lost, and a row left behind says 'sent'. Tried once, however it ends.
    await supabase.from('lead_follow_ups').delete().eq('id', id).then(() => {}, () => {});
    throw new Error(`not sent, the database did not confirm its history row: ${error.message}`);
  }
  return id;
}

/** What ends the whole run: a history row left for an email that failed, or a mail service that does not answer (maybeSent). */
class StopRun extends Error { maybeSent = false; }

/** The send's own answer, or { noAnswer } after SEND_LIMIT_MS. The request is left to finish by itself. */
async function sendInTime(send) {
  let timer;
  const limit = new Promise((resolve) => { timer = setTimeout(() => resolve({ noAnswer: true }), SEND_LIMIT_MS); });
  const answer = Promise.resolve().then(send).catch((err) => ({ error: err.message }));
  try { return await Promise.race([answer, limit]); } finally { clearTimeout(timer); }
}

// ── Stage helpers for contact_leads (legacy metadata stage, kept) ────────────

function stageOf(lead) {
  const s = lead?.metadata?.followup_stage;
  return typeof s === 'number' ? s : 0;
}

async function setStage(supabase, lead, stage) {
  const metadata = { ...(lead.metadata || {}), followup_stage: stage, last_followup_at: new Date().toISOString() };
  await supabase.from('contact_leads').update({ metadata }).eq('id', lead.id);
}

// ── Alert backstop ───────────────────────────────────────────────────────────

// /api/tracking/abandoned writes alerted: false and turns it true once the owner has the alert. Rows
// without the key are older than that rule and were alerted when they were written: left alone.
async function alertMissedLeaves(supabase, { now, dryRun, results }) {
  const { data: leads, error } = await supabase
    .from('contact_leads')
    .select('id, customer_name, customer_email, customer_phone, metadata')
    .eq('source', 'abandoned_checkout')
    .eq('metadata->>alerted', 'false')
    .gte('created_at', new Date(now - ALERT_MAX_AGE_MS).toISOString())
    .lte('created_at', new Date(now - ALERT_MIN_AGE_MS).toISOString())
    .not('customer_email', 'is', null)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(`alert query: ${error.message}`);

  for (const lead of (leads || [])) {
    if (results.abandoned_alerts >= BATCH) break;
    if (lead.metadata?.alerted !== false) continue;
    try {
      if (await hasOrdered(supabase, normalizeEmail(lead.customer_email))) continue;
      if (!dryRun) {
        const sent = await sendTelegramAlert(formatAbandonedCartAlert({
          customerName: lead.customer_name,
          customerEmail: lead.customer_email,
          customerPhone: lead.customer_phone,
          cartValue: lead.metadata.cart_value,
          cartItems: lead.metadata.cart_items,
        }));
        if (!sent?.success) throw new Error('Telegram did not take the alert'); // still owed: next hour
        const { error: markError } = await supabase.from('contact_leads').update({ metadata: { ...lead.metadata, alerted: true } }).eq('id', lead.id);
        if (markError) throw new Error(`alerted not saved: ${markError.message}`);
      }
      results.abandoned_alerts++;
    } catch (err) {
      results.errors.push({ id: lead.id, step: 'abandoned_alert', error: err.message });
    }
  }
}

// ── Main ─────────────────────────────────────────────────────────────────────

export async function GET(request) {
  const authHeader = request.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const dryRun = searchParams.get('dry') === '1';

  const now = Date.now();
  const hour = hourInToronto();
  const results = {
    ok: true, dry_run: dryRun, hour_et: hour,
    quote_day1: 0, quote_day3: 0, quote_day7: 0,
    [NOTE_AFTER_TEXT]: 0, [NOTE_AFTER_EMAIL]: 0,
    cart_day1: 0, cart_day3: 0, cart_day7: 0,
    abandoned_first: 0, abandoned_second: 0, abandoned_alerts: 0,
    suppressed: 0, skipped: [], would_send: [], errors: [],
    ...(dryRun && { quote_plan: [] }), // every quote read: what goes out next and when, or why nothing does
  };

  // Never with the public key: a table that key may not read answers 'no rows', which would pass every check below.
  const supabase = getServiceClientOrNull();
  if (!supabase) return NextResponse.json({ ok: false, error: 'SUPABASE_SERVICE_ROLE_KEY is missing: nothing was read or sent' }, { status: 503 });

  // Before the send window on purpose: it is a Telegram to the owner, not an email to a shopper.
  // It never stops the emails below. On a dry run it only counts.
  try {
    await alertMissedLeaves(supabase, { now, dryRun, results });
  } catch (err) {
    results.errors.push({ step: 'abandoned_alert', error: err.message });
  }

  if (!dryRun && (hour < SEND_WINDOW_ET.start || hour >= SEND_WINDOW_ET.end)) {
    return NextResponse.json({ ...results, note: 'outside send window', timestamp: new Date().toISOString() });
  }

  orderPhones = null;
  bookingCache = null;
  formCache = null;
  const sentThisRun = new Set();

  // Closed for good: unsubscribed, bought or booked, under any address or phone of this person.
  async function closedReason(person, suppressions) {
    if (!person.emails.length) return 'no_email';
    if (person.emails.some((e) => suppressions.has(e))) return 'unsubscribed';
    for (const e of person.emails) if (await hasOrdered(supabase, e)) return 'ordered';
    return (await hasBooking(supabase, person)) ? 'booked' : null;
  }
  // Quotes: also an order under one of their phones.
  async function quoteClosedReason(person, suppressions) {
    return (await closedReason(person, suppressions)) || ((await hasOrderedByPhone(supabase, person.phones)) ? 'ordered' : null);
  }
  // One automated email a day per person.
  async function tooSoonReason(emails) {
    if (emails.some((e) => sentThisRun.has(e))) return 'sent_this_run';
    for (const e of emails) if (await recentAutoToEmail(supabase, e)) return 'recent_auto';
    return null;
  }

  // Abandoned checkouts: returns a reason string if the lead must be left alone, else null.
  async function suppressReason({ email, phone, createdAt, suppressions }) {
    return (await closedReason({ emails: uniq([email]), phones: uniq([digits10(phone)]) }, suppressions))
      || ((await inConversation(supabase, phone, createdAt)) ? 'in_conversation' : null)
      || ((await emailCameIn(supabase, email, createdAt)) ? 'replied' : null)
      || tooSoonReason([email]);
  }

  // The history row first, then the email: with no row there is no email, so two runs at the same moment, or a history
  // that cannot be written, never send one twice. A send that fails takes its row back and is tried again next hour.
  // No answer in time: the email has probably left, so its row stays and it is never tried again. The run stops there.
  async function deliver({ leadId, leadSource, template, email, send, subject = template, ...detail }) {
    if (dryRun) { results.would_send.push({ leadId, leadSource, template, email, ...detail }); sentThisRun.add(email); return; }
    const rowId = await logAuto(supabase, { leadId, leadSource, template, subject, email });
    const r = await sendInTime(send);
    if (r?.noAnswer) {
      const stop = new StopRun(`the mail service did not answer within ${SEND_LIMIT_MS / 1000} seconds. This one email (${template}, lead ${leadId}) may or may not have gone and is not tried again. Run stopped: nobody after it was tried this hour`);
      stop.maybeSent = true;
      throw stop;
    }
    if (!r?.success) {
      const why = `send failed: ${r?.reason || r?.error || 'unknown'}`;
      const { error } = await supabase.from('lead_follow_ups').delete().eq('id', rowId);
      if (error) throw new StopRun(`${why}. Run stopped: history row ${rowId} (${template}, lead ${leadId}) says sent, was not, and could not be removed: ${error.message}`);
      throw new Error(why);
    }
    sentThisRun.add(email);
  }

  try {
    const suppressions = await loadSuppressions(supabase);

    // ── 1. Quotes ──
    {
      const rows = rowsOf(await supabase
        .from('quotes')
        .select('id, created_at, customer_name, customer_email, customer_phone, product_name, square_footage, subtotal, tax, total, stair_total, installation_cost, lead_status, resume_token, notes')
        .gte('created_at', new Date(now - QUOTE_LOOKBACK_MS).toISOString())
        .order('created_at', { ascending: false })
        .limit(1000), 'quotes query');
      const quotes = rows.map((q) => ({ q, id: q.id, email: normalizeEmail(q.customer_email), phone: digits10(q.customer_phone), cart: isCartQuote(q), createdMs: new Date(q.created_at).getTime() }))
        .sort((x, y) => x.createdMs - y.createdMs || (x.id < y.id ? -1 : 1)); // oldest first; two saved in the same second keep one order

      let sends = 0;
      for (const quote of quotes) {
        if (sends >= BATCH) break;
        try {
          if (await (quote.cart ? cartQuote : instantQuote)(quote, quotes)) sends++;
        } catch (err) {
          if (err instanceof StopRun) throw err;
          results.errors.push({ id: quote.id, step: 'quote', error: err.message });
        }
      }
    }

    // Dry run only: one line per quote. Returns false = nothing went out.
    function planLine({ q, id, email, cart }, row) {
      if (dryRun) results.quote_plan.push({ id, email, quoted: q.created_at, ...(cart && { cart }), ...row });
      return false;
    }

    // This quote's person: all their quotes read here (same address or same phone, oldest first), every address and
    // phone on them, and why nothing goes out when any one of those quotes is no longer `new`.
    function personOf({ q, email, phone }, quotes) {
      if (q.lead_status !== 'new') return { stop: `lead_${q.lead_status}` };
      if (!email) return { stop: 'no_email' };
      const theirs = quotes.filter((o) => o.email === email || (phone && o.phone === phone));
      const closed = theirs.find((o) => o.q.lead_status !== 'new');
      return { theirs, person: { emails: uniq(theirs.map((o) => o.email)), phones: uniq(theirs.map((o) => o.phone)) }, stop: closed ? `lead_${closed.q.lead_status}` : null };
    }

    // Returns true when an email went out (or would, on a dry run).
    async function instantQuote(quote, quotes) {
      const { q, id, email, phone, createdMs } = quote;
      const plan = (row) => planLine(quote, row);
      const skip = (reason) => { results.suppressed++; results.skipped.push({ id, reason }); return plan({ reason }); };

      const { theirs, person, stop } = personOf(quote, quotes);
      if (stop) return plan({ reason: stop });
      const instant = theirs.filter((o) => !o.cart);
      // `quotes` is oldest first, so the last one is the one they are deciding on.
      if (instant[instant.length - 1].id !== id) return skip('newer_quote');

      const { autos, manual } = await personHistory(supabase, person.emails, theirs.map((o) => o.id));
      const facts = { now, createdMs, phone, autos, manual: manual.filter((m) => m.at >= createdMs), comms: [], wroteIn: false };
      let next = nextQuoteEmail(facts);
      if (next.action === 'stop' && ['had_last_note', 'three_emails_sent'].includes(next.reason)) return skip(next.reason);

      const closed = await quoteClosedReason(person, suppressions);
      if (closed) return skip(closed);

      const { comms, wroteIn, emailed } = await contactWith(supabase, person, theirs, createdMs);
      next = nextQuoteEmail({ ...facts, comms, wroteIn, manual: [...facts.manual, ...emailed] });
      if (next.action === 'stop') return skip(next.reason);

      const { template, due, day } = next;
      const isNote = template === NOTE_AFTER_TEXT || template === NOTE_AFTER_EMAIL;
      const productName = String(q.product_name || '').trim();
      if (isNote && !productName) return skip('no_product'); // email A names the product
      // Email A says what the price covers, and offers a measure only when installation is in it: proven, or no email.
      const covers = quoteCovers(q);
      if (isNote && !covers) return skip('install_or_materials_unknown');
      const isStairs = /stair/i.test(productName) || (!productName && Number(q.stair_total) > 0);
      const stairName = isNote ? 'stair renovation' : 'Stair Renovation'; // email A has it mid-sentence
      // The total stays unless the switch in lib/quote-price-check.js hides figures on a flagged quote.
      const quoteTotal = followUpHidesTotal(q.notes) ? null : (q.total || q.stair_total);
      const vars = {
        name: firstName(q.customer_name, email),
        product: isStairs ? stairName : productName,
        product_short: isStairs ? 'stair renovation' : shortProduct(productName),
        sqft: q.square_footage ? Number(q.square_footage).toLocaleString('en-CA') : null,
        quote_total: money(quoteTotal),
        // Monthly line in day 1 and day 7, from PAY_MONTHLY_MIN.
        monthly: Number(quoteTotal) >= PAY_MONTHLY_MIN ? getMonthlyPayment(Math.round(Number(quoteTotal))) : null,
        includes_install: isNote ? covers === 'install' : Number(q.installation_cost) > 0 || isStairs,
        quote_date: fmtDate(q.created_at),
        contact_day: day || null,
        resume_url: q.resume_token && !isStairs ? `https://bbsflooring.ca/quote-calculator?resume=${q.resume_token}` : null,
        unsubscribe_url: unsubscribeUrl(email),
      };
      // Email A always states the price: never send it with a hole in it.
      if (isNote && !vars.quote_total) return skip('no_total');
      if (next.action === 'wait') return plan({ next: template, due, ...(day && { day }) });
      const tooSoon = await tooSoonReason(person.emails);
      if (tooSoon) return skip(tooSoon);

      plan({ next: template, due, ...(day && { day }), now: true });
      await deliver({
        leadId: id, leadSource: 'quote', template, email, ...(day && { day }),
        ...(isNote && { subject: previewFollowUpTemplate(template, vars).subject }),
        send: () => sendFollowUpEmail({ to: email, template, vars }),
      });
      results[template]++;
      return true;
    }

    // Cart quotes: cart_day1 / 3 / 7. Returns true when an email went out (or would, on a dry run).
    async function cartQuote(quote, quotes) {
      const { q, id, email, createdMs } = quote;
      const age = now - createdMs;
      const plan = (reason) => planLine(quote, { reason });
      const skip = (reason) => { results.suppressed++; results.skipped.push({ id, reason }); return plan(reason); };
      const { theirs, person, stop } = personOf(quote, quotes);
      if (stop) return plan(stop);
      if (age > MAX_START_AGE_MS) return plan('quote_too_old');

      const hist = await followupHistory(supabase, id);
      if (hist.manual) { results.skipped.push({ id, reason: 'manual_followup' }); return plan('manual_followup'); }
      const stage = QUOTE_STAGES[hist.autoCount];
      if (!stage) return plan('sequence_complete');
      // The last touch goes out on the hold's last day (not 7 x 24h after, which lands the morning
      // after the hold ended for any quote asked for in the evening).
      const heldTo = cartQuoteHeldTo(q);
      if (hist.autoCount === 2 && heldTo ? torontoToday(new Date(now)) < heldTo : age < stage.minAgeMs) return plan('not_due_yet');
      if (hist.lastAutoAt && (now - hist.lastAutoAt) < stage.minGapMs) return plan('not_due_yet');

      const closed = await quoteClosedReason(person, suppressions);
      if (closed) return skip(closed);
      const { comms, wroteIn, emailed } = await contactWith(supabase, person, theirs, createdMs);
      if (comms.length) return skip('in_conversation');
      if (wroteIn) return skip('replied');
      if (emailed.length) return skip('manual_followup');
      const tooSoon = await tooSoonReason(person.emails);
      if (tooSoon) return skip(tooSoon);
      const { autos } = await personHistory(supabase, person.emails, theirs.map((o) => o.id));
      if (autos.some((a) => a.template === 'quote_day7' || a.template === 'cart_day7')) return skip('had_last_note');
      if (autos.length >= 3) return skip('three_emails_sent');

      // A shopper who asked again (changed the cart) is followed up on the newest quote only.
      if (quotes.some((o) => o.cart && o.email === email && o.createdMs > createdMs)) { results.skipped.push({ id, reason: 'newer_cart_quote' }); return plan('newer_cart_quote'); }

      const template = CART_TEMPLATES[hist.autoCount];
      const total = Number(q.total);
      const vars = {
        quote_total: money(total),
        quote_date: fmtDate(q.created_at),
        held_to: holdDateLabel(heldTo),
        hold_state: holdState(heldTo, new Date(now)),
        monthly: total >= 1000 ? getMonthlyPayment(Math.round(total)) : null,
        unsubscribe_url: unsubscribeUrl(email),
      };
      planLine(quote, { next: template, now: true });
      await deliver({
        leadId: id, leadSource: 'quote', template, email,
        send: () => sendFollowUpEmail({ to: email, template, vars }),
      });
      results[template]++;
      return true;
    }

    // ── 2. Abandoned checkout: ~1h then ~48h ──
    for (const [stageWanted, delay, key] of [[0, ABANDON_FIRST_DELAY_MS, 'abandoned_first'], [1, ABANDON_SECOND_DELAY_MS, 'abandoned_second']]) {
      const cutoff = new Date(now - delay).toISOString();
      const since = new Date(now - MAX_START_AGE_MS).toISOString();
      // Only rows still owed this stage, so a finished one (2, or 99 = ordered / unsubscribed) never
      // takes one of the BATCH places. No stage on the row counts as 0, same as stageOf().
      const owed = stageWanted === 0
        ? 'metadata->>followup_stage.is.null,metadata->>followup_stage.eq.0'
        : `metadata->>followup_stage.eq.${stageWanted}`;
      const { data: leads, error } = await supabase
        .from('contact_leads')
        .select('*')
        .or(owed)
        .eq('source', 'abandoned_checkout')
        .gte('created_at', since)
        .lte('created_at', cutoff)
        .not('customer_email', 'is', null)
        .order('created_at', { ascending: true })
        .limit(BATCH);
      if (error) { results.errors.push({ step: key, error: `query: ${error.message}` }); continue; }

      for (const lead of (leads || [])) {
        if (stageOf(lead) !== stageWanted) continue;
        const email = normalizeEmail(lead.customer_email);
        try {
          const reason = await suppressReason({ email, phone: lead.customer_phone, createdAt: lead.created_at, suppressions });
          if (reason === 'ordered' || reason === 'unsubscribed') { if (!dryRun) await setStage(supabase, lead, 99); }
          if (reason) { results.suppressed++; results.skipped.push({ id: lead.id, reason }); continue; }

          const template = stageWanted === 0 ? 'abandoned_checkout_recovery' : 'abandoned_cart_followup';
          await deliver({
            leadId: lead.id, leadSource: 'contact', template, email,
            send: () => stageWanted === 0
              ? sendAbandonedCheckoutEmail({ customerName: lead.customer_name, customerEmail: email, cartItems: lead.metadata?.cart_items || [], cartValue: lead.metadata?.cart_value || null, unsubscribeUrl: unsubscribeUrl(email) })
              : sendFollowUpEmail({ to: email, template, vars: { name: firstName(lead.customer_name, email), quote_total: money(lead.metadata?.cart_value), unsubscribe_url: unsubscribeUrl(email) } }),
          });
          if (!dryRun) await setStage(supabase, lead, stageWanted + 1);
          results[key]++;
        } catch (err) {
          if (err.maybeSent) await setStage(supabase, lead, stageWanted + 1); // the stage picks this email, not the row alone
          if (err instanceof StopRun) throw err;
          results.errors.push({ id: lead.id, step: key, error: err.message });
        }
      }
    }

    // (Contact-form / PDP inquiries are deliberately NOT auto-nudged: they asked a specific question and
    //  need a real answer from Abram / the ops bot, not a "checking in" email. See handoff Nov 13 2026.)

    return NextResponse.json({ ...results, timestamp: new Date().toISOString() });
  } catch (error) {
    console.error('[LeadFollowupCron] Error:', error);
    return NextResponse.json({ ...results, ok: false, error: error.message }, { status: 500 });
  }
}
