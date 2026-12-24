/**
 * Automatic price reply for a product-page price request (RequestQuoteBox, source 'pdp_quote_request').
 * Pure: no imports beyond lib/promo-price.js, so the node tests load it directly. The server part
 * (DB reads, the 7-day repeat check) is lib/contact/price-reply.js.
 *
 * Abram, Dec 24 2026 (msgs 40726, 40929 to 40941): a floor that shows its price gets no price
 * request, so this is for hide_price floors only. The price comes from ONE of two places, never
 * from the browser and never from products.price_per_sqft / variants_json[].price_per_sqft:
 *   1. the option's live supplier promo price (lib/promo-price.js: the number the page already shows), else
 *   2. a row in product_quote_prices (service role only; filled from the supplier's current price list
 *      by the workspace script scripts/quote-prices-sync.py). option_key '' = the product itself,
 *      'pattern|width|grade' = one option.
 * No row = NO automatic price and the request is answered by hand, as before. That is on purpose:
 * 20 Vidar options the list does not price still carry an old number in variants_json (one of them
 * below cost), and Wickham / Woden are not switched on.
 *
 * Never automatic: made-to-order widths, an option or product that is out of stock, a request with
 * no product id (a product name alone cannot tell the ash 'Clear 7 1/2"' from the oak one).
 * The reply makes no stock promise, no 'we will beat it', no cancel / refund line (msg 40894).
 */
import { variantPromoPrice, parseVariants, formatPromoUntil, activePromo } from './promo-price.js';

