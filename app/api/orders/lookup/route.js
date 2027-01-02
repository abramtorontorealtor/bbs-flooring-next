import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { isSuppliesOnlyCart } from '@/lib/fulfilment';
import { checkRateLimit, getClientIP } from '@/lib/rate-limit';
import { bareLookupOpens, keyMatches } from '@/lib/order-link';

// One payment asks at most 6 times (CheckoutClient: once, then 5 re-checks in 30 seconds).
const RATE = { maxRequests: 30, windowMs: 15 * 60 * 1000 };

// Order lookup by order_number + its key `k` (lib/order-link.js) — returns only non-sensitive fields.
// Without the right key the answer is the one for a number that does not exist.
// Used by checkout success page to show correct delivery/pickup info
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const orderNumber = searchParams.get('order_number');
    const k = searchParams.get('k');

    if (!orderNumber) {
      return NextResponse.json({ error: 'Missing order_number' }, { status: 400 });
    }

    const limit = checkRateLimit(`orderlookup:${getClientIP(request)}`, RATE);
    if (!limit.ok) {
      return NextResponse.json({ error: 'Too many requests' },
        { status: 429, headers: { 'Retry-After': String(Math.ceil((limit.resetAt - Date.now()) / 1000)) } });
    }

    const supabase = getSupabaseAdminClient();
    const { data: order, error } = await supabase
      .from('orders')
      .select('id, order_number, delivery_preference, payment_method, status, payment_status, pickup_address, items, subtotal, tax, total, created_at')
      .eq('order_number', orderNumber)
      .single();

    const allowed = !error && order && (k ? keyMatches(order, k) : bareLookupOpens(order));
    if (!allowed) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    // S4 (Sep 12 2026): expose only a derived boolean, never the line items.
    // Lets the Stripe-return confirmation render showroom-pickup copy.
    const { id: _id, items, subtotal, tax, total, created_at, ...safe } = order;

    // Paid = the card is authorized (manual capture: the hold is on the card) or the
    // money is in. The Stripe webhook sets it and can land a few seconds after the
    // visitor is back on the site, so the return page re-checks this flag before it
    // counts a sale. E-transfer orders stay unpaid until we mark them paid.
    const paid = ['authorized', 'captured', 'completed', 'paid'].includes(safe.payment_status);

    // H7: server-truth totals + product-only line facts for the GA4 `purchase`
    // event (never customer fields). Lets the Stripe-return page fire the
    // event without depending on the cart.
    // Order numbers are sequential/guessable: only expose totals + line facts in the
    // Stripe-return window (24h) so the public endpoint can't be used to enumerate order values.
    const ageMs = Date.now() - new Date(created_at || 0).getTime();
    const lines = Array.isArray(items) ? items : [];
    const analytics = ageMs > 24 * 60 * 60 * 1000 ? null : {
      value: Number(total),
      tax: Number(tax),
      subtotal,
      payment_method: safe.payment_method,
      item_count: lines.length,
      items: lines.map((i) => ({
        item_id: i.product_id || i.sku || i.supply_code || null,
        item_name: i.product_name || i.name || null,
        price: i.unit_price ?? i.price_per_sqft ?? null,
        quantity: i.actual_sqft ?? i.qty ?? i.quantity ?? 1,
      })),
    };
    return NextResponse.json({ order: { ...safe, paid, created_at, supplies_only: isSuppliesOnlyCart(items), analytics } });
  } catch (error) {
    console.error('Order lookup error:', error);
    return NextResponse.json({ error: 'Failed to look up order' }, { status: 500 });
  }
}
