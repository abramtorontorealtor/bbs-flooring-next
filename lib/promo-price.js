// Promo-only pricing for call-for-price brands (Vidar, Dec 2026).
//
// A brand whose prices are hidden (products.hide_price = true) can show a price
// on the options that are on the supplier's current monthly promo, and nowhere else.
//
// Data, all on the PARENT row:
//   products.promo         jsonb | null   { until: 'YYYY-MM-DD', from_price: 3.49, label: 'December promo', starts?: 'YYYY-MM-DD' }
//   variants_json[].promo_price  number   the price to show for that option
//
// Rules (every one must hold, or the option stays "call for pricing"):
//   - the parent is a hide_price product (this helper never touches normal priced products)
//   - products.promo is set and today (Toronto) is within starts..until
//   - the option has promo_price > 0, is in stock and is not made to order
//
// OFF SWITCH: set products.promo to NULL. No deploy needed (pages refresh by ISR / revalidate).
// The promo also hides itself the day after `until`, so a sheet that is not renewed cannot go stale.

const TZ = 'America/Toronto';

/** Today's date in Toronto as 'YYYY-MM-DD'. */
export function torontoToday(now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

function readPromo(product) {
  let promo = product?.promo;
  if (!promo) return null;
  if (typeof promo === 'string') {
    try { promo = JSON.parse(promo); } catch { return null; }
  }
  if (!promo || typeof promo !== 'object') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(promo.until || ''))) return null;
  return promo;
}

/** The product's promo if it is live today, else null. Only ever non-null for hide_price products. */
export function activePromo(product, now = new Date()) {
  if (!product || product.hide_price !== true) return null;
  const promo = readPromo(product);
  if (!promo) return null;
  const today = torontoToday(now);
  if (today > promo.until) return null;
  if (promo.starts && today < promo.starts) return null;
  return promo;
}

export function parseVariants(product) {
  try {
    if (Array.isArray(product?.variants_json)) return product.variants_json;
    return JSON.parse(product?.variants_json || '[]') || [];
  } catch {
    return [];
  }
}

/**
 * True when the page calls this option 'Out of Stock'. Same rule as isVariantOutOfStock in
 * components/ProductDetailClient.jsx: a made-to-order option is never out (it goes to the quote box).
 */
function isOptionOut(variant) {
  return !!variant && !variant.made_to_order && variant.in_stock === false;
}

/**
 * The option a variant page opens on when the URL names none. The ranking mirrors the cascade in
 * components/VariantSelector.jsx (pattern: cheapest promo option's, else the one with the most
 * options; width / grade: the promo option's, else the first; veneer: the first). The product
 * page starts from this so the server HTML carries the same price and buy box the browser
 * settles on. Change one, change the other.
 *
 * Stock (Dec 27 2026): when the ranked option is out and another one is not, inStockOpening()
 * wins, here and in the selector, so a floor we have never opens on 'Out of Stock'.
 */
export function defaultVariant(product, now = new Date()) {
  return inStockOpening(product, now) || rankOptions(product, parseVariants(product), now);
}

/**
 * The option to open on INSTEAD of the ranked one: the same ranking over the options that are not
 * out. Null when there is nothing to change: ranked option not out, every option out, or the whole
 * floor marked out (the page then says 'Out of Stock' on any option, so a swap would only move the price).
 */
export function inStockOpening(product, now = new Date()) {
  if (product?.in_stock === false) return null;
  const variants = parseVariants(product);
  if (!isOptionOut(rankOptions(product, variants, now))) return null;
  return rankOptions(product, variants.filter((v) => !isOptionOut(v)), now);
}

function rankOptions(product, variants, now) {
  if (!variants.length) return null;
  const promoList = promoVariants(product, now);
  const cheapest = (pattern, width) => {
    const hit = promoList.find(({ variant: v }) =>
      (!pattern || v.pattern === pattern) && (!width || v.width === width));
    return hit ? hit.variant : null;
  };
  const uniq = (list, key) => [...new Set(list.map((v) => v[key]).filter(Boolean))];
  const patterns = uniq(variants, 'pattern');
  let pattern = '';
  if (patterns.length) {
    const promoFirst = cheapest();
    if (promoFirst?.pattern && patterns.includes(promoFirst.pattern)) pattern = promoFirst.pattern;
    else {
      const counts = {};
      variants.forEach((v) => { if (v.pattern) counts[v.pattern] = (counts[v.pattern] || 0) + 1; });
      pattern = patterns.reduce((a, b) => (counts[a] >= counts[b] ? a : b));
    }
  }
  let pool = pattern ? variants.filter((v) => v.pattern === pattern) : variants;
  const widths = uniq(pool, 'width');
  const promoWidth = cheapest(pattern)?.width;
  const width = promoWidth && widths.includes(promoWidth) ? promoWidth : (widths[0] || '');
  if (width) pool = pool.filter((v) => v.width === width);
  const grades = uniq(pool, 'grade');
  const promoGrade = cheapest(pattern, width)?.grade;
  const grade = promoGrade && grades.includes(promoGrade) ? promoGrade : (grades[0] || '');
  if (grade) pool = pool.filter((v) => v.grade === grade);
  const veneer = uniq(pool, 'veneer')[0] || '';
  return variants.find((v) =>
    (!pattern || v.pattern === pattern) && (!width || v.width === width) &&
    (!grade || v.grade === grade) && (!veneer || v.veneer === veneer)) || variants[0];
}

/** Promo price for one option, or null when that option is not on promo. */
export function variantPromoPrice(product, variant, now = new Date()) {
  if (!variant || !activePromo(product, now)) return null;
  const price = Number(variant.promo_price);
  if (!Number.isFinite(price) || price <= 0) return null;
  if (variant.in_stock === false || variant.made_to_order) return null;
  return price;
}

/** Every option on promo, cheapest first: [{ variant, price }]. */
export function promoVariants(product, now = new Date()) {
  if (!activePromo(product, now)) return [];
  return parseVariants(product)
    .map((variant) => ({ variant, price: variantPromoPrice(product, variant, now) }))
    .filter((x) => x.price != null)
    .sort((a, b) => a.price - b.price);
}

/**
 * Lowest promo price for a card or a meta tag. Uses the options when the row carries
 * variants_json, otherwise promo.from_price (card queries do not select variants_json).
 */
export function promoFromPrice(product, now = new Date()) {
  const promo = activePromo(product, now);
  if (!promo) return null;
  if (product.variants_json) {
    const list = promoVariants(product, now);
    return list.length ? list[0].price : null;
  }
  const from = Number(promo.from_price);
  return Number.isFinite(from) && from > 0 ? from : null;
}

/** 'Dec 31' from '2026-12-31' (no timezone maths: the string is already a Toronto date). */
export function formatPromoUntil(until) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(until || ''));
  if (!m) return '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[Number(m[2]) - 1]} ${Number(m[3])}`;
}

/** Short label for one option: 'Herringbone · 5" · Character (ABCD)'. */
export function variantOptionLabel(variant) {
  if (!variant) return '';
  const pattern = variant.pattern === 'Standard' ? null : variant.pattern;
  return [pattern, variant.width, variant.grade, variant.veneer].filter(Boolean).join(' \u00b7 ');
}

/** Query string that opens the PDP on one option (VariantSelector reads these params). */
export function variantQuery(variant) {
  const params = new URLSearchParams();
  if (variant?.pattern) params.set('pattern', variant.pattern);
  if (variant?.width) params.set('width', variant.width);
  if (variant?.grade) params.set('grade', variant.grade);
  if (variant?.veneer) params.set('veneer', variant.veneer);
  return params.toString();
}