export const MAX_LIST_ROWS = 10;
const money = (n) => `$${Number(n).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num0 = (n) => Number(n).toLocaleString('en-CA', { maximumFractionDigits: 0 });
const num2 = (n) => Number(n).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const normWidth = (w) => String(w || '').replace(/"/g, '').trim();

/** 'pattern|width|grade', the key of product_quote_prices for one option. */
export function optionKey(o) {
  return `${o?.pattern || 'Standard'}|${o?.width || ''}|${o?.grade || ''}`;
}

/** A usable square footage (50 to 20,000) or null. */
export function cleanSqft(v) {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) && n >= 50 && n <= 20000 ? n : null;
}

/** Square footage written in the customer's note ('about 1,000 sq ft'), or null. */
export function sqftFromNote(message) {
  const text = String(message || '');
  const note = text.includes('Customer note:') ? text.split('Customer note:').slice(1).join(' ') : text;
  const m = /(\d[\d,]*(?:\.\d+)?)\s*(?:sq\.?\s*f(?:ee|oo)?t|square\s*f(?:ee|oo)t|sqft|sf\b|s\.f\.|feet required)/i.exec(note);
  return m ? cleanSqft(m[1]) : null;
}

function totalFor(price, sqft, box) {
  const b = Number(box);
  if (!sqft || !Number.isFinite(b) || b <= 0) return null;
  const boxes = Math.ceil(sqft / b - 1e-9);
  const covers = Math.round(boxes * b * 100) / 100;
  return { sqft, boxes, covers, total: Math.round(boxes * b * price * 100) / 100 };
}

const none = (why, extra = {}) => ({ kind: 'none', why, ...extra });

/**
 * @param product      the row the request came from (may be a child row: is_variant + parent_product_id)
 * @param parent       the parent row when `product` is a child row
 * @param asked        { sku, pattern, width, grade } of the option picked on the page, or null
 * @param quotePrices  { [option_key]: number } = the product_quote_prices rows of the PRICED row (the parent for a child)
 * @param sqft         square footage (form field or note), or null
 * @param madeToOrder  the request said 'made to order'
 * @returns { kind: 'option' | 'single' | 'list' | 'none', ... }
 */
export function resolvePriceRequest({ product, parent = null, asked = null, quotePrices = {}, sqft = null, madeToOrder = false, now = new Date() }) {
  if (!product) return none('product not found');
  let p = product;
  let want = asked && (asked.sku || asked.width || asked.grade) ? { ...asked } : null;
  if (product.is_variant) {
    if (!parent || parent.id !== product.parent_product_id) return none('child page, parent row not found');
    p = parent;
    want = { width: product.variant_width, grade: product.variant_grade, pattern: 'Standard', childRow: true };
  }
  if (p.hide_price !== true) return none('the page shows the price', { product: p });
  if (madeToOrder) return none('made to order', { product: p });
  if (p.in_stock === false) return none('product not in stock', { product: p });
  const amount = cleanSqft(sqft);
  const quoteOf = (key) => {
    const q = Number(quotePrices?.[key]);
    return Number.isFinite(q) && q > 0 ? q : null;
  };
  const priceOf = (o) => {
    const promoPrice = variantPromoPrice(p, o, now);
    if (promoPrice != null) return { price: promoPrice, promo: activePromo(p, now) };
    const q = quoteOf(optionKey(o));
    return q != null ? { price: q, promo: null } : null;
  };
  const options = parseVariants(p);
  if (options.length) {
    if (want) {
      const hits = options.filter((o) =>
        (!want.sku || o.sku === want.sku) &&
        (!want.pattern || (o.pattern || 'Standard') === want.pattern) &&
        (!want.width || normWidth(o.width) === normWidth(want.width)) &&
        (!want.grade || (want.childRow ? String(want.grade).startsWith(o.grade || '\u0000') : o.grade === want.grade)));
      if (hits.length !== 1) return none(hits.length ? 'more than one option matches the request' : 'the option asked for is not on the product', { product: p });
      const o = hits[0];
      if (o.made_to_order) return none('made to order', { product: p, option: o });
      if (o.in_stock === false) return none('option not in stock', { product: p, option: o });
      const pr = priceOf(o);
      if (!pr) return none('no list price on file for this option', { product: p, option: o });
      return { kind: 'option', product: p, option: o, ...pr, total: totalFor(pr.price, amount, o.sqft_box || p.sqft_per_box) };
    }
    const rows = options
      .filter((o) => o.in_stock !== false && !o.made_to_order)
      .map((o) => ({ option: o, ...(priceOf(o) || {}) }))
      .filter((r) => r.price != null)
      .sort((a, b) => a.price - b.price);
    if (!rows.length) return none('no priced option in stock', { product: p });
    return { kind: 'list', product: p, rows, sqft: amount };
  }
  const q = quoteOf('');
  if (q == null) return none('no list price on file', { product: p });
  return { kind: 'single', product: p, price: q, promo: null, total: totalFor(q, amount, p.sqft_per_box) };
}

/** 'Banff, Vidar White Oak Engineered Hardwood' / 'Vidar Macaroon (VS81) - 7" SPC Vinyl'. */
export function replyProductName(p) {
  const name = String(p?.name || '').trim();
  const brand = String(p?.brand || '').split(' ')[0];
  const m = /^(.*?)\s+-\s+((?:Vidar|Wickham|Woden)\b.*)$/.exec(name);
  if (m) return `${m[1]}, ${m[2]}`;
  return brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${name}` : name;
}

/** 'Herringbone 5" Character (ABCD)' (no 'Standard'). */
export function replyOptionLabel(o) {
  return [o?.pattern && o.pattern !== 'Standard' ? o.pattern : null, o?.width, o?.grade].filter(Boolean).join(' ');
}

function priceLine(price, promo) {
  return `${money(price)} a sq ft${promo ? ` (${promo.label || 'promo price'}, until ${formatPromoUntil(promo.until)})` : ''}`;
}

export function productUrl(p) {
  return `https://bbsflooring.ca/products/${p?.slug || ''}`;
}

/**
 * The email. Returns { subject, lines } where each line is plain text ('' = paragraph break);
 * lib/email.js wraps the lines in the site's email frame, tests read them as they are.
 */
