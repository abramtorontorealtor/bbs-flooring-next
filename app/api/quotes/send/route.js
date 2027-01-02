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
import { postedOption, withOptionNote } from '@/lib/quote-option';
import { checkQuotePrice, customerEmailFor, priceCheckAdminLine } from '@/lib/quote-price-check';
import { attachBooking, findSavedQuote, hasCostLines } from '@/lib/quote-booking-step';
import { cleanPostedQuote, isOneEmail } from '@/lib/quote-posted';
import { checkRateLimit, getClientIP } from '@/lib/rate-limit';
import { PHONE_DISPLAY } from '@/lib/contact';

// The same limit as the cart's quote box (app/api/quotes/cart): this route emails the posted address.
const RATE = { maxRequests: 5, windowMs: 15 * 60 * 1000 };

// Who is trade, and is a trade price in this quote real? (Dec 25 2026)
// The body says so twice: is_member, and trade_price when the calculator worked the quote out at a
// trade price. Both come from the browser, so neither is believed. `trade` is what the signed-in
// session says (users.role, lib/trade/session.js); `tradeNote` is the check of the claimed price
// against the floor's row (null = no trade price claimed). A quote that claims neither reads no session.
async function checkTrade(quote, claimsMember, floorRead) {
  const claimsPrice = !!quote.trade_price && typeof quote.trade_price === 'object';
  if (!claimsPrice && !claimsMember) return { trade: false, tradeNote: null };
  const trade = (await getTradeSession()).trade === true; // any failure reads as not trade
  if (!claimsPrice) return { trade, tradeNote: null };
  return { trade, tradeNote: confirmQuoteTrade({ quote, product: trade ? await floorRead : null, sessionTrade: trade }) };
}

