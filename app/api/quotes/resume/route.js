import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { optionSkuFromNotes } from '@/lib/quote-option';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const token = searchParams.get('token');

    if (!token || token.length < 10) {
      return NextResponse.json({ success: false, error: 'Invalid token' }, { status: 400 });
    }

    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from('quotes')
      .select('product_name, square_footage, price_per_sqft, removal_type, needs_baseboards, needs_shoe_moulding, flooring_cost, installation_cost, removal_cost, baseboard_cost, shoe_moulding_cost, delivery_cost, subtotal, tax, total, is_member, notes')
      .eq('resume_token', token)
      .single();

    if (error || !data) {
      return NextResponse.json({ success: false, error: 'Quote not found' }, { status: 404 });
    }

    // The notes are the shop's: only the option named in them leaves the server.
    const { notes, ...quote } = data;
    const optionSku = optionSkuFromNotes(notes);
    return NextResponse.json({ success: true, quote: optionSku ? { ...quote, option_sku: optionSku } : quote });
  } catch (err) {
    console.error('[Quote Resume] Error:', err);
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 });
  }
}
