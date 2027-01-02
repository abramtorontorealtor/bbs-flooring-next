// Who gets which automatic quote email, and when. Pure rules, no reads and no sends: the cron
// (app/api/cron/lead-followup) loads the rows and does what these say. Approved by Abram Dec 28 2026.
//
//   A text from the shop, no reply for 2 business days  → email A, then quote_day3, then quote_day7
//   No text from the shop                               → quote_day1 / quote_day3 / quote_day7
//   No phone, and Abram emailed from the CRM            → email A ('I emailed you'), once, nothing after
//   A reply on any channel, the site's own forms included, stops it for good. A call only the phone AI answered is not one.
//   Every email waits for the age of the quote it is about (QUOTE_STAGES), whatever went out on an older quote.

import { addDaysYmd, getTorontoClock, weekdayLabel, weekdayOfYmd } from '../business-hours.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const NOTE_AFTER_TEXT = 'quote_text_noreply';
export const NOTE_AFTER_EMAIL = 'quote_email_noreply';
const LAST_NOTES = ['quote_day7', 'cart_day7']; // both say 'Last note from me'
const MAX_AUTO_EMAILS = 3;
const WAIT_BUSINESS_DAYS = 2;
// A business day here = Monday to Saturday minus these (Ontario's public holidays). The showroom's closed and
// by-appointment days are NOT in it: Abram answers texts through a closure. Add the 2028 dates before the end of 2027.
export const STATUTORY_HOLIDAYS = [
  '2026-12-25', '2026-12-26',
  '2027-01-01', '2027-02-15', '2027-03-26', '2027-05-24', '2027-07-01', '2027-09-06', '2027-10-11', '2027-12-25', '2027-12-26',
  '2027-12-27', '2027-12-28', // the days in lieu: Dec 25 and 26 2027 fall on a weekend
];
const NOTE_TO_DAY3_MS = 3 * DAY;
const DAY3_TO_DAY7_MS = 4 * DAY;
const MAX_START_AGE_MS = 14 * DAY;
// Email A names a weekday ('on Tuesday'). From a week on, that day name points at the wrong week.
const DAY_NAME_MAX_AGE_DAYS = 6;

// The day 1 / 3 / 7 emails: how old the quote must be, and the gap to the last email when the shop never texted.
// After email A the gaps are the two above, and the quote ages here still count.
export const QUOTE_STAGES = [
  { template: 'quote_day1', minAgeMs: 1 * DAY, minGapMs: 0 },
  { template: 'quote_day3', minAgeMs: 3 * DAY, minGapMs: 40 * HOUR },
  { template: 'quote_day7', minAgeMs: 7 * DAY, minGapMs: 72 * HOUR },
];

export const isQuoteEmail = (template) => /^(quote|cart)_day\d$/.test(template || '') || template === NOTE_AFTER_TEXT || template === NOTE_AFTER_EMAIL;

export function digits10(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : null;
}

/**
 * The phone line's own 'sorry we missed you / your call' text: nobody typed it, it is not about the quote.
 * IT IS TOLD APART BY ITS WORDING ALONE. If the phone lane changes these first words, every such text counts as a text
 * from the shop: day 1 / 3 / 7 stop, and 2 business days later the customer gets email A, 'I texted you on Tuesday',
 * about a text Abram never wrote. Change both together. The words are set in the phone lane (the workspace repo, not
 * this one): MISSED_HEAD in retell/worker/src/sms.mjs, sent by retell/missed_gh.py, which refuses any other opening.
 */
const isMissedCallText = (body) => /bbs flooring:\s*sorry we missed you/i.test(body || '');

/**
 * What one comms_events row means for the follow-up.
 *   'reply'     the customer texted, left a voicemail, or a person at the shop took their call
 *   'shop_text' a text from the shop
 *   'call'      a call the shop placed, or a missed call nobody picked up
 *   null        nothing: a call only the phone AI answered, or the line's own missed-call text
 * comms_events shows an AI call as an answered call; phone_ai_calls.comms_event_id is what tells them apart.
 */
export function commsMeaning(row, aiCallIds) {
  const inbound = String(row.direction).toLowerCase() === 'inbound';
  if (Number(row.event_type) === 1 || row.event_subtype === '0') {
    if (inbound) return 'reply';
    return isMissedCallText(row.transcription) ? null : 'shop_text';
  }
  if (!inbound) return 'call';
  if (row.is_voicemail || String(row.event_subtype).toLowerCase() === 'voicemail') return 'reply';
  if (aiCallIds.has(row.id)) return null;
  return row.is_missed ? 'call' : 'reply';
}

const num = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v)); // an empty cost is not a zero
const same = (a, b) => Math.abs(a - b) <= 0.02; // false when either is NaN

/**
 * What a calculator quote covers, proven on its own row: 'install', 'materials', or null = cannot tell.
 *   install    installation_cost above 0, or a stair calculator row (tax 0, total = subtotal = stair_total, its own note)
 *   materials  a floor calculator row with installation_cost exactly 0 and figures that add up with 13% HST
 * Email A offers a measure on 'install' only, and does not go out on null. Cart quotes never get here (the cron has its own path).
 */
