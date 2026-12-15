import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { sendContactAdminNotification, sendContractorCustomerConfirmation } from '@/lib/email';
import { sendTelegramAlert, formatContractorAlert } from '@/lib/telegram';
import { getVisitorIdFromRequest, identifyVisitor } from '@/lib/identify';
import { buildLeadContext } from '@/lib/leadContext';
import { checkRateLimit, getClientIP } from '@/lib/rate-limit';
import { detectContractorSpam } from '@/lib/spam-filter';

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
      message ? `Message: ${message}` : '',
    ].filter(Boolean).join('\n');

    const { error } = await supabase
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
        metadata: { company_name: company_name || null, trade_type: trade_type || null, monthly_volume: monthly_volume || null },
        visitor_id: visitorId,
      });

    if (error) throw error;

    // Auto-flag an existing site account as trade. Guarded to role 'member' so admin/trade are never touched.
    let tradeFlagged = false;
    try {
      const { data: flagged, error: flagErr } = await supabase
        .from('users')
        .update({ role: 'trade', company_name: company_name || null })
        .eq('email', String(email).trim().toLowerCase())
        .eq('role', 'member')
        .select('id');
      if (flagErr) throw flagErr;
      tradeFlagged = Array.isArray(flagged) && flagged.length > 0;
    } catch (e) {
      console.error('[Contractor] trade flag failed:', e?.message);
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
          message: `Trade: ${trade_type}\nVolume: ${monthly_volume}\n${message || ''}`,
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
    try {
      await sendTelegramAlert(formatContractorAlert({ contact_name, email, phone, company_name, trade_type, monthly_volume, message }, leadContext));
    } catch (e) {
      console.error('[Contractor] Telegram alert failed:', e?.message);
    }

    // `saved` = a real, persisted application. The form only counts a conversion on it.
    return NextResponse.json({ success: true, saved: true, trade_flagged: tradeFlagged });
  } catch (error) {
    console.error('Contractor registration error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
