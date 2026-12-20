// The price hold on a cart quote ('send me this price in writing', the cart at $1,000+).
// Pure date helpers, safe in the browser: the cart box, the quote route, the emails and the
// follow-up cron all read the hold from here, so the date a shopper is promised is one rule.
//
// Rule (Abram, Dec 20 2026): a written price is held CART_QUOTE_HOLD_DAYS days, while stock
// lasts. A line billed at a supplier promo price is held only to the promo's last day when
// that is sooner. The quote's 'held to' date is the earliest of those, so no email ever
// promises a line longer than it can be billed.
//
// Checkout does NOT read the hold: it bills the database price on the day. A held price
// after a price rise is honoured by hand (the store email and the Telegram alert say so).

import { torontoToday } from './promo-price.js';

export const CART_QUOTE_HOLD_DAYS = 7;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const YMD = /^\d{4}-\d{2}-\d{2}$/;

export function addDaysYmd(ymd, n) {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** '2026-12-27' -> 'December 27' (or 'December 27, 2026' with year). */
export function holdDateLabel(ymd, { year = false } = {}) {
  if (!YMD.test(String(ymd || ''))) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}${year ? `, ${y}` : ''}`;
}

/**
 * @param lines  [{ name, promoUntil }]: promoUntil = 'YYYY-MM-DD' on a line billed at a supplier promo price, else null
 * @returns {{ heldTo: string, baseTo: string, promoLines: {name: string, until: string}[], allPromo: boolean }}
 *   heldTo = the date the whole quote is held to (earliest), baseTo = quote day + CART_QUOTE_HOLD_DAYS,
 *   promoLines = the lines whose promo ends before baseTo.
 */
export function cartQuoteHold(lines, now = new Date()) {
  const today = torontoToday(now);
  const baseTo = addDaysYmd(today, CART_QUOTE_HOLD_DAYS);
  const promoLines = [];
  for (const l of lines || []) {
    const until = String(l?.promoUntil || '');
    if (YMD.test(until) && until < baseTo) promoLines.push({ name: l.name, until: until < today ? today : until });
  }
  const heldTo = promoLines.reduce((min, l) => (l.until < min ? l.until : min), baseTo);
  return { heldTo, baseTo, promoLines, allPromo: promoLines.length > 0 && promoLines.length === (lines || []).length };
}

// quotes.notes carries the hold as 'Price held to YYYY-MM-DD' (written by app/api/quotes/cart).
export const holdNote = (heldTo) => `Price held to ${heldTo} while stock lasts.`;

/** The held-to date of a saved cart quote row; a row without the note falls back to created_at + the hold days. */
export function cartQuoteHeldTo(q) {
  const m = String(q?.notes || '').match(/Price held to (\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  const created = q?.created_at ? new Date(q.created_at) : null;
  return created && !Number.isNaN(created.getTime()) ? addDaysYmd(torontoToday(created), CART_QUOTE_HOLD_DAYS) : null;
}

/** 'active' (days left), 'last_day' (held to today) or 'ended'. */
export function holdState(heldTo, now = new Date()) {
  if (!YMD.test(String(heldTo || ''))) return 'ended';
  const today = torontoToday(now);
  if (today < heldTo) return 'active';
  return today === heldTo ? 'last_day' : 'ended';
}
