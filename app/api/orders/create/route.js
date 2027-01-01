import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { sendOrderCustomerConfirmation, sendOrderAdminNotification } from '@/lib/email';
import { sendTelegramAlert, formatOrderAlert } from '@/lib/telegram';
import { getSuppliesCatalog, priceSupplyLine } from '@/lib/suppliesCatalog';
import { getVisitorIdFromRequest, identifyVisitor } from '@/lib/identify';
import { lotViolations, lotViolationMessage, reserveLotLines, lotAlertLine } from '@/lib/lot';
import { PHONE_DISPLAY } from '@/lib/contact';
import { priceOrderLine } from '@/lib/order-line-price';
import { variantOptionLabel } from '@/lib/promo-price';
import { FINANCEIT_MIN } from '@/lib/financing';
import { randomUUID } from 'node:crypto';
import { decideLinkForOrder, priceLinkedLine, orderAlertLine } from '@/lib/price-link/core';
import { loadPriceLink, attachOrder, detachOrder } from '@/lib/price-link/handlers';
import { getTradeSession } from '@/lib/trade/session';
import { tradeAlertLine } from '@/lib/trade-price';
import { normalizeTiming, saveTiming } from '@/lib/delivery-timing';
import { hasNoFlooringLines } from '@/lib/fulfilment';
import { checkRateLimit, getClientIP } from '@/lib/rate-limit';
import { isOneEmail } from '@/lib/quote-posted';

// An order holds clearance boxes and emails the posted address before any payment, so one IP address
// gets this many tries. A refused cart (sold out, lot too small) counts as a try.
const RATE = { maxRequests: 8, windowMs: 15 * 60 * 1000 };

async function generateOrderNumber(supabase) {
  // Sequential: BBS-10001, BBS-10002, etc. via Postgres sequence
  const { data, error } = await supabase.rpc('next_order_number');
  if (!error && data) return data;
  
  // Fallback: find highest existing and increment
  const { data: latest } = await supabase
    .from('orders')
    .select('order_number')
    .like('order_number', 'BBS-%')
    .order('created_at', { ascending: false })
    .limit(1);
  
  if (latest?.[0]?.order_number) {
    const match = latest[0].order_number.match(/BBS-(\d+)/);
    if (match) return `BBS-${parseInt(match[1]) + 1}`;
  }
  return `BBS-10001`;
}

