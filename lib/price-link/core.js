// Price links: Abram sets a price for one customer, the customer checks out at it.
// (Abram, Dec 25 2026: 'Can I set a price for people to check out with?' Only he sets one; from
// the Admin form or by chat.) The pure part: the link code, building and checking the lines, the
// link's state, the wording. No DB, no network, so the repo's node tests import it directly.
//
// The price lives in table `price_links` (service role only). The browser never supplies it:
// /q/<code> copies the lines into the cart for display, and app/api/orders/create bills from the
// table when the checkout posts the code. See lib/price-link/handlers.js for the DB steps.
import { randomInt } from 'node:crypto';
import { torontoToday, parseVariants, variantOptionLabel } from '../promo-price.js';
import { priceOrderLine } from '../order-line-price.js';
import { addDaysYmd, holdDateLabel } from '../cart-quote-hold.js';
import { optionKey } from '../price-request-reply.js';
import { orderKey } from '../order-link.js';
import { matchLinkLines, carriesQuotedPrice } from './match.js';

export const PRICE_LINK_HOLD_DAYS = 7;       // default hold, as told to Abram
export const PRICE_LINK_MAX_HOLD_DAYS = 60;
export const PRICE_LINK_MAX_LINES = 10;
// An unpaid order on a link does not use the link up: the customer can start again.
export const REUSABLE_ORDER_STATUSES = ['awaiting_payment', 'abandoned', 'cancelled', 'quote_requested'];

const ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'; // no I, L, O, U, 0, 1: safe to read out or retype
const CODE_LEN = 12;
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const round2 = (n) => Math.round(Number(n) * 100) / 100;
const money = (n) => `C$${Number(n).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const clean = (v, max) => {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\s+/g, ' ').trim();
  return s ? s.slice(0, max) : null;
};

/** A new link code, 'K7M2QX4P9TRA'. Stored as is; shown with dashes. */
export function newLinkCode() {
  let s = '';
  for (let i = 0; i < CODE_LEN; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

/** What a customer typed or tapped -> the stored code, or null when it cannot be one. */
export function normalizeLinkCode(raw) {
  const s = String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (s.length !== CODE_LEN) return null;
  for (const ch of s) if (!ALPHABET.includes(ch)) return null;
  return s;
}

export const prettyLinkCode = (code) => String(code || '').replace(/(.{4})(?=.)/g, '$1-');
export const priceLinkPath = (code) => `/q/${prettyLinkCode(code)}`;
export const priceLinkUrl = (origin, code) => `${String(origin || '').replace(/\/$/, '')}${priceLinkPath(code)}`;

/** The hold date: an explicit 'YYYY-MM-DD', or today + days. Returns { heldTo } or { error }. */
export function resolveHeldTo({ held_to, hold_days } = {}, now = new Date()) {
  const today = torontoToday(now);
  const last = addDaysYmd(today, PRICE_LINK_MAX_HOLD_DAYS);
  if (held_to != null && held_to !== '') {
    if (!YMD.test(String(held_to))) return { error: 'The hold date must be a date like 2027-01-08.' };
    if (held_to < today) return { error: 'The hold date is in the past.' };
    if (held_to > last) return { error: `A price can be held ${PRICE_LINK_MAX_HOLD_DAYS} days at most.` };
    return { heldTo: held_to };
  }
  const days = hold_days == null || hold_days === '' ? PRICE_LINK_HOLD_DAYS : Number(hold_days);
  if (!Number.isInteger(days) || days < 1 || days > PRICE_LINK_MAX_HOLD_DAYS) {
    return { error: `Hold days must be a whole number from 1 to ${PRICE_LINK_MAX_HOLD_DAYS}.` };
  }
  return { heldTo: addDaysYmd(today, days) };
}

function findOption(product, sku) {
  const want = String(sku ?? '').trim();
  if (!want) return null;
  return parseVariants(product).find((v) => String(v?.sku || '').trim() === want) || null;
}

/**
 * What the site knows about a floor's price today, for Abram's eyes only:
 *   site  = the price checkout would bill right now (null on a hidden-price floor with no live promo)
 *   usual = the hidden quote price on file (product_quote_prices), when there is one
 */
export function referencePrices(product, option, quotePrices = {}, now = new Date()) {
  const lp = priceOrderLine(product, { sku: option ? option.sku : product.sku }, now);
  const site = lp.refuse || !(Number(lp.unit) > 0) ? null : Number(lp.unit);
  const key = option ? optionKey(option) : '';
  const usualRaw = quotePrices ? quotePrices[key] : null;
  const usual = Number(usualRaw) > 0 ? Number(usualRaw) : null;
  return { site, usual };
}

/**
 * One line of a new link, built from the product ROW. The form / chat supplies only which floor,
 * which option, how much and the price.
 * @param input        { product_id, sku?, boxes? | sqft?, price_per_sqft }
 * @param product      the products row (or undefined)
 * @param quotePrices  { [option_key]: price } rows of product_quote_prices for this product
 * @returns {{ line: object, warnings: {level: 'confirm'|'note', text: string}[] } | { error: string }}
 */
export function buildLinkLine(input, product, quotePrices = {}, now = new Date()) {
  if (!product) return { error: 'That floor was not found.' };
  const name = product.name || 'This floor';
  if (product.is_variant === true) return { error: `${name}: pick the main product page for this floor, then its option.` };
  if (product.in_stock === false) return { error: `${name} is marked out of stock, so checkout would refuse it. Mark it in stock first.` };

  let option = null;
  if (product.has_variants) {
    option = findOption(product, input?.sku);
    if (!option) return { error: `${name}: choose the width and grade.` };
    if (option.in_stock === false && !option.made_to_order) {
      return { error: `${name}, ${variantOptionLabel(option) || option.label}: this option is marked out of stock, so checkout would refuse it.` };
    }
  }

  const sqftPerBox = Number(option ? option.sqft_box : product.sqft_per_box);
  if (!(sqftPerBox > 0)) return { error: `${name} has no square feet per box on file, so a quantity cannot be worked out.` };

  let boxes = null;
  if (input?.boxes != null && input.boxes !== '') {
    boxes = Number(input.boxes);
    if (!Number.isInteger(boxes) || boxes < 1) return { error: `${name}: boxes must be a whole number.` };
  } else {
    const want = Number(input?.sqft);
    if (!(want > 0)) return { error: `${name}: enter the square feet or the number of boxes.` };
    boxes = Math.ceil(want / sqftPerBox - 1e-9);
  }
  if (boxes > 5000) return { error: `${name}: that quantity is too large for one link.` };
  const lot = Number.isInteger(product.lot_boxes_left) && product.lot_boxes_left > 0 ? product.lot_boxes_left : null;
  if (lot && boxes > lot) return { error: `${name}: only ${lot} ${lot === 1 ? 'box is' : 'boxes are'} left in this lot.` };

  const price = round2(input?.price_per_sqft);
  if (!(price > 0) || price > 100) return { error: `${name}: enter the price per square foot.` };

  const sqft = round2(boxes * sqftPerBox);
  const { site, usual } = referencePrices(product, option, quotePrices, now);
  const warnings = [];
  const ref = site ?? usual;
  if (ref == null) {
    warnings.push({ level: 'note', text: `${name}: no price on file to compare with.` });
  } else {
    const what = site != null ? 'the price on the site' : 'your usual quote price';
    if (price > ref + 0.004) warnings.push({ level: 'confirm', text: `${name}: ${money(price)} is HIGHER than ${what} (${money(ref)}).` });
    else if (price < ref * 0.75) warnings.push({ level: 'confirm', text: `${name}: ${money(price)} is ${Math.round((1 - price / ref) * 100)}% under ${what} (${money(ref)}).` });
  }

  return {
    line: {
      product_id: product.id,
      sku: String(option ? option.sku : product.sku || '').trim() || null,
      product_name: name,
      variant_label: option ? (variantOptionLabel(option) || option.label || null) : null,
      slug: product.slug || null,
      image_url: product.image_url || null,
      boxes,
      sqft_per_box: sqftPerBox,
      sqft,
      price_per_sqft: price,
      line_total: round2(price * sqft),
      site_price: site,
      usual_price: usual,
    },
    warnings,
  };
}

/**
 * The whole row for a new link.
 * @param input        { customer_name, customer_email?, customer_phone?, note?, held_to? | hold_days?, lines: [...], confirmed? }
 * @param productsById { [id]: products row }
 * @param quoteById    { [product_id]: { [option_key]: price } }
 * @returns {{ ok: true, row: object, warnings: object[] } | { ok: false, error: string, message: string, warnings?: object[] }}
 */
export function buildLinkRow(input, productsById = {}, quoteById = {}, { via = 'admin', now = new Date(), code = newLinkCode() } = {}) {
  const bad = (message) => ({ ok: false, error: 'invalid', message });
  const customerName = clean(input?.customer_name, 120);
  if (!customerName || customerName.length < 2) return bad('Enter the customer\'s name.');
  const email = clean(input?.customer_email, 254);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad('That email address does not look right.');
  const rawLines = Array.isArray(input?.lines) ? input.lines : [];
  if (!rawLines.length) return bad('Add at least one floor.');
  if (rawLines.length > PRICE_LINK_MAX_LINES) return bad(`A link holds ${PRICE_LINK_MAX_LINES} floors at most.`);
  const hold = resolveHeldTo(input, now);
  if (hold.error) return bad(hold.error);

  const lines = [];
  const warnings = [];
  const seen = new Set();
  for (const raw of rawLines) {
    const built = buildLinkLine(raw, productsById[raw?.product_id], quoteById[raw?.product_id] || {}, now);
    if (built.error) return bad(built.error);
    const key = `${built.line.product_id}|${built.line.sku || ''}`;
    if (seen.has(key)) return bad(`${built.line.product_name} is on this link twice. Put the whole quantity on one line.`);
    seen.add(key);
    lines.push(built.line);
    warnings.push(...built.warnings);
  }
  if (warnings.some((w) => w.level === 'confirm') && input?.confirmed !== true) {
    return { ok: false, error: 'needs_confirm', message: 'Check the price, then confirm.', warnings };
  }
  return {
    ok: true,
    warnings,
    row: {
      code,
      customer_name: customerName,
      customer_email: email ? email.toLowerCase() : null,
      customer_phone: clean(input?.customer_phone, 40),
      note: typeof input?.note === 'string' ? input.note.trim().slice(0, 1000) || null : null,
      lines,
      subtotal: round2(lines.reduce((s, l) => s + l.price_per_sqft * l.sqft, 0)),
      held_to: hold.heldTo,
      status: 'open',
      created_via: via === 'chat' ? 'chat' : 'admin',
    },
  };
}

/**
 * Where a link stands today.
 *   'open'      usable
 *   'ordered'   an order was placed on it (and is not an unpaid one that can be started again)
 *   'expired'   past its hold date
 *   'cancelled' Abram cancelled it
 * `resume` = the unpaid card order started on it, when there is one (the customer may finish it).
 * @param order  the orders row link.order_id points at (or null)
 */
export function linkState(link, order = null, now = new Date()) {
  if (!link) return { state: 'not_found', resume: null };
  if (link.status === 'cancelled') return { state: 'cancelled', resume: null };
  const linked = link.order_id && order ? order : null;
  if (linked && !REUSABLE_ORDER_STATUSES.includes(linked.status)) return { state: 'ordered', resume: null };
  const resume = linked && linked.payment_method === 'credit_card' && ['awaiting_payment', 'abandoned'].includes(linked.status)
    ? { id: linked.id, order_number: linked.order_number } : null;
  if (torontoToday(now) > String(link.held_to)) return { state: 'expired', resume };
  return { state: 'open', resume };
}

/** The row a link line becomes in cart_items (display only: the order route bills from the link). */
export function cartRowForLine(line, sessionId) {
  return {
    session_id: sessionId,
    product_id: line.product_id,
    product_name: line.product_name,
    variant_label: line.variant_label || null,
    sku: line.sku || null,
    sqft_needed: line.sqft,
    sqft_per_box: line.sqft_per_box,
    boxes_required: line.boxes,
    actual_sqft: line.sqft,
    price_per_sqft: line.price_per_sqft,
    line_total: line.line_total,
    image_url: line.image_url || null,
    item_type: 'product',
    quantity: 1,
  };
}

const lineLabel = (l) => [l.product_name, l.variant_label].filter(Boolean).join(', ');
const boxesWord = (n) => `${n} ${Number(n) === 1 ? 'box' : 'boxes'}`;

/**
 * The order route's decision for a posted link code.
 * @returns one of
 *   { use: false }                              no quoted line in this order: price everything as usual
 *   { use: true, pairs: Map<item, line> }       bill these lines from the link
 *   { refuse: { code, error } }                 the cart shows a quoted price that cannot be billed
 */
export function decideLinkForOrder(link, state, items, { phone = '' } = {}) {
  if (!link || state === 'not_found') return { use: false };
  const call = phone ? ` Call or text us at ${phone}` : ' Call or text us';
  if (state !== 'open') {
    const stale = (items || []).filter((it) => carriesQuotedPrice(it, link.lines));
    if (!stale.length) return { use: false };
    const names = stale.map((it) => [it.product_name, it.variant_label].filter(Boolean).join(', ')).join('; ');
    const why = state === 'expired' ? `was held to ${holdDateLabel(link.held_to)} and has ended`
      : state === 'ordered' ? 'was already used on an order'
        : 'is no longer active';
    return { refuse: { code: 'PRICE_LINK_ENDED', error: `Your quoted price on ${names} ${why}.${call} for a current price, or remove the item to check out.` } };
  }
  const { pairs, changed, missing } = matchLinkLines(link.lines, items);
  if (changed.length) {
    const c = changed[0];
    return { refuse: { code: 'PRICE_LINK_CHANGED', error: `Your quoted price on ${lineLabel(c.line)} is for ${boxesWord(c.line.boxes)}; the cart has ${boxesWord(Number(c.item.boxes_required) || 0)}. Open your price link again to reset it, or${call.toLowerCase()} for a price on the new amount.` } };
  }
  if (!pairs.size) return { use: false };
  if (missing.length) {
    return { refuse: { code: 'PRICE_LINK_CHANGED', error: `Your quoted price covers ${link.lines.length} floors together, and ${lineLabel(missing[0])} is not in the cart. Open your price link again to add it back, or${call.toLowerCase()} for an updated price.` } };
  }
  return { use: true, pairs };
}

/**
 * Price of one quoted order line, in the shape lib/order-line-price.js returns. The stock rule is
 * the regular one: a sold-out floor or option is refused even with a link.
 */
export function priceLinkedLine(product, line) {
  const option = product?.has_variants ? findOption(product, line.sku) : null;
  if (product?.has_variants && !option) return { unit: null, source: null, refuse: 'PRICE_UNAVAILABLE', variant: null, promo: null };
  if (option && option.in_stock === false && !option.made_to_order) return { unit: null, source: null, refuse: 'OUT_OF_STOCK', variant: option, promo: null };
  return { unit: Number(line.price_per_sqft), source: 'quoted', refuse: null, variant: option, promo: null };
}

/** What the customer's page and the cart may know about a link. Never the note, never Abram's reference prices. */
export function publicLink(link, stateInfo) {
  const open = stateInfo.state === 'open';
  return {
    state: stateInfo.state,
    resume_order: stateInfo.resume?.order_number || null,
    resume_key: stateInfo.resume ? orderKey(stateInfo.resume) : null, // whoever holds the link's code may finish its order
    first_name: String(link.customer_name || '').split(' ')[0] || null,
    held_to: link.held_to,
    held_label: holdDateLabel(link.held_to),
    order_number: stateInfo.state === 'ordered' ? link.order_number || null : null,
    subtotal: link.subtotal,
    lines: (link.lines || []).map((l) => ({
      product_id: l.product_id, sku: l.sku, product_name: l.product_name, variant_label: l.variant_label,
      slug: l.slug, image_url: l.image_url, boxes: l.boxes, sqft: l.sqft, sqft_per_box: l.sqft_per_box,
      price_per_sqft: l.price_per_sqft, line_total: l.line_total,
      // The regular price is shown only when the site shows one and the quote is lower.
      regular_price: open && Number(l.site_price) > Number(l.price_per_sqft) + 0.004 ? l.site_price : null,
    })),
  };
}

/** Abram's Telegram alert for a new link (HTML). Sent for every link, whoever made it. */
export function formatPriceLinkAlert(link, url) {
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rows = (link.lines || []).map((l) => {
    const ref = l.site_price != null ? ` (site ${money(l.site_price)})` : l.usual_price != null ? ` (usual quote ${money(l.usual_price)})` : '';
    return `• ${esc(lineLabel(l))}: ${boxesWord(l.boxes)}, ${l.sqft} sq ft at <b>${money(l.price_per_sqft)}</b>/sq ft${ref} = ${money(l.line_total)}`;
  });
  return [
    `🔗 <b>Price link made</b> (${link.created_via === 'chat' ? 'by chat' : 'Admin form'})`,
    `For: ${esc(link.customer_name)}${link.customer_phone ? `, ${esc(link.customer_phone)}` : ''}${link.customer_email ? `, ${esc(link.customer_email)}` : ''}`,
    ...rows,
    `Subtotal ${money(link.subtotal)} before HST and delivery. Held to ${holdDateLabel(link.held_to, { year: true })}.`,
    `Link: ${esc(url)}`,
    'Nothing was sent to the customer: send them the link yourself. Not yours? Cancel it in Admin, Price links.',
  ].join('\n');
}

/** One line added to the order's Telegram alert when lines were billed from a link. */
export function orderAlertLine(link, lines) {
  if (!link || !lines?.length) return '';
  const parts = lines.map((l) => `${money(l.price_per_sqft)}/sq ft${l.site_price != null ? ` (site ${money(l.site_price)})` : ''}`);
  return `\n🔗 Price link for ${String(link.customer_name || '').replace(/[<>&]/g, '')}: ${parts.join(', ')}`;
}
