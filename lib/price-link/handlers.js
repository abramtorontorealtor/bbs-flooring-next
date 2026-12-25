// Price links: the DB steps, written against a Supabase service-role client passed in (`sb`), so
// tests run them on a fake. Table `price_links` is service role only: a browser session (anon or
// signed in) cannot read or write it. Rules and wording: lib/price-link/core.js.
import {
  buildLinkRow, linkState, normalizeLinkCode, cartRowForLine, newLinkCode,
} from './core.js';

const PRODUCT_FIELDS = 'id, name, slug, sku, image_url, price_per_sqft, sale_price_per_sqft, in_stock, sqft_per_box, lot_boxes_left, hide_price, promo, has_variants, variants_json, is_variant';
const ORDER_FIELDS = 'id, order_number, status, payment_status, payment_method';

/** The products and hidden quote prices a set of lines needs. */
export async function loadLineSources(sb, productIds) {
  const ids = [...new Set((productIds || []).filter((v) => typeof v === 'string' && v))];
  if (!ids.length) return { productsById: {}, quoteById: {} };
  const { data: prods, error } = await sb.from('products').select(PRODUCT_FIELDS).in('id', ids);
  if (error) throw error;
  const { data: quotes, error: qErr } = await sb.from('product_quote_prices').select('product_id, option_key, price_per_sqft').in('product_id', ids);
  if (qErr) throw qErr;
  const quoteById = {};
  for (const r of quotes || []) (quoteById[r.product_id] ||= {})[r.option_key || ''] = Number(r.price_per_sqft);
  return { productsById: Object.fromEntries((prods || []).map((p) => [p.id, p])), quoteById };
}

/**
 * Make a link. Returns { ok: true, link, warnings } or { ok: false, error, message, warnings? }.
 * error 'needs_confirm' = the price is far from the reference: the caller shows the warnings and
 * sends the same input again with confirmed: true.
 */
export async function createPriceLink(sb, input, { via = 'admin', now = new Date() } = {}) {
  const ids = (Array.isArray(input?.lines) ? input.lines : []).map((l) => l?.product_id);
  const { productsById, quoteById } = await loadLineSources(sb, ids);
  const built = buildLinkRow(input, productsById, quoteById, { via, now });
  if (!built.ok) return built;
  // A code collision is a 1 in 10^17 event; one retry with a fresh code covers it.
  for (let attempt = 0; attempt < 2; attempt++) {
    const row = attempt === 0 ? built.row : { ...built.row, code: newLinkCode() };
    const { data, error } = await sb.from('price_links').insert(row).select('*').single();
    if (!error && data) return { ok: true, link: data, warnings: built.warnings };
    if (error && error.code !== '23505') throw error;
  }
  return { ok: false, error: 'db', message: 'Could not save the link. Try again.' };
}

/** A link by its code, with the order it points at and where it stands. */
export async function loadPriceLink(sb, rawCode, now = new Date()) {
  const code = normalizeLinkCode(rawCode);
  if (!code) return { link: null, order: null, state: 'not_found', resume: null };
  const { data: link, error } = await sb.from('price_links').select('*').eq('code', code).maybeSingle();
  if (error) throw error;
  if (!link) return { link: null, order: null, state: 'not_found', resume: null };
  let order = null;
  if (link.order_id) {
    const { data: o, error: oErr } = await sb.from('orders').select(ORDER_FIELDS).eq('id', link.order_id).maybeSingle();
    if (oErr) throw oErr;
    order = o || null;
  }
  return { link, order, ...linkState(link, order, now) };
}

/** Count an opening of the customer's page (never fails the page). */
export async function noteOpened(sb, link, now = new Date()) {
  try {
    await sb.from('price_links').update({
      open_count: (Number(link.open_count) || 0) + 1,
      ...(link.first_opened_at ? {} : { first_opened_at: now.toISOString() }),
    }).eq('id', link.id);
  } catch { /* a counter */ }
}

/**
 * Put the link's lines in a cart. Any line of the same floor + option already in that cart is
 * replaced, so tapping twice (or having added the floor from its page first) never doubles it.
 */
export async function seedCart(sb, link, sessionId) {
  if (typeof sessionId !== 'string' || !/^session_[A-Za-z0-9_]{6,80}$/.test(sessionId)) return { ok: false, error: 'bad_session' };
  const { data: existing, error } = await sb.from('cart_items').select('id, product_id, sku, item_type').eq('session_id', sessionId);
  if (error) throw error;
  const sku = (v) => String(v ?? '').trim();
  const stale = (existing || []).filter((it) => (!it.item_type || it.item_type === 'product')
    && link.lines.some((l) => l.product_id === it.product_id && sku(l.sku) === sku(it.sku)));
  if (stale.length) {
    const { error: delErr } = await sb.from('cart_items').delete().in('id', stale.map((it) => it.id));
    if (delErr) throw delErr;
  }
  const { error: insErr } = await sb.from('cart_items').insert(link.lines.map((l) => cartRowForLine(l, sessionId)));
  if (insErr) throw insErr;
  return { ok: true, lines: link.lines.length };
}

/**
 * Point the link at a new order, only if it still points where it did when it was read
 * (compare-and-swap): two checkouts on one link cannot both take it. True when this order got it.
 */
export async function attachOrder(sb, link, { id, order_number }, now = new Date()) {
  let q = sb.from('price_links').update({ order_id: id, order_number, ordered_at: now.toISOString() }).eq('id', link.id).eq('status', 'open');
  q = link.order_id ? q.eq('order_id', link.order_id) : q.is('order_id', null);
  const { data, error } = await q.select('id');
  if (error) throw error;
  return Array.isArray(data) && data.length === 1;
}

/** Undo attachOrder when the order row could not be saved. */
export async function detachOrder(sb, link, orderId) {
  await sb.from('price_links')
    .update({ order_id: link.order_id || null, order_number: link.order_number || null, ordered_at: link.ordered_at || null })
    .eq('id', link.id).eq('order_id', orderId);
}

/** Cancel an open link. A link with a placed order stays as the record of that order. */
export async function cancelPriceLink(sb, id, now = new Date()) {
  const { data: link, error } = await sb.from('price_links').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!link) return { ok: false, error: 'not_found' };
  if (link.status === 'cancelled') return { ok: true, already: true, link };
  const { error: upErr } = await sb.from('price_links').update({ status: 'cancelled', cancelled_at: now.toISOString() }).eq('id', id);
  if (upErr) throw upErr;
  return { ok: true, already: false, link: { ...link, status: 'cancelled' } };
}

/** The latest links with where each stands, for Admin. */
export async function listPriceLinks(sb, { limit = 50, now = new Date() } = {}) {
  const { data: links, error } = await sb.from('price_links').select('*').order('created_at', { ascending: false }).limit(limit);
  if (error) throw error;
  const orderIds = [...new Set((links || []).map((l) => l.order_id).filter(Boolean))];
  let ordersById = {};
  if (orderIds.length) {
    const { data: orders, error: oErr } = await sb.from('orders').select(ORDER_FIELDS).in('id', orderIds);
    if (oErr) throw oErr;
    ordersById = Object.fromEntries((orders || []).map((o) => [o.id, o]));
  }
  return (links || []).map((l) => {
    const order = l.order_id ? ordersById[l.order_id] || null : null;
    return { ...l, ...linkState(l, order, now), order_status: order?.status || null };
  });
}
