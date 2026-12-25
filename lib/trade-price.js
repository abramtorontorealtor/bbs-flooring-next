// Trade price: what an approved trade account pays for a floor.
//
// Abram's rule (Dec 23 to 25 2026): one flat rate, $0.30 a sq ft off the regular price, for an
// account he approved (users.role = 'trade', set only by his Approve or the Admin switch).
// Never on top of another price cut:
//   - a floor on sale or on clearance (the row's flags, a sale price on the row or on the option)
//   - a supplier promo price or a price he set on a price link (source 'promo' / 'quoted')
//   - a call-for-price floor (hide_price), and every brand in TRADE_OFF_BRANDS
// `products` has no cost column, so 'low margin' cannot be worked out here: a brand is taken
// out by name. To take another brand out, add it to TRADE_OFF_BRANDS (lower case).
//
// Pure: no I/O, no clock. lib/order-line-price.js calls it, so the product page, the cart, the
// written cart quote and the order route all get the same answer. WHO is a trade account is
// never decided here and never read from the browser on the server (lib/trade/session.js).

export const TRADE_RATE = 0.30;
export const TRADE_OFF_BRANDS = ['vidar'];
// A trade price is never worked out below this (a data slip such as a $0.25 row price).
export const TRADE_MIN_UNIT = 0.50;

const round2 = (n) => Math.round(n * 100) / 100;

export function brandIsOff(brand) {
  const b = String(brand || '').trim().toLowerCase();
  if (!b) return false;
  return TRADE_OFF_BRANDS.some((off) => b === off || b.startsWith(`${off} `));
}

/**
 * Why a line gets no trade price, or null when it does.
 * @param product  the products row the line is billed from
 * @param lp       priceOrderLine()'s result for the line, before any trade price
 */
export function tradeBlock(product, lp) {
  if (!product || !lp || lp.refuse) return 'NO_PRICE';
  const unit = Number(lp.unit);
  if (!Number.isFinite(unit) || unit <= 0) return 'NO_PRICE';
  if (lp.source !== 'row' && lp.source !== 'option') return 'OTHER_PRICE'; // promo, quoted
  if (product.hide_price === true) return 'HIDDEN_PRICE';
  if (brandIsOff(product.brand)) return 'BRAND_OFF';
  if (product.is_clearance === true) return 'CLEARANCE';
  if (product.is_on_sale === true) return 'ON_SALE';
  if (lp.source === 'row' && product.sale_price_per_sqft != null) return 'ON_SALE';
  if (lp.source === 'option') {
    const v = lp.variant || {};
    const sale = Number(v.sale_price);
    if (v.on_sale && Number.isFinite(sale) && sale > 0) return 'ON_SALE';
  }
  if (round2(unit - TRADE_RATE) < TRADE_MIN_UNIT) return 'TOO_LOW';
  return null;
}

/**
 * The line's price for a trade account. Returns `lp` untouched when the line gets no trade price.
 * @returns lp, or { ...lp, unit, source: 'trade', trade: { rate, regular } }
 */
export function withTradePrice(product, lp) {
  if (tradeBlock(product, lp)) return lp;
  const regular = Number(lp.unit);
  return { ...lp, unit: round2(regular - TRADE_RATE), source: 'trade', trade: { rate: TRADE_RATE, regular } };
}

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** One line for Abram's order alert (Telegram HTML) when any line was billed at the trade price; '' otherwise. */
export function tradeAlertLine(items) {
  const lines = (items || []).filter((it) => it && it.price_source === 'trade');
  if (!lines.length) return '';
  const off = lines.reduce((sum, it) => sum + Number(it.trade_rate || 0) * Number(it.actual_sqft || it.sqft || it.square_footage || 0), 0);
  const names = lines.map((it) => `${esc(it.product_name || 'floor')} ${Number(it.regular_price_per_sqft).toFixed(2)} → ${Number(it.unit_price).toFixed(2)}`).join('; ');
  return `\n🛠 Trade price: ${names} (C$${off.toFixed(2)} off this order)`;
}
