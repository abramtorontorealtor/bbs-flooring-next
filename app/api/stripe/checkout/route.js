import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { MIN_CC_AMOUNT, openCardSession } from '@/lib/order-card-session';

export async function POST(request) {
  try {
    // SECURITY: never trust a client-sent amount. We accept orderId only and
    // re-read the authoritative total (and email) from the DB order record.
    const { orderId } = await request.json();

    if (!orderId) {
      return NextResponse.json(
        { error: 'Missing required field (orderId)' },
        { status: 400 }
      );
    }

    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeKey) {
      return NextResponse.json(
        { error: 'Stripe is not configured. Please contact support.' },
        { status: 503 }
      );
    }

    const supabase = getSupabaseAdminClient();

    // ── SECURITY: authoritative amount comes from the DB, not the client ──
    const { data: dbOrder, error: orderErr } = await supabase
      .from('orders')
      .select('id, total, customer_email, order_number, customer_name, shipping_city, shipping_postal_code, payment_status')
      .eq('id', orderId)
      .single();

    if (orderErr || !dbOrder) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }
    if (dbOrder.payment_status === 'completed') {
      return NextResponse.json({ error: 'Order is already paid.' }, { status: 409 });
    }

    const opened = await openCardSession(supabase, stripeKey, dbOrder);
    if (opened.refused === 'total') {
      return NextResponse.json({ error: 'Order total is invalid.' }, { status: 400 });
    }
    if (opened.refused === 'minimum') {
      return NextResponse.json(
        { error: `Minimum order amount for credit card is $${MIN_CC_AMOUNT}. For smaller orders, please use e-Transfer.` },
        { status: 400 }
      );
    }
    if (opened.refused === 'velocity') {
      return NextResponse.json(
        { error: 'Too many orders from this email. Please wait or contact us at (647) 428-1111.' },
        { status: 429 }
      );
    }

    return NextResponse.json({ checkoutUrl: opened.url });
  } catch (error) {
    console.error('Stripe checkout error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to create checkout session' },
      { status: 500 }
    );
  }
}
