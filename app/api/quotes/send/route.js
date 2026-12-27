import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { sendQuoteToCustomer, sendQuoteAdminNotification } from '@/lib/email';
import { sendTelegramAlert, formatQuoteAlert, formatTradeCheckAlert } from '@/lib/telegram';
import { getVisitorIdFromRequest, identifyVisitor } from '@/lib/identify';
import { buildLeadContext } from '@/lib/leadContext';
import { normalizeInstallMethod } from '@/lib/installMethods';
import { getTradeSession } from '@/lib/trade/session';
import { confirmQuoteTrade } from '@/lib/trade/quote-price';
import { attachBooking, findSavedQuote, hasCostLines } from '@/lib/quote-booking-step';

// Who is trade, and is a trade price in this quote real? (Dec 25 2026)
// The body says so twice: is_member, and trade_price when the calculator worked the quote out at a
// trade price. Both come from the browser, so neither is believed. `trade` is what the signed-in
// session says (users.role, lib/trade/session.js); `tradeNote` is the check of the claimed price
// against the floor's row (null = no trade price claimed). A quote that claims neither reads nothing.
async function checkTrade(supabase, quote, claimsMember) {
  const claimsPrice = !!quote.trade_price && typeof quote.trade_price === 'object';
  if (!claimsPrice && !claimsMember) return { trade: false, tradeNote: null };
  const trade = (await getTradeSession()).trade === true; // any failure reads as not trade
  if (!claimsPrice) return { trade, tradeNote: null };
  let product = null;
  const id = typeof quote.product_id === 'string' && quote.product_id.length <= 64 ? quote.product_id : null;
  if (trade && id) {
    try {
      const { data } = await supabase
        .from('products')
        .select('id, brand, price_per_sqft, sale_price_per_sqft, is_on_sale, is_clearance, hide_price, has_variants, variants_json')
        .eq('id', id)
        .maybeSingle();
      product = data || null;
    } catch (e) {
      console.warn('[Quote] trade check: floor not read, treated as not confirmed:', e?.message);
    }
  }
  return { trade, tradeNote: confirmQuoteTrade({ quote, product, sessionTrade: trade }) };
}

