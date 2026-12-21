import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { sendTelegramAlert, formatFinancingRequestAlert } from '@/lib/telegram';
import { checkRateLimit, getClientIP } from '@/lib/rate-limit';
import { getMonthlyPayment } from '@/lib/financing';
import { isCartQuote } from '@/lib/cart-quote';

// 'Apply to pay monthly' on the quote calculator and the stair calculator (Dec 2026).
// The tap marks the saved quote as financing wanted and alerts Abram, then the browser opens
// Financeit. Until this route the calculators linked straight out: nothing was saved and
// nobody knew a shopper on a $5,000+ job had gone to apply.
//
// The quote is read from the database by its id (a uuid the browser only gets from
// /api/quotes/send after its own quote is saved), so name, phone and total in the alert are
// the saved ones, never what a request claims. One alert per quote: a second tap is a no-op.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FINANCING_NOTE = 'Financing requested';
const PLACEMENTS = { quote_calculator: 'quote calculator', stair_calculator: 'stair calculator' };
const RATE_LIMIT = { maxRequests: 10, windowMs: 10 * 60 * 1000 };

const money = (n) => Number(n).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export async function POST(request) {
  try {
    const limit = checkRateLimit(`quote-financing:${getClientIP(request)}`, RATE_LIMIT);
    if (!limit.ok) return NextResponse.json({ success: false, error: 'Too many requests' }, { status: 429 });

    const body = await request.json().catch(() => ({}));
    const quoteId = typeof body.quoteId === 'string' ? body.quoteId.trim() : '';
    if (!UUID_RE.test(quoteId)) {
      return NextResponse.json({ success: false, error: 'Quote id is required' }, { status: 400 });
    }
    const placement = PLACEMENTS[body.placement] ? body.placement : 'quote_calculator';

    const supabase = getSupabaseAdminClient();
    const { data: q, error } = await supabase
      .from('quotes')
      .select('id, created_at, customer_name, customer_email, customer_phone, product_name, square_footage, total, stair_total, notes')
      .eq('id', quoteId)
      .maybeSingle();
    if (error) throw error;
    if (!q) return NextResponse.json({ success: false, error: 'Quote not found' }, { status: 404 });

    // Second tap on the same quote: already marked, already alerted.
    if (typeof q.notes === 'string' && q.notes.includes(FINANCING_NOTE)) {
      return NextResponse.json({ success: true, already: true });
    }

    const savedTotal = Number(q.total || q.stair_total) || 0;
    // The calculator can show more than the saved quote (a stair estimate added to a floor quote).
    // The shown figure is only ever reported beside the saved one, and only inside Financeit's range.
    const shown = Number(body.amount);
    const shownTotal = Number.isFinite(shown) && shown >= 1000 && shown <= 100000 && Math.abs(shown - savedTotal) > 1 ? shown : null;
    const amount = shownTotal || savedTotal;
    const monthly = getMonthlyPayment(amount);

    const when = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date());
    const line = `💳 ${FINANCING_NOTE} ${when}: tapped Apply in the ${PLACEMENTS[placement]}${monthly ? `, about $${monthly}/mo` : ''} on $${money(amount)}. Financeit application opened, not confirmed finished.`;
    // First line of the notes is what the CRM list shows. A cart quote's notes must keep their
    // opening text (the follow-up cron and the price hold read it), so there the line goes last.
    const notes = !q.notes ? line : isCartQuote(q) ? `${q.notes}\n${line}` : `${line}\n${q.notes}`;
    const { error: upErr } = await supabase.from('quotes').update({ notes }).eq('id', q.id);
    if (upErr) console.error('[Quote financing] note not saved:', upErr.message);

    let alerted = false;
    try {
      const res = await sendTelegramAlert(formatFinancingRequestAlert({ quote: q, placement: PLACEMENTS[placement], savedTotal, shownTotal, monthly }));
      alerted = !!res?.success;
    } catch (e) {
      console.error('[Quote financing] Telegram alert failed:', e?.message);
    }

    return NextResponse.json({ success: true, marked: !upErr, alerted });
  } catch (err) {
    console.error('[Quote financing] Error:', err);
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 });
  }
}
