import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { getSessionUser } from '@/lib/api-auth';
import { tradeStatusForUser } from '@/lib/trade/handlers';

export const dynamic = 'force-dynamic';

/** GET /api/trade/status -> { status: approved | pending | declined | none } for the signed-in account. */
export async function GET() {
  const headers = { 'Cache-Control': 'no-store' };
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401, headers });
  try {
    const { status } = await tradeStatusForUser(getSupabaseAdminClient(), user.id);
    return NextResponse.json({ success: true, status }, { headers });
  } catch (e) {
    console.error('[Trade] status failed:', e?.message);
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500, headers });
  }
}
