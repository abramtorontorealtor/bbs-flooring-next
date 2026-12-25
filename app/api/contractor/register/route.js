import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { sendContactAdminNotification, sendContractorCustomerConfirmation } from '@/lib/email';
import { sendTelegramAlert, formatContractorAlert } from '@/lib/telegram';
import { getVisitorIdFromRequest, identifyVisitor } from '@/lib/identify';
import { buildLeadContext } from '@/lib/leadContext';
import { checkRateLimit, getClientIP } from '@/lib/rate-limit';
import { detectContractorSpam } from '@/lib/spam-filter';
import { getSessionUser } from '@/lib/api-auth';
import { applicationRow, tradeLink, siteOrigin, tradeAlertHint } from '@/lib/trade/application';

// 3 applications per IP per 15 minutes. A real contractor applies once.
const CONTRACTOR_RATE_LIMIT = { maxRequests: 3, windowMs: 15 * 60 * 1000 };

export async function POST(request) {
  try {
    const limit = checkRateLimit(`contractor:${getClientIP(request)}`, CONTRACTOR_RATE_LIMIT);
    if (!limit.ok) {
      return NextResponse.json(
        { success: false, error: 'Too many submissions. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(Math.ceil((limit.resetAt - Date.now()) / 1000)) } }
      );
    }

    let body;
    try { body = await request.json(); } catch { body = null; }
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 });
    }
    const { company_name, contact_name, phone, email, trade_type, monthly_volume, message } = body;
    const hst_number = typeof body.hst_number === 'string' ? body.hst_number.replace(/\s+/g, ' ').trim().slice(0, 40) : '';

    if (!contact_name || !email || !phone) {
      return NextResponse.json({ success: false, error: 'Missing required fields' }, { status: 400 });
    }

    // Spam filter (Dec 2026 bot wave: gibberish names, "<random> LLC", digits-only notes).
    // `hp_ref` is the hidden honeypot input on the form. A flagged submission gets a fake 200
    // (no `saved`) so the bot does not adapt, and it never sends the confirmation email (the
    // bots use harvested third-party addresses, so that email is us spamming a stranger),
    // fires the Telegram alert, or flags an account as trade.
    // Nothing is thrown away: the row is QUARANTINED as lost / spam_bot (the marking the
    // earlier bot rows carry, already excluded from the digests) with the reason in metadata,
    // so a false positive is recoverable. Review: lost_reason='spam_bot' and metadata.quarantined.
    const spam = detectContractorSpam({
      name: contact_name, email, phone, message, company_name, trade_type, monthly_volume,
      honeypot: body.hp_ref,
    });
    if (spam.spam) {
      console.warn(`[Contractor] Spam quarantined (${spam.reason})`);
      try {
        const admin = getSupabaseAdminClient();
        const { error: qErr } = await admin.from('contact_leads').insert({
          customer_name: contact_name, customer_email: email, customer_phone: phone,
          name: contact_name, email, phone,
          message: [`Company: ${company_name || 'N/A'}`, `Trade: ${trade_type || 'N/A'}`, `Monthly Volume: ${monthly_volume || 'N/A'}`, message ? `Message: ${message}` : ''].filter(Boolean).join('\n'),
          source: 'contractor_registration',
          status: 'lost', lead_status: 'lost', lost_reason: 'spam_bot',
          metadata: { company_name: company_name || null, trade_type: trade_type || null, monthly_volume: monthly_volume || null, spam_reason: spam.reason, quarantined: true },
        });
        if (qErr) throw qErr;
      } catch (e) {
        console.error('[Contractor] quarantine insert failed:', e?.message);
      }
      return NextResponse.json({ success: true });
    }

    const supabase = getSupabaseAdminClient();
    const visitorId = getVisitorIdFromRequest(request, body);

    const detailMessage = [
      `Company: ${company_name || 'N/A'}`,
      `Trade: ${trade_type || 'N/A'}`,
      `Monthly Volume: ${monthly_volume || 'N/A'}`,
      hst_number ? `HST number: ${hst_number}` : '',
      message ? `Message: ${message}` : '',
    ].filter(Boolean).join('\n');

    const { data: leadRow, error } = await supabase
      .from('contact_leads')
      .insert({
        customer_name: contact_name,
        customer_email: email,
        customer_phone: phone,
        name: contact_name,
        email,
        phone,
        message: detailMessage,
        source: 'contractor_registration',
        status: 'new',
        lead_status: 'new',
        metadata: { company_name: company_name || null, trade_type: trade_type || null, monthly_volume: monthly_volume || null, hst_number: hst_number || null },
        visitor_id: visitorId,
      })
      .select('id')
      .maybeSingle();

    if (error) throw error;

    // The application waits for Abram's Approve / Decline (Dec 2026 trade plan). No account is
    // flagged here any more: the old code made any member account trade by typing its email into
    // this form, with no review. `user_id` = the account signed in right now (from the session
    // cookie, never from the form), so approval can turn that account on directly.
    // The lead above is already saved: a failure here must not lose it.
    let applicationId = null;
    let sessionUser = null;
    try {
      sessionUser = await getSessionUser();
      const form = { company_name, contact_name, phone, email, trade_type, monthly_volume, hst_number, message };
      const insertApplication = (userId) => supabase
        .from('trade_applications')
        .insert(applicationRow({ form, userId, leadId: leadRow?.id || null }))
        .select('id')
        .maybeSingle();
      let { data: appRow, error: appErr } = await insertApplication(sessionUser?.id || null);
      if (appErr && sessionUser) {
        // A session with no profile row fails the user_id reference: keep the application, drop the account link.
        sessionUser = null;
        ({ data: appRow, error: appErr } = await insertApplication(null));
      }
      if (appErr) throw appErr;
      applicationId = appRow?.id || null;
    } catch (e) {
      console.error('[Contractor] trade application row failed:', e?.message);
    }

    await identifyVisitor(supabase, {
      visitorId,
      email,
      phone,
      name: contact_name,
      source: 'contractor',
    });

    // Lead-context enrichment (bounded; null on failure → alerts send as before).
    let leadContext = null;
    try {
      const sessionId = typeof body.session_id === 'string' && body.session_id.length <= 128 ? body.session_id : null;
      leadContext = await buildLeadContext(supabase, { email, phone, name: contact_name, session_id: sessionId, visitor_id: visitorId }, { budgetMs: 1200 });
    } catch (e) {
      console.warn('[Contractor] lead context skipped:', e?.message);
    }

    // Send emails — AWAIT so the serverless function doesn't terminate before Brevo responds.
    try {
      const emailResults = await Promise.allSettled([
        sendContactAdminNotification({
          name: `[CONTRACTOR] ${contact_name} — ${company_name || 'No company'}`,
          email,
          phone,
          message: `Trade: ${trade_type || 'N/A'}\nVolume: ${monthly_volume || 'N/A'}\n${hst_number ? `HST number: ${hst_number}\n` : ''}${message || ''}`,
          source: 'contractor_registration',
          leadContext,
        }),
        sendContractorCustomerConfirmation({ name: contact_name, email, company_name }),
      ]);
      emailResults.forEach((r, i) => {
        if (r.status === 'rejected' || (r.value && !r.value.success)) {
          console.warn(`[Contractor] Email ${i} failed:`, r.reason || r.value);
        }
      });
    } catch (e) {
      console.error('[Contractor] Email send error:', e?.message);
    }

    // Fire Telegram alert — AWAIT so the serverless function doesn't terminate first.
    // The Review button opens /trade/decide (signed link, this chat only). Opening it decides nothing.
    try {
      const reviewUrl = applicationId ? tradeLink(siteOrigin(request.url), 'decide', applicationId) : null;
      await sendTelegramAlert(
        formatContractorAlert({ contact_name, email, phone, company_name, trade_type, monthly_volume, hst_number, message, hint: tradeAlertHint(!!reviewUrl) }, leadContext),
        reviewUrl ? { buttons: [[{ text: 'Review: approve or decline', url: reviewUrl }]] } : undefined,
      );
    } catch (e) {
      console.error('[Contractor] Telegram alert failed:', e?.message);
    }

    // `saved` = a real, persisted application. The form only counts a conversion on it.
    // `has_account` only picks the thank-you wording (signed in = 'your account shows it as pending').
    return NextResponse.json({ success: true, saved: true, has_account: !!(sessionUser && applicationId) });
  } catch (error) {
    console.error('Contractor registration error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
