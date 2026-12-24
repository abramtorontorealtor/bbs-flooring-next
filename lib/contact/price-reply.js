/**
 * Server half of the automatic price reply (rules + wording: lib/price-request-reply.js).
 * Reads the product (and its parent for a child-row page), its product_quote_prices rows and the
 * 7-day repeat check, then returns what to send. Takes the service-role Supabase client; nothing
 * here is importable by a client component, and the quote price never goes back to the browser.
 *
 * Switch: env PRICE_REQUEST_AUTO_REPLY = 'on' | 'dry' | unset. Unset = the contact form behaves as
 * it did before this file existed. 'dry' = work the price out, save it on the lead and tell Abram
 * what it WOULD have said; the customer still gets the generic 'we got your message' email.
 * Text: PRICE_REQUEST_AUTO_TEXT = 'on' only marks the lead text_status 'pending'; the text itself is
 * sent from 647-428-1111 by a job on the ops box that does not exist yet (Abram's go on the wording first).
 */
import { resolvePriceRequest, sqftFromNote, cleanSqft, autoPriceRecord, priceReplyEmail, priceReplyText } from '../price-request-reply.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLS = 'id,name,sku,slug,brand,category,hide_price,sqft_per_box,in_stock,promo,variants_json,is_variant,parent_product_id,variant_width,variant_grade';
export const REPEAT_DAYS = 7;
const last10 = (s) => String(s || '').replace(/\D/g, '').slice(-10);
const str = (v, max = 80) => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : undefined);

export function priceReplyMode(env = process.env) {
  const v = String(env?.PRICE_REQUEST_AUTO_REPLY || '').trim().toLowerCase();
  return v === 'on' || v === 'dry' ? v : 'off';
}
export function priceTextMode(env = process.env) {
  return String(env?.PRICE_REQUEST_AUTO_TEXT || '').trim().toLowerCase() === 'on' ? 'on' : 'off';
}

/** @returns {{ record: object, email: {subject, lines, url}|null, text: string|null }} */
export async function buildPriceReply(supabase, body, { name, email, phone, leadId = null, now = new Date() } = {}) {
  const nothing = (why, product_id = null) => ({ record: { kind: 'none', why, product_id }, email: null, text: null });
  const productId = str(body?.product_id, 36);
  if (!productId || !UUID.test(productId)) return nothing('no product id in the request');

  const { data: product, error } = await supabase.from('products').select(COLS).eq('id', productId).maybeSingle();
  if (error) throw error;
  if (!product) return nothing('product not found', productId);
  let parent = null;
  if (product.is_variant && product.parent_product_id) {
    const pr = await supabase.from('products').select(COLS).eq('id', product.parent_product_id).maybeSingle();
    if (pr.error) throw pr.error;
    parent = pr.data || null;
  }
  const pricedId = parent ? parent.id : product.id;
  const qr = await supabase.from('product_quote_prices').select('option_key, price_per_sqft').eq('product_id', pricedId);
  if (qr.error) throw qr.error;
  const quotePrices = {};
  (qr.data || []).forEach((r) => { quotePrices[r.option_key || ''] = Number(r.price_per_sqft); });

  const v = body?.variant && typeof body.variant === 'object' ? body.variant : null;
  const asked = v ? { sku: str(v.sku), pattern: str(v.pattern), width: str(v.width), grade: str(v.grade) } : null;
  const result = resolvePriceRequest({
    product, parent, asked, quotePrices,
    sqft: cleanSqft(body?.sqft) ?? sqftFromNote(body?.message),
    madeToOrder: body?.made_to_order === true || /MADE TO ORDER/.test(String(body?.message || '')),
    now,
  });
  if (result.kind === 'none') return { record: autoPriceRecord(result), email: null, text: null };

  // One automatic price per person per product: a repeat inside 7 days sends nothing more.
  const since = new Date(now.getTime() - REPEAT_DAYS * 86400000).toISOString();
  let q = supabase.from('contact_leads').select('id, customer_phone, customer_email, metadata')
    .eq('source', 'pdp_quote_request').gte('created_at', since).eq('metadata->auto_price->>product_id', result.product.id).limit(50);
  if (leadId) q = q.neq('id', leadId);
  const prior = await q;
  if (prior.error) throw prior.error;
  const me = { phone: last10(phone), email: String(email || '').trim().toLowerCase() };
  const repeat = (prior.data || []).some((r) => {
    const a = r.metadata?.auto_price;
    if (!a || !(a.email_sent === true || a.text_status === 'sent' || a.text_status === 'pending')) return false;
    return (me.phone.length === 10 && last10(r.customer_phone) === me.phone) || (me.email && String(r.customer_email || '').trim().toLowerCase() === me.email);
  });
  if (repeat) return nothing(`a price for this floor already went to this person in the last ${REPEAT_DAYS} days`, result.product.id);

  const firstName = String(name || '').trim().split(/\s+/)[0] || '';
  return { record: autoPriceRecord(result), email: priceReplyEmail({ firstName, result }), text: priceReplyText(result) };
}
