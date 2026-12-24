import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { requireAdmin } from '@/lib/api-auth';
import { sendOrderPaymentConfirmed } from '@/lib/email';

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

    // If orderId is provided, read the order first: it gives the payment intent and the state guard.
    if (orderId) {
      const supabase = getSupabaseAdminClient();
      const { data: order, error } = await supabase
        .from('orders')
        .select('order_number, status, payment_status, stripe_payment_intent_id')
        .eq('id', orderId)
        .single();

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

    const paymentIntent = await stripe.paymentIntents.capture(piId);

    // From here the card IS charged. Whatever fails below is reported, never hidden: the reply
    // says whether the order row changed (`orderUpdated`) and whether the customer was emailed
    // (`emailSent`), and carries a `warning` sentence when either did not happen.
    const amount = paymentIntent.amount_captured / 100;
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
