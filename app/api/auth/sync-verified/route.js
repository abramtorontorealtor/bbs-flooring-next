import { NextResponse } from 'next/server';
import { getServiceClientOrNull } from '@/lib/supabase';
import { getSessionUser } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

/**
 * POST /api/auth/sync-verified
 *
 * Copies "this email is confirmed" from the sign-in record to the account's profile row
 * (public.users.is_verified). The browser used to write that field itself, which meant any
 * signed-in person could set it; now only the server does, and only from the sign-in record
 * of the session making the call. Takes no input. A Google sign-in arrives confirmed without
 * ever passing /api/auth/verify, so this is the one place its profile row gets the flag.
 */
export async function POST() {
  const headers = { 'Cache-Control': 'no-store' };
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401, headers });
  if (!user.email_confirmed_at) return NextResponse.json({ success: true, is_verified: false }, { headers });

  const admin = getServiceClientOrNull();
  if (!admin) return NextResponse.json({ success: false, error: 'Server error' }, { status: 503, headers });
  try {
    const { data, error } = await admin
      .from('users')
      .update({ is_verified: true, verified_at: new Date().toISOString() })
      .eq('id', user.id)
      .or('is_verified.is.null,is_verified.eq.false')
      .select('id');
    if (error) throw error;
    return NextResponse.json({ success: true, is_verified: true, changed: (data || []).length > 0 }, { headers });
  } catch (e) {
    console.error('[Auth] sync-verified failed:', e?.message);
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500, headers });
  }
}
