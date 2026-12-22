import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { sendOrderPaymentConfirmed } from '@/lib/email';
import { rereserveLotForOrder } from '@/lib/lot';

export async function POST(request) {
  // SECURITY: admin-only. This flips an order to paid/completed + emails the
  // customer; it must never be callable by the public (was previously open).
  const { error: authError } = await requireAdmin();
  if (authError) return authError;

  try {
    const { orderId } = await request.json();

    if (!orderId) {
      return NextResponse.json(
        { success: false, error: 'Missing orderId' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdminClient();

    // Fetch the order
    const { data: order, error: fetchError } = await supabase
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .single();

    if (fetchError || !order) {
      return NextResponse.json(
        { success: false, error: 'Order not found' },
        { status: 404 }
      );
    }

    // State guard (CRM stress test round 1, Dec 22 2026). This button sits on a list that can be
    // stale: two people, or a phone and a desktop, on the same order. Only an order that is still
    // waiting for its payment may be marked paid; anything else is refused and nothing is emailed.
    const ref = order.order_number || 'This order';
    if (order.status === 'cancelled') {
      return NextResponse.json(
        { success: false, code: 'cancelled', error: `${ref} is cancelled. It was NOT marked paid and no email was sent.` },
        { status: 409 }
      );
    }
    if (order.payment_status !== 'pending') {
      const already = ['completed', 'captured'].includes(order.payment_status);
      return NextResponse.json(
        {
          success: false,
          code: already ? 'already_paid' : 'not_pending',
          error: already
            ? `${ref} is already marked paid. Nothing changed and no second email was sent.`
            : `${ref} is not waiting for an e-Transfer (payment: ${order.payment_status || 'none'}). Nothing changed.`,
        },
        { status: 409 }
      );
    }

    // Update order status. The WHERE repeats the guard, so of two clicks at the same moment
    // only one changes the row and only one emails the customer.
    const { data: updated, error: updateError } = await supabase
      .from('orders')
      .update({
        status: 'paid',
        payment_status: 'completed',
      })
      .eq('id', orderId)
      .eq('payment_status', 'pending')
      .neq('status', 'cancelled')
      .select('id');

    if (updateError) throw updateError;
    if (!updated || updated.length === 0) {
      return NextResponse.json(
        { success: false, code: 'already_paid', error: `${ref} was just changed by someone else. Refresh the list. No second email was sent.` },
        { status: 409 }
      );
    }

    // End-of-lot: a late e-Transfer on an order whose boxes were released → re-reserve (never fails the request)
    let lotShortfall = [];
    if (order.lot_released_at) {
      try {
        lotShortfall = await rereserveLotForOrder(supabase, orderId);
      } catch (lotErr) {
        console.error('[ConfirmPayment] lot re-reserve failed (non-fatal):', lotErr?.message);
      }
    }

    // Send confirmation email to customer — don't let email failure tank the response
    let emailSent = false;
    try {
      // The send reports failure as { success:false }; it does not throw.
      const sent = await sendOrderPaymentConfirmed({ order: { ...order, status: 'paid', payment_status: 'completed' } });
      emailSent = sent?.success === true;
      if (!emailSent) console.error('[ConfirmPayment] Email not sent (order still confirmed):', sent?.reason || sent?.error || sent?.status);
    } catch (emailErr) {
      console.error('[ConfirmPayment] Email send failed (order still confirmed):', emailErr);
    }

    return NextResponse.json({
      success: true, emailSent,
      ...(lotShortfall.length ? { lot_shortfall: lotShortfall } : {}),
    });
  } catch (error) {
    console.error('Confirm payment error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to confirm payment' },
      { status: 500 }
    );
  }
}
