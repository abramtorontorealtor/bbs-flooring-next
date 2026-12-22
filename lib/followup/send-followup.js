/**
 * POST /api/admin/send-followup: testable handler core (fix-3, parent finding on R14).
 *
 * The CRM booking planner (lib/booking/crm-followup.js) and LeadPlaybook rely on this
 * route to RECORD booking follow-up outcomes, so a log that was not written must not
 * look like success.
 *
 * Semantics:
 *  • Log-only (skipEmail): the lead_follow_ups insert IS the operation.
 *      insert fails                  → 500 { success:false, logged:false }
 *      next_follow_up_date not saved → 500 { success:false, logged:true, nextFollowUpSaved:false }
 *        (the log exists; the error says so, so a retry is a conscious duplicate note, never an email)
 *  • Email: sending is the operation and cannot be undone. Once the email is out the
 *    response is success:true, whatever happens to the bookkeeping, so the CRM never offers
 *    a resend of an email that already went. Bookkeeping failures come back as
 *    logged:false / nextFollowUpSaved:false plus a `warning`.
 *  • No service client → 503 before any email is sent.
 *  • Guards before an email goes (CRM stress test round 1, Dec 22 2026). Each one answers
 *    success:false with a `code`, and nothing is sent or logged:
 *      422 bad_recipient / placeholder / greeting   lib/followup/send-guards.js
 *      409 suppressed   the address is in email_suppressions (they unsubscribed)
 *      409 duplicate    the same subject + text went to this lead in the last 10 minutes
 *                       (a second click, or a retry after a timeout)
 *      503 guard_unavailable   a guard could not be read: fail closed, never send blind
 *    Log-only calls (skipEmail) skip all of them: nothing reaches the customer.
 *
 * deps: { requireAdmin, getSupabase, sendFollowUpEmail, logger, now? }
 * Returns { status, body } or { passthrough } (requireAdmin error response).
 */
import { checkFollowUpContent, sameEmail, DUPLICATE_WINDOW_MS } from './send-guards.js';

export const LEAD_SOURCES = Object.freeze(['quote', 'saved_quote', 'contact', 'booking']);
export const LEAD_TABLES = Object.freeze({
  quote: 'quotes', saved_quote: 'saved_quotes', contact: 'contact_leads', booking: 'bookings',
});

const json = (status, body) => ({ status, body });
const refused = (status, code, error) => json(status, { success: false, code, error, emailSent: false, logged: false });

/**
 * Reads that must pass before a customer email leaves. Returns null (send) or a refusal.
 * A read that fails refuses the send: an unsubscribed person must not get an email because
 * the lookup timed out.
 */
async function emailGuards(supabase, { to, leadId, leadSource, subject, body, nowMs }, log) {
  const addr = String(to).trim();
  try {
    // LIKE wildcards in the address are escaped: "a_b@x.com" must not match "acb@x.com".
    const pattern = addr.replace(/[\\%_]/g, (c) => `\\${c}`);
    const { data: sup, error: supErr } = await supabase
      .from('email_suppressions').select('email, created_at').ilike('email', pattern).limit(1);
    if (supErr) throw supErr;
    if (sup && sup.length) {
      return refused(409, 'suppressed',
        `${addr} unsubscribed from our emails. Nothing was sent. If they asked for this, call them or ask Abram.`);
    }

    const since = new Date(nowMs - DUPLICATE_WINDOW_MS).toISOString();
    const { data: recent, error: recErr } = await supabase
      .from('lead_follow_ups').select('subject, body, sent_at, recipient_email')
      .eq('lead_id', leadId).eq('lead_source', leadSource).eq('method', 'email')
      .gte('sent_at', since).order('sent_at', { ascending: false }).limit(10);
    if (recErr) throw recErr;
    const twin = (recent || []).find((f) => sameEmail(f, { subject, body }));
    if (twin) {
      const mins = Math.max(1, Math.round((nowMs - new Date(twin.sent_at).getTime()) / 60000));
      return refused(409, 'duplicate',
        `This same email already went to ${twin.recipient_email || addr} ${mins} minute${mins === 1 ? '' : 's'} ago. Nothing was sent again.`);
    }
    return null;
  } catch (e) {
    log.error?.('[SendFollowup] guard read failed:', e?.message || e);
    return refused(503, 'guard_unavailable',
      'Could not check the unsubscribe list and the send history. Nothing was sent. Try again in a minute.');
  }
}

