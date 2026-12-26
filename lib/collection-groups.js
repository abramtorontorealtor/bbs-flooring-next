/**
 * Collection grouping — shared by /clearance, /products, category + brand grids
 * and the SSR grid. Pure, server-safe (no React, no hooks).
 *
 * Collapse an already-filtered + sorted list of colours into one group per
 * brand+collection, preserving sorted order (group position = its first
 * colour's position; hero = that first colour, i.e. the top sort_score colour
 * under Recommended). Rows without a collection stand alone.
 *
 * Group AFTER filters so a colour filter ("grey") leaves each card showing only
 * the matching colours and the hero becomes the first matching colour.
 */

import { promoFromPrice } from './promo-price.js';
import { groupVeneer } from './veneer.js';
import { groupClick } from './clickFloor.js';

// Cover colours chosen by the owner: when one of these colours is in a card's group, it
// is the card's photo, name and link, whatever the ranking says (the nightly ranking
// rewrites sort scores, so a score edit would not last). A live supplier promo still
// leads, and a filter or search that leaves the colour out falls back to the first colour.
//   Dec 26 2026, Abram: BBS Reserve engineered card leads with Bronte.
export const COVER_SLUGS = new Set([
  'bronte-bbs-reserve-select-better-engineered-american-oak-hardwood-flooring',
]);

export function getProductPrice(product) {
  return parseFloat(product.sale_price_per_sqft || product.price_per_sqft || 0);
}

export function getDiscountPct(product) {
  // Call-for-price rows: the regular price is hidden, so never advertise a % off it.
  if (product.hide_price === true) return 0;
  const reg = parseFloat(product.price_per_sqft || 0);
  const sale = parseFloat(product.sale_price_per_sqft || 0);
  if (reg > 0 && sale > 0 && sale < reg) return Math.round(((reg - sale) / reg) * 100);
  return 0;
}

/**
 * The per-sqft price a shopper SEES for this colour on its card and its PDP
 * (same precedence as ProductCard): hidden price = null, variant parents show
 * their starting price, a real sale shows the sale price, else the regular price.
 */
export function shownPrice(p) {
  if (!p || p.hide_price === true) return null;
  const num = (v) => {
    const x = parseFloat(v);
    return Number.isFinite(x) && x > 0 ? x : null;
  };
  if (p.has_variants && num(p.starting_price) != null) return num(p.starting_price);
  const reg = num(p.price_per_sqft);
  const sale = num(p.sale_price_per_sqft);
  if (reg != null && sale != null && sale < reg) return sale;
  return reg;
}

/**
 * Lowest / highest shown price across a set of colours. pricesVary = the colours
 * do NOT all cost the same, so a card or strip must say so (Abram, Dec 16 2026:
 * a price shopper who clicks another colour and meets a different price leaves).
 * `priceOf`: another reading of the price, for a trade account (components/TradeColourStrip.jsx).
 */
export function priceSpread(colours, priceOf = shownPrice) {
  const prices = (colours || []).map((c) => priceOf(c)).filter((x) => x != null);
  if (!prices.length) return { priceMin: null, priceMax: null, pricesVary: false };
  const priceMin = Math.min(...prices);
  const priceMax = Math.max(...prices);
  return { priceMin, priceMax, pricesVary: priceMax - priceMin >= 0.005 };
}

export function formatPrice(n) {
  return `C$${Number(n).toFixed(2)}`;
}

export function collectionKey(p) {
  const brand = (p.brand || '').trim().toLowerCase();
  const coll = (p.collection || '').trim().toLowerCase();
  // Variant parents (Vidar: one parent per COLOUR, variants = width/grade) group by
  // collection like everything else — 'American White Oak' is 20 colour-parents = 1 card.
  if (!coll) return `single||${p.id || p.slug}`;
  return `${brand}||${coll}`;
}

export function groupByCollection(products) {
  const map = new Map();
  const order = [];
  for (const p of products || []) {
    const key = collectionKey(p);
    let g = map.get(key);
    if (!g) {
      g = { key, hero: p, colours: [] };
      map.set(key, g);
      order.push(key);
    }
    g.colours.push(p);
  }
  return order.map((key) => {
    const g = map.get(key);
    // Supplier promo live on some colours (lib/promo-price.js): the card leads with the
    // colour that carries the lowest promo price, so "Promo from" on a collection card is
    // the collection's floor and the click lands on the page that shows it. No promo = no change.
    let hero = g.colours.find((c) => COVER_SLUGS.has(c.slug)) || g.hero;
    let floor = null;
    for (const c of g.colours) {
      const from = c.hide_price === true ? promoFromPrice(c) : null;
      if (from != null && (floor == null || from < floor)) { floor = from; hero = c; }
    }
    const discounts = g.colours.map(getDiscountPct);
    const maxDiscountPct = Math.max(0, ...discounts);
    return {
      ...g,
      hero,
      count: g.colours.length,
      minPrice: Math.min(...g.colours.map(getProductPrice)),
      maxDiscountPct,
      discountsVary: new Set(discounts).size > 1,
      ...priceSpread(g.colours),
      // Engineered veneer (lib/veneer.js): veneerChip when every colour is 3mm or thicker,
      // veneerNote ('3mm+ veneer on N of M colours') when only some are. Both null otherwise.
      ...groupVeneer(g.colours),
      // clickChip when EVERY colour is a click floor, clickNote when only some are (lib/clickFloor.js)
      ...groupClick(g.colours),
    };
  });
}
