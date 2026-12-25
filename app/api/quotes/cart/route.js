// POST /api/quotes/cart: the cart's 'send me this price in writing' box.
// Reads the saved cart by session, prices it on the server (lib/cart-quote.js), writes one
// `quotes` row, emails the shopper the price and alerts the store. Nothing here is taken
// from the browser except the email address and the cart's session id.

import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { checkRateLimit, getClientIP } from '@/lib/rate-limit';
import { getSuppliesCatalog } from '@/lib/suppliesCatalog';
import { getVisitorIdFromRequest, identifyVisitor } from '@/lib/identify';
import { sendCartQuoteToCustomer, sendCartQuoteAdminNotification } from '@/lib/email';
import { sendTelegramAlert } from '@/lib/telegram';
import { PHONE_DISPLAY } from '@/lib/contact';
import { priceCartForQuote, CART_QUOTE_NOTE } from '@/lib/cart-quote';
import { holdNote, holdDateLabel } from '@/lib/cart-quote-hold';
import { getTradeSession } from '@/lib/trade/session';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RATE = { maxRequests: 5, windowMs: 15 * 60 * 1000 };
const SAME_QUOTE_WINDOW_MS = 10 * 60 * 1000;

const money = (n) => `C$${Number(n).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const tg = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function lineText(l) {
  if (l.kind === 'floor') {
    const bits = [l.boxes ? `${l.boxes} boxes` : null, `${l.sqft} sq ft`, `${money(l.unit)} per sq ft${l.trade ? ` (trade price, regular ${money(l.trade.regular)})` : ''}`].filter(Boolean).join(', ');
    return `${[l.name, l.option].filter(Boolean).join(' · ')}: ${bits} = ${money(l.total)}`;
  }
  return `${l.qty ? `${l.qty} x ` : ''}${l.name} = ${money(l.total)}`;
}

export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ success: false, error: 'Bad request' }, { status: 400 }); }

  // Honeypot: a filled hidden field is a bot. Answer like a success, do nothing.
  if (typeof body?.website === 'string' && body.website.trim()) return NextResponse.json({ success: true, emailSent: true });

  const email = String(body?.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return NextResponse.json({ success: false, error: 'Please enter a valid email address.' }, { status: 400 });
  }
  const sessionId = typeof body?.session_id === 'string' && body.session_id.startsWith('session_') && body.session_id.length <= 128 ? body.session_id : null;
  if (!sessionId) return NextResponse.json({ success: false, error: 'Your cart could not be read. Please reload the page.' }, { status: 400 });

  const limit = checkRateLimit(`cartquote:${getClientIP(request)}`, RATE);
  if (!limit.ok) {
    return NextResponse.json({ success: false, error: `Too many requests. Please call us at ${PHONE_DISPLAY}.` },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((limit.resetAt - Date.now()) / 1000)) } });
  }

  try {
    const supabase = getSupabaseAdminClient();
    const { data: rows, error: cartError } = await supabase.from('cart_items').select('*').eq('session_id', sessionId).limit(60);
    if (cartError) throw new Error(`cart read: ${cartError.message}`);
    if (!rows?.length) return NextResponse.json({ success: false, code: 'EMPTY', error: 'Your cart is empty.' }, { status: 409 });

    const ids = [...new Set(rows.map((r) => r.product_id).filter(Boolean))];
    let prods = [];
    if (ids.length) {
      const { data, error } = await supabase
        .from('products')
        .select('id, name, slug, brand, price_per_sqft, sale_price_per_sqft, is_on_sale, is_clearance, in_stock, sqft_per_box, lot_boxes_left, hide_price, promo, has_variants, variants_json')
        .in('id', ids);
      if (error) throw new Error(`products read: ${error.message}`);
      prods = data || [];
    }

    // A signed-in, approved trade account gets its trade price in writing (lib/trade/session.js:
    // read from the session on the server, never from the body).
    const tradeSession = await getTradeSession();
    const priced = await priceCartForQuote(rows, prods, await getSuppliesCatalog(), new Date(), { trade: tradeSession.trade });
    if (priced.refused.length || !(priced.total > 0)) {
      const names = [...new Set(priced.refused.map((r) => r.name))].join(', ');
      return NextResponse.json({
        success: false, code: 'CANNOT_QUOTE', refused: priced.refused,
        error: `We can't send a written price for ${names || 'this cart'} online. Call us at ${PHONE_DISPLAY} and we will give you the price.`,
      }, { status: 409 });
    }

    // Same address, same total, minutes apart = a double tap. Do not send twice.
    const { data: recent } = await supabase
      .from('quotes')
      .select('id')
      .eq('customer_email', email)
      .eq('total', priced.total)
      .like('notes', `${CART_QUOTE_NOTE}%`)
      .gte('created_at', new Date(Date.now() - SAME_QUOTE_WINDOW_MS).toISOString())
      .limit(1);
    if (recent?.length) return NextResponse.json({ success: true, emailSent: true, repeat: true, total: priced.total, quoteId: recent[0].id, heldTo: priced.hold.heldTo });

    // The hold, as the store reads it in the CRM notes. The follow-up cron reads the first date back
    // (cartQuoteHeldTo), so the line 'Price held to YYYY-MM-DD' must stay in this shape.
    const hold = priced.hold;
    const holdLines = [
      holdNote(hold.heldTo),
      ...hold.promoLines.map((l) => `Supplier promo price on ${l.name} ends ${l.until}.`),
      hold.promoLines.length && !hold.allPromo ? `Lines not on a promo are held to ${hold.baseTo}.` : null,
    ].filter(Boolean);

    const floors = priced.lines.filter((l) => l.kind === 'floor');
    const first = floors[0] || priced.lines[0];
    const more = priced.lines.length - 1;
    const visitorId = getVisitorIdFromRequest(request, body);

    const { data: saved, error: dbError } = await supabase
      .from('quotes')
      .insert({
        customer_email: email,
        product_name: `${[first.name, first.option].filter(Boolean).join(' · ')}${more > 0 ? ` + ${more} more` : ''}`,
        square_footage: floors.length ? Math.round(floors.reduce((s, l) => s + l.sqft, 0) * 100) / 100 : null,
        price_per_sqft: floors.length ? floors[0].unit : null,
        flooring_cost: floors.length ? Math.round(floors.reduce((s, l) => s + l.total, 0) * 100) / 100 : null,
        subtotal: priced.subtotal,
        tax: priced.tax,
        total: priced.total,
        is_member: false,
        status: 'sent',
        resume_token: randomUUID(),
        notes: `${CART_QUOTE_NOTE} (materials from the site cart, pickup, no install)\n${holdLines.join(' ')}\n${priced.lines.map(lineText).join('\n')}`,
        visitor_id: visitorId,
      })
      .select('id, created_at')
      .single();
    // A failed insert must not lose the lead: the emails and the alert below still go.
    if (dbError) console.error('[CartQuote] DB insert failed:', dbError);

    try { await identifyVisitor(supabase, { visitorId, email, source: 'quote' }); } catch (e) { console.warn('[CartQuote] identify skipped:', e?.message); }

    const quote = { id: saved?.id || null, created_at: saved?.created_at || new Date().toISOString(), email, ...priced };
    const results = await Promise.allSettled([
      sendCartQuoteToCustomer({ quote }),
      sendCartQuoteAdminNotification({ quote, saved: !dbError }),
    ]);
    const emailSent = results[0].status === 'fulfilled' && !!results[0].value?.success;
    if (!emailSent) console.warn('[CartQuote] customer email failed:', results[0].reason || results[0].value);

    try {
      await sendTelegramAlert([
        `🛒 <b>Cart quote sent</b> ${tg(money(priced.total))}${emailSent ? '' : ' (EMAIL TO THE CUSTOMER FAILED)'}${dbError ? ' (NOT SAVED TO quotes)' : ''}`,
        tg(email),
        ...priced.lines.map((l) => tg(lineText(l))),
        `Subtotal ${tg(money(priced.subtotal))}, HST ${tg(money(priced.tax))}`,
        `Held to ${tg(holdDateLabel(hold.heldTo))} while stock lasts. Checkout bills the price on the day: if a price went up before then, honour this one by hand.`,
        ...hold.promoLines.map((l) => tg(`Promo price on ${l.name} ends ${holdDateLabel(l.until)}.`)),
      ].join('\n'));
    } catch (e) {
      console.error('[CartQuote] Telegram alert failed:', e?.message);
    }

    if (!emailSent) {
      return NextResponse.json({ success: false, code: 'EMAIL_FAILED', error: `We could not send the email. Please call us at ${PHONE_DISPLAY}.` }, { status: 502 });
    }
    return NextResponse.json({ success: true, emailSent: true, total: priced.total, lines: priced.lines.length, quoteId: quote.id, heldTo: hold.heldTo });
  } catch (error) {
    console.error('[CartQuote] failed:', error);
    return NextResponse.json({ success: false, error: `Something went wrong. Please call us at ${PHONE_DISPLAY}.` }, { status: 500 });
  }
}
