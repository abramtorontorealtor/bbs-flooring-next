import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { requireAdmin } from '@/lib/api-auth';
import { checkRateLimit, getClientIP } from '@/lib/rate-limit';
import { sendTradeApprovedEmail } from '@/lib/email';
import { verifyTradeToken, tradeLink, siteOrigin, tradeApprovedEmail, isUuid, TRADE_DECISIONS } from '@/lib/trade/application';
import { decideApplication } from '@/lib/trade/handlers';

export const dynamic = 'force-dynamic';

/**
 * POST /api/trade/decide  { a: application id, decision: 'approved' | 'declined', t?: link token }
 *
 * Approve or decline one trade application. Two ways in, nothing else:
 *   - the signed review link from Abram's Telegram alert (`t`), or
 *   - a signed-in admin (Admin, Customers), no token.
 * Approve sends the applicant ONE email (the first time only). Decline sends nothing.
 * No price changes for anyone: role 'trade' is still a label.
 */
export async function POST(request) {
  const limit = checkRateLimit(`trade-decide:${getClientIP(request)}`, { maxRequests: 20, windowMs: 10 * 60 * 1000 });
  if (!limit.ok) return NextResponse.json({ success: false, error: 'Too many requests' }, { status: 429 });

  let body;
  try { body = await request.json(); } catch { body = null; }
  const id = body?.a;
  const decision = body?.decision;
  if (!isUuid(id) || !TRADE_DECISIONS.includes(decision)) {
    return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 });
  }

  let via = 'telegram_link';
  if (!verifyTradeToken('decide', id, body?.t)) {
    const { error } = await requireAdmin();
    if (error) return error;
    via = 'admin';
  }

  try {
    const sb = getSupabaseAdminClient();
    const result = await decideApplication(sb, { id, decision, via });
    if (!result.ok) {
      const status = result.error === 'not_found' ? 404 : 500;
      return NextResponse.json({ success: false, error: result.error }, { status });
    }

    let emailed = false;
    let emailError = null;
    if (decision === 'approved' && !result.already) {
      const origin = siteOrigin(request.url);
      const activateUrl = result.needsActivation ? tradeLink(origin, 'activate', id) : null;
      if (result.needsActivation && !activateUrl) {
        emailError = 'no_link_secret';
      } else {
        try {
          const mail = tradeApprovedEmail({
            name: result.app.contact_name,
            company: result.app.company_name,
            activateUrl,
            accountUrl: `${origin}/account`,
          });
          const sent = await sendTradeApprovedEmail({ email: result.app.email, mail });
          emailed = !!sent?.success;
          if (!emailed) emailError = 'send_failed';
        } catch (e) {
          console.error('[Trade] approval email failed:', e?.message);
          emailError = 'send_failed';
        }
      }
    }

    return NextResponse.json({
      success: true,
      status: decision,
      already: result.already,
      attached: result.attached,
      needs_activation: result.needsActivation,
      emailed,
      email_error: emailError,
    });
  } catch (e) {
    console.error('[Trade] decide failed:', e?.message);
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 });
  }
}
