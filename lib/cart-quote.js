// Server-side price of a saved cart, for the cart's 'send me this price in writing' box
// (app/api/quotes/cart). It prices each line the way app/api/orders/create does, so the
// figure in the email is the figure checkout bills. The browser's price_per_sqft and
// line_total are never read. Change the order route's pricing = change this too.

import { priceOrderLine } from './order-line-price.js';
import { priceSupplyLine } from './suppliesCatalog.js';
import { lotViolations } from './lot.js';
import { cartQuoteHold } from './cart-quote-hold.js';

// First words of quotes.notes on a cart quote. The follow-up cron reads it (isCartQuote).
export const CART_QUOTE_NOTE = 'CART QUOTE';
export const CART_QUOTE_HST = 0.13;

export const isCartQuote = (q) => typeof q?.notes === 'string' && q.notes.startsWith(CART_QUOTE_NOTE);

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * @param rows     cart_items rows of one session
 * @param prods    products rows for the product_ids in the cart
 * @param catalog  getSuppliesCatalog() result
 * @param opts     { trade: true } = the signed-in buyer is an approved trade account (the route reads it from the session)
 * @returns {{ lines: object[], refused: {name: string, reason: string}[], subtotal: number, tax: number, total: number, hold: object }}
 *   hold = cartQuoteHold(): the date the written price is held to (lib/cart-quote-hold.js).
 */
export async function priceCartForQuote(rows, prods, catalog, now = new Date(), opts = {}) {
  const byId = Object.fromEntries((prods || []).map((p) => [p.id, p]));
  const lines = [];
  const refused = [];
  let subtotal = 0;

  for (const it of rows || []) {
    const p = it.product_id ? byId[it.product_id] : null;
    const sqft = Number(it.actual_sqft || 0);

    // 1) Flooring line: product row + sq ft, same test as the order route.
    if (p && Number.isFinite(sqft) && sqft > 0) {
      const label = [p.name || it.product_name, it.variant_label].filter(Boolean).join(' · ');
      const lp = priceOrderLine(p, it, now, { trade: opts?.trade === true });
      if (p.in_stock === false || lp.refuse === 'OUT_OF_STOCK') { refused.push({ name: label, reason: 'OUT_OF_STOCK' }); continue; }
      if (lp.refuse || !(Number(lp.unit) > 0)) { refused.push({ name: label, reason: 'PRICE_UNAVAILABLE' }); continue; }
      subtotal += lp.unit * sqft;
      lines.push({
        kind: 'floor', name: p.name || it.product_name, option: it.variant_label || null, slug: p.slug || null,
        boxes: Number(it.boxes_required) || null, sqft, unit: lp.unit, total: round2(lp.unit * sqft),
        // A line billed at a supplier promo price is held only to the promo's last day.
        promoUntil: lp.source === 'promo' && lp.promo?.until ? String(lp.promo.until) : null,
        // A trade account's line: the email says so and prints the regular price next to it.
        trade: lp.source === 'trade' ? { rate: lp.trade.rate, regular: lp.trade.regular } : null,
      });
      continue;
    }

    // 2) Trim, transition or supply line: priced from the server catalog.
    const acc = await priceSupplyLine(it, catalog);
    if (acc != null && Number.isFinite(acc) && acc > 0) {
      const qty = Math.max(0, parseInt(it.transition_quantity ?? it.quantity ?? 0, 10) || 0);
      subtotal += acc;
      lines.push({ kind: 'extra', name: it.product_name, qty: qty || null, total: round2(acc) });
      continue;
    }

    // 3) A line the server cannot price is never quoted.
    refused.push({ name: it.product_name || 'An item', reason: 'UNPRICED' });
  }

  for (const v of lotViolations(rows, prods)) refused.push({ name: v.name, reason: 'LOT_EXCEEDED' });

  subtotal = round2(subtotal);
  const tax = round2(subtotal * CART_QUOTE_HST);
  const hold = cartQuoteHold(lines.map((l) => ({ name: [l.name, l.option].filter(Boolean).join(' · '), promoUntil: l.promoUntil || null })), now);
  return { lines, refused, subtotal, tax, total: round2(subtotal + tax), hold };
}
