import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { requireAdmin } from '@/lib/api-auth';
import { sendOrderCancelled } from '@/lib/email';
import { releaseLotForOrder } from '@/lib/lot';

export async function POST(request) {
  try {
    const { error: authError } = await requireAdmin();
    if (authError) return authError;

    const { orderId, reason, sendEmail = true } = await request.json();

    if (!orderId) {
      return NextResponse.json({ error: 'Missing orderId' }, { status: 400 });
    }

    const supabase = getSupabaseAdminClient();

    // Fetch full order
    const { data: order, error: fetchError } = await supabase
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .single();

    if (fetchError || !order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (order.status === 'cancelled') {
      return NextResponse.json({ error: 'Order is already cancelled' }, { status: 400 });
    }

    // If credit card with Stripe payment intent — cancel the authorization.
    // CRM stress test round 1 (Dec 22 2026): a Stripe failure used to be logged and the order was
    // cancelled anyway, with the customer told "cancelled" while the card was still held or
    // charged. Now the card comes first: if Stripe does not confirm the release or the refund,
    // the order stays as it is, nothing is emailed, and the screen is told why.
    // `money` says what happened to the card: 'released' (hold dropped, never charged),
    // 'refunded' (charged, refunded in full), or null (no card money to move).
    let stripeResult = null;
    let money = null;
    const notCancelled = (why, status = 502) => NextResponse.json(
      { error: `Order NOT cancelled: ${why} Nothing changed and no customer email was sent.`, code: 'stripe_failed' },
      { status }
    );
    if (order.payment_method === 'credit_card' && order.stripe_payment_intent_id) {
      const stripeKey = process.env.STRIPE_SECRET_KEY;
      if (!stripeKey) return notCancelled('the card system is not configured, so the card could not be released.', 503);
      {
        const stripe = require('stripe')(stripeKey);
        try {
          // Check current state — if captured, need to refund instead
          const pi = await stripe.paymentIntents.retrieve(order.stripe_payment_intent_id);
          if (pi.status === 'requires_capture') {
            // Auth not yet captured — cancel (no fees)
            stripeResult = await stripe.paymentIntents.cancel(order.stripe_payment_intent_id, {
              cancellation_reason: 'abandoned',
            });
            money = 'released';
          } else if (pi.status === 'succeeded') {
            // Already captured — full refund
            stripeResult = await stripe.refunds.create({
              payment_intent: order.stripe_payment_intent_id,
              reason: 'requested_by_customer',
            });
            money = 'refunded';
          }
          // Already cancelled, or never paid (requires_payment_method etc.): no money to move.
        } catch (stripeErr) {
          // A payment intent Stripe does not know holds no money: safe to go on.
          if (stripeErr?.code === 'resource_missing') {
            console.warn('[Cancel] Stripe has no such payment intent; nothing to release:', stripeErr.message);
          } else {
            console.error('[Cancel] Stripe operation failed, order left as it was:', stripeErr.message);
            return notCancelled(`Stripe could not release or refund the card (${stripeErr.message}).`);
          }
        }
      }
    }

    // Update order in DB
    const cancelReason = reason || 'out_of_stock';
    const { error: updateError } = await supabase
      .from('orders')
      .update({
        status: 'cancelled',
        payment_status: order.payment_method === 'credit_card' ? 'cancelled' : order.payment_status,
        cancelled_at: new Date().toISOString(),
        cancel_reason: cancelReason,
      })
      .eq('id', orderId);

    // DB is the source of truth — never tell the customer "cancelled" if the row didn't change.
    if (updateError) {
      console.error('[Cancel] DB update failed:', updateError);
      return NextResponse.json(
        {
          error: `Order NOT cancelled — database update failed (${updateError.message}). No customer email sent.`
            + (money ? ` The card WAS ${money} at Stripe, so tell Abram: this order needs fixing by hand.` : ''),
          stripe: stripeResult ? { status: stripeResult.status || stripeResult.object } : null,
          money,
        },
        { status: 500 }
      );
    }

    // End-of-lot: give any reserved boxes back (idempotent, never throws, never alters the response).
    try { await releaseLotForOrder(supabase, order.id); } catch (e) { console.error('[Cancel] lot release failed (non-fatal):', e?.message); }

    // Send cancellation email to customer (skippable for silent DB corrections)
    let emailed = false;
    if (sendEmail) {
      try {
        // sendOrderCancelled reports a failed send as { success:false }; it does not throw.
        const sent = await sendOrderCancelled({ order, reason: cancelReason });
        emailed = sent?.success === true;
        if (!emailed) console.warn('[Cancel] Customer email not sent:', sent?.reason || sent?.error || sent?.status);
      } catch (emailErr) {
        console.warn('[Cancel] Customer email failed (non-fatal):', emailErr);
      }
    }

    return NextResponse.json({
      success: true,
      emailed,
      emailFailed: Boolean(sendEmail) && !emailed,
      money,
      stripe: stripeResult ? { status: stripeResult.status || stripeResult.object } : null,
    });
  } catch (error) {
    console.error('Order cancel error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to cancel order' },
      { status: 500 }
    );
  }
}
