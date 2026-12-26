import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { sendTelegramAlert, formatAbandonedCartAlert } from '@/lib/telegram';
import { checkRateLimit, getClientIP } from '@/lib/rate-limit';
import { getVisitorIdFromRequest, identifyVisitor } from '@/lib/identify';
import { isCompleteEmail } from '@/lib/checkout-capture';

// Flood guard: per IP per hour. One checkout sends up to 10 (lib/checkout-capture.js PAGE_MAX).
const RATE_LIMIT = { maxRequests: 30, windowMs: 60 * 60 * 1000 };
const MAX = { email: 254, name: 120, phone: 40, lines: 30, productName: 200 };

// I-2: no recovery email is sent from here. The follow-up cron (/api/cron/lead-followup) sends it
// after a real 1h delay, plus a 48h second touch, and skips anyone who ordered in the meantime.
//
// Dec 26 2026: checkout posts with a `stage` (lib/checkout-capture.js).
//   'save' = the shopper is still filling in the form: the lead row is written or updated, quietly.
//   'left' = they really left: same, then the owner's 'Abandoned Cart' Telegram alert, once per row.
//   none   = a checkout page loaded before this change: it only posted on a leave, so 'left'.
// metadata.alerted (false on insert, true once the alert is out) is also what the cron's backstop
// reads: a shopper whose browser never reported the leave is alerted from there.

const text = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '');
const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);

function cartLines(items) {
  return (Array.isArray(items) ? items : []).filter((i) => i && typeof i === 'object').slice(0, MAX.lines).map((i) => ({
    product_name: text(i.product_name, MAX.productName),
    boxes_required: num(i.boxes_required),
    actual_sqft: num(i.actual_sqft),
    quantity: num(i.quantity),
    line_total: num(i.line_total),
  }));
}

/** The lead of the last hour for this address, whatever its capitals. The oldest, if there are two. */
async function recentLead(supabase, email) {
  const { data, error } = await supabase
    .from('contact_leads')
    .select('id, customer_name, customer_email, customer_phone, metadata')
    .eq('source', 'abandoned_checkout')
    .ilike('customer_email', email.replace(/[\\%_]/g, '\\$&'))
    .gte('created_at', new Date(Date.now() - 60 * 60 * 1000).toISOString())
    .order('created_at', { ascending: true })
    .order('id', { ascending: true }) // so two requests always agree on which one is first
    .limit(5);
  if (error) console.warn('Abandoned checkout lookup failed:', error.message);
  // Compared again here: '*' in an address is a wildcard to the API and must never match someone else.
  return (data || []).find((r) => String(r.customer_email || '').trim().toLowerCase() === email.toLowerCase()) || null;
}

// Field by field: the database does not keep the order of the keys.
const cartKey = (items) => JSON.stringify((items || []).map((i) => [i.product_name, i.boxes_required, i.actual_sqft, i.quantity]));

/** Newest data wins, but an empty field never wipes one that had a value. Returns the row as it now is. */
async function updateLead(supabase, lead, { name, phone, message, cart_value, cart_items }) {
  const old = lead.metadata || {};
  const value = cart_value ?? old.cart_value ?? null;
  // The cart is written only when it changed: a save and a leave that arrive together must not put
  // each other's `alerted` back.
  const newCart = cart_items.length > 0 && (old.cart_value !== value || cartKey(old.cart_items) !== cartKey(cart_items));
  const patch = {
    ...(name && { customer_name: name }),
    ...(phone && { customer_phone: phone }),
    ...(newCart && { message, metadata: { ...old, cart_value: value, cart_items } }),
  };
  if (!Object.keys(patch).length) return lead;
  const { error } = await supabase.from('contact_leads').update(patch).eq('id', lead.id);
  if (error) console.warn('Failed to update abandoned checkout:', error.message);
  return { ...lead, ...patch };
}

export async function POST(request) {
  try {
    const body = await request.json();
    const email = text(body.customerEmail, MAX.email + 1);
    const name = text(body.customerName, MAX.name);
    const phone = text(body.customerPhone, MAX.phone);
    const lines = cartLines(body.cartItems);
    const cartValue = num(body.cartValue);
    const left = body.stage !== 'save';

    // Silent, both: a refused capture must never show in the checkout.
    if (!isCompleteEmail(email) || email.length > MAX.email) return NextResponse.json({ success: true });
    if (!checkRateLimit(`abandoned:${getClientIP(request)}`, RATE_LIMIT).ok) return NextResponse.json({ success: true });

    const supabase = getSupabaseAdminClient();
    const visitorId = getVisitorIdFromRequest(request, body);

    await identifyVisitor(supabase, { visitorId, email, phone, name, source: 'abandoned_cart' });

    // Check if this person already placed an order recently — if so, suppress everything
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { count: recentOrderCount } = await supabase
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('customer_email', email)
      .gte('created_at', tenMinutesAgo);

    if ((recentOrderCount || 0) > 0) {
      // They just placed an order — not abandoned, do nothing
      return NextResponse.json({ success: true, suppressed: true });
    }

    // What the cart was, for the CRM line, the 1h email and the cron's alert (no line prices kept).
    const message = `Abandoned checkout — Cart value: C$${(cartValue || 0).toFixed(2)} — Items: ${lines.map((i) => i.product_name).join(', ')}`;
    const cart_items = lines.map(({ line_total: _price, ...line }) => line);

    // metadata.followup_stage tracks which recovery emails have been sent (0 = none yet).
    const data = { name, phone, message, cart_value: cartValue, cart_items };
    let lead = await recentLead(supabase, email);
    if (lead) {
      lead = await updateLead(supabase, lead, data);
    } else {
      const row = {
        customer_name: name,
        customer_email: email,
        customer_phone: phone,
        message,
        source: 'abandoned_checkout',
        status: 'new',
        metadata: { followup_stage: 0, cart_value: cartValue, cart_items, alerted: false },
        visitor_id: visitorId,
      };
      const { data: saved, error } = await supabase.from('contact_leads').insert(row).select('id').single();
      if (error) console.warn('Failed to log abandoned checkout:', error.message);
      lead = { ...row, id: saved?.id || null };
      // Tapping a link right after the email sends a save and a leave together, and both can find no
      // row. The later one takes its own row back out and uses the first, so it stays one lead.
      const first = saved?.id ? await recentLead(supabase, email) : null;
      if (first && first.id !== saved.id) {
        await supabase.from('contact_leads').delete().eq('id', saved.id);
        lead = await updateLead(supabase, first, data);
      }
    }

    if (left && lead.metadata?.alerted !== true) {
      // AWAIT so it isn't dropped. A failed alert leaves alerted as it was: the cron tries again.
      const sent = await sendTelegramAlert(formatAbandonedCartAlert({
        customerName: lead.customer_name,
        customerEmail: email,
        customerPhone: lead.customer_phone,
        cartValue: cartValue ?? lead.metadata?.cart_value,
        cartItems: lines.length ? lines : lead.metadata?.cart_items,
      }));
      if (sent?.success && lead.id) {
        const { error } = await supabase.from('contact_leads').update({ metadata: { ...(lead.metadata || {}), alerted: true } }).eq('id', lead.id);
        if (error) console.warn('Failed to mark abandoned checkout as alerted:', error.message);
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Abandoned checkout tracking error:', error);
    return NextResponse.json({ success: true }); // Don't fail the UX
  }
}
