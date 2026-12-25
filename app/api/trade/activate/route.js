import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { getSessionUser } from '@/lib/api-auth';
import { checkRateLimit, getClientIP } from '@/lib/rate-limit';
import { verifyTradeToken, isUuid } from '@/lib/trade/application';
import { activateApplication } from '@/lib/trade/handlers';

export const dynamic = 'force-dynamic';

/**
 * POST /api/trade/activate  { a: application id, t: token from the approval email }
 *
 * Turns trade on for the SIGNED-IN account. The account comes from the session cookie, never from
 * the body. One approved application turns on one account.
 */
export async function POST(request) {
  const limit = checkRateLimit(`trade-activate:${getClientIP(request)}`, { maxRequests: 15, windowMs: 10 * 60 * 1000 });
  if (!limit.ok) return NextResponse.json({ success: false, error: 'Too many requests' }, { status: 429 });

  let body;
  try { body = await request.json(); } catch { body = null; }
  const id = body?.a;
  if (!isUuid(id) || !verifyTradeToken('activate', id, body?.t)) {
    return NextResponse.json({ success: false, error: 'invalid_link' }, { status: 400 });
  }

  const user = await getSessionUser();
  if (!user) return NextResponse.json({ success: false, error: 'sign_in' }, { status: 401 });

  try {
    const result = await activateApplication(getSupabaseAdminClient(), { id, userId: user.id });
    if (!result.ok) {
      const status = result.error === 'db' ? 500 : 409;
      return NextResponse.json({ success: false, error: result.error }, { status });
    }
    return NextResponse.json({ success: true, already: !!result.already });
  } catch (e) {
    console.error('[Trade] activate failed:', e?.message);
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 });
  }
}
