// Who gets which automatic quote email, and when. Pure rules, no reads and no sends: the cron
// (app/api/cron/lead-followup) loads the rows and does what these say. Approved by Abram Dec 28 2026.
//
//   A text from the shop, no reply for 2 business days  → email A, then quote_day3, then quote_day7
//   No text from the shop                               → quote_day1 / quote_day3 / quote_day7
//   No phone, and Abram emailed from the CRM            → email A ('I emailed you'), once, nothing after
//   A reply on any channel stops it for good. A call only the phone AI answered is not a reply.

import { addDaysYmd, getTorontoClock, isClosedDay, nextOpenDay, weekdayLabel } from '../business-hours.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const NOTE_AFTER_TEXT = 'quote_text_noreply';
export const NOTE_AFTER_EMAIL = 'quote_email_noreply';
const LAST_NOTES = ['quote_day7', 'cart_day7']; // both say 'Last note from me'
const MAX_AUTO_EMAILS = 3;
const WAIT_BUSINESS_DAYS = 2;
const NOTE_TO_DAY3_MS = 3 * DAY;
const DAY3_TO_DAY7_MS = 4 * DAY;
const MAX_START_AGE_MS = 14 * DAY;
// Email A names a weekday ('on Tuesday'). From a week on, that day name points at the wrong week.
const DAY_NAME_MAX_AGE_DAYS = 6;

// No text from the shop: the day 1 / 3 / 7 emails, by the age of the quote and the gap to the last one.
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

/** The phone line's own 'sorry we missed you / your call' text: nobody typed it, it is not about the quote. */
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

const two = (n) => String(n).padStart(2, '0');
const clock = (ms) => { const c = getTorontoClock(new Date(ms)); return { ymd: c.ymd, hm: `${two(c.hour)}:${two(c.minute)}` }; };

/** 'YYYY-MM-DD HH:MM' in Toronto, `days` business days after `ms`. A Sunday or closed day starts at the next open day, 00:00. */
export function businessDaysAfter(ms, days = WAIT_BUSINESS_DAYS) {
  let { ymd, hm } = clock(ms);
  if (isClosedDay(ymd)) { ymd = nextOpenDay(ymd); hm = '00:00'; }
  for (let i = 0; i < days && ymd; i += 1) ymd = nextOpenDay(ymd);
  if (!ymd) throw new Error('no open day in the next 60 days');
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
 * @param {{method: string, at: number}[]} p.manual    what Abram logged or sent from the CRM on this quote
 * @param {{meaning: string, at: number}[]} p.comms    commsMeaning() of the person's calls and texts, nulls left out
 * @param {boolean} p.emailReply   an email from their address came in
 * @returns {{action: 'stop', reason: string} | {action: 'send'|'wait', template: string, due: string, day?: string}}
 *   due = Toronto 'YYYY-MM-DD HH:MM'
 */
export function nextQuoteEmail({ now, createdMs, phone, autos, manual, comms, emailReply }) {
  const got = new Set(autos.map((a) => a.template));
  if (LAST_NOTES.some((t) => got.has(t))) return stop('had_last_note');
  if (autos.length >= MAX_AUTO_EMAILS) return stop('three_emails_sent');
  if (emailReply || comms.some((c) => c.meaning === 'reply')) return stop('replied');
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
    return at(template, maxOf([torontoStamp(last.at + gap), quiet]));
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
