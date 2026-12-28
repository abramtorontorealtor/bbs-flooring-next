// Trade price where the site prints a floor's price OUTSIDE the product page and the cart:
// product cards, the collection colour strip, the search box and the quote calculator.
// Pure, no I/O. The rule itself stays in lib/trade-price.js; every price here comes from
// priceOrderLine(..., { trade: true }), the call the cart and the order route make.
//
// A trade price is returned only when it can be stood behind:
//   - the row carries every field the rule reads. A row fetched without `is_clearance`, say, reads
//     as unknown, not as 'regular price' (list answers are cached for minutes after a deploy);
//   - its regular price is the price this screen prints, the check the product page makes too;
//   - a floor sold by option is priced from its options (`optionRow`), never from the parent row.
// Anything else = null, and the screen prints what everyone else sees.

import { priceOrderLine } from '../order-line-price.js';
import { parseVariants } from '../promo-price.js';
import { shownPrice } from '../collection-groups.js';

const RULE_FIELDS = ['brand', 'price_per_sqft', 'sale_price_per_sqft', 'is_on_sale', 'is_clearance', 'hide_price', 'has_variants'];
const CARD_FIELDS = ['id', ...RULE_FIELDS, 'starting_price', 'variant_count'];

const known = (p) => !!p && RULE_FIELDS.every((k) => p[k] !== undefined);
const same = (a, b) => Math.abs(Number(a) - Number(b)) < 0.005;

/** The few fields the trade price needs, for handing a card row from a server component to the browser. */
export function tradeFields(product) {
  const out = {};
  for (const k of CARD_FIELDS) if (product && product[k] !== undefined) out[k] = product[k];
  return out;
}

const asPrice = (lp) => ({ unit: lp.unit, regular: lp.trade.regular });

// Every option with its own price: { regular: what everyone pays, lp: what a trade account pays }.
// Stock is not read: starting_price ('From') counts sold-out options too.
function optionPrices(row) {
  const list = parseVariants(row);
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const v of list) {
    const sku = String(v?.sku || '').trim();
    if (!sku) continue;
    const one = { ...row, variants_json: [{ ...v, in_stock: true }] };
    const regular = priceOrderLine(one, { sku });
    if (regular.source !== 'option') continue;
    out.push({ sku, regular: Number(regular.unit), lp: priceOrderLine(one, { sku }, undefined, { trade: true }) });
  }
  return out;
}

/**
 * The trade price behind one printed price, or null.
 * @param product    a products row
 * @param shown      the per-sq-ft price this screen prints for it
 * @param optionRow  the same row with variants_json, needed only for a floor sold by option
 * @param sku        the option the price is for; without it any option at that price will do
 * @returns {{ unit: number, regular: number } | null}
 */
export function tradePriceAt(product, shown, optionRow = null, sku = null) {
  if (!known(product) || !(Number(shown) > 0)) return null;
  if (product.has_variants) {
    if (!known(optionRow)) return null;
    const hit = optionPrices(optionRow).find((o) => (!sku || o.sku === sku) && o.lp.source === 'trade' && same(o.regular, shown));
    return hit ? asPrice(hit.lp) : null;
  }
  const lp = priceOrderLine(product, {}, undefined, { trade: true });
  return lp.source === 'trade' && same(lp.trade.regular, shown) ? asPrice(lp) : null;
}

/**
 * The trade price for a product card. Same as above, except a floor sold by option, whose card
 * prints 'From' its cheapest option: the cheapest option at trade prices.
 */
export function tradeCardPrice(product, optionRow = null) {
  const shown = shownPrice(product);
  if (shown == null) return null;
  if (!product.has_variants) return tradePriceAt(product, shown);
  if (!known(product) || !known(optionRow)) return null;
  const options = optionPrices(optionRow);
  if (!options.length || !same(Math.min(...options.map((o) => o.regular)), shown)) return null;
  const low = options.reduce((a, b) => (b.lp.unit < a.lp.unit ? b : a));
  return low.lp.source === 'trade' && low.lp.unit < shown ? asPrice(low.lp) : null;
}

/** For everyone who is not an approved trade account: no trade price, and the price as printed today. */
export const NO_TRADE = Object.freeze({ isTrade: false, at: () => null, card: () => null, pay: shownPrice });

/** For a trade account. `optionRows` = { [product id]: row with variants_json }, null until it is read. */
export function tradePricer(optionRows = null) {
  const cards = new WeakMap(); // grids ask for the same row many times while sorting
  const optionRow = (p) => (p?.has_variants ? optionRows?.[p.id] || null : null);
  const card = (p) => {
    if (!p) return null;
    if (!cards.has(p)) cards.set(p, tradeCardPrice(p, optionRow(p)));
    return cards.get(p);
  };
  return {
    isTrade: true,
    at: (p, shown, sku) => tradePriceAt(p, shown, optionRow(p), sku),
    card,
    /** What this account pays for the colour: its trade price, else the price everyone sees. */
    pay: (p) => card(p)?.unit ?? shownPrice(p),
  };
}