export async function handleSendFollowup(request, deps) {
  const log = deps.logger || console;
  const { error: authError } = await deps.requireAdmin();
  if (authError) return { passthrough: authError };

  let body;
  try { body = await request.json(); } catch { body = null; }
  if (!body || typeof body !== 'object') return json(400, { success: false, error: 'Invalid request body' });

  const {
    leadId, leadSource, to, template, customSubject, customBody, vars = {},
    nextFollowUpDate, notes, skipEmail, method: logMethod,
  } = body;

  if (!leadId || !leadSource || !template) {
    return json(400, { success: false, error: 'Missing required fields: leadId, leadSource, template' });
  }
  if (!LEAD_SOURCES.includes(leadSource)) return json(400, { success: false, error: 'Invalid leadSource' });

  const supabase = deps.getSupabase();
  if (!supabase) {
    return json(503, { success: false, error: 'Follow-up service unavailable (database not configured)', logged: false });
  }

  // What the history row will hold; the duplicate guard compares against the same two values.
  const logSubject = customSubject || `Follow-up: ${String(template).replace(/_/g, ' ')}`;
  const logBody = customBody || `Template: ${template}`;

  try {
    // 1. Email, unless this is a call/text/note log.
    let emailSent = false;
    if (!skipEmail && to) {
      const bad = checkFollowUpContent({ to, subject: customSubject, body: customBody });
      if (bad) return refused(422, bad.code, bad.error);
      const stop = await emailGuards(supabase, {
        to, leadId, leadSource, subject: logSubject, body: logBody,
        nowMs: deps.now ? deps.now() : Date.now(),
      }, log);
      if (stop) return stop;

      const r = await deps.sendFollowUpEmail({
        to, template, vars,
        customSubject: customSubject || undefined,
        customBody: customBody || undefined,
      });
      if (!r?.success) {
        return json(500, { success: false, error: `Email failed: ${r?.reason || r?.error || 'Unknown'}`, emailSent: false, logged: false });
      }
      emailSent = true;
    }

    // 2. Follow-up log.
    let logged = false;
    try {
      const { error: insertError } = await supabase.from('lead_follow_ups').insert({
        lead_id: leadId,
        lead_source: leadSource,
        method: logMethod || 'email',
        template,
        subject: logSubject,
        body: logBody,
        recipient_email: to,
        next_follow_up_date: nextFollowUpDate || null,
        sent_by: 'admin',
        notes: notes || null,
      });
      if (insertError) log.error?.('[SendFollowup] Failed to log follow-up:', insertError?.message || insertError);
      else logged = true;
    } catch (e) {
      log.error?.('[SendFollowup] Follow-up log threw:', e?.message || e);
    }

    if (!logged && !emailSent) {
      return json(500, { success: false, emailSent: false, logged: false, error: 'Could not record the follow-up. Nothing was saved; try again.' });
    }

    // 3. next_follow_up_date on the lead row (the only field this route writes there).
    let nextFollowUpSaved = null;
    if (nextFollowUpDate) {
      nextFollowUpSaved = false;
      try {
        const { data, error: updateError } = await supabase
          .from(LEAD_TABLES[leadSource])
          .update({ next_follow_up_date: nextFollowUpDate })
          .eq('id', leadId)
          .select('id');
        if (updateError) log.error?.(`[SendFollowup] next_follow_up_date update failed:`, updateError?.message || updateError);
        else if (!data || (Array.isArray(data) && data.length === 0)) log.error?.('[SendFollowup] next_follow_up_date: lead not found');
        else nextFollowUpSaved = true;
      } catch (e) {
        log.error?.('[SendFollowup] next_follow_up_date update threw:', e?.message || e);
      }
    }

    const warnings = [];
    if (!logged) warnings.push('the follow-up was not added to the history');
    if (nextFollowUpSaved === false) warnings.push('the next follow-up date was not saved');

    if (emailSent) {
      // Partial success is still success: the email is out and must not be resent.
      return json(200, {
        success: true, emailSent, logged,
        ...(nextFollowUpSaved !== null && { nextFollowUpSaved }),
        ...(warnings.length && { warning: `Email sent, but ${warnings.join(' and ')}.` }),
      });
    }
    if (nextFollowUpSaved === false) {
      return json(500, {
        success: false, emailSent: false, logged: true, nextFollowUpSaved: false,
        error: 'Follow-up logged, but the next follow-up date was not saved. Set it again (no email is sent).',
      });
    }
    return json(200, { success: true, emailSent: false, logged: true, ...(nextFollowUpSaved !== null && { nextFollowUpSaved }) });
  } catch (err) {
    log.error?.('[SendFollowup] Error:', err?.message || err);
    return json(500, { success: false, error: 'Internal server error' });
  }
}
