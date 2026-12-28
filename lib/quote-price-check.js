// Is the price in a posted quote the site's current price? (Dec 28 2026) Pure, no I/O.
//
// Every number in a quote comes from the browser. This compares the posted price per sq ft with the
// floor's current one. It only ever adds a line for the shop and picks the customer's email: a quote
// or a booking is never refused, held or dropped because of it.

import { optionTag, quotedOption, quotedUnit } from './quote-option.js';

const num = (v) => { const x = v == null || v === '' ? NaN : Number(v); return Number.isFinite(x) ? x : null; };
const apart = (a, b, by) => Math.abs(a - b) > by;

/**
 * @param quote      the posted quote; `option_sku` names the option
 * @param product    the products row for quote.product_id with variants_json, read on the server (or null)
 * @param tradeNote  lib/trade/quote-price.js confirmQuoteTrade(): a confirmed trade price is the current price
 * @returns {null | { ok: boolean, quoted: number, current: number|null, label: string|null }}
 *   null = nothing to compare (no row read, or no price posted). current null = the site shows no price.
 */
export function checkQuotePrice({ quote, product, tradeNote = null }) {
  if (!quote || !product) return null;
  const sqft = num(quote.square_footage ?? quote.sqft);
  const cost = num(quote.flooring_cost);
  const byCost = cost != null && sqft > 0 ? cost / sqft : null;
  const posted = num(quote.price_per_sqft) ?? byCost;
  if (posted == null) return null;

  const option = quotedOption(product, quote.option_sku);
  const label = optionTag(option)?.label || null;
  const shown = product.hide_price === true ? 0 : quotedUnit(product, option);
  const current = tradeNote?.applied ? tradeNote.unit : shown;
  if (!(current > 0)) return { ok: false, quoted: posted, current: null, label };
  if (apart(posted, current, 0.004)) return { ok: false, quoted: posted, current, label };
  if (byCost != null && apart(cost, current * sqft, 0.01)) return { ok: false, quoted: byCost, current, label };
  return { ok: true, quoted: posted, current, label };
}

const usd = (n) => `$${Number(n).toFixed(2)}/sqft`;

/** The shop's line (Telegram alert + admin email, plain text: escape it). '' when there is nothing to say. */
export function priceCheckAdminLine(note) {
  if (!note || note.ok) return '';
  const now = note.current == null ? 'the site shows no price' : `current ${usd(note.current)}`;
  return `⚠️ The price in this quote is not the site's current price: quoted ${usd(note.quoted)}, ${now}${note.label ? `, ${note.label}` : ''}.`;
}

/** Its line is in the saved quote's notes (the shop's alert, the admin email and the CRM show it). */
export const hasPriceWarning = (notes) => String(notes || '').includes("The price in this quote is not the site's current price");

/**
 * THE SWITCH: the customer's quote email when the posted price is not the current one.
 *   'full'      = exactly the email every quote gets (as before this check existed); only the shop is told
 *   'no_prices' = it goes out with the floor and the link back to the quote, and not one figure
 *   'hold'      = it does not go out; the calculator then says "Quote saved. We'll follow up with you."
 * It is 'full' on purpose: an honest shopper can be flagged (a browser on older JavaScript, a price changed
 * in the last few minutes, a trade session that could not be read), and what a customer reads is the
 * owner's wording to choose. Change this one word to change the quote email AND the day 1 / 3 / 7 follow-ups.
 */
export const FLAGGED_QUOTE_EMAIL = 'full';
export const customerEmailFor = (note) => (note && !note.ok ? FLAGGED_QUOTE_EMAIL : 'full');

/** Follow-up emails (cron/lead-followup): leave the total out only when the switch hides figures. */
export const followUpHidesTotal = (notes) => FLAGGED_QUOTE_EMAIL !== 'full' && hasPriceWarning(notes);