// The floor's row, for the trade and the price check. Started before the quote is saved, never throws
// and gives up after FLOOR_READ_MS: no row = both checks say nothing and the quote goes on as posted.
const FLOOR_READ_MS = 1500;
async function readFloor(supabase, quote) {
  const id = typeof quote.product_id === 'string' && quote.product_id.length <= 64 ? quote.product_id : null;
  if (!id) return null;
  let timer;
  try {
    const { data } = await Promise.race([
      supabase
        .from('products')
        .select('id, brand, price_per_sqft, sale_price_per_sqft, is_on_sale, is_clearance, in_stock, hide_price, has_variants, variants_json')
        .eq('id', id)
        .maybeSingle(),
      new Promise((resolve) => { timer = setTimeout(() => resolve({ data: null }), FLOOR_READ_MS); }),
    ]);
    return data || null;
  } catch (e) {
    console.warn('[Quote] floor not read, price not checked:', e?.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// The shop's warning line on the saved row. Never throws and gives up after FLOOR_READ_MS like the floor
// read: the emails and the Telegram alert wait behind it, and a stalled write must not hold them back.
async function saveWarningLine(supabase, savedQuote, line) {
  let timer;
  try {
    await Promise.race([
      supabase.from('quotes').update({ notes: [savedQuote.notes, line].filter(Boolean).join('\n') }).eq('id', savedQuote.id),
      new Promise((resolve) => { timer = setTimeout(resolve, FLOOR_READ_MS); }),
    ]);
  } catch (e) {
    console.warn('[Quote] price warning not saved on the quote:', e?.message);
  } finally {
    clearTimeout(timer);
  }
}

/** lib/quote-price-check.js on the row just read. Anything unexpected in it = no check, never a failed quote. */
function checkPrice(quote, product, tradeNote) {
  try {
    return checkQuotePrice({ quote, product, tradeNote });
  } catch (e) {
    console.warn('[Quote] price check skipped:', e?.message);
    return null;
  }
}

export async function POST(request) {
  try {
    const { quote: posted, is_member, quote_id: quoteId } = await request.json();

    if (!posted?.customer_email) {
      return NextResponse.json(
        { success: false, error: 'Customer email is required' },
        { status: 400 }
      );
    }

    const limit = checkRateLimit(`quotesend:${getClientIP(request)}`, RATE);
    if (!limit.ok) {
      return NextResponse.json({ success: false, error: `Too many requests. Please call us at ${PHONE_DISPLAY}.` },
        { status: 429, headers: { 'Retry-After': String(Math.ceil((limit.resetAt - Date.now()) / 1000)) } });
    }
    const quote = cleanPostedQuote(posted);
    // The lead is worth more than the refusal: a quote with an address we cannot use ('12345', two
    // addresses) is still saved and the shop still told, with what was typed. Nothing is emailed to it,
    // and the row holds no address, which is what keeps the follow-up cron off it (Jan 1 2027).
    const email = isOneEmail(posted.customer_email) ? posted.customer_email : null;

    // The booking step after a finished quote (QuoteBookingClient) is the only sender of a preferred
    // date. The customer already has the quote email and gets the booking's own one, so this step
    // never emails them; the shop's email and alert still go, with the cost lines (Dec 27 2026).
    const bookingStep = !!quote.preferred_date;

    // Generate a resume token so the customer can view/resume this quote via email link
    const resumeToken = randomUUID();

    const visitorId = getVisitorIdFromRequest(request, quote);

    // Persist quote to database
    const supabase = getSupabaseAdminClient();
    const floorRead = readFloor(supabase, quote);
    const option = postedOption(quote); // the width / grade quoted; null on a floor without options
    // From here on `isMember` is the server's answer; the posted is_member is not used again.
    const { trade: isMember, tradeNote } = await checkTrade(quote, !!is_member, floorRead);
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
        customer_email: email,
        customer_phone: quote.customer_phone || quote.phone,
        customer_address: quote.customer_address || quote.address,
        preferred_date: quote.preferred_date,
        preferred_time: quote.preferred_time,
        notes: withOptionNote(quote.notes, option),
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
      email,
      phone: quote.customer_phone || quote.phone,
      name: quote.customer_name || quote.name,
      source: 'quote',
    });

    const priceNote = checkPrice(quote, await floorRead, tradeNote);

    // install_method and the option have no column on quotes: carry them from the request into the emails
    // and the alert. The option is named beside the floor there, so its line in the notes is left out.
    const emailQuote = {
      ...(savedQuote || quote), install_method: normalizeInstallMethod(quote.install_method),
      option_label: option?.label, ...(option && { notes: quote.notes }),
      ...(!email && { customer_email: quote.customer_email }),
    };

    // Lead-context enrichment for the admin email + Telegram alert (bounded; null on failure).
    let leadContext = null;
    try {
      const sessionId = typeof quote.session_id === 'string' && quote.session_id.length <= 128 ? quote.session_id : null;
      leadContext = await buildLeadContext(supabase, {
        email, phone: quote.customer_phone || quote.phone, name: quote.customer_name || quote.name,
        address: quote.customer_address || quote.address, session_id: sessionId, visitor_id: visitorId,
      }, { budgetMs: 1200 });
    } catch (e) {
      console.warn('[Quote] lead context skipped:', e?.message);
    }

    // Send emails in parallel (non-blocking)
    const results = await Promise.allSettled([
      bookingStep || !email || customerEmailFor(priceNote) === 'hold' ? null : sendQuoteToCustomer({ quote: emailQuote, isMember, tradeNote, priceNote }),
      sendQuoteAdminNotification({ quote: emailQuote, isMember, leadContext, tradeNote, priceNote, replyToCustomer: !!email }),
      !unlocked && savedQuote?.id && priceCheckAdminLine(priceNote)
        ? saveWarningLine(supabase, savedQuote, priceCheckAdminLine(priceNote))
        : null,
    ]);

    const customerResult = results[0];
    const customerSent = customerResult.status === 'fulfilled' && customerResult.value?.success;

    if (!customerSent && !bookingStep) {
      console.warn('[Quote] Customer email failed:', email ? customerResult.reason || customerResult.value : 'not one plain address');
    }

    // Fire Telegram alert — AWAIT so the serverless function doesn't terminate
    // before the fetch completes (unawaited promises get killed on Vercel).
    try {
      await sendTelegramAlert(formatQuoteAlert({ ...emailQuote, is_member: isMember, trade_note: tradeNote, price_note: priceNote }, leadContext));
    } catch (e) {
      console.error('[Quote] Telegram alert failed:', e?.message);
    }

    return NextResponse.json({
      success: true,
      emailSent: !bookingStep && !!customerSent,
      quoteId: (!bookingStep && savedQuote?.id) || null,
    });
  } catch (error) {
    console.error('Quote email error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
