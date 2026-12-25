// What a trade account sees in the cart and at checkout (pure, no I/O).
//
// A cart row always stores the REGULAR price: the product page writes it, and the trade price
// is never saved on a row. So a cart opened signed out, or by someone else, shows and bills the
// regular price. For an approved trade account the screen works the line out again from the
// fresh product row with priceOrderLine(..., { trade: true }), the call the order route makes,
// so the figure on screen is the figure billed.

import { priceOrderLine } from '../order-line-price.js';

const round2 = (n) => Math.round(n * 100) / 100;
const isFloorLine = (it) => !it?.item_type || it.item_type === 'product';

/**
 * @param items         cart_items rows
 * @param productsById  { [product_id]: products row with brand, price fields, sale / clearance flags, variants_json }
 * @param opts.skip     Set of cart line ids billed from a price link (those keep the quoted price)
 * @returns {{ items: object[], lines: number, saved: number }}
 *   items = the rows, trade lines carrying the trade unit + total and `trade_regular_price` / `trade_regular_total`
 */
export function tradeCartLines(items, productsById, opts = {}) {
  const skip = opts.skip || new Set();
  const now = opts.now || new Date();
  let lines = 0;
  let saved = 0;
  const out = (items || []).map((it) => {
    if (!isFloorLine(it) || skip.has(it.id)) return it;
    const p = it.product_id ? (productsById || {})[it.product_id] : null;
    const sqft = Number(it.actual_sqft || 0);
    if (!p || !(Number.isFinite(sqft) && sqft > 0)) return it;
    const lp = priceOrderLine(p, it, now, { trade: true });
    if (lp.source !== 'trade') return it;
    const total = round2(lp.unit * sqft);
    const regularTotal = round2(lp.trade.regular * sqft);
    lines += 1;
    saved += regularTotal - total;
    return { ...it, price_per_sqft: lp.unit, line_total: total, trade_regular_price: lp.trade.regular, trade_regular_total: regularTotal };
  });
  return { items: out, lines, saved: round2(saved) };
}

/** The row as stored (regular price), for anything that writes a cart line back. */
export function storedLine(it) {
  if (!it || it.trade_regular_price == null) return it;
  const { trade_regular_price, trade_regular_total, ...rest } = it;
  return { ...rest, price_per_sqft: trade_regular_price, line_total: trade_regular_total };
}
