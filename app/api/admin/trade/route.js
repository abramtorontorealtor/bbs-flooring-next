import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { isUuid } from '@/lib/trade/application';
import { setTradeRole } from '@/lib/trade/handlers';

export const dynamic = 'force-dynamic';

const FIELDS = 'id, created_at, email, contact_name, phone, company_name, trade_type, monthly_volume, hst_number, message, user_id, status, decided_at, decided_via, activated_at';

/** GET /api/admin/trade -> the latest 100 trade applications (admin only). Decisions go to /api/trade/decide. */
export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;
  const { data, error: dbErr } = await getSupabaseAdminClient()
    .from('trade_applications').select(FIELDS).order('created_at', { ascending: false }).limit(100);
  if (dbErr) return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 });
  return NextResponse.json({ success: true, applications: data || [] }, { headers: { 'Cache-Control': 'no-store' } });
}

/**
 * POST /api/admin/trade  { user_id, trade: true | false }
 * Admin switch on one account, with no application and no email: member <-> trade. Never changes an admin.
 */
export async function POST(request) {
  const { error } = await requireAdmin();
  if (error) return error;
  let body;
  try { body = await request.json(); } catch { body = null; }
  if (!isUuid(body?.user_id) || typeof body?.trade !== 'boolean') {
    return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 });
  }
  try {
    const ok = await setTradeRole(getSupabaseAdminClient(), body.user_id, body.trade);
    if (!ok) return NextResponse.json({ success: false, error: 'This account cannot be changed here' }, { status: 409 });
    return NextResponse.json({ success: true, role: body.trade ? 'trade' : 'member' });
  } catch (e) {
    console.error('[Trade] admin switch failed:', e?.message);
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 });
  }
}