export function priceReplyEmail({ firstName, result }) {
  const p = result.product;
  const name = replyProductName(p);
  const L = [`Hi ${firstName || 'there'},`, ''];
  if (result.kind === 'list') {
    L.push(`You asked for the price of ${name}. It depends on the width and grade:`, '');
    result.rows.slice(0, MAX_LIST_ROWS).forEach((r) => L.push(`${replyOptionLabel(r.option)}: ${priceLine(r.price, r.promo)}`));
    L.push('', 'Tell us the width, the grade and your square footage and we will send the total.');
  } else {
    const what = name + (result.kind === 'option' ? `, ${replyOptionLabel(result.option)}` : '');
    L.push(`You asked for the price of ${what}:`, '', priceLine(result.price, result.promo));
    const t = result.total;
    if (t) L.push(`For ${num0(t.sqft)} sq ft: ${t.boxes} boxes (${num2(t.covers)} sq ft) = ${money(t.total)} before tax. Plan about 10% extra for cuts.`);
    else L.push('Send us your square footage and we will work out the boxes and the total.');
  }
  L.push('', 'Pickup is free. Delivery to your garage in the GTA is $140.', 'Installation is quoted after a free in-home measurement.', '',
    'Questions, or ready to order? Reply to this email, or call or text (647) 428-1111.', '', 'Abram', 'BBS Flooring, 6061 Highway 7, Markham');
  return { subject: `Your price: ${name}`, lines: L, url: productUrl(p) };
}

/** The text message (GSM-7 only: no curly quotes, no dashes, no emoji). */
export function priceReplyText(result) {
  const p = result.product;
  let mid;
  if (result.kind === 'list') {
    const lo = result.rows[0];
    mid = `From ${money(lo.price)} a sqft${lo.promo ? `, promo price until ${formatPromoUntil(lo.promo.until)}` : ''}, by width and grade. Text us the width and grade for your price.`;
  } else {
    mid = `${result.kind === 'option' ? `${replyOptionLabel(result.option)}: ` : ''}${money(result.price)} a sqft${result.promo ? `, promo price until ${formatPromoUntil(result.promo.until)}` : ''}.`;
    const t = result.total;
    if (t) mid += `\n${num0(t.sqft)} sqft = ${t.boxes} boxes, ${money(t.total)} before tax and before extra for cuts.`;
  }
  return `BBS Flooring: ${replyProductName(p)}\n\n${mid}\n\n${productUrl(p)}\n\nCall or text 647-428-1111.`;
}

/** What is saved on the lead (contact_leads.metadata.auto_price) and shown in the owner's alert. */
export function autoPriceRecord(result) {
  if (!result || result.kind === 'none') return { kind: 'none', why: result?.why || 'not resolved', product_id: result?.product?.id || null };
  const base = { kind: result.kind, product_id: result.product.id, product: replyProductName(result.product) };
  if (result.kind === 'list') return { ...base, from_price: result.rows[0].price, options: Math.min(result.rows.length, MAX_LIST_ROWS) };
  return {
    ...base,
    price: result.price,
    ...(result.kind === 'option' && { option: replyOptionLabel(result.option), option_key: optionKey(result.option) }),
    ...(result.promo && { promo_until: result.promo.until }),
    ...(result.total && { sqft: result.total.sqft, boxes: result.total.boxes, total: result.total.total }),
  };
}

/** One line for the owner's Telegram alert / admin email. `sent` = { email, text, dry }. */
export function autoPriceAlertLine(record, sent = {}) {
  if (!record) return '';
  if (record.kind === 'none') return `NO AUTO PRICE: ${record.why}`;
  const price = record.kind === 'list' ? `from ${money(record.from_price)} a sq ft (${record.options} options)` : `${money(record.price)} a sq ft${record.option ? `, ${record.option}` : ''}${record.promo_until ? ' (promo)' : ''}${record.total ? `, ${num0(record.sqft)} sq ft = ${money(record.total)}` : ''}`;
  if (sent.dry) return `Auto price NOT sent (trial mode), it would say: ${price}`;
  const via = [sent.email ? 'email' : null, sent.text ? 'text' : null].filter(Boolean).join(' + ');
  if (!via) return `Auto price NOT sent (${sent.why || 'no email typed'}): ${price}`;
  return `Auto price sent by ${via}: ${price}`;
}
