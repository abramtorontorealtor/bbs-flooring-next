import { formatItemQty } from './orderItemQty';
import { installMethodLabel } from './installMethods';
import { isSuppliesOnlyCart, SUPPLIES_PICKUP_LABEL, SUPPLIES_ONLY_ALERT_PREFIX } from './fulfilment';
import { isFreightQuoteRequest, freightQuoteTelegramLabel } from './freight-quote.js';
import { tradeQuoteAdminLine } from './trade/quote-price.js';
import { priceCheckAdminLine } from './quote-price-check.js';
import { adminTimingText, TIMING_EMAIL_LABEL } from './delivery-timing.js';
import { isStairQuoteBeforeHst, STAIR_TOTAL_LABEL, STAIR_HST_NOTE } from './stair-quote.js';
/**
 * Telegram alert utility for BBS Flooring.
 * Sends instant lead notifications to Abram's Telegram.
 * Uses TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID env vars.
 */

const EMOJI = {
  contact: '📩',
  booking: '📅',
  quote: '💰',
  contractor: '🔨',
  abandoned: '🛒',
  order: '📦',
};

/**
 * `options.buttons` = rows of { text, url } link buttons under the message (inline keyboard, URL
 * buttons only: a tap opens the link, nothing is sent back to the bot).
 */
export async function sendTelegramAlert(message, options = {}) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!botToken || !chatId) {
    console.warn('[Telegram] Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID — skipping alert');
    return { success: false, reason: 'no_credentials' };
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: 'HTML',
        ...(Array.isArray(options?.buttons) && options.buttons.length
          ? { reply_markup: { inline_keyboard: options.buttons } }
          : {}),
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      console.error('[Telegram] Alert failed:', res.status, text);
      return { success: false, error: text };
    }

    return { success: true };
  } catch (err) {
    console.error('[Telegram] Send failed:', err.message);
    return { success: false, error: err.message };
  }
}