export async function POST(request) {
  try {
    const { quote, is_member, quote_id: quoteId } = await request.json();

    if (!quote?.customer_email) {
      return NextResponse.json(
        { success: false, error: 'Customer email is required' },
        { status: 400 }
      );
    }

    // The booking step after a finished quote (QuoteBookingClient) is the only sender of a preferred
    // date. The customer already has the quote email and gets the booking's own one, so this step
    // never emails them; the shop's email and alert still go, with the cost lines (Dec 27 2026).
    const bookingStep = !!quote.preferred_date;

    // Generate a resume token so the customer can view/resume this quote via email link
    const resumeToken = randomUUID();

    const visitorId = getVisitorIdFromRequest(request, quote);

    // Persist quote to database
    const supabase = getSupabaseAdminClient();
    // From here on `isMember` is the server's answer; the posted is_member is not used again.
    const { trade: isMember, tradeNote } = await checkTrade(supabase, quote, !!is_member);
    // Booking step: the quote is already saved, so its row takes the date, address and notes.
    const unlocked = bookingStep ? await findSavedQuote(supabase, quoteId, quote) : null;
    if (bookingStep && !unlocked && !hasCostLines(quote)) {
      // An old ?quote= address whose quote is not on file. A row or an alert from it could only show
      // zeros, and the booking's own email and alert already carry floor, sq ft and total.
      if (tradeNote) await sendTelegramAlert(formatTradeCheckAlert(quote, tradeNote)).catch(() => {});
      return NextResponse.json({ success: true, emailSent: false, quoteId: null });
    }
    const { data: savedQuote, error: dbError } = unlocked ? await attachBooking(supabase, unlocked, quote) : await supabase
      .from('quotes')
      .insert({
        customer_name: quote.customer_name || quote.name,
        customer_email: quote.customer_email || quote.email,
        customer_phone: quote.customer_phone || quote.phone,
        customer_address: quote.customer_address || quote.address,
        preferred_date: quote.preferred_date,
        preferred_time: quote.preferred_time,
        notes: quote.notes,
        product_name: quote.product_name,
        square_footage: quote.square_footage || quote.sqft,
        price_per_sqft: quote.price_per_sqft,
        is_member: isMember,
        removal_type: quote.removal_type,
        needs_baseboards: quote.needs_baseboards,
        needs_shoe_moulding: quote.needs_shoe_moulding,
        flooring_cost: quote.flooring_cost,
        installation_cost: quote.installation_cost,
        removal_cost: quote.removal_cost,
        baseboard_cost: quote.baseboard_cost,
        shoe_moulding_cost: quote.shoe_moulding_cost,
        delivery_cost: quote.delivery_cost,
        subtotal: quote.subtotal,
        tax: quote.tax,
        total: quote.total,
        resume_token: resumeToken,
        status: 'sent',
        // Stair-specific fields
        stair_tread_count: quote.stair_tread_count || null,
        stair_pie_count: quote.stair_pie_count || null,
        stair_refinish: quote.stair_refinish || false,
        stair_posts: quote.stair_posts || null,
        stair_pickets: quote.stair_pickets || null,
        stair_stringers: quote.stair_stringers || null,
        stair_nosing: quote.stair_nosing || null,
        stair_railing: quote.stair_railing || null,
        stair_landing: quote.stair_landing || null,
        stair_species: quote.stair_species || null,
        stair_total: quote.total && !quote.flooring_cost ? quote.total : (quote.stair_total || null),
        visitor_id: visitorId,
      })
      .select()
      .single();

    if (dbError) {
      console.error('[Quote] DB save failed:', dbError);
      // Don't fail — still send emails
    }

    await identifyVisitor(supabase, {
      visitorId,
      email: quote.customer_email || quote.email,
      phone: quote.customer_phone || quote.phone,
      name: quote.customer_name || quote.name,
      source: 'quote',
    });

    // install_method has no column on quotes: carry it from the request into the alert and the admin email.
    const emailQuote = { ...(savedQuote || quote), install_method: normalizeInstallMethod(quote.install_method) };

    // Lead-context enrichment for the admin email + Telegram alert (bounded; null on failure).
    let leadContext = null;
    try {
      const sessionId = typeof quote.session_id === 'string' && quote.session_id.length <= 128 ? quote.session_id : null;
      leadContext = await buildLeadContext(supabase, {
        email: quote.customer_email || quote.email, phone: quote.customer_phone || quote.phone, name: quote.customer_name || quote.name,
        address: quote.customer_address || quote.address, session_id: sessionId, visitor_id: visitorId,
      }, { budgetMs: 1200 });
    } catch (e) {
      console.warn('[Quote] lead context skipped:', e?.message);
    }

    // Send emails in parallel (non-blocking)
    const results = await Promise.allSettled([
      bookingStep ? null : sendQuoteToCustomer({ quote: emailQuote, isMember, tradeNote }),
      sendQuoteAdminNotification({ quote: emailQuote, isMember, leadContext, tradeNote }),
    ]);

    const customerResult = results[0];
    const customerSent = customerResult.status === 'fulfilled' && customerResult.value?.success;

    if (!customerSent && !bookingStep) {
      console.warn('[Quote] Customer email failed:', customerResult.reason || customerResult.value);
    }

    // Fire Telegram alert — AWAIT so the serverless function doesn't terminate
    // before the fetch completes (unawaited promises get killed on Vercel).
    try {
      await sendTelegramAlert(formatQuoteAlert({ ...emailQuote, is_member: isMember, trade_note: tradeNote }, leadContext));
    } catch (e) {
      console.error('[Quote] Telegram alert failed:', e?.message);
    }

    return NextResponse.json({
      success: true,
      emailSent: !bookingStep && customerSent,
      quoteId: (!bookingStep && savedQuote?.id) || null,
    });
  } catch (error) {
    console.error('Quote email error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
