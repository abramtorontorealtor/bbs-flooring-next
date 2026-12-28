// The server's check of a trade price in a posted quote (pure, no I/O).
//
// Every number in a quote reaches /api/quotes/send from the browser, at unlock and again from the
// booking page. The calculator works a trade account's quote out at the trade price
// (lib/trade/shown-price.js) and says so: quote.trade_price = { unit, regular }. That claim is
// checked here against the signed-in session and the products row read on the server. The owner's
// alert and email then say whether the trade price is ALREADY in the quote, so it is never taken
// off a second time by hand, or that it is NOT CONFIRMED.

import { tradePriceAt } from './shown-price.js';

const SAME = 0.004; // two prices are the same price when they agree to the cent
const num = (v) => { const x = Number(v); return Number.isFinite(x) ? x : null; };

/**
 * Is the trade price a posted quote claims really this account's price for this floor?
 * @param quote         the posted quote
 * @param product       the products row for quote.product_id, read on the server (or null). With
 *                      variants_json: a floor sold by option is priced from its options.
 * @param sessionTrade  lib/trade/session.js getTradeSession().trade
 * @returns {null | { applied: boolean, unit: number|null, regular: number|null, reason?: string }}
 *   null = the quote claims no trade price
 */
export function confirmQuoteTrade({ quote, product, sessionTrade }) {
  const claim = quote?.trade_price;
  if (!claim || typeof claim !== 'object') return null;
  const unit = num(claim.unit);
  const regular = num(claim.regular);
  const no = (reason) => ({ applied: false, unit, regular, reason });
  if (unit == null || regular == null) return no('BAD_CLAIM');
  if (sessionTrade !== true) return no('NOT_TRADE');
  if (!product) return no('NO_PRODUCT');
  const real = tradePriceAt(product, regular, product, quote.option_sku);
  if (!real) return no('NO_TRADE_PRICE');
  if (Math.abs(real.unit - unit) > SAME) return no('PRICE_CHANGED');
  // An old booking address carries the total only: these two are checked when they are sent.
  const posted = num(quote.price_per_sqft);
  if (quote.price_per_sqft != null && (posted == null || Math.abs(posted - real.unit) > SAME)) return no('PRICE_MISMATCH');
  const sqft = num(quote.square_footage ?? quote.sqft);
  const cost = num(quote.flooring_cost);
  if (quote.flooring_cost != null && sqft != null && sqft > 0 && (cost == null || Math.abs(cost - real.unit * sqft) > 0.01)) return no('COST_MISMATCH');
  return { applied: true, unit: real.unit, regular: real.regular };
}

const usd = (n) => (n == null ? '?' : `$${Number(n).toFixed(2)}`);

/** The owner's side (Telegram alert + admin email, plain text). '' when the quote claims no trade price. */
export function tradeQuoteAdminLine(note) {
  if (!note) return '';
  if (note.applied) return `🛠 TRADE PRICE ALREADY IN THIS QUOTE: ${usd(note.regular)} → ${usd(note.unit)}/sqft. Do not take it off again.`;
  return `⚠️ TRADE PRICE NOT CONFIRMED: this quote was worked out at ${usd(note.unit)}/sqft (regular ${usd(note.regular)}), but the sender is not a signed-in approved trade account, or the floor's price changed. Check before you honour it.`;
}

/** The customer's quote email, after the price per sq ft. '' unless the server confirmed the trade price. */
export function tradeQuoteCustomerNote(note) {
  return note?.applied ? `(trade price, regular ${usd(note.regular)})` : '';
}
