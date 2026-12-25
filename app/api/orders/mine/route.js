import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { getSessionUser } from '@/lib/api-auth';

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

    const { data: orders, error } = await admin
      .from('orders')
      .select('id, order_number, status, payment_status, payment_method, items, subtotal, tax, delivery_fee, processing_fee, total, delivery_preference, shipping_city, pickup_address, pickup_reference, scheduled_date, scheduled_note, created_at, updated_at')
      .eq('customer_email', email)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) throw error;

    return NextResponse.json({ orders: orders || [] });
  } catch (error) {
    console.error('My orders error:', error);
    return NextResponse.json({ error: 'Failed to fetch orders' }, { status: 500 });
  }
}
