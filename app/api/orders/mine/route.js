import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { getSessionUser } from '@/lib/api-auth';
import { orderKey } from '@/lib/order-link';

// The orders the dashboard shows 'Complete Payment' on: that link needs the order's key.
const unpaidCard = (o) => ['awaiting_payment', 'abandoned'].includes(o.status) && o.payment_method === 'credit_card';

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    // The orders of the address this person signed in with, and no other. It used to prefer
    // public.users.email, a profile field: whoever could change that field would be shown
    // another customer's orders. The sign-in email is confirmed, the profile copy is not proof.
    const email = user.email;
    if (!email) {
      return NextResponse.json({ error: 'No email found' }, { status: 400 });
    }

    // Admin client: orders has no customer-facing read rule, the email filter below is the rule.
    const admin = getSupabaseAdminClient();

    const orderList = (columns) => admin
      .from('orders')
      .select(columns)
      .eq('customer_email', email)
      .order('created_at', { ascending: false })
      .limit(50);
    const COLUMNS = 'id, order_number, status, payment_status, payment_method, items, subtotal, tax, delivery_fee, processing_fee, total, delivery_preference, shipping_city, pickup_address, pickup_reference, scheduled_date, scheduled_note, created_at, updated_at';
    let { data: orders, error } = await orderList(`${COLUMNS}, requested_timing, requested_from, install_date`);
    // The timing columns are not in the database yet: the page must still list the orders.
    if (error) ({ data: orders, error } = await orderList(COLUMNS));

    if (error) throw error;

    return NextResponse.json({ orders: (orders || []).map((o) => (unpaidCard(o) ? { ...o, resume_key: orderKey(o) } : o)) });
  } catch (error) {
    console.error('My orders error:', error);
    return NextResponse.json({ error: 'Failed to fetch orders' }, { status: 500 });
  }
}