function esc(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Lead-alert enrichment (Abram Oct 30 2026: "include all the info we got on a lead so I'm
 * prepped for measurements"). `context` is the result of lib/leadContext.js buildLeadContext
 * (Telegram-HTML lines) or null. Appended after a blank line; the whole message is kept under
 * Telegram's 4,096-char cap by dropping trailing context sections first, never the lead itself.
 */
const TELEGRAM_MAX = 4000;
export function withContext(head, context) {
  const lines = Array.isArray(context) ? context : (context?.lines || null);
  if (!lines || !lines.length) return head;
  let body = lines.slice();
  let msg = `${head}\n\n${body.join('\n')}`;
  while (msg.length > TELEGRAM_MAX && body.length) {
    // Drop the last section (from the last blank-line separator); then single lines.
    const cut = body.lastIndexOf('');
    body = cut > 0 ? body.slice(0, cut) : body.slice(0, -1);
    msg = body.length ? `${head}\n\n${body.join('\n')}` : head;
  }
  return msg;
}

export function formatContactAlert({ name, email, phone, message, source, smsConsent, autoPriceLine = '' }, context = null) {
  const src = source && source !== 'contact_form' ? ` [${source.replace(/_/g, ' ')}]` : '';
  const preview = message ? `\n💬 <i>${esc(message).substring(0, 1500)}${message.length > 1500 ? '…' : ''}</i>` : '';
  const sms = smsConsent ? `\n📱 SMS opt-in: ✅ Yes` : '';
  // PDP price request: what the automatic price reply did (lib/price-request-reply.js autoPriceAlertLine).
  const auto = autoPriceLine ? `\n💲 <b>${esc(autoPriceLine)}</b>` : '';
  return withContext(`${EMOJI.contact} <b>New Contact Lead${src}</b>\n👤 ${esc(name)}\n📞 ${esc(phone) || 'N/A'}\n📧 ${esc(email)}${sms}${auto}${preview}`, context);
}

export function formatBookingAlert({ customer_name, customer_email, customer_phone, customer_address, postal_code, preferred_date, preferred_time, flooring_type, service_type, square_footage, product_name, quote_total, notes }, context = null) {
  const date = preferred_date ? `${preferred_date}${preferred_time ? ' @ ' + preferred_time : ''}` : 'TBD';
  const lines = [
    `${EMOJI.booking} <b>New Booking Request</b>`,
    `👤 ${esc(customer_name)}`,
    `📞 ${esc(customer_phone) || 'N/A'}`,
    `📧 ${customer_email ? esc(customer_email) : 'none (booked by phone)'}`,
    `📅 ${esc(date)}`,
    customer_address ? `📍 ${esc(customer_address)}${postal_code ? ' ' + esc(postal_code) : ''}` : null,
    flooring_type ? `🏷 ${esc(flooring_type)}${service_type ? ' · ' + esc(service_type.replace(/_/g, ' ')) : ''}` : null,
    square_footage ? `📐 ${square_footage} sqft` : null,
    product_name ? `🧱 <b>Product:</b> ${esc(product_name)}` : null,
    quote_total ? `💰 $${Number(quote_total).toFixed(2)}` : null,
    notes ? `💬 <i>${esc(notes).substring(0, 1200)}${String(notes).length > 1200 ? '…' : ''}</i>` : null,
  ].filter(Boolean);
  return withContext(lines.join('\n'), context);
}

export function formatQuoteAlert({ customer_name, customer_email, customer_phone, customer_address, product_name, square_footage, price_per_sqft, removal_type, needs_baseboards, needs_shoe_moulding, delivery_cost, subtotal, tax, total, notes, preferred_date, preferred_time, is_member, trade_note, option_label, price_note,
  install_method, installation_cost, removal_cost,
  stair_tread_count, stair_pie_count, stair_refinish, stair_posts, stair_pickets, stair_stringers, stair_nosing, stair_railing, stair_landing, stair_species
}, context = null) {
  const sqft = square_footage ? `${esc(square_footage)} sqft` : null;
  const ppSqft = price_per_sqft ? `@ $${Number(price_per_sqft).toFixed(2)}/sqft` : null;
  const trims = [needs_baseboards && 'Baseboards', needs_shoe_moulding && 'Shoe moulding'].filter(Boolean).join(', ');

  // Install method + removal: always stated on a flooring quote, so nobody has to work it out from the total.
  const sqftNum = Number(square_footage) || 0;
  const isFlooringQuote = sqftNum > 0 && product_name !== 'Stair Renovation';
  const perSqft = (cost) => (sqftNum > 0 && Number(cost) > 0 ? `$${(Number(cost) / sqftNum).toFixed(2)}/sqft` : null);
  const hasRemoval = Boolean(removal_type) && removal_type !== 'none';
  let installLine = null;
  let removalLine = null;
  if (isFlooringQuote) {
    const methodLabel = installMethodLabel(install_method);
    const installRate = perSqft(installation_cost);
    if (installRate) {
      installLine = `🔨 Install: ${methodLabel ? `${methodLabel} @ ` : ''}${installRate} = $${Number(installation_cost).toFixed(2)}${methodLabel ? '' : ' (method not sent)'}`;
    } else {
      installLine = `🔨 Install: ${methodLabel || 'none on this quote'}`;
    }
  }
  if (hasRemoval) {
    const removalName = String(removal_type).charAt(0).toUpperCase() + String(removal_type).slice(1);
    const removalRate = perSqft(removal_cost);
    removalLine = `🗑 Removal: ${esc(removalName)}${removalRate ? ` @ ${removalRate} = $${Number(removal_cost).toFixed(2)}` : ''}`;
  } else if (isFlooringQuote) {
    removalLine = '🗑 Removal: none';
  }

  const beforeHst = isStairQuoteBeforeHst({ tax, stair_tread_count, stair_pie_count, stair_posts, stair_pickets, stair_stringers, stair_nosing, stair_railing, stair_landing });

  // Build stair breakdown lines
  const stairLines = [];
  const hasStairs = stair_tread_count > 0 || stair_pie_count > 0;
  if (hasStairs) {
    stairLines.push(`🪜 <b>Stairs:</b>`);
    if (stair_tread_count > 0) stairLines.push(`  • ${esc(stair_tread_count)} straight treads (${stair_refinish ? 'refinish' : 'new @ $185/step'})`);
    if (stair_pie_count > 0) stairLines.push(`  • ${esc(stair_pie_count)} pie/triangle treads @ $225/step`);
    if (stair_posts > 0) stairLines.push(`  • ${esc(stair_posts)} new post(s) @ $150/post`);
    if (stair_pickets > 0) stairLines.push(`  • ${esc(stair_pickets)} pickets @ $25/piece`);
    if (stair_stringers?.count > 0) stairLines.push(`  • ${esc(stair_stringers.count)} stringer(s) — ${esc(stair_stringers.type)}`);
    if (stair_nosing?.lf > 0) stairLines.push(`  • Nosing ${esc(stair_nosing.lf)}lf (${esc(stair_nosing.type)})`);
    if (stair_railing?.lf > 0) stairLines.push(`  • Railing ${esc(stair_railing.lf)}lf (${esc(stair_railing.type)})`);
    if (stair_landing) stairLines.push(`  • Landing: ${esc(stair_landing.size)}`);
    if (stair_species && stair_species !== 'red_oak') stairLines.push(`  • Species: ${esc(stair_species.replace('_', ' '))}`);
  }

  const lines = [
    `${EMOJI.quote} <b>New Quote — ${total ? '$' + Number(total).toFixed(2) : 'TBD'}</b>`,
    `👤 ${esc(customer_name)}`,
    `📞 ${esc(customer_phone) || 'N/A'}`,
    `📧 ${esc(customer_email)}`,
    customer_address ? `📍 ${esc(customer_address)}` : null,
    product_name && product_name !== 'Stair Renovation' ? `📦 ${esc(product_name)}${option_label ? ` · ${esc(option_label)}` : ''}` : null,
    (sqft || ppSqft) ? `📐 ${[sqft, ppSqft].filter(Boolean).join(' ')}` : null,
    installLine,
    removalLine,
    trims ? `🪵 Trims: ${trims}` : null,
    delivery_cost > 0 ? `🚚 Delivery included` : null,
    ...stairLines,
    (preferred_date || preferred_time) ? `📅 Preferred: ${esc([preferred_date, preferred_time].filter(Boolean).join(' @ '))}` : null,
    // A quote worked out at a trade price (lib/trade/quote-price.js): say whether the server confirmed
    // it, INSTEAD of 'price as trade', so the rate is never taken off twice.
    trade_note ? tradeQuoteAdminLine(trade_note) : (is_member ? `🛠 TRADE ACCOUNT — price as trade` : null),
    esc(priceCheckAdminLine(price_note)) || null,
    total ? (beforeHst
      ? `💰 ${STAIR_TOTAL_LABEL} <b>$${Number(total).toFixed(2)}</b>\n${STAIR_HST_NOTE}`
      : `💰 Subtotal $${Number(subtotal||0).toFixed(2)} + HST $${Number(tax||0).toFixed(2)} = <b>$${Number(total).toFixed(2)}</b>`) : null,
    notes ? `💬 <i>${esc(String(notes)).substring(0, 1200)}${String(notes).length > 1200 ? '…' : ''}</i>` : null,
  ].filter(Boolean);
  return withContext(lines.join('\n'), context);
}

/** A booked quote with no cost lines (an old booking address): only the trade price check is worth telling. */
export function formatTradeCheckAlert({ customer_name, customer_phone, product_name, square_footage, total }, tradeNote) {
  return [
    `${EMOJI.quote} <b>Trade price check on a booked quote</b>`,
    `👤 ${esc(customer_name)}`,
    `📞 ${esc(customer_phone) || 'N/A'}`,
    product_name ? `📦 ${esc(product_name)}` : null,
    square_footage ? `📐 ${esc(square_footage)} sqft` : null,
    Number(total) > 0 ? `💰 <b>$${Number(total).toFixed(2)}</b>` : null,
    tradeQuoteAdminLine(tradeNote),
  ].filter(Boolean).join('\n');
}

export function formatContractorAlert({ contact_name, email, phone, company_name, trade_type, monthly_volume, hst_number, message, hint }, context = null) {
  return withContext([
    `${EMOJI.contractor} <b>New Trade Account Application</b>`,
    `👤 ${esc(contact_name)}`,
    `🏢 ${esc(company_name) || 'N/A'}`,
    `📞 ${phone || 'N/A'}`,
    `📧 ${esc(email)}`,
    trade_type ? `🔨 ${esc(trade_type)}` : null,
    monthly_volume ? `📦 Volume: ${esc(monthly_volume)}/mo` : null,
    hst_number ? `🧾 HST: ${esc(hst_number)}` : null,
    message ? `💬 <i>${esc(message).substring(0, 800)}</i>` : null,
    hint ? `\n${esc(hint)}` : null,
  ].filter(Boolean).join('\n'), context);
}

export function formatAbandonedCartAlert({ customerName, customerEmail, customerPhone, cartValue, cartItems }) {
  const items = Array.isArray(cartItems)
    ? cartItems.map(i => `  • ${esc(i.product_name || i.name)}${i.actual_sqft ? ' — ' + Number(i.actual_sqft).toFixed(0) + ' sqft' : ''}${i.line_total ? ' — $' + Number(i.line_total).toFixed(2) : ''}`).join('\n')
    : '';
  return [
    `${EMOJI.abandoned} <b>Abandoned Cart — $${Number(cartValue || 0).toFixed(2)}</b>`,
    `👤 ${esc(customerName)}`,
    customerPhone ? `📞 ${esc(customerPhone)}` : null,
    `📧 ${esc(customerEmail)}`,
    items,
  ].filter(Boolean).join('\n');
}

// A shopper tapped 'Apply to pay monthly' on a saved calculator quote (app/api/quotes/financing).
// The quote alert already went out when the quote was saved; this one says they went to Financeit.
// savedTotal = the quote row; shownTotal = the figure on screen when it differs (stairs added), else null.
export function formatFinancingRequestAlert({ quote, placement, savedTotal, shownTotal, monthly }) {
  const amt = (n) => '$' + Number(n).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const isStairs = !quote.product_name || /stair/i.test(quote.product_name);
  const what = isStairs ? 'Stair renovation' : `${esc(quote.product_name)}${quote.square_footage ? `, ${Number(quote.square_footage).toLocaleString('en-CA')} sqft` : ''}`;
  const total = shownTotal
    ? `💰 On screen ${amt(shownTotal)} (saved quote ${amt(savedTotal)})`
    : `💰 Quote total <b>${amt(savedTotal)}</b>`;
  const lines = [
    `📆 <b>WANTS TO PAY MONTHLY</b> (${esc(placement)})`,
    `👤 ${esc(quote.customer_name) || 'No name'}`,
    `📞 ${quote.customer_phone ? esc(quote.customer_phone) : 'N/A'}`,
    quote.customer_email ? `📧 ${esc(quote.customer_email)}` : null,
    `📦 ${what}`,
    `${total}${monthly ? `, about <b>$${monthly}/mo</b>` : ''}`,
    'They tapped Apply and the Financeit application opened. Not confirmed finished: call to help them through it.',
  ].filter(Boolean);
  return lines.join('\n');
}

export function formatOrderAlert({ order }) {
  const isEtransfer = order.payment_method !== 'credit_card';
  // Freight quote request: nothing is owed, so never 'E-Transfer (PENDING)'.
  const isFreightQuote = isFreightQuoteRequest(order);
  const paymentLabel = isFreightQuote
    ? freightQuoteTelegramLabel(order)
    : order.payment_method === 'financing'
    ? '📆 <b>PAY MONTHLY requested (Financeit)</b>: nothing paid yet. Call to help them finish the application.'
    : (isEtransfer ? '🏦 E-Transfer (PENDING)' : '💳 Credit Card');
  const deliveryMap = {
    pickup: '🏭 Warehouse Pickup (FREE)',
    delivery: '🚚 Delivery',
    inside: '🏠 Inside Delivery ($200)',
    garage: '🚪 Garage Delivery ($140)',
    custom_freight: '🚛 Custom Freight Delivery',
  };
  // S4 (corrected Oct 2 2026): pickup + every saved line accessory (NO matching transitions) → showroom pickup, prep 1 business day.
  const isShowroom = order.delivery_preference === 'pickup' && isSuppliesOnlyCart(order.items);
  const deliveryLabel = isShowroom
    ? `🏪 ${SUPPLIES_PICKUP_LABEL}`
    : (deliveryMap[order.delivery_preference] || `📦 ${esc(order.delivery_preference) || 'Unknown'}`);
  const items = (order.items || []).map(i =>
    `  • ${esc(i.product_name || 'Item')}${i.variant_label ? ` (${esc(i.variant_label)})` : ''} — ${formatItemQty(i)} — $${(i.line_total || 0).toFixed(2)}`
  ).join('\n');
  const fraudFlag = order.fraud_flag ? '\n🚨 <b>FRAUD FLAG — ADDRESS MISMATCH — verify before capture</b>' : '';
  const lines = [
    `${EMOJI.order} <b>${isShowroom ? `${SUPPLIES_ONLY_ALERT_PREFIX} · ` : ''}${isFreightQuote ? 'Freight Quote Request' : 'New Order'} ${order.order_number} — $${Number(order.total || 0).toFixed(2)}${isFreightQuote ? ' goods + HST' : ''}</b>${fraudFlag}`,
    `👤 ${esc(order.customer_name)}`,
    `📞 ${esc(order.customer_phone) || 'N/A'}`,
    `📧 ${esc(order.customer_email)}`,
    order.shipping_address ? `📍 ${esc(order.shipping_address)}, ${esc(order.shipping_city || '')} ${esc(order.shipping_postal_code || '')}` : null,
    deliveryLabel,
    adminTimingText(order) ? `🗓 ${TIMING_EMAIL_LABEL}: <b>${adminTimingText(order)}</b>` : null,
    paymentLabel,
    items,
    order.notes ? `💬 <i>${esc(order.notes).substring(0, 200)}</i>` : null,
  ].filter(Boolean);
  return lines.join('\n');
}
