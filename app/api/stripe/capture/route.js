import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { requireAdmin } from '@/lib/api-auth';
import { sendOrderPaymentConfirmed } from '@/lib/email';
import { captureAmount } from '@/lib/capture-amount';

export async function POST(request) {
  try {
    // Admin-only: verify caller is admin
    const { error: authError } = await requireAdmin();
    if (authError) return authError;

    const { paymentIntentId, orderId } = await request.json();

    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeKey) {
      return NextResponse.json({ error: 'Stripe is not configured.' }, { status: 503 });
    }

    const stripe = require('stripe')(stripeKey);
    let piId = paymentIntentId;
    let order = null;

    // If orderId is provided, read the order first: it gives the payment intent and the state guard.
    if (orderId) {
      const supabase = getSupabaseAdminClient();
      const { data, error } = await supabase
        .from('orders')
        .select('order_number, status, payment_status, stripe_payment_intent_id, total')
        .eq('id', orderId)
        .single();

      order = data;
      if (error || !order) {
        return NextResponse.json({ error: 'Order not found. The card was NOT charged.' }, { status: 404 });
      }
      // State guard (CRM stress test round 1, Dec 22 2026): a stale screen must not charge a
      // cancelled order or send a second "payment confirmed" for one already captured.
      const ref = order.order_number || 'This order';
      if (order.status === 'cancelled') {
        return NextResponse.json(
          { error: `${ref} is cancelled. The card was NOT charged.`, code: 'cancelled' },
          { status: 409 }
        );
      }
      if (order.payment_status === 'captured') {
        return NextResponse.json(
          { error: `${ref} is already captured. The card was not charged again and no second email was sent.`, code: 'already_captured' },
          { status: 409 }
        );
      }
      if (!piId && !order.stripe_payment_intent_id) {
        return NextResponse.json(
          { error: 'No payment intent found for this order. The Stripe webhook may not have fired yet.' },
          { status: 400 }
        );
      }
      piId = piId || order.stripe_payment_intent_id;
    }

    if (!piId) {
      return NextResponse.json({ error: 'Missing paymentIntentId or orderId' }, { status: 400 });
    }

    // An order is charged what its row says, never more than the hold: the row can be lower when a piece
    // is not supplied. Stripe takes ONE capture per hold and releases the rest, so it is settled here.
    let paymentIntent;
    let holdCents = null;
    let partial = false;
    const hold = order && await stripe.paymentIntents.retrieve(piId);
    if (hold && hold.status === 'requires_capture' && hold.amount_capturable !== 0) {
      holdCents = hold.amount_capturable;
      const take = captureAmount(order.total, holdCents);
      if (!take.ok) {
        const ref = order.order_number || 'This order';
        const why = {
          above_hold: () => `${ref} now totals $${(take.cents / 100).toFixed(2)} but the card hold is only $${(holdCents / 100).toFixed(2)}.`,
          no_total: () => `${ref} has no usable total.`,
          no_hold: () => `The card hold for ${ref} could not be read.`,
        }[take.reason]();
        return NextResponse.json({ error: `${why} The card was NOT charged.`, code: take.reason }, { status: 409 });
      }
      partial = take.partial;
      if (partial) console.log(`[Capture] ${order.order_number}: taking ${take.cents} of the ${holdCents} held (cents, ${hold.currency})`);
      // No idempotency key of ours: Stripe takes one capture per hold anyway, and a fixed key
      // repeated a saved Stripe error for 24 h and let a double press email the customer twice.
      paymentIntent = await stripe.paymentIntents.capture(
        piId,
        partial ? { amount_to_capture: take.cents } : {}
      );
    } else {
      // No order given: the whole hold. Nothing left to capture: Stripe's own error comes back.
      paymentIntent = await stripe.paymentIntents.capture(piId);
    }

    // From here the card IS charged. Whatever fails below is reported, never hidden: the reply
    // says whether the order row changed (`orderUpdated`) and whether the customer was emailed
    // (`emailSent`), and carries a `warning` sentence when either did not happen.
    const amount = paymentIntent.amount_received / 100; // a payment intent has no `amount_captured` (that is a charge's field)
    let orderUpdated = null;
    let emailSent = null;
    const problems = [];

    // Update order status in Supabase + send customer confirmation
    if (orderId) {
      const supabase = getSupabaseAdminClient();
      orderUpdated = false;
      emailSent = false;
      try {
        const { data: rows, error: updateError } = await supabase
          .from('orders')
          .update({ payment_status: 'captured', status: 'confirmed' })
          .eq('id', orderId)
          .select('id');
        if (updateError) console.error('[Capture] Order update failed after capture:', updateError.message);
        else orderUpdated = Array.isArray(rows) && rows.length > 0;
      } catch (dbErr) {
        console.error('[Capture] Order update threw after capture:', dbErr?.message);
      }
      if (!orderUpdated) problems.push('the order still shows as not captured (tell Abram, do NOT press Capture again)');

      // Fetch full order to send confirmation email
      const { data: fullOrder } = await supabase
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .single();

      if (fullOrder) {
        try {
          // The send reports failure as { success:false }; it does not throw.
          const sent = await sendOrderPaymentConfirmed({ order: { ...fullOrder, status: 'confirmed', payment_status: 'captured' } });
          emailSent = sent?.success === true;
          if (!emailSent) console.warn('[Capture] Confirmation email not sent:', sent?.reason || sent?.error || sent?.status);
        } catch (emailErr) {
          console.warn('[Capture] Confirmation email failed (non-fatal):', emailErr);
        }
      }
      if (!emailSent) problems.push('the confirmation email did not go out (call or email the customer)');
    }

    return NextResponse.json({
      success: true,
      status: paymentIntent.status,
      amount_captured: amount,
      partial,
      hold_amount: holdCents === null ? amount : holdCents / 100,
      orderUpdated,
      emailSent,
      ...(problems.length && { warning: `Card charged $${amount.toFixed(2)}, but ${problems.join(' and ')}.` }),
    });
  } catch (error) {
    console.error('Stripe capture error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to capture payment' },
      { status: 500 }
    );
  }
}
