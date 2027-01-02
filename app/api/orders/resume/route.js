import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { checkRateLimit, getClientIP } from '@/lib/rate-limit';
import { bareResumeOpens, keyMatches, orderKey } from '@/lib/order-link';
import { paidPath, resumePath } from '@/lib/order-link-address';

const RATE = { maxRequests: 5, windowMs: 15 * 60 * 1000 };
// One answer for every refusal: a stranger who counts order numbers must not learn which ones exist,
// which are paid and which are not. The line is the one CheckoutClient shows by itself.
const REFUSED = 'Unable to resume this order. Please call us or start a new order.';
const refuse = (status = 400, headers) => NextResponse.json({ error: REFUSED }, { status, headers });

/**
 * Resume a previously abandoned credit card order.
 * Creates a fresh Stripe Checkout session for the same order.
 * Works for both guests and logged-in users. The link carries the order's key `k` (lib/order-link.js);
 * without it only an order from before the keys, under 30 days old, still opens.
 */
export async function POST(request) {
  try {
    const limit = checkRateLimit(`orderresume:${getClientIP(request)}`, RATE);
    if (!limit.ok) return refuse(429, { 'Retry-After': String(Math.ceil((limit.resetAt - Date.now()) / 1000)) });

    const { orderNumber, k } = await request.json();

    if (!orderNumber) {
      return NextResponse.json({ error: 'Missing order number' }, { status: 400 });
    }

    const supabase = getSupabaseAdminClient();

    // Find the order — must be in a resumable state
    const { data: order, error } = await supabase
      .from('orders')
      .select('*')
      .eq('order_number', orderNumber)
      .single();

    if (error || !order) return refuse();
    const hasKey = keyMatches(order, k);
    if (!hasKey && !bareResumeOpens(order)) return refuse();

    // Only allow resuming orders that haven't been paid/cancelled
    const resumableStatuses = ['awaiting_payment', 'abandoned'];
    if (!resumableStatuses.includes(order.status)) return refuse();

    if (order.payment_method !== 'credit_card') {
      if (!hasKey) return refuse();
      return NextResponse.json(
        { error: 'Only credit card orders can be resumed online. Please call us for e-transfer orders.' },
        { status: 400 }
      );
    }

    // Create a fresh Stripe checkout session
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeKey) {
      return NextResponse.json({ error: 'Stripe is not configured' }, { status: 503 });
    }

    const stripe = require('stripe')(stripeKey);

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://bbsflooring.ca';
    const key = orderKey(order);

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'payment',
      payment_intent_data: {
        capture_method: 'manual', // Same as original — authorize only
      },
      customer_email: order.customer_email,
      line_items: [{
        price_data: {
          currency: 'cad',
          product_data: {
            name: `BBS Flooring Order ${order.order_number}`,
          },
          unit_amount: Math.round(order.total * 100),
        },
        quantity: 1,
      }],
      success_url: `${siteUrl}${paidPath(order.order_number, key)}`,
      cancel_url: `${siteUrl}${resumePath(order.order_number, key)}`,
      metadata: {
        order_id: order.id,
        order_number: order.order_number,
      },
    });

    // Update order back to awaiting_payment (in case it was marked abandoned)
    await supabase
      .from('orders')
      .update({ status: 'awaiting_payment', payment_status: 'awaiting_payment' })
      .eq('id', order.id);

    return NextResponse.json({ checkoutUrl: session.url });
  } catch (error) {
    console.error('Resume order error:', error);
    return refuse(500);
  }
}