export function quoteCovers(q) {
  const [install, subtotal, tax, total, stairTotal] = [q.installation_cost, q.subtotal, q.tax, q.total, q.stair_total].map(num);
  if (install > 0) return 'install';
  if (q.product_name === 'Stair Renovation') {
    const proven = stairTotal > 0 && tax === 0 && same(total, subtotal) && same(total, stairTotal) && String(q.notes || '').includes('Stair Calculator estimate');
    return proven ? 'install' : null;
  }
  const floor = q.product_name && !/stair/i.test(q.product_name) && num(q.square_footage) > 0;
  const addsUp = subtotal > 0 && same(tax, subtotal * 0.13) && same(total, subtotal + tax);
  return floor && install === 0 && addsUp ? 'materials' : null;
}

const two = (n) => String(n).padStart(2, '0');
const clock = (ms) => { const c = getTorontoClock(new Date(ms)); return { ymd: c.ymd, hm: `${two(c.hour)}:${two(c.minute)}` }; };

const isBusinessDay = (ymd) => weekdayOfYmd(ymd) !== 0 && !STATUTORY_HOLIDAYS.includes(ymd);
function nextBusinessDay(ymd) {
  let d = addDaysYmd(ymd, 1);
  while (!isBusinessDay(d)) d = addDaysYmd(d, 1);
  return d;
}

/** 'YYYY-MM-DD HH:MM' in Toronto, `days` business days after `ms`. A Sunday or holiday starts at the next business day, 00:00. */
export function businessDaysAfter(ms, days = WAIT_BUSINESS_DAYS) {
  let { ymd, hm } = clock(ms);
  if (!isBusinessDay(ymd)) { ymd = nextBusinessDay(ymd); hm = '00:00'; }
  for (let i = 0; i < days; i += 1) ymd = nextBusinessDay(ymd);
  return `${ymd} ${hm}`;
}
const torontoStamp = (ms) => { const { ymd, hm } = clock(ms); return `${ymd} ${hm}`; };

const stop = (reason) => ({ action: 'stop', reason });
const maxOf = (list) => list.reduce((a, b) => (a >= b ? a : b));

/**
 * The next automatic email of one calculator quote.
 * @param {object} p
 * @param {number} p.now
 * @param {number} p.createdMs     when the quote was saved
 * @param {string|null} p.phone    the quote's phone
 * @param {{template: string, at: number}[]} p.autos   automatic quote emails this PERSON got, oldest first
 * @param {{method: string, at: number}[]} p.manual    what Abram logged or sent from the CRM, or emailed from his own mailbox, since this quote
 * @param {{meaning: string, at: number}[]} p.comms    commsMeaning() of the person's calls and texts, nulls left out
 * @param {boolean} p.wroteIn      an email from them came in, or they filled in a form on the site
 * @returns {{action: 'stop', reason: string} | {action: 'send'|'wait', template: string, due: string, day?: string}}
 *   due = Toronto 'YYYY-MM-DD HH:MM'
 */
export function nextQuoteEmail({ now, createdMs, phone, autos, manual, comms, wroteIn }) {
  const got = new Set(autos.map((a) => a.template));
  if (LAST_NOTES.some((t) => got.has(t))) return stop('had_last_note');
  if (autos.length >= MAX_AUTO_EMAILS) return stop('three_emails_sent');
  if (wroteIn || comms.some((c) => c.meaning === 'reply')) return stop('replied');
  if (comms.some((c) => c.meaning === 'call')) return stop('in_conversation');
  if (manual.some((m) => m.method !== 'email')) return stop('manual_followup');

  const texts = comms.filter((c) => c.meaning === 'shop_text').map((c) => c.at);
  const emails = manual.map((m) => m.at);
  const today = torontoStamp(now);
  const at = (template, due, extra = {}) => ({ action: today >= due ? 'send' : 'wait', template, due, ...extra });
  // Never on the heels of something Abram sent himself.
  const quiet = texts.length || emails.length ? businessDaysAfter(Math.max(...texts, ...emails)) : '';

  const noteAt = autos.findIndex((a) => a.template === NOTE_AFTER_TEXT || a.template === NOTE_AFTER_EMAIL);
  if (noteAt >= 0) {
    if (autos[noteAt].template === NOTE_AFTER_EMAIL) return stop('sequence_complete');
    if (emails.length) return stop('manual_followup');
    if (noteAt > 0) return stop('was_in_old_sequence');
    const last = autos[autos.length - 1];
    const [template, gap] = got.has('quote_day3') ? ['quote_day7', DAY3_TO_DAY7_MS] : ['quote_day3', NOTE_TO_DAY3_MS];
    const { minAgeMs } = QUOTE_STAGES.find((s) => s.template === template); // a newer quote is not followed up within the hour
    return at(template, maxOf([torontoStamp(Math.max(last.at + gap, createdMs + minAgeMs)), quiet]));
  }

  const note = (template, sentMs) => {
    const { ymd } = clock(sentMs);
    const sendDay = maxOf([quiet.slice(0, 10), today.slice(0, 10)]);
    if (sendDay > addDaysYmd(ymd, DAY_NAME_MAX_AGE_DAYS)) return stop('day_name_too_old');
    return at(template, quiet, { day: weekdayLabel(ymd) });
  };
  if (texts.length) return note(NOTE_AFTER_TEXT, Math.max(...texts));
  if (emails.length) return digits10(phone) ? stop('manual_followup') : note(NOTE_AFTER_EMAIL, Math.max(...emails));

  if (now - createdMs > MAX_START_AGE_MS) return stop('quote_too_old');
  const stage = QUOTE_STAGES.find((s) => !got.has(s.template));
  const last = autos.length ? autos[autos.length - 1].at + stage.minGapMs : 0;
  return at(stage.template, torontoStamp(Math.max(createdMs + stage.minAgeMs, last)));
}