export async function POST(request) {
  try {
    const { orderData, paymentMethod, isCustomZone, termsAcceptedAt, priceLinkCode, deliveryTiming } = await request.json();

    if (!orderData || !isOneEmail(orderData.customer_email) || !orderData.items?.length) {
      return NextResponse.json(
        { success: false, error: 'Missing required order data (customer_email, items)' },
        { status: 400 }
      );
    }

    const limit = checkRateLimit(`ordercreate:${getClientIP(request)}`, RATE);
    if (!limit.ok) {
      return NextResponse.json({ success: false, error: `Too many requests. Please call us at ${PHONE_DISPLAY}.` },
        { status: 429, headers: { 'Retry-After': String(Math.ceil((limit.resetAt - Date.now()) / 1000)) } });
    }

    const supabase = getSupabaseAdminClient();
    const visitorId = getVisitorIdFromRequest(request, orderData);
    const orderNumber = await generateOrderNumber(supabase);

    // ── SECURITY: recompute money SERVER-SIDE from DB product prices ──
    // Never trust client-sent subtotal/line totals. Re-price every line item
    // against the products table, then derive tax + delivery + processing here.
    const HST_RATE = 0.13; // Ontario
    const DELIVERY_FEES = { pickup: 0, delivery: 140, inside: 200 };
    // Checkout no longer pre-selects delivery (Dec 2026): a missing or unknown choice
    // must never fall through to a $0 delivery fee on an in-zone order.
    if (!isCustomZone && !Object.hasOwn(DELIVERY_FEES, orderData?.delivery_preference ?? '')) {
      return NextResponse.json({ success: false, error: 'Please choose delivery or pickup.' }, { status: 400 });
    }

    const itemIds = (orderData.items || [])
      .map((it) => it.product_id || it.id)
      .filter(Boolean);
    let priceMap = {};
    const soldOut = [];
    let prods = [];
    if (itemIds.length) {
      const { data: prodRows } = await supabase
        .from('products')
        .select('id, name, brand, price_per_sqft, sale_price_per_sqft, is_on_sale, is_clearance, in_stock, sqft_per_box, lot_boxes_left, hide_price, promo, has_variants, variants_json')
        .in('id', itemIds);
      prods = prodRows || [];
      for (const p of prods) {
        priceMap[p.id] = (p.sale_price_per_sqft != null ? p.sale_price_per_sqft : p.price_per_sqft) || 0;
        if (p.in_stock === false) soldOut.push(p.name || p.id);
      }
    }

    // ── OPTION PRICING (Dec 5 2026): a line on a product sold by option is priced from
    // that option, never from the parent row. Call-for-price brands (Vidar) can only be
    // billed a live supplier promo on the exact option; anything else is refused here,
    // before an order row or a Stripe authorization exists. See lib/order-line-price.js.
    const prodById = Object.fromEntries(prods.map((p) => [p.id, p]));

    // ── PRICE LINK (Dec 2026): a price Abram set for this customer (table price_links, service
    // role only). The checkout posts the link's code; the price, the boxes and the square feet of
    // a quoted line are read from the table, never from the browser. A cart that shows a quoted
    // price the link can no longer bill (ended, cancelled, used, quantity changed) is refused
    // here, so nobody is charged more than their screen showed. See lib/price-link/core.js.
    let priceLink = null;
    let linkPairs = new Map(); // order item -> the link line it is billed from
    if (typeof priceLinkCode === 'string' && priceLinkCode) {
      const loaded = await loadPriceLink(supabase, priceLinkCode);
      const decision = decideLinkForOrder(loaded.link, loaded.state, orderData.items, { phone: PHONE_DISPLAY });
      if (decision.refuse) {
        return NextResponse.json({ success: false, ...decision.refuse }, { status: 409 });
      }
      if (decision.use) { priceLink = loaded.link; linkPairs = decision.pairs; }
    }

    // ── TRADE PRICE (Dec 25 2026): an approved trade account is billed the flat trade rate off
    // regular-price floors (lib/trade-price.js). Who is trade comes from the signed-in session
    // and users.role, read here on the server; the posted body cannot say so. A line billed from
    // a price link, a promo, a sale or a clearance price keeps that price.
    const tradeSession = await getTradeSession();

    const lineSqft = (it) => (linkPairs.has(it) ? Number(linkPairs.get(it).sqft) : Number(it.actual_sqft || it.sqft || it.square_footage || 0));
    const linePricing = new Map(); // item -> priceOrderLine() result, flooring lines only
    const unpriced = [];
    for (const it of orderData.items || []) {
      const p = prodById[it.product_id || it.id];
      const sqft = lineSqft(it);
      if (!p || !(Number.isFinite(sqft) && sqft > 0)) continue;
      const lp = linkPairs.has(it) ? priceLinkedLine(p, linkPairs.get(it)) : priceOrderLine(p, it, new Date(), { trade: tradeSession.trade });
      linePricing.set(it, lp);
      const label = [p.name || p.id, it.variant_label].filter(Boolean).join(' · ');
      if (lp.refuse === 'OUT_OF_STOCK' && !soldOut.includes(p.name || p.id)) soldOut.push(label);
      if (lp.refuse === 'PRICE_UNAVAILABLE') unpriced.push(label);
    }

    // ── STOCK GATE (Oct 16 2026): server-side truth, not the ISR-cached PDP ──
    // A product can flip to out-of-stock after it was added to the cart (the PDP
    // page is cached up to 1h and the cart row is a plain Supabase insert). Refuse
    // to mint an order (and therefore a Stripe authorization) for a sold-out line.
    if (soldOut.length) {
      return NextResponse.json(
        {
          success: false,
          code: 'OUT_OF_STOCK',
          out_of_stock: soldOut,
          error: `${soldOut.length === 1 ? 'This item is' : 'These items are'} now sold out: ${soldOut.join(', ')}. Please remove ${soldOut.length === 1 ? 'it' : 'them'} from your cart or pick an in-stock colour.`,
        },
        { status: 409 }
      );
    }

    if (unpriced.length) {
      return NextResponse.json(
        {
          success: false,
          code: 'PRICE_UNAVAILABLE',
          price_unavailable: unpriced,
          error: `The promo price on ${unpriced.join(', ')} is no longer available online. Please remove ${unpriced.length === 1 ? 'it' : 'them'} from your cart and call us at ${PHONE_DISPLAY} for current pricing.`,
        },
        { status: 409 }
      );
    }

    // ── END-OF-LOT GATE (Oct 29 2026): exact-quantity clearance. Refuse lines that
    // exceed the boxes we can still sell. Applies to quote requests too (the gate
    // only blocks; reservation is skipped for custom-zone quotes below).
    const lotViol = lotViolations(orderData.items, prods);
    if (lotViol.length) {
      return NextResponse.json(
        {
          success: false,
          code: 'LOT_EXCEEDED',
          lot_exceeded: lotViol,
          error: lotViolationMessage(lotViol),
        },
        { status: 409 }
      );
    }

    // Recompute subtotal from trusted prices × client-declared sqft.
    // Live orders bill on `actual_sqft` (line_total = actual_sqft × price_per_sqft),
    // so it MUST be first in the fallback chain. No coupons/discounts exist on
    // this store (Abram, Aug 9) — client-sent discount is ignored entirely.
    //
    // ACCESSORIES/TRANSITIONS: these have no products-table row, so the product
    // × sqft path prices them at $0 (the live revenue leak this build fixes).
    // Price them from the trusted server-side accessoryCatalog instead — never
    // from the client-sent line_total. See lib/accessoryCatalog.js.
    // Normalize each line as we price it, so the PERSISTED order is always
    // self-describing (qty + unit_price + trusted line_total) instead of an
    // opaque lump. (Fix Aug 14 2026: accessory/transition lines were saving a
    // flat line_total with no quantity — orders/emails/admin couldn't show
    // "12 × Reducer @ $35".)
    // Supplies catalog (S2, Sep 12 2026): loaded ONCE per request, DB-backed
    // with an in-memory static fallback (see lib/suppliesCatalog.js). Never
    // let a DB hiccup zero out an order's accessory/supply lines.
    const suppliesCatalog = await getSuppliesCatalog();

    let subtotal = 0;
    const normalizedItems = [];
    for (const it of orderData.items || []) {
      const pid = it.product_id || it.id;
      const lp = linePricing.get(it) || null;
      const unit = lp ? lp.unit : (pid ? priceMap[pid] : null);
      const sqft = lineSqft(it);

      // 1) Real product line — priced by trusted product_id × sqft.
      if (unit != null && Number.isFinite(sqft) && sqft > 0) {
        const lineTotal = Math.round(unit * sqft * 100) / 100;
        subtotal += unit * sqft;
        const sentUnit = Number(it.price_per_sqft);
        normalizedItems.push({
          ...it,
          unit_price: unit,
          // Emails, the Telegram alert and order lookup print price_per_sqft, so the saved
          // figure is the billed one. What the browser sent is kept only when it differed.
          price_per_sqft: unit,
          ...(Number.isFinite(sentUnit) && Math.abs(sentUnit - unit) > 0.0001 ? { client_price_per_sqft: sentUnit } : {}),
          line_total: lineTotal,
          // Record what the price was, so the order explains itself after the promo ends.
          ...(lp?.source === 'promo' ? { price_source: 'promo', promo_label: lp.promo?.label || 'Promo', promo_until: lp.promo?.until || null } : {}),
          // A line billed at the trade price records the rate and the regular price that day.
          ...(lp?.source === 'trade' ? { price_source: 'trade', trade_rate: lp.trade.rate, regular_price_per_sqft: lp.trade.regular } : {}),
          // Which option was bought (width / grade), read from the matched option, not the client.
          // Order emails and the Telegram alert print it next to the product name.
          ...(lp?.source === 'promo' ? { variant_label: variantOptionLabel(lp.variant) || it.variant_label || null } : {}),
          // A line billed from a price link: quantities and names come from the link, and the
          // order records which link and what the site price was that day.
          ...(lp?.source === 'quoted' ? (() => {
            const ll = linkPairs.get(it);
            return {
              product_name: ll.product_name, variant_label: ll.variant_label || null, sku: ll.sku || null,
              boxes_required: ll.boxes, sqft_per_box: ll.sqft_per_box, actual_sqft: ll.sqft, sqft_needed: ll.sqft,
              price_source: 'quoted', price_link_id: priceLink.id,
              ...(ll.site_price != null ? { site_price_per_sqft: ll.site_price } : {}),
            };
          })() : {}),
        });
        continue;
      }

      // 2) Accessory / transition / supply line — tagged (item_type) OR
      //    detected by SKU. priceSupplyLine tries the original 21-Toucan +
      //    2-legacy-Prosol resolver first (unchanged behavior), then falls
      //    through to the live `supplies` table for every other Prosol SKU.
      //    The SKU fallback catches lines sent by a checkout bundle loaded
      //    BEFORE the payload-tag fix deployed, so an in-flight customer is
      //    billed correctly regardless of their browser.
      const accTotal = await priceSupplyLine(it, suppliesCatalog);
      if (accTotal != null && Number.isFinite(accTotal) && accTotal > 0) {
        const qty = Math.max(0, parseInt(it.transition_quantity ?? it.quantity ?? 0, 10) || 0);
        subtotal += accTotal;
        normalizedItems.push({
          ...it,
          quantity: qty > 0 ? qty : (it.quantity ?? it.transition_quantity ?? null),
          unit_price: qty > 0 ? Math.round((accTotal / qty) * 100) / 100 : null,
          line_total: accTotal, // server-trusted, overwrites any client value
        });
        continue;
      }

      // 3) Unknown / unpriceable — persist as-is, never add to subtotal.
      normalizedItems.push(it);
    }
    subtotal = Math.round(subtotal * 100) / 100;

    // Custom-zone (out-of-area) orders are priced manually as quotes → keep 0 delivery here.
    const deliveryFee = isCustomZone ? 0 : (DELIVERY_FEES[orderData.delivery_preference] ?? 0);
    // HST applies to delivery/freight too (taxable supply in Ontario) — tax the
    // full taxable base (goods + delivery), NOT subtotal alone. (Fix Aug 14 2026:
    // delivery fee was previously untaxed, under-collecting 13% on every
    // delivery/inside order.)
    const tax = Math.round((subtotal + deliveryFee) * HST_RATE * 100) / 100;
    const processingFee = paymentMethod === 'credit_card'
      ? Math.round((subtotal + tax + deliveryFee) * 0.029 * 100) / 100
      : 0;
    const total = Math.round((subtotal + tax + deliveryFee + processingFee) * 100) / 100;

    // 'Pay monthly' (Financeit, Dec 2026): the order is saved as pending_payment with
    // payment_method 'financing' and nothing is charged here; the shopper finishes the
    // application on Financeit's site. Financeit lends from $1,000 (the checkout offers it
    // from PAY_MONTHLY_MIN). Emails and the Telegram alert branch on payment_method.
    if (paymentMethod === 'financing' && (isCustomZone || total < FINANCEIT_MIN)) {
      return NextResponse.json(
        { success: false, error: 'Monthly payments are not available for this order. Please choose e-Transfer or card.' },
        { status: 400 }
      );
    }

    // Credit card orders start as 'awaiting_payment' — emails fire ONLY after
    // Stripe webhook confirms authorization (checkout.session.completed).
    // E-transfer/quote orders get emails immediately (no Stripe involvement).
    const isCreditCard = paymentMethod === 'credit_card';

    // ── END-OF-LOT RESERVATION: atomically hold the boxes before the order row exists.
    // Skipped for custom-zone quote requests (nothing is being bought yet).
    // The order row saves the SERVER-priced lines (normalizedItems), never the browser's:
    // until Dec 5 2026 it saved orderData.items, so unit_price / price_source / promo_until
    // never reached the record and line_total was whatever the browser sent.
    let lotRes = { items: normalizedItems, reserved: [], failed: null };
    if (!isCustomZone) {
      lotRes = await reserveLotLines(supabase, normalizedItems, prods);
      if (lotRes.failed) {
        return NextResponse.json(
          {
            success: false,
            code: 'LOT_EXCEEDED',
            lot_exceeded: [lotRes.failed],
            error: `${lotRes.failed.name}: the last boxes were just taken by another order. Please reduce the square footage or call us at ${PHONE_DISPLAY} to check for more.`,
          },
          { status: 409 }
        );
      }
    }

    const releaseLots = async () => {
      for (const r of lotRes.reserved) {
        try { await supabase.rpc('lot_release', { p_product_id: r.product_id, p_boxes: r.boxes }); }
        catch (relErr) { console.error('[Order] lot release:', relErr?.message); }
      }
    };

    // A price link is taken BEFORE the order row exists, and only if nobody took it since it was
    // read above: two checkouts on one link cannot both get the price.
    const orderId = randomUUID();
    if (priceLink) {
      const got = await attachOrder(supabase, priceLink, { id: orderId, order_number: orderNumber });
      if (!got) {
        await releaseLots();
        return NextResponse.json(
          { success: false, code: 'PRICE_LINK_ENDED', error: `Your quoted price was just used on another order. Call or text us at ${PHONE_DISPLAY} if that was not you.` },
          { status: 409 }
        );
      }
    }

    const { data: order, error } = await supabase
      .from('orders')
      .insert({
        id: orderId,
        order_number: orderNumber,
        customer_name: orderData.customer_name,
        customer_email: orderData.customer_email,
        customer_phone: orderData.customer_phone,
        shipping_address: orderData.shipping_address,
        shipping_city: orderData.shipping_city,
        shipping_postal_code: orderData.shipping_postal_code,
        delivery_preference: orderData.delivery_preference,
        shipping_zone: orderData.shipping_zone,
        notes: orderData.notes,
        items: lotRes.items,
        lot_reserved_at: lotRes.reserved.length ? new Date().toISOString() : null,
        subtotal,
        tax,
        delivery_fee: deliveryFee,
        processing_fee: processingFee,
        total,
        payment_method: paymentMethod,
        payment_status: isCreditCard ? 'awaiting_payment' : 'pending',
        status: isCustomZone ? 'quote_requested' : (isCreditCard ? 'awaiting_payment' : 'pending_payment'),
        terms_accepted_at: termsAcceptedAt,
        visitor_id: visitorId,
      })
      .select()
      .single();

    if (error) {
      // Insert failed after boxes were reserved (and a price link taken): give both back before bubbling up.
      await releaseLots();
      if (priceLink) {
        try { await detachOrder(supabase, priceLink, orderId); }
        catch (relErr) { console.error('[Order] price link release after failed insert:', relErr?.message); }
      }
      throw error;
    }

    // Preferred timing (Dec 27 2026): written AFTER the order exists, on its own, so a missing
    // column or a slow database can never cost an order. saveTiming never throws.
    const timing = normalizeTiming(deliveryTiming, new Date(), !hasNoFlooringLines(normalizedItems));
    const timingSaved = await saveTiming(supabase, orderId, timing);

    await identifyVisitor(supabase, {
      visitorId,
      email: orderData.customer_email,
      phone: orderData.customer_phone,
      name: orderData.customer_name,
      source: 'order',
    });

    // Only send emails for non-credit-card orders.
    // CC orders: emails sent by Stripe webhook after successful authorization.
    const emailOrder = { ...order, order_number: orderNumber, ...timing };
    if (!isCreditCard) {
      try {
        await Promise.all([
          sendOrderCustomerConfirmation({ order: emailOrder }),
          sendOrderAdminNotification({ order: emailOrder }),
        ]);
      } catch (err) {
        console.warn('[Order] Email send error (non-fatal):', err);
      }
    }
    // Suppress any abandoned cart leads for this email — order was placed, not abandoned
    if (emailOrder.customer_email) {
      supabase
        .from('contact_leads')
        .update({ status: 'converted' })
        .eq('customer_email', emailOrder.customer_email)
        .eq('source', 'abandoned_checkout')
        .eq('status', 'new')
        .then(() => {})
        .catch(() => {});
    }

    // Telegram alert fires for ALL orders — AWAIT so it isn't dropped on Vercel.
    try {
      await sendTelegramAlert(formatOrderAlert({ order: emailOrder }) + lotAlertLine(lotRes.reserved) + orderAlertLine(priceLink, [...linkPairs.values()]) + tradeAlertLine(normalizedItems) + (timing && !timingSaved ? '\n⚠️ Preferred timing was NOT saved on the order. Keep this message.' : ''));
    } catch (e) {
      console.error('[Order] Telegram alert failed:', e?.message);
    }

    return NextResponse.json({
      success: true,
      order,
      orderNumber,
    });
  } catch (error) {
    console.error('Order creation error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to create order' },
      { status: 500 }
    );
  }
}
