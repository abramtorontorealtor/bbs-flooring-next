import { describeItemQty, formatItemQty } from './orderItemQty';
import { installMethodLabel } from './installMethods';
import { GOOGLE_WRITE_REVIEW_URL } from './service-constants';
import { isSuppliesOnlyCart, SHOWROOM_PICKUP_ADDRESS, SUPPLIES_PICKUP_LEAD_COPY, SUPPLIES_PICKUP_LABEL, SUPPLIES_ONLY_ALERT_PREFIX } from './fulfilment';
import { adminTimingText, customerTimingText, TIMING_EMAIL_LABEL } from './delivery-timing.js';
import { bookingRescheduledCopy } from './booking/email-copy.js';
import { getMonthlyPayment, FINANCEIT_LINKS, PAY_MONTHLY_MIN } from './financing';
import { holdDateLabel } from './cart-quote-hold.js';
import { holidayHours } from './business-hours.js';
import { tradeQuoteAdminLine, tradeQuoteCustomerNote } from './trade/quote-price.js';
import { customerEmailFor, priceCheckAdminLine } from './quote-price-check.js';
import { isStairQuote as hasStairWork, isStairQuoteBeforeHst, STAIR_TOTAL_LABEL, STAIR_HST_NOTE } from './stair-quote.js';
import {
  isFreightQuoteRequest, FREIGHT_QUOTE_CUSTOMER_TITLE, freightQuoteCustomerSubject, freightQuoteCustomerBody,
  FREIGHT_QUOTE_ADMIN_PREFIX, FREIGHT_QUOTE_PAYMENT_LABEL, freightQuoteAdminBanner,
} from './freight-quote.js';

// Holiday hours at the moment an email is sent ('' outside the window). Never throws.
function holidayHoursSentence() {
  try { return holidayHours()?.text || ''; } catch { return ''; }
}
import { unsubscribeUrl } from './followup/unsubscribe.js';
import { orderKey } from './order-link.js';
import { resumePath } from './order-link-address.js';
/**
 * Brevo (formerly Sendinblue) email utility for BBS Flooring.
 * Server-side only — uses BREVO_API_KEY env var.
 * Switched from SendGrid on May 7, 2026 (SendGrid credits exhausted).
 *
 * Three email types:
 * 1. Contact form → admin notification + customer confirmation
 * 2. Quote → customer quote breakdown + admin notification
 * 3. Booking → customer confirmation + admin notification
 */

/** Escape HTML special characters to prevent XSS in email templates. */
function esc(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';
const FROM_EMAIL = 'info@bbsflooring.ca';
const FROM_NAME = 'BBS Flooring';

/**
 * Resolve delivery_preference into human-readable labels.
 * Values in DB: 'pickup', 'delivery', 'inside', 'garage', 'custom_freight'
 */
function getDeliveryLabel(pref, { emoji = true, order = null } = {}) {
  // S4: supplies-only pickup orders collect at the showroom, not a supplier warehouse.
  if (order && isShowroomPickup(order)) {
    return emoji ? `🏪 ${SUPPLIES_PICKUP_LABEL}` : 'Showroom Pickup';
  }
  const map = {
    pickup:         emoji ? '🏪 Warehouse Pickup (FREE)' : 'Warehouse Pickup',
    delivery:       emoji ? '🚚 Delivery' : 'Delivery',
    inside:         emoji ? '🏠 Inside Delivery ($200)' : 'Inside Delivery',
    garage:         emoji ? '🚪 Garage Delivery ($140)' : 'Garage Delivery',
    custom_freight: emoji ? '🚛 Custom Freight Delivery' : 'Custom Freight Delivery',
  };
  const other = esc(pref) || 'Unknown'; // a custom-zone order keeps whatever was posted
  return map[pref] || (emoji ? '📦 ' + other : other);
}

function isPickupOrder(pref) {
  return pref === 'pickup';
}

/**
 * S4 (Sep 12 2026, corrected Oct 2): pickup order whose saved lines are ALL accessory (matching transitions = brand warehouse, not showroom)
 * (item_type is persisted per the Aug 25 tag-through fix). These are picked up
 * at the BBS showroom, ready next business day — no admin pickup_address step
 * is needed for the customer to know where to go.
 */
function isShowroomPickup(order) {
  return isPickupOrder(order?.delivery_preference) && isSuppliesOnlyCart(order?.items);
}

/** Pickup address for customer copy: admin-set address wins, else showroom for supplies-only. */
function resolvePickupAddress(order) {
  return order?.pickup_address || (isShowroomPickup(order) ? SHOWROOM_PICKUP_ADDRESS : null);
}

function isDeliveryOrder(pref) {
  return pref !== 'pickup';
}
const ADMIN_EMAIL = 'info@bbsflooring.ca';
const PHONE = '(647) 428-1111';

async function sendEmail({ to, subject, html, replyTo }) {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    console.warn('[Email] BREVO_API_KEY not set — skipping email send');
    return { success: false, reason: 'no_api_key' };
  }

  const payload = {
    sender: { email: FROM_EMAIL, name: FROM_NAME },
    to: [{ email: to }],
    subject,
    htmlContent: html,
  };

  if (replyTo) {
    payload.replyTo = { email: replyTo };
  }

  try {
    const res = await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const text = await res.text();
      console.error('[Email] Brevo error:', res.status, text);
      return { success: false, status: res.status, error: text };
    }

    return { success: true };
  } catch (err) {
    console.error('[Email] Send failed:', err.message);
    return { success: false, error: err.message };
  }
}

// ── Email wrapper ───────────────────────────────────────────────

function emailWrapper(title, body) {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:600px;margin:0 auto;padding:24px;">
    <div style="background:linear-gradient(135deg,#1e293b,#334155);color:white;padding:24px 32px;border-radius:16px 16px 0 0;">
      <h1 style="margin:0;font-size:24px;font-weight:800;color:#f59e0b;">BBS</h1>
      <p style="margin:4px 0 0;font-size:12px;letter-spacing:2px;color:#94a3b8;">FLOORING</p>
    </div>
    <div style="background:white;padding:32px;border-radius:0 0 16px 16px;border:1px solid #e2e8f0;border-top:none;">
      <h2 style="margin:0 0 16px;font-size:20px;color:#1e293b;">${title}</h2>
      ${body}
    </div>
    <div style="text-align:center;padding:16px;color:#94a3b8;font-size:12px;">
      <p>BBS Flooring · 6061 Highway 7, Unit B · Markham, ON L3P 3B2</p>
      <p>${PHONE} · <a href="https://bbsflooring.ca" style="color:#f59e0b;">bbsflooring.ca</a></p>
    </div>
  </div>
</body>
</html>`;
}

// ── Contact form emails ─────────────────────────────────────────

/**
 * Lead-alert enrichment block (lib/leadContext.js output). The context lines are Telegram-HTML
 * (<b>/<i>/<a> only, already escaped) so they render as-is in email too.
 */
function leadContextBlock(context) {
  const lines = Array.isArray(context) ? context : (context?.lines || null);
  if (!lines || !lines.length) return '';
  return `
    <div style="margin-top:20px;padding:16px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;">
      <p style="margin:0 0 8px;font-size:12px;letter-spacing:1px;color:#92400e;font-weight:700;">WHAT WE KNOW ABOUT THIS LEAD</p>
      <p style="margin:0;font-size:13px;line-height:1.55;color:#1e293b;">${lines.join('<br>')}</p>
    </div>`;
}

export async function sendContactAdminNotification({ name, email, phone, message, source, smsConsent, leadContext = null }) {
  const html = emailWrapper('New Contact Form Submission', `
    <table style="width:100%;border-collapse:collapse;">
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;width:100px;">Name</td><td style="padding:8px 0;font-size:14px;font-weight:600;color:#1e293b;">${esc(name)}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Email</td><td style="padding:8px 0;font-size:14px;"><a href="mailto:${esc(email)}" style="color:#f59e0b;">${esc(email)}</a></td></tr>
      ${phone ? `<tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Phone</td><td style="padding:8px 0;font-size:14px;"><a href="tel:${esc(phone)}" style="color:#f59e0b;">${esc(phone)}</a></td></tr>` : ''}
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Source</td><td style="padding:8px 0;font-size:14px;color:#64748b;">${esc(source) || 'contact_form'}</td></tr>
      ${smsConsent ? `<tr><td style="padding:8px 0;color:#64748b;font-size:14px;">SMS Opt-in</td><td style="padding:8px 0;font-size:14px;font-weight:600;color:#16a34a;">✅ Yes</td></tr>` : ''}
    </table>
    <div style="margin-top:16px;padding:16px;background:#f8fafc;border-radius:8px;border:1px solid #e2e8f0;">
      <p style="margin:0;font-size:14px;color:#334155;white-space:pre-wrap;">${esc(message)}</p>
    </div>
    ${leadContextBlock(leadContext)}
    <p style="margin-top:16px;font-size:13px;color:#94a3b8;">Reply directly to this email to respond to the customer.</p>
  `);

  return sendEmail({
    to: ADMIN_EMAIL,
    subject: `🏠 New Contact: ${name} — ${source === 'contractor_inquiry' ? 'Contractor' : 'Customer'}`,
    html,
    replyTo: email,
  });
}

export async function sendContactCustomerConfirmation({ name, email }) {
  const html = emailWrapper('Thanks for Reaching Out!', `
    <p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(name)},</p>
    <p style="font-size:15px;color:#334155;line-height:1.6;">We received your message and our team will get back to you as soon as we can.</p>
    <p style="font-size:15px;color:#334155;line-height:1.6;">Need an answer sooner? Give us a call:</p>
    <div style="text-align:center;margin:24px 0;">
      <a href="tel:+16474281111" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">📞 Call ${PHONE}</a>
    </div>
    <p style="font-size:14px;color:#64748b;">Or visit our showroom at 6061 Highway 7, Unit B, Markham. Mon–Sat 10am–5pm.${holidayHoursSentence() ? ` ${esc(holidayHoursSentence())}` : ''}</p>
  `);

  return sendEmail({
    to: email,
    subject: 'BBS Flooring — We Got Your Message ✓',
    html,
  });
}

/**
 * Automatic price reply to a product-page price request (hide_price floors). The wording is
 * lib/price-request-reply.js priceReplyEmail (pure, tested); this only frames its lines.
 * Replies go to the shop inbox.
 */
export async function sendPriceRequestReply({ name, email, reply }) {
  const paragraphs = [];
  let block = [];
  (reply?.lines || []).forEach((line) => {
    if (line === '') { if (block.length) paragraphs.push(block); block = []; } else block.push(line);
  });
  if (block.length) paragraphs.push(block);
  const body = paragraphs.map((b) => `<p style="font-size:15px;color:#334155;line-height:1.6;">${b.map((l) => esc(l)).join('<br>')}</p>`).join('\n');
  const html = emailWrapper('Your Price', `
    ${body}
    ${reply?.url ? `<div style="text-align:center;margin:24px 0;">
      <a href="${esc(reply.url)}" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">See this floor</a>
    </div>` : ''}
  `);
  return sendEmail({ to: email, subject: reply?.subject || 'Your price from BBS Flooring', html, replyTo: ADMIN_EMAIL });
}

// ── Contractor registration emails ──────────────────────────────

export async function sendContractorCustomerConfirmation({ name, email, company_name }) {
  const html = emailWrapper('Contractor Application Received!', `
    <p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(name)},</p>
    <p style="font-size:15px;color:#334155;line-height:1.6;">Thanks for applying to the BBS Flooring Contractor & Trade Program${company_name ? ` on behalf of <strong>${esc(company_name)}</strong>` : ''}!</p>
    <p style="font-size:15px;color:#334155;line-height:1.6;">We review every application. Once yours is approved you get an email from us with the button that turns on your trade account.</p>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:20px;margin:16px 0;">
      <p style="margin:0 0 8px;font-size:14px;font-weight:600;color:#1e293b;">What You'll Get:</p>
      <ul style="margin:0;padding-left:20px;font-size:14px;color:#334155;line-height:2;">
        <li>Trade pricing quoted on every job — 1,000+ products in stock</li>
        <li>Material-only or with our WSIB-insured install crews</li>
        <li>Same-day Markham pickup on in-stock product, GTA job-site delivery</li>
        <li>Direct line to the owner — no annual fee, no minimums</li>
        <li>GTA-wide delivery</li>
      </ul>
    </div>
    <div style="text-align:center;margin:24px 0;">
      <a href="https://bbsflooring.ca/products" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Browse Our Catalog →</a>
    </div>
    <p style="font-size:14px;color:#64748b;">Need something sooner? Call us directly at <a href="tel:+16474281111" style="color:#f59e0b;">${PHONE}</a>.</p>
  `);

  return sendEmail({
    to: email,
    subject: 'BBS Flooring — Contractor Application Received ✓',
    html,
  });
}

/**
 * Trade account approved (sent once, when Abram approves). Wording = lib/trade/application.js
 * tradeApprovedEmail (pure, tested); this only frames its lines. Replies go to the shop inbox.
 */
export async function sendTradeApprovedEmail({ email, mail }) {
  const paragraphs = [];
  let block = [];
  (mail?.lines || []).forEach((line) => {
    if (line === '') { if (block.length) paragraphs.push(block); block = []; } else block.push(line);
  });
  if (block.length) paragraphs.push(block);
  const body = paragraphs.map((b) => `<p style="font-size:15px;color:#334155;line-height:1.6;">${b.map((l) => esc(l)).join('<br>')}</p>`);
  const button = mail?.button?.url ? `<div style="text-align:center;margin:24px 0;">
      <a href="${esc(mail.button.url)}" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">${esc(mail.button.label)}</a>
    </div>` : '';
  // The button sits after the paragraph that explains it (greeting, approved, the one step).
  const html = emailWrapper('Trade Account Approved', `
    ${body.slice(0, 3).join('\n')}
    ${button}
    ${body.slice(3).join('\n')}
  `);
  return sendEmail({ to: email, subject: mail?.subject || 'Your BBS Flooring trade account is approved', html, replyTo: ADMIN_EMAIL });
}

// ── Removal estimator emails ────────────────────────────────────

export async function sendRemovalEstimateCustomerConfirmation({ name, email, removalType, sqft, haulAway, total }) {
  const html = emailWrapper(`Your ${esc(removalType)} Estimate`, `
    <p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(name)},</p>
    <p style="font-size:15px;color:#334155;line-height:1.6;">Thanks for getting an estimate! Here's a summary of your ${esc(removalType.toLowerCase())} project:</p>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:20px;margin:16px 0;">
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:6px 0;color:#64748b;font-size:14px;">🏠 Service</td><td style="padding:6px 0;font-weight:600;font-size:14px;">${esc(removalType)}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b;font-size:14px;">📐 Area</td><td style="padding:6px 0;font-weight:600;font-size:14px;">${sqft} sq ft</td></tr>
        <tr><td style="padding:6px 0;color:#64748b;font-size:14px;">🚛 Haul-Away</td><td style="padding:6px 0;font-weight:600;font-size:14px;">${haulAway ? 'Yes (included)' : 'No'}</td></tr>
      </table>
    </div>
    <div style="background:#1e293b;border-radius:12px;padding:20px;margin:16px 0;text-align:center;">
      <p style="margin:0 0 4px;font-size:13px;color:#94a3b8;">ESTIMATED TOTAL</p>
      <p style="margin:0;font-size:28px;font-weight:800;color:#f59e0b;">$${total} CAD</p>
    </div>
    <p style="font-size:14px;color:#334155;line-height:1.6;">A flooring specialist will contact you to confirm your removal date and go over the details.</p>
    <div style="background:#ecfdf5;border:1px solid #6ee7b7;border-radius:12px;padding:16px 20px;margin:16px 0;">
      <p style="margin:0;font-size:14px;color:#065f46;">🎁 <strong>Your $100 Floor Replacement Credit has been reserved.</strong> Apply it toward any new flooring installation.</p>
    </div>
    <div style="text-align:center;margin:24px 0;">
      <a href="https://bbsflooring.ca/free-measurement" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Book Free Measurement →</a>
    </div>
    <p style="font-size:14px;color:#64748b;">Questions? Call us at <a href="tel:+16474281111" style="color:#f59e0b;">${PHONE}</a>.</p>
  `);

  return sendEmail({
    to: email,
    subject: `BBS Flooring — Your ${removalType} Estimate ($${total})`,
    html,
  });
}

export async function sendRemovalEstimateAdminNotification({ name, email, phone, removalType, sqft, haulAway, total, source, leadContext = null }) {
  const html = emailWrapper(`New ${esc(removalType)} Estimate`, `
    <table style="width:100%;border-collapse:collapse;">
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;width:100px;">Name</td><td style="padding:8px 0;font-size:14px;font-weight:600;color:#1e293b;">${esc(name)}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Email</td><td style="padding:8px 0;font-size:14px;"><a href="mailto:${esc(email)}" style="color:#f59e0b;">${esc(email)}</a></td></tr>
      ${phone ? `<tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Phone</td><td style="padding:8px 0;font-size:14px;"><a href="tel:${esc(phone)}" style="color:#f59e0b;">${esc(phone)}</a></td></tr>` : ''}
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Source</td><td style="padding:8px 0;font-size:14px;color:#64748b;">${esc(source)}</td></tr>
    </table>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:20px;margin:16px 0;">
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:6px 0;color:#64748b;font-size:14px;">Service</td><td style="padding:6px 0;font-weight:600;font-size:14px;">${esc(removalType)}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b;font-size:14px;">Area</td><td style="padding:6px 0;font-weight:600;font-size:14px;">${sqft} sq ft</td></tr>
        <tr><td style="padding:6px 0;color:#64748b;font-size:14px;">Haul-Away</td><td style="padding:6px 0;font-weight:600;font-size:14px;">${haulAway ? 'Yes' : 'No'}</td></tr>
        <tr style="border-top:2px solid #1e293b;"><td style="padding:10px 0;font-size:16px;font-weight:700;color:#1e293b;">Estimate</td><td style="padding:10px 0;font-size:20px;font-weight:800;color:#f59e0b;">$${total} CAD</td></tr>
      </table>
    </div>
    ${leadContextBlock(leadContext)}
    <p style="margin-top:12px;font-size:13px;color:#94a3b8;">Reply directly to this email to respond to the customer.</p>
  `);

  return sendEmail({
    to: ADMIN_EMAIL,
    subject: `🗑️ ${removalType} Estimate: $${total} — ${name || 'Unknown'}`,
    html,
    replyTo: email,
  });
}

// ── Quote emails ────────────────────────────────────────────────

// Stair pricing — keep in sync with components/StairCalculatorWidget.jsx (P constants)
const STAIR_P = {
  tread_refinish: 125, tread_straight: 185, tread_pie: 225, post: 150, picket: 25,
  stringer_white: 350, stringer_stained: 900, nosing_refinish: 20, nosing_new: 25,
  railing_refinish: 25, railing_new: 50, landing_small: 300, landing_large: 600,
};

// Rebuild the itemized stair quote (with amounts) from the stored stair_* fields,
// so the customer's emailed quote carries the full breakdown (on-screen shows total only).
function buildStairCustomerBreakdown(quote) {
  const rows = [];
  const straight = quote.stair_tread_count || 0;
  const pie = quote.stair_pie_count || 0;
  const refinish = !!quote.stair_refinish;
  if (straight > 0) {
    if (refinish) rows.push({ label: `Refinish treads (${esc(straight)})`, amount: straight * STAIR_P.tread_refinish });
    else rows.push({ label: `New straight treads (${esc(straight)})`, amount: straight * STAIR_P.tread_straight });
  }
  if (!refinish && pie > 0) rows.push({ label: `Pie/triangle treads (${esc(pie)})`, amount: pie * STAIR_P.tread_pie });
  if (quote.stair_posts > 0) rows.push({ label: `New posts 3\u00bc\u2033 (${esc(quote.stair_posts)})`, amount: quote.stair_posts * STAIR_P.post });
  if (quote.stair_pickets > 0) rows.push({ label: `Pickets (${esc(quote.stair_pickets)})`, amount: quote.stair_pickets * STAIR_P.picket });
  const stringers = quote.stair_stringers;
  if (stringers?.count > 0) {
    const st = stringers.type === 'stained' ? 'stained' : 'white';
    rows.push({ label: `Stringers ${st} (${esc(stringers.count)} side${stringers.count > 1 ? 's' : ''})`, amount: stringers.count * (stringers.type === 'stained' ? STAIR_P.stringer_stained : STAIR_P.stringer_white) });
  }
  const nosing = quote.stair_nosing;
  if (nosing?.lf > 0) {
    const nt = nosing.type === 'refinish' ? 'sand & restain' : 'new';
    rows.push({ label: `Nosing ${nt} (${esc(nosing.lf)} lf)`, amount: nosing.lf * (nosing.type === 'refinish' ? STAIR_P.nosing_refinish : STAIR_P.nosing_new) });
  }
  const railing = quote.stair_railing;
  if (railing?.lf > 0) {
    const rt = railing.type === 'refinish' ? 'sand & restain' : 'new';
    rows.push({ label: `Handrail ${rt} (${esc(railing.lf)} lf)`, amount: railing.lf * (railing.type === 'refinish' ? STAIR_P.railing_refinish : STAIR_P.railing_new) });
  }
  if (quote.stair_landing) {
    const ls = quote.stair_landing.size === 'large' ? 'large (6\u00d73 ft)' : 'small (3\u00d73 ft)';
    rows.push({ label: `Landing ${ls}`, amount: quote.stair_landing.size === 'large' ? STAIR_P.landing_large : STAIR_P.landing_small });
  }
  return rows;
}

/** The floor as a quote email names it, with the width / grade it is priced at. */
const quotedFloor = (quote) => [quote.product_name, quote.option_label].filter(Boolean).join(' · ');

export async function sendQuoteToCustomer({ quote, isMember, tradeNote = null, priceNote = null }) {
  if (!quote?.customer_email) return { success: false, reason: 'no_email' };

  // The posted price is not the site's price (lib/quote-price-check.js): no figure in this email, the
  // link back to the quote works it out at the current one.
  const figures = customerEmailFor(priceNote) === 'full';
  const sqft = quote.square_footage || 0;
  const sqftText = esc(String(sqft)); // posted text when the quote could not be saved
  const priceSqft = figures && quote.price_per_sqft ? Number(quote.price_per_sqft).toFixed(2) : null;
  // Monthly line under the total, from PAY_MONTHLY_MIN (the same line the cart quote emails carry).
  const quoteTotal = Number(quote.total) || 0;
  const monthly = figures && quoteTotal >= PAY_MONTHLY_MIN ? getMonthlyPayment(Math.round(quoteTotal)) : null;

  // Build detailed cost breakdown rows
  const breakdownRows = [];
  if (quote.flooring_cost > 0) {
    breakdownRows.push({
      label: `${esc(quotedFloor(quote)) || 'Flooring Material'}`,
      detail: `${sqftText} sqft${priceSqft ? ` × $${priceSqft}/sqft` : ''}`,
      amount: quote.flooring_cost,
    });
  }
  if (quote.installation_cost > 0) {
    const installRate = sqft > 0 ? (quote.installation_cost / sqft).toFixed(2) : null;
    breakdownRows.push({
      label: 'Professional Installation',
      detail: installRate ? `${sqftText} sqft × $${installRate}/sqft` : '',
      amount: quote.installation_cost,
    });
  }
  if (quote.removal_cost > 0) {
    const removalRate = sqft > 0 ? (quote.removal_cost / sqft).toFixed(2) : null;
    const removalLabel = quote.removal_type && quote.removal_type !== 'none'
      ? `${esc(quote.removal_type.charAt(0).toUpperCase() + quote.removal_type.slice(1))} Removal`
      : 'Old Floor Removal';
    breakdownRows.push({
      label: removalLabel,
      detail: removalRate ? `${sqftText} sqft × $${removalRate}/sqft` : '',
      amount: quote.removal_cost,
    });
  }
  if (quote.baseboard_cost > 0) {
    breakdownRows.push({
      label: 'Baseboards (material + install)',
      detail: 'Estimated linear footage based on room layout',
      amount: quote.baseboard_cost,
    });
  }
  if (quote.shoe_moulding_cost > 0) {
    breakdownRows.push({
      label: 'Shoe Moulding (material + install)',
      detail: '',
      amount: quote.shoe_moulding_cost,
    });
  }
  if (quote.delivery_cost > 0) {
    breakdownRows.push({
      label: 'Delivery (in-home, 48h before install)',
      detail: '',
      amount: quote.delivery_cost,
    });
  }

  // Stair quotes carry no flooring_cost — rebuild the itemized stair lines here.
  const isStairQuote = hasStairWork(quote);
  const beforeHst = isStairQuoteBeforeHst(quote);
  if (isStairQuote) {
    buildStairCustomerBreakdown(quote).forEach(r => breakdownRows.push({ label: r.label, detail: '', amount: r.amount }));
  }

  const rowsHtml = breakdownRows.map(r => `
    <tr>
      <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;font-size:14px;color:#334155;">
        <div>${r.label}</div>
        ${r.detail ? `<div style="font-size:12px;color:#94a3b8;margin-top:2px;">${r.detail}</div>` : ''}
      </td>
      <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;font-size:14px;text-align:right;font-weight:600;white-space:nowrap;vertical-align:top;">$${(r.amount || 0).toFixed(2)}</td>
    </tr>
  `).join('');

  // Project summary block
  const projectSummary = `
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:20px;margin:16px 0;">
      <table style="width:100%;border-collapse:collapse;">
        ${quote.product_name ? `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;">🏠 Product</td><td style="padding:6px 0;font-weight:600;font-size:14px;">${esc(quotedFloor(quote))}</td></tr>` : ''}
        ${sqft ? `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;">📐 Area</td><td style="padding:6px 0;font-weight:600;font-size:14px;">${sqftText} sq ft</td></tr>` : ''}
        ${priceSqft ? `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;">💰 Price/sqft</td><td style="padding:6px 0;font-weight:600;font-size:14px;">$${priceSqft}/sqft${tradeNote?.applied ? ` <span style="color:#059669;">${tradeQuoteCustomerNote(tradeNote)}</span>` : ''}</td></tr>` : ''}
        ${quote.removal_type && quote.removal_type !== 'none' ? `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;">🗑️ Removal</td><td style="padding:6px 0;font-weight:600;font-size:14px;">${esc(quote.removal_type.charAt(0).toUpperCase() + quote.removal_type.slice(1))}</td></tr>` : ''}
        ${quote.needs_baseboards ? `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;">📏 Baseboards</td><td style="padding:6px 0;font-weight:600;font-size:14px;">Yes — 5″ standard</td></tr>` : `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;">📏 Baseboards</td><td style="padding:6px 0;font-size:14px;color:#94a3b8;">No</td></tr>`}
        ${quote.needs_shoe_moulding ? `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;">📏 Shoe Moulding</td><td style="padding:6px 0;font-weight:600;font-size:14px;">Yes</td></tr>` : `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;">📏 Shoe Moulding</td><td style="padding:6px 0;font-size:14px;color:#94a3b8;">No</td></tr>`}
      </table>
    </div>`;

  const stairSpeciesLabel = quote.stair_species && quote.stair_species !== 'red_oak'
    ? quote.stair_species.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
    : 'Red Oak (Standard)';
  const stairSummary = `
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:20px;margin:16px 0;">
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:6px 0;color:#64748b;font-size:14px;">🪜 Project</td><td style="padding:6px 0;font-weight:600;font-size:14px;">Staircase Renovation</td></tr>
        <tr><td style="padding:6px 0;color:#64748b;font-size:14px;">🪵 Wood Species</td><td style="padding:6px 0;font-weight:600;font-size:14px;">${esc(stairSpeciesLabel)}</td></tr>
      </table>
    </div>`;

  const html = emailWrapper('Your Flooring Quote', `
    <p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(quote.customer_name) || 'there'},</p>
    ${figures ? `<p style="font-size:15px;color:#334155;line-height:1.6;">Here's the detailed quote you requested:</p>` : ''}
    ${isStairQuote ? stairSummary : projectSummary}
    ${figures ? `<table style="width:100%;border-collapse:collapse;margin:16px 0;">
      <thead>
        <tr style="background:#f8fafc;">
          <th style="padding:10px 8px;text-align:left;font-size:13px;color:#64748b;border-bottom:2px solid #e2e8f0;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;">Description</th>
          <th style="padding:10px 8px;text-align:right;font-size:13px;color:#64748b;border-bottom:2px solid #e2e8f0;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;">Amount</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <table style="width:100%;border-collapse:collapse;margin:0 0 16px;">
      <tr><td style="padding:6px 8px;font-size:14px;color:#64748b;">Subtotal</td><td style="padding:6px 8px;font-size:14px;text-align:right;color:#334155;">$${(quote.subtotal || 0).toFixed(2)}</td></tr>
      ${beforeHst ? '' : `<tr><td style="padding:6px 8px;font-size:14px;color:#64748b;">HST (13%)</td><td style="padding:6px 8px;font-size:14px;text-align:right;color:#334155;">$${(quote.tax || 0).toFixed(2)}</td></tr>`}
      <tr style="border-top:2px solid #1e293b;">
        <td style="padding:14px 8px;font-size:16px;font-weight:700;color:#1e293b;">${beforeHst ? STAIR_TOTAL_LABEL : 'Estimated Total'}</td>
        <td style="padding:14px 8px;text-align:right;font-size:22px;font-weight:800;color:#f59e0b;">$${(quote.total || 0).toFixed(2)}</td>
      </tr>
      ${beforeHst ? `<tr><td colspan="2" style="padding:0 8px 14px;font-size:14px;color:#475569;">${STAIR_HST_NOTE}</td></tr>` : ''}
    </table>` : ''}
    ${monthly ? `<p style="font-size:14px;color:#475569;text-align:right;margin:-8px 8px 16px;">Or about <strong style="color:#1e40af;">C$${monthly} a month</strong> with Financeit, on approved credit.</p>` : ''}
    <p style="font-size:13px;color:#94a3b8;">This is an estimate. Final pricing confirmed after free in-home measurement.</p>
    <div style="background:#ecfdf5;border:1px solid #6ee7b7;border-radius:12px;padding:16px 20px;margin:16px 0;">
      <p style="margin:0;font-size:14px;color:#065f46;">✅ <strong>Have a written quote from another store?</strong> Send it over. We work hard to beat it, and we will tell you straight when we can't.</p>
    </div>
    <div style="text-align:center;margin:24px 0;">
      <a href="https://bbsflooring.ca/free-measurement" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Book Free Measurement →</a>
    </div>
    ${quote.resume_token ? `
    <div style="text-align:center;margin:16px 0 24px;">
      <a href="https://bbsflooring.ca/quote-calculator?resume=${esc(quote.resume_token)}" style="display:inline-block;background:#f1f5f9;color:#475569;font-weight:600;padding:12px 28px;border-radius:10px;text-decoration:none;font-size:14px;border:1px solid #e2e8f0;">📋 View & Edit Your Quote</a>
    </div>
    <p style="font-size:12px;color:#94a3b8;text-align:center;">Bookmark this link to return to your quote anytime.</p>
    ` : ''}
    ${!isMember ? `
    <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:12px;padding:16px 20px;margin:16px 0;text-align:center;">
      <p style="margin:0 0 8px;font-size:14px;color:#166534;font-weight:600;">💡 Want to keep this quote handy?</p>
      <p style="margin:0 0 12px;font-size:13px;color:#15803d;">Create a free BBS account to save your quotes and track your orders in one place.</p>
      <a href="https://bbsflooring.ca/signup" style="display:inline-block;background:#166534;color:#ffffff;font-weight:600;padding:10px 24px;border-radius:8px;text-decoration:none;font-size:14px;">Create Free Account</a>
    </div>
    ` : ''}
  `);

  return sendEmail({
    to: quote.customer_email,
    subject: figures ? `Your BBS Flooring Quote — $${(quote.total || 0).toFixed(2)}` : 'Your BBS Flooring Quote',
    html,
  });
}

export async function sendQuoteAdminNotification({ quote, isMember, leadContext = null, tradeNote = null, priceNote = null, replyToCustomer = true }) {
  const sqft = quote.square_footage || 0;
  const sqftText = esc(String(sqft));
  const priceSqft = quote.price_per_sqft ? Number(quote.price_per_sqft).toFixed(2) : null;

  const beforeHst = isStairQuoteBeforeHst(quote);

  // Build stair details section
  const hasStairs = quote.stair_tread_count > 0 || quote.stair_pie_count > 0;
  const stairRows = [];
  if (hasStairs) {
    if (quote.stair_tread_count > 0) stairRows.push({ label: `Treads (${quote.stair_tread_count})`, detail: quote.stair_refinish ? 'refinish @ $125/step' : 'new @ $185/step' });
    if (quote.stair_pie_count > 0) stairRows.push({ label: `Pie treads (${quote.stair_pie_count})`, detail: 'new @ $225/step' });
    if (quote.stair_posts > 0) stairRows.push({ label: `Posts (${quote.stair_posts})`, detail: '$150/post' });
    if (quote.stair_pickets > 0) stairRows.push({ label: `Pickets (${quote.stair_pickets})`, detail: '$25/piece' });
    if (quote.stair_stringers?.count > 0) stairRows.push({ label: `Stringers (${quote.stair_stringers.count} side${quote.stair_stringers.count > 1 ? 's' : ''})`, detail: quote.stair_stringers.type });
    if (quote.stair_nosing?.lf > 0) stairRows.push({ label: `Nosing (${quote.stair_nosing.lf} lf)`, detail: quote.stair_nosing.type });
    if (quote.stair_railing?.lf > 0) stairRows.push({ label: `Railing (${quote.stair_railing.lf} lf)`, detail: quote.stair_railing.type });
    if (quote.stair_landing) stairRows.push({ label: `Landing`, detail: quote.stair_landing.size });
    if (quote.stair_species && quote.stair_species !== 'red_oak') stairRows.push({ label: 'Species', detail: quote.stair_species.replace('_', ' ') });
  }
  const stairHtml = hasStairs ? `
    <tr><td colspan="2" style="padding:10px 8px 4px;font-size:13px;font-weight:700;color:#92400e;background:#fffbeb;border-top:2px solid #f59e0b;">🪜 Stair Configuration</td></tr>
    ${stairRows.map(r => `<tr><td style="padding:4px 8px;font-size:12px;color:#64748b;background:#fffbeb;">${esc(r.label)}</td><td style="padding:4px 8px;font-size:12px;font-weight:600;background:#fffbeb;">${esc(r.detail)}</td></tr>`).join('')}
  ` : '';

  // Build line items for admin
  const lineItems = [];
  if (quote.flooring_cost > 0) lineItems.push({ label: 'Material', detail: `${sqftText} sqft${priceSqft ? ` × $${priceSqft}` : ''}`, amount: quote.flooring_cost });
  if (quote.installation_cost > 0) lineItems.push({ label: `Installation${installMethodLabel(quote.install_method) ? ` — ${installMethodLabel(quote.install_method)}` : ''}`, detail: sqft > 0 ? `$${(quote.installation_cost / sqft).toFixed(2)}/sqft` : '', amount: quote.installation_cost });
  if (quote.removal_cost > 0) lineItems.push({ label: `Removal (${esc(quote.removal_type) || 'standard'})`, detail: '', amount: quote.removal_cost });
  if (quote.baseboard_cost > 0) lineItems.push({ label: 'Baseboards', detail: '', amount: quote.baseboard_cost });
  if (quote.shoe_moulding_cost > 0) lineItems.push({ label: 'Shoe Moulding', detail: '', amount: quote.shoe_moulding_cost });
  if (quote.delivery_cost > 0) lineItems.push({ label: 'Delivery', detail: '', amount: quote.delivery_cost });

  const lineItemsHtml = lineItems.map(r => `
    <tr>
      <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#334155;">${r.label}${r.detail ? ` <span style="color:#94a3b8;">(${r.detail})</span>` : ''}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-size:13px;text-align:right;font-weight:600;">$${(r.amount || 0).toFixed(2)}</td>
    </tr>
  `).join('');

  const html = emailWrapper('New Quote Generated', `
    <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Customer</td><td style="padding:8px 0;font-weight:600;">${esc(quote.customer_name) || '—'}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Email</td><td style="padding:8px 0;"><a href="mailto:${esc(quote.customer_email)}" style="color:#f59e0b;">${esc(quote.customer_email)}</a></td></tr>
      ${quote.customer_phone ? `<tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Phone</td><td style="padding:8px 0;"><a href="tel:${esc(quote.customer_phone)}" style="color:#f59e0b;">${esc(quote.customer_phone)}</a></td></tr>` : ''}
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Trade account</td><td style="padding:8px 0;">${tradeNote ? tradeQuoteAdminLine(tradeNote) : (isMember ? '🛠 YES — price as trade' : '❌ No')}</td></tr>
      ${priceCheckAdminLine(priceNote) ? `<tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Price check</td><td style="padding:8px 0;">${esc(priceCheckAdminLine(priceNote))}</td></tr>` : ''}
    </table>
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin:12px 0;">
      <table style="width:100%;border-collapse:collapse;">
        ${quote.product_name ? `<tr><td style="padding:4px 0;color:#64748b;font-size:13px;">Product</td><td style="padding:4px 0;font-weight:600;font-size:13px;">${esc(quotedFloor(quote))}</td></tr>` : ''}
        ${sqft ? `<tr><td style="padding:4px 0;color:#64748b;font-size:13px;">Area</td><td style="padding:4px 0;font-weight:600;font-size:13px;">${sqftText} sqft${priceSqft ? ` @ $${priceSqft}/sqft` : ''}</td></tr>` : ''}
        ${quote.removal_type && quote.removal_type !== 'none' ? `<tr><td style="padding:4px 0;color:#64748b;font-size:13px;">Removal</td><td style="padding:4px 0;font-weight:600;font-size:13px;">${esc(quote.removal_type.charAt(0).toUpperCase() + quote.removal_type.slice(1))}</td></tr>` : ''}
        ${quote.needs_baseboards ? `<tr><td style="padding:4px 0;color:#64748b;font-size:13px;">Baseboards</td><td style="padding:4px 0;font-weight:600;font-size:13px;">Yes</td></tr>` : `<tr><td style="padding:4px 0;color:#64748b;font-size:13px;">Baseboards</td><td style="padding:4px 0;font-size:13px;color:#94a3b8;">No</td></tr>`}
        ${quote.needs_shoe_moulding ? `<tr><td style="padding:4px 0;color:#64748b;font-size:13px;">Shoe Moulding</td><td style="padding:4px 0;font-weight:600;font-size:13px;">Yes</td></tr>` : `<tr><td style="padding:4px 0;color:#64748b;font-size:13px;">Shoe Moulding</td><td style="padding:4px 0;font-size:13px;color:#94a3b8;">No</td></tr>`}
        ${stairHtml}
      </table>
    </div>
    <table style="width:100%;border-collapse:collapse;margin:12px 0;">
      <thead><tr style="background:#f8fafc;"><th style="padding:6px 8px;text-align:left;font-size:12px;color:#64748b;border-bottom:2px solid #e2e8f0;">Item</th><th style="padding:6px 8px;text-align:right;font-size:12px;color:#64748b;border-bottom:2px solid #e2e8f0;">Amount</th></tr></thead>
      <tbody>${lineItemsHtml}</tbody>
    </table>
    <table style="width:100%;border-collapse:collapse;">
      <tr><td style="padding:4px 8px;font-size:13px;color:#64748b;">Subtotal</td><td style="padding:4px 8px;font-size:13px;text-align:right;">$${(quote.subtotal || 0).toFixed(2)}</td></tr>
      ${beforeHst ? '' : `<tr><td style="padding:4px 8px;font-size:13px;color:#64748b;">HST (13%)</td><td style="padding:4px 8px;font-size:13px;text-align:right;">$${(quote.tax || 0).toFixed(2)}</td></tr>`}
      <tr style="border-top:2px solid #1e293b;">
        <td style="padding:10px 8px;font-size:16px;font-weight:700;color:#1e293b;">${beforeHst ? STAIR_TOTAL_LABEL : 'Total'}</td>
        <td style="padding:10px 8px;text-align:right;font-size:20px;font-weight:800;color:#f59e0b;">$${(quote.total || 0).toFixed(2)}</td>
      </tr>
      ${beforeHst ? `<tr><td colspan="2" style="padding:0 8px 10px;font-size:13px;color:#475569;">${STAIR_HST_NOTE}</td></tr>` : ''}
    </table>
    <div style="text-align:center;margin:24px 0;">
      <a href="${SITE_URL}/admin/quotes" style="display:inline-block;background:#1e40af;color:#ffffff;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">View in Admin →</a>
    </div>
    ${leadContextBlock(leadContext)}
    <p style="margin-top:12px;font-size:13px;color:#94a3b8;">Reply to this email to contact the customer.</p>
  `);

  return sendEmail({
    to: ADMIN_EMAIL,
    // A subject is plain text: no esc() here (the inbox showed 6&quot;). The HTML body keeps it.
    subject: `💰 New Quote: $${(quote.total || 0).toFixed(2)} — ${quote.product_name || 'Unknown Product'} — ${quote.customer_name || 'Unknown'}`,
    html,
    // A reply address that is not one can make the mail service refuse the email.
    replyTo: replyToCustomer ? quote.customer_email : undefined,
  });
}

// ── Booking emails ──────────────────────────────────────────────

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://bbsflooring.ca';

function bookingDetailsBlock(booking) {
  const date = booking.preferred_date ? new Date(booking.preferred_date + 'T12:00:00').toLocaleDateString('en-CA', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : 'TBD';
  const address = [booking.customer_address || booking.address, booking.postal_code].filter(Boolean).join(', ');
  const project = booking.flooring_type || booking.project_type;
  const serviceLabel = booking.service_type ? booking.service_type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : null;
  return `
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:20px;margin:16px 0;">
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:6px 0;color:#64748b;font-size:14px;">📅 Date</td><td style="padding:6px 0;font-weight:600;font-size:14px;">${date}</td></tr>
        ${booking.preferred_time ? `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;">🕐 Time</td><td style="padding:6px 0;font-weight:600;font-size:14px;">${esc(booking.preferred_time)}</td></tr>` : ''}
        ${address ? `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;">📍 Address</td><td style="padding:6px 0;font-weight:600;font-size:14px;">${esc(address)}</td></tr>` : ''}
        ${project ? `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;">🏠 Flooring</td><td style="padding:6px 0;font-weight:600;font-size:14px;">${esc(project)}</td></tr>` : ''}
        ${serviceLabel ? `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;">🔧 Service</td><td style="padding:6px 0;font-weight:600;font-size:14px;">${esc(serviceLabel)}</td></tr>` : ''}
        ${booking.square_footage ? `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;">📐 Area</td><td style="padding:6px 0;font-weight:600;font-size:14px;">${booking.square_footage} sqft</td></tr>` : ''}
        ${booking.product_name ? `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;">📦 Product</td><td style="padding:6px 0;font-weight:600;font-size:14px;">${esc(booking.product_name)}</td></tr>` : ''}
        ${booking.notes ? `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;">📝 Notes</td><td style="padding:6px 0;font-size:14px;">${esc(booking.notes)}</td></tr>` : ''}
      </table>
    </div>`;
}

function bookingManageLink(booking) {
  if (!booking.lookup_token) return '';
  const url = `${SITE_URL}/view-booking?token=${booking.lookup_token}`;
  return `
    <div style="text-align:center;margin:24px 0;">
      <a href="${url}" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Manage Your Booking</a>
    </div>
    <p style="font-size:13px;color:#94a3b8;text-align:center;">You can reschedule or cancel your appointment using this link.</p>`;
}

/** Sent immediately when customer submits the form. Booking is PENDING. */
export async function sendBookingRequestReceived({ booking }) {
  if (!booking?.customer_email) return { success: false, reason: 'no_email' };

  const html = emailWrapper('We Received Your Booking Request!', `
    <p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(booking.customer_name) || 'there'},</p>
    <p style="font-size:15px;color:#334155;line-height:1.6;">Thanks for requesting a free in-home measurement! We've received your booking and will be in touch to confirm it.</p>
    ${bookingDetailsBlock(booking)}
    <p style="font-size:14px;color:#334155;line-height:1.6;"><strong>What happens next:</strong></p>
    <ol style="font-size:14px;color:#334155;line-height:2;padding-left:20px;">
      <li>Our team reviews your request and confirms the appointment</li>
      <li>You'll receive a <strong>confirmation email</strong> with the finalized details</li>
      <li>Our flooring expert visits your home — free, no obligation</li>
    </ol>
    ${bookingManageLink(booking)}
    <p style="font-size:14px;color:#64748b;">Have questions? Call us at <a href="tel:+16474281111" style="color:#f59e0b;">${PHONE}</a>.</p>
  `);

  return sendEmail({
    to: booking.customer_email,
    subject: '📋 Booking Request Received — BBS Flooring',
    html,
  });
}

/** Sent when admin CONFIRMS the booking. */
export async function sendBookingCustomerConfirmation({ booking }) {
  if (!booking?.customer_email) return { success: false, reason: 'no_email' };

  const date = booking.preferred_date ? new Date(booking.preferred_date + 'T12:00:00').toLocaleDateString('en-CA', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : 'TBD';

  const html = emailWrapper('Your Measurement Is Confirmed! ✅', `
    <p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(booking.customer_name) || 'there'},</p>
    <p style="font-size:15px;color:#334155;line-height:1.6;">Great news — your free in-home measurement has been <strong>confirmed</strong>. We'll see you soon!</p>
    ${bookingDetailsBlock(booking)}
    <p style="font-size:14px;color:#334155;line-height:1.6;"><strong>What to expect:</strong> Our flooring expert will measure your space, discuss options, and provide a detailed quote — all free, no obligation.</p>
    <div style="background:#ecfdf5;border:1px solid #6ee7b7;border-radius:12px;padding:16px 20px;margin:16px 0;">
      <p style="margin:0;font-size:14px;color:#065f46;"><strong>💡 Tip:</strong> Have your rooms cleared of loose items if possible — it helps us measure faster and more accurately.</p>
    </div>
    ${bookingManageLink(booking)}
    <p style="font-size:14px;color:#64748b;">Need to reschedule? Use the link above or call us at <a href="tel:+16474281111" style="color:#f59e0b;">${PHONE}</a>.</p>
  `);

  return sendEmail({
    to: booking.customer_email,
    subject: `✅ Measurement Confirmed — ${date}`,
    html,
  });
}

/**
 * Sent when booking is rescheduled (by admin or customer).
 * actor 'customer' → pending-confirmation copy (booking is back to pending);
 * admin (or no actor) → unchanged confirmed-reschedule copy.
 */
export async function sendBookingRescheduled({ booking, oldDate, oldTime, actor }) {
  if (!booking?.customer_email) return { success: false, reason: 'no_email' };

  const newDate = booking.preferred_date ? new Date(booking.preferred_date + 'T12:00:00').toLocaleDateString('en-CA', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : 'TBD';
  const prevDate = oldDate ? new Date(oldDate + 'T12:00:00').toLocaleDateString('en-CA', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : 'N/A';

  const copy = bookingRescheduledCopy({ actor, newDate });

  const html = emailWrapper(copy.title, `
    <p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(booking.customer_name) || 'there'},</p>
    <p style="font-size:15px;color:#334155;line-height:1.6;">${copy.intro}</p>
    ${bookingDetailsBlock(booking)}
    <div style="background:#fef3c7;border:1px solid #fcd34d;border-radius:8px;padding:12px 16px;margin:16px 0;">
      <p style="margin:0;font-size:13px;color:#92400e;">Previous appointment: ${prevDate}${oldTime ? ` at ${esc(oldTime)}` : ''}</p>
    </div>
    ${bookingManageLink(booking)}
    <p style="font-size:14px;color:#64748b;">Questions? Call us at <a href="tel:+16474281111" style="color:#f59e0b;">${PHONE}</a>.</p>
  `);

  return sendEmail({
    to: booking.customer_email,
    subject: copy.subject,
    html,
  });
}

/** Sent when booking is cancelled (by admin or customer). */
export async function sendBookingCancelled({ booking, reason, cancelledByCustomer = false }) {
  if (!booking?.customer_email) return { success: false, reason: 'no_email' };

  const html = emailWrapper('Measurement Appointment Cancelled', `
    <p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(booking.customer_name) || 'there'},</p>
    <p style="font-size:15px;color:#334155;line-height:1.6;">${cancelledByCustomer
      ? 'Your measurement appointment has been cancelled as requested.'
      : 'Unfortunately, your measurement appointment has been cancelled.'}</p>
    ${reason ? `<p style="font-size:14px;color:#64748b;">Reason: ${esc(reason)}</p>` : ''}
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:20px;margin:16px 0;">
      <p style="margin:0;font-size:14px;color:#334155;">If you'd like to rebook, we're here to help — it only takes 30 seconds:</p>
    </div>
    <div style="text-align:center;margin:24px 0;">
      <a href="${SITE_URL}/free-measurement" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Book a New Appointment</a>
    </div>
    <p style="font-size:14px;color:#64748b;">Or call us at <a href="tel:+16474281111" style="color:#f59e0b;">${PHONE}</a> — we're happy to help.</p>
  `);

  return sendEmail({
    to: booking.customer_email,
    subject: 'Measurement Appointment Cancelled — BBS Flooring',
    html,
  });
}

/** Admin notification — new booking request, reschedule, or cancellation. */
export async function sendBookingAdminNotification({ booking, isReschedule = false, isCancellation = false, leadContext = null }) {
  const date = booking.preferred_date ? new Date(booking.preferred_date + 'T12:00:00').toLocaleDateString('en-CA', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : 'TBD';
  const address = booking.customer_address || booking.address;
  const project = booking.flooring_type || booking.project_type;

  const titlePrefix = isCancellation ? '❌ Booking Cancelled' : isReschedule ? '🔄 Booking Rescheduled' : '📐 New Booking Request';
  const statusBanner = isCancellation
    ? `<div style="background:#fef2f2;border:2px solid #fca5a5;border-radius:8px;padding:12px 16px;margin:0 0 16px;">
        <p style="margin:0;color:#991b1b;font-size:14px;font-weight:700;">CUSTOMER CANCELLED — No action needed.</p>
      </div>`
    : isReschedule
    ? `<div style="background:#fef3c7;border:2px solid #fcd34d;border-radius:8px;padding:12px 16px;margin:0 0 16px;">
        <p style="margin:0;color:#92400e;font-size:14px;font-weight:700;">CUSTOMER RESCHEDULED — Please review and confirm in CRM.</p>
      </div>`
    : `<div style="background:#eff6ff;border:2px solid #93c5fd;border-radius:8px;padding:12px 16px;margin:0 0 16px;">
        <p style="margin:0;color:#1e40af;font-size:14px;font-weight:700;">⏳ PENDING CONFIRMATION — Review and confirm in CRM.</p>
      </div>`;

  const html = emailWrapper(titlePrefix, `
    ${statusBanner}
    <table style="width:100%;border-collapse:collapse;">
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Customer</td><td style="padding:8px 0;font-weight:600;">${esc(booking.customer_name) || '—'}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Email</td><td style="padding:8px 0;">${booking.customer_email ? `<a href="mailto:${esc(booking.customer_email)}" style="color:#f59e0b;">${esc(booking.customer_email)}</a>` : 'none (booked by phone)'}</td></tr>
      ${booking.customer_phone ? `<tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Phone</td><td style="padding:8px 0;"><a href="tel:${esc(booking.customer_phone)}" style="color:#f59e0b;">${esc(booking.customer_phone)}</a></td></tr>` : ''}
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Date</td><td style="padding:8px 0;font-weight:600;">${date}</td></tr>
      ${booking.preferred_time ? `<tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Time</td><td style="padding:8px 0;">${booking.preferred_time}</td></tr>` : ''}
      ${address ? `<tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Address</td><td style="padding:8px 0;">${esc(address)}</td></tr>` : ''}
      ${project ? `<tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Project</td><td style="padding:8px 0;">${esc(project)}</td></tr>` : ''}
      ${booking.postal_code ? `<tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Postal</td><td style="padding:8px 0;">${esc(booking.postal_code)}</td></tr>` : ''}
      ${booking.notes ? `<tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Notes</td><td style="padding:8px 0;">${esc(booking.notes)}</td></tr>` : ''}
    </table>
    <div style="text-align:center;margin:24px 0;">
      <a href="${SITE_URL}/admin/crm" style="display:inline-block;background:#1e40af;color:#ffffff;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Open CRM →</a>
    </div>
    ${leadContextBlock(leadContext)}
    <p style="margin-top:12px;font-size:13px;color:#94a3b8;">${booking.customer_email ? 'Reply to this email to contact the customer.' : 'No email on file: call the customer.'}</p>
  `);

  return sendEmail({
    to: ADMIN_EMAIL,
    subject: `${titlePrefix}: ${booking.customer_name || 'Unknown'} — ${date}`,
    html,
    replyTo: booking.customer_email || undefined,
  });
}

// ── Order emails ────────────────────────────────────────────────

/** Shared 4-column items table matching old site format: Product, Qty, Unit Price, Total */
function buildOrderItemsTable(items) {
  const rows = (items || []).map(item => `
    <tr style="border-bottom:1px solid #e2e8f0;">
      <td style="padding:10px 8px;font-size:14px;color:#1e293b;">
        <div style="font-weight:600;">${esc(item.product_name) || 'Product'}</div>
        ${item.variant_label ? `<div style="color:#475569;font-size:13px;">${esc(item.variant_label)}</div>` : ''}
        ${item.sku ? `<div style="color:#94a3b8;font-size:12px;">SKU: ${esc(item.sku)}</div>` : ''}
      </td>
      <td style="padding:10px 8px;text-align:center;font-size:14px;color:#334155;">
        ${describeItemQty(item).qty || '—'} ${describeItemQty(item).unit}
        <br/><span style="color:#94a3b8;font-size:12px;">${describeItemQty(item).sqft ? describeItemQty(item).sqft.toFixed(1) + ' sq.ft' : ''}</span>
      </td>
      <td style="padding:10px 8px;text-align:center;font-size:14px;color:#334155;">${(() => { const u = describeItemQty(item).unitPrice; return u ? `$${u.amount.toFixed(2)}/${u.per}` : '—'; })()}</td>
      <td style="padding:10px 8px;text-align:right;font-size:14px;font-weight:600;color:#1e293b;">$${(item.line_total || 0).toFixed(2)}</td>
    </tr>
  `).join('');

  return `
    <table style="width:100%;border-collapse:collapse;margin:16px 0;">
      <thead>
        <tr style="background:#f8fafc;border-bottom:2px solid #e2e8f0;">
          <th style="padding:8px;text-align:left;font-size:12px;color:#64748b;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;">Product</th>
          <th style="padding:8px;text-align:center;font-size:12px;color:#64748b;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;">Qty</th>
          <th style="padding:8px;text-align:center;font-size:12px;color:#64748b;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;">Unit Price</th>
          <th style="padding:8px;text-align:right;font-size:12px;color:#64748b;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;">Total</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

/** Shared totals block */
function buildOrderTotals(order) {
  return `
    <table style="width:100%;border-collapse:collapse;margin:16px 0;">
      <tr><td style="padding:6px 0;font-size:14px;color:#64748b;">Subtotal</td><td style="padding:6px 0;font-size:14px;text-align:right;color:#334155;">$${(order.subtotal || 0).toFixed(2)}</td></tr>
      <tr><td style="padding:6px 0;font-size:14px;color:#64748b;">Tax (HST)</td><td style="padding:6px 0;font-size:14px;text-align:right;color:#334155;">$${(order.tax || 0).toFixed(2)}</td></tr>
      ${order.delivery_fee > 0 ? `<tr><td style="padding:6px 0;font-size:14px;color:#64748b;">Delivery</td><td style="padding:6px 0;font-size:14px;text-align:right;color:#334155;">$${(order.delivery_fee).toFixed(2)}</td></tr>` : ''}
      ${order.processing_fee > 0 ? `<tr><td style="padding:6px 0;font-size:14px;color:#64748b;">Processing fee (2.9%)</td><td style="padding:6px 0;font-size:14px;text-align:right;color:#334155;">$${(order.processing_fee).toFixed(2)}</td></tr>` : ''}
      <tr style="border-top:2px solid #e2e8f0;">
        <td style="padding:12px 0 6px;font-size:16px;font-weight:700;color:#1e293b;">Total</td>
        <td style="padding:12px 0 6px;font-size:20px;font-weight:800;text-align:right;color:#f59e0b;">$${(order.total || 0).toFixed(2)}</td>
      </tr>
    </table>
  `;
}

/** Order number block */
function buildOrderNumberBlock(orderNumber) {
  return `
    <div style="background:#f8fafc;border:2px solid #f59e0b;border-radius:12px;padding:16px 20px;margin:20px 0;text-align:center;">
      <p style="margin:0;font-size:13px;color:#64748b;letter-spacing:1px;text-transform:uppercase;">Order Number</p>
      <p style="margin:6px 0 0;font-size:22px;font-weight:800;color:#1e293b;">${esc(orderNumber)}</p>
    </div>
  `;
}

/** One line in the order box: what the customer asked for. '' for an order that was never asked. */
function timingLine(order, last = false) {
  const text = customerTimingText(order);
  return text ? `<p style="margin:${last ? '0' : '0 0 8px'};font-size:14px;color:#64748b;">🗓 <strong style="color:#334155;">${TIMING_EMAIL_LABEL}:</strong> ${text}</p>` : '';
}

export async function sendOrderCustomerConfirmation({ order }) {
  if (!order?.customer_email) return { success: false, reason: 'no_email' };

  // Freight quote request (out-of-zone checkout, Dec 22 2026): checkout says 'No payment now.
  // We email you the freight quote first.' This email must never ask for money.
  if (isFreightQuoteRequest(order)) {
    return sendEmail({
      to: order.customer_email,
      subject: freightQuoteCustomerSubject(order),
      html: emailWrapper(FREIGHT_QUOTE_CUSTOMER_TITLE, freightQuoteCustomerBody({
        order, itemsTableHtml: buildOrderItemsTable(order.items), phone: PHONE, timingHtml: timingLine(order, true),
      })),
    });
  }

  const isEtransfer = order.payment_method !== 'credit_card';
  const deliveryLabel = getDeliveryLabel(order.delivery_preference, { order });
  const isShowroom = isShowroomPickup(order);

  // Pay monthly (Financeit, Dec 2026): the order is saved and nothing is charged. This email
  // has one job: get the application finished. Never the e-Transfer instructions.
  if (order.payment_method === 'financing') {
    const monthly = getMonthlyPayment(Math.round(Number(order.total) || 0));
    const html = emailWrapper('One Step Left: Your Financing Application', `
      <p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(order.customer_name) || 'there'},</p>
      <p style="font-size:15px;color:#334155;line-height:1.6;">Thank you for your order. You chose to pay monthly, so <strong>nothing has been charged</strong>. The last step is a short application with our financing partner, Financeit.</p>
      ${buildOrderNumberBlock(order.order_number)}
      <div style="background:#eff6ff;padding:20px 24px;border-radius:12px;margin:24px 0;border:1px solid #bfdbfe;">
        <h3 style="color:#1e40af;margin:0 0 12px;font-size:17px;">Finish your application</h3>
        <p style="margin:10px 0;font-size:15px;color:#1e293b;"><strong>Amount to finance:</strong> <span style="font-size:22px;color:#1e40af;font-weight:800;">$${(order.total || 0).toFixed(2)}</span></p>
        ${monthly ? `<p style="margin:10px 0;font-size:15px;color:#1e293b;">About <strong>C$${monthly} a month</strong>, on approved credit.</p>` : ''}
        <div style="text-align:center;margin:18px 0 10px;">
          <a href="${FINANCEIT_LINKS.freeProgram}" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Apply with Financeit</a>
        </div>
        <p style="margin:0;color:#475569;font-size:13px;line-height:1.6;">Financeit sets your rate when you apply. It is an open loan: pay it off any time with no penalty.</p>
      </div>
      <h3 style="color:#1e293b;font-size:16px;margin:24px 0 8px;">Order Summary</h3>
      ${buildOrderItemsTable(order.items)}
      ${buildOrderTotals(order)}
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;margin:16px 0;">
        <p style="margin:0 0 8px;font-size:14px;color:#64748b;">🚛 <strong style="color:#334155;">Delivery method:</strong> ${deliveryLabel}</p>${timingLine(order)}
        <p style="margin:0;font-size:14px;color:#64748b;">💳 <strong style="color:#334155;">Payment:</strong> Monthly payments with Financeit, application not finished yet</p>
      </div>
      <p style="font-size:15px;color:#334155;line-height:1.6;margin-top:20px;">Once Financeit approves your application, we confirm your order and arrange ${isPickupOrder(order.delivery_preference) ? 'pickup' : 'delivery'}. Already applied? There is nothing else to do: we will be in touch.</p>
      <div style="text-align:center;margin:24px 0;">
        <a href="tel:+16474281111" style="display:inline-block;background:#1e293b;color:#ffffff;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Questions? Call ${PHONE}</a>
      </div>
      <p style="font-size:14px;color:#94a3b8;text-align:center;">Thank you for choosing BBS Flooring!</p>
    `);

    return sendEmail({
      to: order.customer_email,
      subject: `One Step Left: Finish Your Financing Application, ${esc(order.order_number)} | BBS Flooring`,
      html,
    });
  }

  // E-transfer orders get "Action Required" — NOT "Order Confirmed"
  if (isEtransfer) {
    const html = emailWrapper('Complete Your Payment', `
      <p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(order.customer_name) || 'there'},</p>
      <p style="font-size:15px;color:#334155;line-height:1.6;">Thank you for your order! To complete your purchase, please send an Interac e-Transfer for the amount below:</p>
      ${buildOrderNumberBlock(order.order_number)}
      <div style="background:#eff6ff;padding:20px 24px;border-radius:12px;margin:24px 0;border:1px solid #bfdbfe;">
        <h3 style="color:#1e40af;margin:0 0 12px;font-size:17px;">📧 E-Transfer Payment Instructions</h3>
        <p style="margin:10px 0;font-size:15px;color:#1e293b;"><strong>Amount:</strong> <span style="font-size:22px;color:#1e40af;font-weight:800;">$${(order.total || 0).toFixed(2)}</span></p>
        <p style="margin:10px 0;font-size:15px;color:#1e293b;"><strong>Send to:</strong> <span style="color:#1e40af;font-weight:600;">info@bbsflooring.ca</span></p>
        <p style="margin:10px 0;font-size:15px;color:#1e293b;"><strong>Reference/Memo:</strong> <code style="background:#e2e8f0;padding:3px 8px;border-radius:4px;color:#dc2626;font-weight:700;font-size:15px;">${esc(order.order_number)}</code></p>
        <div style="background:#fef3c7;border:2px solid #f59e0b;padding:12px 16px;border-radius:8px;margin:16px 0 8px;">
          <p style="margin:0;color:#92400e;font-size:14px;"><strong>⚠️ IMPORTANT:</strong> Include "<strong>${esc(order.order_number)}</strong>" in the memo/message field so we can match your payment.</p>
        </div>
        <div style="background:#e0f2fe;padding:14px 16px;border-radius:8px;margin:12px 0 0;border:1px solid #7dd3fc;">
          <h4 style="color:#0c4a6e;margin:0 0 6px;font-size:14px;">Exceeding Daily Bank Limits?</h4>
          <p style="margin:0;color:#0c4a6e;font-size:13px;line-height:1.6;">
            Most banks limit e-Transfers to $3,000 per day. <strong>This is normal.</strong><br/>
            You can send your payment in <strong>installments over multiple days</strong>.<br/>
            <em>We will confirm receipt of each installment via email and hold your stock.</em>
          </p>
        </div>
      </div>
      <h3 style="color:#1e293b;font-size:16px;margin:24px 0 8px;">Order Summary</h3>
      ${buildOrderItemsTable(order.items)}
      ${buildOrderTotals(order)}
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;margin:16px 0;">
        <p style="margin:0 0 8px;font-size:14px;color:#64748b;">🚛 <strong style="color:#334155;">Delivery method:</strong> ${deliveryLabel}</p>${timingLine(order)}
        <p style="margin:0;font-size:14px;color:#64748b;">💳 <strong style="color:#334155;">Payment:</strong> E-Transfer — awaiting payment</p>
      </div>
      <p style="font-size:15px;color:#334155;line-height:1.6;margin-top:20px;">${isShowroom
        ? `Once we receive your e-Transfer, we'll confirm your order and get it ready. ${SUPPLIES_PICKUP_LEAD_COPY} Pick up at ${esc(SHOWROOM_PICKUP_ADDRESS)}.`
        : `Once we receive your e-Transfer, we'll confirm your order and arrange ${isPickupOrder(order.delivery_preference) ? 'pickup' : 'delivery'}.`}</p>
      <div style="text-align:center;margin:24px 0;">
        <a href="tel:+16474281111" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Questions? Call ${PHONE}</a>
      </div>
      <p style="font-size:14px;color:#94a3b8;text-align:center;">Thank you for choosing BBS Flooring!</p>
    `);

    return sendEmail({
      to: order.customer_email,
      subject: `Action Required: Complete Payment — ${esc(order.order_number)} | BBS Flooring`,
      html,
    });
  }

  // Credit card orders — payment AUTHORIZED only, not captured yet (stock check first)
  const firstName = esc(order.customer_name?.split(' ')[0] || 'there');
  const isPickup = isPickupOrder(order.delivery_preference);

  const html = emailWrapper('We\'ve Got Your Order! 🎉', `
    <p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${firstName},</p>
    <p style="font-size:15px;color:#334155;line-height:1.6;">Thank you for your order — ${isShowroom ? 'we\'ll get it ready for you' : 'we\'re excited to get your new flooring to you'}! Your card has been <strong>authorized but not charged</strong>. We only charge once we've confirmed everything is in stock.</p>
    ${buildOrderNumberBlock(order.order_number)}

    <div style="background:#eff6ff;padding:24px;border-radius:16px;margin:24px 0;border:1px solid #bfdbfe;">
      <h3 style="color:#1e40af;margin:0 0 16px;font-size:17px;">📋 Here's What Happens Next</h3>
      <table style="width:100%;border-collapse:collapse;">
        <tr>
          <td style="padding:12px 16px;vertical-align:top;width:44px;">
            <div style="width:32px;height:32px;background:#dbeafe;border-radius:50%;display:flex;align-items:center;justify-content:center;text-align:center;line-height:32px;font-weight:700;color:#1e40af;font-size:14px;">1</div>
          </td>
          <td style="padding:12px 0;">
            <strong style="color:#1e293b;">Stock verification</strong><br/>
            <span style="color:#64748b;font-size:14px;">Our team checks that your exact products are in stock and ready.</span>
          </td>
        </tr>
        <tr>
          <td style="padding:12px 16px;vertical-align:top;">
            <div style="width:32px;height:32px;background:#dbeafe;border-radius:50%;display:flex;align-items:center;justify-content:center;text-align:center;line-height:32px;font-weight:700;color:#1e40af;font-size:14px;">2</div>
          </td>
          <td style="padding:12px 0;">
            <strong style="color:#1e293b;">Payment confirmed</strong><br/>
            <span style="color:#64748b;font-size:14px;">Once verified, we charge your card and send a confirmation email.</span>
          </td>
        </tr>
        <tr>
          <td style="padding:12px 16px;vertical-align:top;">
            <div style="width:32px;height:32px;background:#dbeafe;border-radius:50%;display:flex;align-items:center;justify-content:center;text-align:center;line-height:32px;font-weight:700;color:#1e40af;font-size:14px;">3</div>
          </td>
          <td style="padding:12px 0;">
            <strong style="color:#1e293b;">${isPickup ? 'Pickup details' : 'Delivery scheduled'}</strong><br/>
            <span style="color:#64748b;font-size:14px;">${isPickup
              ? (isShowroom ? `${SUPPLIES_PICKUP_LEAD_COPY} Pick up at ${esc(SHOWROOM_PICKUP_ADDRESS)}.` : 'We\'ll email you the warehouse pickup address and your pickup date.')
              : 'We\'ll email you to schedule a delivery date that works for you.'}</span>
          </td>
        </tr>
      </table>
    </div>

    <h3 style="color:#1e293b;font-size:16px;margin:24px 0 8px;">Your Order</h3>
    ${buildOrderItemsTable(order.items)}
    ${buildOrderTotals(order)}

    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;margin:16px 0;">
      <p style="margin:0 0 8px;font-size:14px;color:#64748b;">🚛 <strong style="color:#334155;">Delivery method:</strong> ${deliveryLabel}</p>${timingLine(order)}
      <p style="margin:0 0 8px;font-size:14px;color:#64748b;">💳 <strong style="color:#334155;">Payment:</strong> Authorized — you'll see <strong>"BBS FLOORING"</strong> on your statement</p>
      <p style="margin:0;font-size:14px;color:#64748b;">📍 <strong style="color:#334155;">Location:</strong> ${esc(order.shipping_address ? `${order.shipping_address}, ${order.shipping_city} ${order.shipping_postal_code}` : (isPickup ? (isShowroom ? SHOWROOM_PICKUP_ADDRESS : 'Warehouse pickup') : 'Address on file'))}</p>
    </div>

    <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:12px;padding:16px 20px;margin:16px 0;">
      <p style="margin:0;font-size:14px;color:#065f46;">🛡️ <strong>Your protection:</strong> Your card is only charged after we verify stock. If anything is unavailable, we'll contact you immediately — no charge, no hassle.</p>
    </div>

    <div style="text-align:center;margin:28px 0;">
      <a href="tel:+16474281111" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Questions? Call ${PHONE}</a>
    </div>
    <p style="font-size:14px;color:#94a3b8;text-align:center;">Thank you for choosing BBS Flooring, ${firstName}! 🙏</p>
  `);

  return sendEmail({
    to: order.customer_email,
    subject: `Order Received — ${esc(order.order_number)} | BBS Flooring`,
    html,
  });
}

/** Sent when admin confirms payment (e-transfer or CC capture) via CRM */
export async function sendOrderPaymentConfirmed({ order }) {
  if (!order?.customer_email) return { success: false, reason: 'no_email' };

  const isCC = order.payment_method === 'credit_card';
  const deliveryLabel = getDeliveryLabel(order.delivery_preference, { order });
  const isPickup = isPickupOrder(order.delivery_preference);
  const isShowroom = isShowroomPickup(order);
  const pickupAt = resolvePickupAddress(order);
  const paymentMsg = isCC
    ? 'Your credit card payment has been processed successfully. Your order is now confirmed and we\'re getting it ready.'
    : order.payment_method === 'financing'
    ? 'Your Financeit financing is in place. Your order is now confirmed and we\'re getting it ready.'
    : 'We\'ve received your e-Transfer payment. Your order is now confirmed and we\'re getting it ready.';

  const html = emailWrapper('Payment Received — Order Confirmed!', `
    <p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(order.customer_name) || 'there'},</p>
    <p style="font-size:15px;color:#334155;line-height:1.6;">Great news! ${paymentMsg}</p>
    ${buildOrderNumberBlock(order.order_number)}
    ${buildOrderItemsTable(order.items)}
    ${buildOrderTotals(order)}
    <div style="background:#ecfdf5;border:1px solid #6ee7b7;border-radius:12px;padding:16px 20px;margin:16px 0;">
      <p style="margin:0 0 8px;font-size:14px;color:#065f46;">✅ <strong>Payment:</strong> Received</p>
      <p style="margin:0;font-size:14px;color:#065f46;">🚛 <strong>Delivery method:</strong> ${deliveryLabel}</p>
      ${isPickup ? (pickupAt
        ? `<p style="margin:8px 0 0;font-size:14px;color:#065f46;">📍 <strong>Pickup at:</strong> ${esc(pickupAt)}</p>`
        : '<p style="margin:8px 0 0;font-size:14px;color:#065f46;">📍 <strong>Pickup location:</strong> We\'ll confirm the pickup address shortly.</p>'
      ) : ''}
    </div>
    <p style="font-size:15px;color:#334155;line-height:1.6;">${isShowroom ? SUPPLIES_PICKUP_LEAD_COPY : `We'll contact you to arrange ${isPickup ? 'your pickup time' : 'a delivery date'}.`}</p>
    <div style="text-align:center;margin:24px 0;">
      <a href="tel:+16474281111" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Questions? Call ${PHONE}</a>
    </div>
    <p style="font-size:14px;color:#94a3b8;text-align:center;">Thank you for choosing BBS Flooring!</p>
  `);

  return sendEmail({
    to: order.customer_email,
    subject: `Payment Received — ${esc(order.order_number)} Confirmed! | BBS Flooring`,
    html,
  });
}

export async function sendOrderAdminNotification({ order }) {
  const isEtransfer = order.payment_method !== 'credit_card';
  const isFinancing = order.payment_method === 'financing';
  const isFreightQuote = isFreightQuoteRequest(order);
  const paymentLabel = isFinancing ? 'Pay monthly (Financeit)' : isEtransfer ? 'E-Transfer' : 'Credit Card';
  const deliveryLabel = getDeliveryLabel(order.delivery_preference, { emoji: false, order });
  const isShowroom = isShowroomPickup(order);
  const suppliesBanner = isShowroom
    ? `<div style="background:#ecfdf5;border:2px solid #10b981;border-radius:8px;padding:12px 16px;margin:0 0 16px;">
        <p style="margin:0;color:#065f46;font-size:14px;font-weight:700;">🧰 ${SUPPLIES_ONLY_ALERT_PREFIX} — showroom pickup, no warehouse address needed. Email the customer when it's ready.</p>
      </div>`
    : '';
  
  const fraudBanner = order.fraud_flag
    ? `<div style="background:#fef2f2;border:3px solid #dc2626;border-radius:8px;padding:16px;margin:0 0 16px;">
        <p style="margin:0 0 8px;color:#991b1b;font-size:16px;font-weight:800;">🚨 FRAUD FLAG — ADDRESS MISMATCH</p>
        <p style="margin:0;color:#7f1d1d;font-size:14px;">Billing address doesn't match shipping. <strong>Verify identity before capturing payment.</strong></p>
        ${order.billing_address ? `<p style="margin:8px 0 0;font-size:13px;color:#991b1b;">Billing: ${esc(order.billing_address)}, ${esc(order.billing_city)} ${esc(order.billing_postal_code)} ${esc(order.billing_country)}</p>` : ''}
        <p style="margin:4px 0 0;font-size:13px;color:#991b1b;">Shipping: ${esc(order.shipping_address || 'N/A')}, ${esc(order.shipping_city || '')} ${esc(order.shipping_postal_code || '')}</p>
      </div>`
    : '';

  const urgencyBanner = isFreightQuote
    ? freightQuoteAdminBanner(order)
    : isFinancing
    ? `<div style="background:#eff6ff;border:2px solid #3b82f6;border-radius:8px;padding:12px 16px;margin:0 0 16px;">
        <p style="margin:0;color:#1e3a8a;font-size:14px;font-weight:700;">📆 PAY MONTHLY REQUESTED. Nothing is paid. The customer was sent to the Financeit application: check the Financeit portal and call to help them finish.</p>
      </div>`
    : isEtransfer
    ? `<div style="background:#fef3c7;border:2px solid #f59e0b;border-radius:8px;padding:12px 16px;margin:0 0 16px;">
        <p style="margin:0;color:#92400e;font-size:14px;font-weight:700;">🏦 AWAITING E-TRANSFER — Confirm payment in CRM before marking confirmed.</p>
      </div>`
    : '';

  const itemsList = (order.items || []).map(item =>
    `${item.product_name || 'Item'}${item.variant_label ? ` (${item.variant_label})` : ''} — ${formatItemQty(item)} — $${(item.line_total || 0).toFixed(2)}`
  ).join('\n');

  const html = emailWrapper('New Order Received', `
    ${fraudBanner}
    ${suppliesBanner}
    ${urgencyBanner}
    <table style="width:100%;border-collapse:collapse;">
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Customer</td><td style="padding:8px 0;font-weight:600;">${esc(order.customer_name) || '—'}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Email</td><td style="padding:8px 0;"><a href="mailto:${esc(order.customer_email)}" style="color:#f59e0b;">${esc(order.customer_email)}</a></td></tr>
      ${order.customer_phone ? `<tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Phone</td><td style="padding:8px 0;"><a href="tel:${esc(order.customer_phone)}" style="color:#f59e0b;">${esc(order.customer_phone)}</a></td></tr>` : ''}
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Order #</td><td style="padding:8px 0;font-weight:700;color:#1e293b;">${esc(order.order_number)}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Payment</td><td style="padding:8px 0;font-weight:600;color:${isFreightQuote ? '#0e7490' : isEtransfer ? '#dc2626' : '#16a34a'};">${isFreightQuote ? FREIGHT_QUOTE_PAYMENT_LABEL : `${paymentLabel}${isEtransfer ? ' — PENDING' : ' — Authorized'}`}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Delivery</td><td style="padding:8px 0;">${deliveryLabel}</td></tr>${adminTimingText(order) ? `<tr><td style="padding:8px 0;color:#64748b;font-size:14px;">${TIMING_EMAIL_LABEL}</td><td style="padding:8px 0;font-weight:600;">${adminTimingText(order)}</td></tr>` : ''}
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;">Items</td><td style="padding:8px 0;">${(order.items || []).length} product${(order.items || []).length !== 1 ? 's' : ''}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;font-size:14px;">${isFreightQuote ? 'Goods + HST, no freight' : 'Total'}</td><td style="padding:8px 0;font-size:18px;font-weight:700;color:#f59e0b;">$${(order.total || 0).toFixed(2)}</td></tr>
    </table>
    <pre style="background:#f8fafc;padding:12px;border-radius:8px;font-size:13px;color:#334155;white-space:pre-wrap;margin:16px 0;">${esc(itemsList)}</pre>
    ${order.notes ? `<p style="font-size:14px;color:#64748b;"><strong>Notes:</strong> ${esc(order.notes)}</p>` : ''}
    <div style="text-align:center;margin:20px 0;">
      <a href="${SITE_URL}/admin/crm?source=order" style="display:inline-block;background:#1e40af;color:#ffffff;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Open in CRM →</a>
    </div>
    <p style="margin-top:12px;font-size:13px;color:#94a3b8;">Reply to this email to contact the customer.</p>
  `);

  const subjectPrefix = order.fraud_flag ? '🚨 [FRAUD FLAG]' : isFreightQuote ? FREIGHT_QUOTE_ADMIN_PREFIX : isFinancing ? '📆 [PAY MONTHLY REQUESTED]' : isEtransfer ? '🏦 [PENDING E-TRANSFER]' : '💳 [NEW ORDER]';
  const suppliesPrefix = isShowroom ? `${SUPPLIES_ONLY_ALERT_PREFIX} · ` : '';
  return sendEmail({
    to: ADMIN_EMAIL,
    subject: `${suppliesPrefix}${subjectPrefix} ${order.order_number || ''} — $${(order.total || 0).toFixed(2)}${isFreightQuote ? ` goods, ${order.shipping_city || 'no city'}` : ''}`,
    html,
    replyTo: order.customer_email,
  });
}

/** Sent when admin cancels an order (out of stock, customer request, etc.) */
export async function sendOrderCancelled({ order, reason }) {
  if (!order?.customer_email) return { success: false, reason: 'no_email' };

  const isOutOfStock = reason === 'out_of_stock';
  const isCustomerRequest = reason === 'customer_request';
  const isCreditCard = order.payment_method === 'credit_card';

  const reasonMessages = {
    out_of_stock: {
      heading: 'Unfortunately, one or more items in your order are currently out of stock.',
      detail: 'We sincerely apologize for the inconvenience. Our inventory moves fast, and the items you selected became unavailable before we could fulfill your order.',
    },
    customer_request: {
      heading: 'Your order has been cancelled as requested.',
      detail: 'If you change your mind, we\'d love to help you find the perfect flooring. Our full selection is always available online or at our showroom.',
    },
    other: {
      heading: 'Unfortunately, we\'re unable to fulfill your order at this time.',
      detail: 'We sincerely apologize for the inconvenience.',
    },
  };

  const msg = reasonMessages[reason] || reasonMessages.other;

  const paymentNote = isCreditCard
    ? `<div style="background:#ecfdf5;border:1px solid #6ee7b7;border-radius:8px;padding:14px 16px;margin:16px 0;">
        <p style="margin:0;color:#065f46;font-size:14px;">✅ <strong>No charge to your credit card.</strong> The authorization hold has been released and will disappear from your statement within 3-5 business days.</p>
      </div>`
    : order.payment_status === 'paid' || order.payment_status === 'completed'
      ? `<div style="background:#fef3c7;border:1px solid #fbbf24;border-radius:8px;padding:14px 16px;margin:16px 0;">
          <p style="margin:0;color:#92400e;font-size:14px;">💰 <strong>Your e-Transfer payment will be refunded.</strong> You'll receive the refund within 1-2 business days. If you don't see it, please contact us.</p>
        </div>`
      : '';

  const html = emailWrapper('Order Cancelled', `
    <p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(order.customer_name) || 'there'},</p>
    <p style="font-size:15px;color:#334155;line-height:1.6;">${msg.heading}</p>
    ${buildOrderNumberBlock(order.order_number)}
    <div style="background:#fef2f2;border:1px solid #fca5a5;border-radius:12px;padding:20px 24px;margin:20px 0;">
      <p style="margin:0 0 8px;font-size:14px;color:#991b1b;font-weight:600;">Status: Cancelled</p>
      <p style="margin:0;font-size:14px;color:#7f1d1d;line-height:1.6;">${msg.detail}</p>
    </div>
    ${paymentNote}
    ${buildOrderItemsTable(order.items)}
    ${buildOrderTotals(order)}
    ${isOutOfStock ? `
    <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:20px 24px;margin:20px 0;">
      <h3 style="color:#1e40af;margin:0 0 10px;font-size:16px;">🔔 Want to be notified when it's back?</h3>
      <p style="margin:0;color:#334155;font-size:14px;line-height:1.6;">Give us a call or reply to this email and we'll let you know as soon as your items are restocked. We can also help you find a similar product that's available now.</p>
    </div>
    ` : ''}
    <div style="text-align:center;margin:24px 0;">
      <a href="https://bbsflooring.ca/products" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;margin-right:12px;">Browse Products</a>
      <a href="tel:+16474281111" style="display:inline-block;background:#1e293b;color:#ffffff;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Call ${PHONE}</a>
    </div>
    <p style="font-size:15px;color:#334155;line-height:1.6;text-align:center;margin-top:16px;">We appreciate your business and hope to serve you in the future.</p>
  `);

  return sendEmail({
    to: order.customer_email,
    subject: `Order Cancelled — ${esc(order.order_number)} | BBS Flooring`,
    html,
  });
}

/** Abandoned cart recovery — sent when Stripe checkout session expires without payment. */
export async function sendAbandonedCartRecovery({ order }) {
  if (!order?.customer_email) return { success: false, reason: 'no_email' };

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://bbsflooring.ca';
  const resumeUrl = `${siteUrl}${resumePath(order.order_number, orderKey(order))}`;

  const html = emailWrapper('Your Order Is Waiting!', `
    <p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(order.customer_name) || 'there'},</p>
    <p style="font-size:15px;color:#334155;line-height:1.6;">You were so close! It looks like you started an order but didn't finish checking out. No worries — your items are still here.</p>

    ${buildOrderNumberBlock(order.order_number)}

    <h3 style="color:#1e293b;font-size:16px;margin:24px 0 8px;">Your Items</h3>
    ${buildOrderItemsTable(order.items)}
    ${buildOrderTotals(order)}

    <div style="text-align:center;margin:32px 0;">
      <a href="${resumeUrl}" style="display:inline-block;background:linear-gradient(135deg,#f59e0b,#d97706);color:#1e293b;font-weight:800;padding:16px 40px;border-radius:12px;text-decoration:none;font-size:18px;box-shadow:0 4px 12px rgba(245,158,11,0.4);">Complete Your Order →</a>
    </div>

    <div style="background:#fef3c7;border:1px solid #fcd34d;border-radius:12px;padding:16px 20px;margin:16px 0;">
      <p style="margin:0;color:#92400e;font-size:14px;">
        <strong>💡 Why complete now?</strong> Flooring stock moves fast — especially clearance items. 
        We can't guarantee availability if you wait too long.
      </p>
    </div>

    <p style="font-size:14px;color:#64748b;line-height:1.6;margin-top:20px;">
      Prefer to pay by e-Transfer instead? No problem — just 
      <a href="tel:+16474281111" style="color:#f59e0b;font-weight:600;">call us at ${PHONE}</a> 
      and we'll switch your payment method.
    </p>

    <p style="font-size:14px;color:#64748b;line-height:1.6;">
      Have questions about your order? Reply to this email or call us — we're happy to help.
    </p>

    <div style="text-align:center;margin:24px 0;">
      <a href="tel:+16474281111" style="display:inline-block;background:#1e293b;color:#f59e0b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Questions? Call ${PHONE}</a>
    </div>
    <p style="font-size:12px;color:#94a3b8;text-align:center;">If you've already completed your purchase or no longer need these items, you can safely ignore this email.</p>
  `);

  return sendEmail({
    to: order.customer_email,
    subject: `You left something behind — ${esc(order.order_number)} | BBS Flooring`,
    html,
    replyTo: ADMIN_EMAIL,
  });
}

/** Status update email — sent when admin moves order to processing/shipped/delivered. */
export async function sendOrderStatusUpdate({ order, oldStatus }) {
  if (!order?.customer_email) return { success: false, reason: 'no_email' };

  const statusMessages = {
    processing: {
      title: 'Your Order Is Being Prepared!',
      subject: `Order Update — We're Preparing Your Order`,
      body: `Great news! Your order is now being prepared for ${isPickupOrder(order.delivery_preference) ? 'pickup' : 'delivery'}.`,
      detail: isPickupOrder(order.delivery_preference)
        ? (resolvePickupAddress(order)
          ? `<strong>Pickup at:</strong> ${esc(resolvePickupAddress(order))}<br/>We'll let you know when it's ready.`
          : `We're confirming the pickup location and will email you shortly.`)
        : `We're getting everything ready and will contact you to schedule delivery.`,
    },
    shipped: {
      title: isPickupOrder(order.delivery_preference) ? 'Ready for Pickup!' : 'Your Order Has Been Shipped!',
      subject: isPickupOrder(order.delivery_preference)
        ? `Ready for Pickup — ${esc(order.order_number)}`
        : `Order Shipped — ${esc(order.order_number)}`,
      body: isPickupOrder(order.delivery_preference)
        ? `Your order is ready for pickup!`
        : `Your order is on its way!`,
      detail: isPickupOrder(order.delivery_preference)
        ? (() => {
            let d = '';
            if (order.scheduled_date) {
              const dateStr = new Date(order.scheduled_date + 'T12:00:00').toLocaleDateString('en-CA', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
              d += `<div style="background:#fffbeb;border:2px solid #f59e0b;border-radius:12px;padding:16px;text-align:center;margin-bottom:16px;">
                <p style="font-size:13px;color:#92400e;margin:0 0 4px;font-weight:600;">Pickup Date</p>
                <p style="font-size:22px;font-weight:800;color:#1e293b;margin:0;">${dateStr}</p>
                ${order.scheduled_note ? `<p style="font-size:14px;color:#64748b;margin:8px 0 0;">${esc(order.scheduled_note)}</p>` : ''}
              </div>`;
            }
            if (resolvePickupAddress(order)) {
              d += `<strong>📍 Pickup Address:</strong> ${esc(resolvePickupAddress(order))}`;
            }
            if (order.pickup_reference) {
              d += `<br/><br/><strong>🔖 Pickup Reference:</strong> <span style="font-size:18px;font-weight:700;letter-spacing:0.5px;">${esc(order.pickup_reference)}</span><br/><em style="font-size:13px;color:#64748b;">Show this to warehouse staff on arrival.</em>`;
            }
            d += `<br/><br/>Please bring a valid ID matching the order name. Call us if you need to arrange a different pickup time.`;
            return d || `Please call us at ${PHONE} to confirm your pickup time and location.`;
          })()
        : (() => {
            let d = '';
            if (order.scheduled_date) {
              const dateStr = new Date(order.scheduled_date + 'T12:00:00').toLocaleDateString('en-CA', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
              d += `<div style="background:#eff6ff;border:2px solid #3b82f6;border-radius:12px;padding:16px;text-align:center;margin-bottom:16px;">
                <p style="font-size:13px;color:#1e40af;margin:0 0 4px;font-weight:600;">Delivery Date</p>
                <p style="font-size:22px;font-weight:800;color:#1e293b;margin:0;">${dateStr}</p>
                ${order.scheduled_note ? `<p style="font-size:14px;color:#64748b;margin:8px 0 0;">${esc(order.scheduled_note)}</p>` : ''}
              </div>`;
            }
            if (order.shipping_address) {
              d += `<strong>📍 Delivery Address:</strong> ${esc(order.shipping_address)}${order.shipping_city ? `, ${esc(order.shipping_city)}` : ''}${order.shipping_postal_code ? ` ${esc(order.shipping_postal_code)}` : ''}`;
              d += `<br/><br/>`;
            }
            d += `Please ensure someone is available to receive the delivery. Call us if you need to adjust the time.`;
            return d;
          })(),
    },
    delivered: {
      title: isPickupOrder(order.delivery_preference) ? 'Order Complete — Thank You!' : 'Order Delivered — Thank You!',
      subject: `Order Complete — Thank You! | ${esc(order.order_number)}`,
      body: `Your order has been ${isPickupOrder(order.delivery_preference) ? 'picked up' : 'delivered'}. Thank you for choosing BBS Flooring!`,
      detail: `<p>We hope you love your new flooring! If you have any questions about installation or care, don't hesitate to reach out.</p>
        <p style="margin-top:12px;">If you're happy with your purchase, we'd really appreciate a <a href="${GOOGLE_WRITE_REVIEW_URL}" style="color:#f59e0b;font-weight:600;">Google review</a> — it helps other homeowners find us. 🙏</p>`,
    },
  };

  const msg = statusMessages[order.status];
  if (!msg) return { success: false, reason: 'no_template_for_status' };

  const html = emailWrapper(msg.title, `
    <p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(order.customer_name) || 'there'},</p>
    <p style="font-size:15px;color:#334155;line-height:1.6;">${msg.body}</p>
    ${buildOrderNumberBlock(order.order_number)}
    <div style="background:#eff6ff;padding:20px 24px;border-radius:12px;margin:24px 0;border:1px solid #bfdbfe;">
      <p style="font-size:15px;color:#334155;line-height:1.6;margin:0;">${msg.detail}</p>
    </div>
    ${buildOrderItemsTable(order.items)}
    ${buildOrderTotals(order)}
    <div style="text-align:center;margin:24px 0;">
      <a href="tel:+16474281111" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Questions? Call ${PHONE}</a>
    </div>
    <p style="font-size:14px;color:#94a3b8;text-align:center;">Thank you for choosing BBS Flooring!</p>
  `);

  return sendEmail({
    to: order.customer_email,
    subject: `${msg.subject} | BBS Flooring`,
    html,
  });
}

// ── Follow-up emails (CRM admin-initiated) ────────────────────

function noReplyLetter(verb) {
  return {
    plain: true,
    subject: (vars) => `I ${verb} you about your ${vars.product_short} quote`,
    body: (vars) => [
      `Hi ${esc(vars.name)},`,
      `Abram from BBS Flooring. I ${verb} you on ${esc(vars.contact_day)} about the ${esc(vars.product)} you priced on our site, and I'm not sure it reached you.`,
      `Your quote: $${esc(vars.quote_total)} CAD (${vars.includes_install ? 'materials + install' : 'materials'}).`,
      'One question, and a one-word reply is fine. Is this still a project for you?',
      `${vars.includes_install ? "Yes: tell me a day that works and I'll come measure. It's free, and it's what makes the number firm." : "Yes: tell me pickup or delivery and I'll confirm stock and a date."}<br>
Not yet: tell me roughly when and I'll leave you alone until then.<br>
No: say so and this is the last you hear from me.`,
      `Reply here, or text or call me at ${PHONE}.`,
      `Abram<br>
BBS Flooring, 6061 Highway 7, Unit B, Markham`,
    ].map((p) => `<p style="margin:0 0 16px;">${p}</p>`).join('\n'),
  };
}

const FOLLOW_UP_TEMPLATES = {
  quote_followup: {
    subject: (vars) => `Following Up — Your ${vars.product || 'Flooring'} Quote`,
    body: (vars) => {
      const lines = [];
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(vars.name)},</p>`);
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">You recently put together a quote on our website for <strong>${esc(vars.product || 'flooring')}</strong>${vars.sqft ? ` (${vars.sqft} sq ft)` : ''} and I wanted to check in.</p>`);
      if (vars.quote_total) {
        lines.push(`<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;margin:16px 0;text-align:center;">`);
        lines.push(`<p style="margin:0 0 4px;font-size:13px;color:#64748b;">YOUR QUOTE</p>`);
        lines.push(`<p style="margin:0;font-size:24px;font-weight:800;color:#f59e0b;">$${vars.quote_total} CAD</p>`);
        lines.push(`</div>`);
      }
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">If you have any questions about the product, installation, or pricing — I'm happy to help. We also offer <strong>free in-home measurements</strong> if you'd like us to come take a look at your space.</p>`);
      return lines.join('\n');
    },
  },
  measurement_followup: {
    subject: (vars) => `Following Up on Your Measurement${vars.address ? ` at ${vars.address}` : ''}`,
    body: (vars) => {
      const lines = [];
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(vars.name)},</p>`);
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Just checking in after your measurement${vars.address ? ` at <strong>${esc(vars.address)}</strong>` : ''}. I hope everything looked good!</p>`);
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">If you're ready to move forward — or if you have questions about products, pricing, or the installation process — just reply to this email or give me a call.</p>`);
      return lines.join('\n');
    },
  },
  general_checkin: {
    subject: () => `Checking In on Your Flooring Project`,
    body: (vars) => {
      const lines = [];
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(vars.name)},</p>`);
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Just checking in — wanted to see how your flooring project is coming along. If you're still exploring options or comparing products, I'm here to help.</p>`);
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">We've got a great selection of <strong>vinyl, hardwood, and laminate</strong> — all at competitive prices with professional installation available.</p>`);
      return lines.join('\n');
    },
  },
  cold_reengagement: {
    subject: (vars) => `Still Thinking About ${vars.product || 'New Floors'}?`,
    body: (vars) => {
      const lines = [];
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(vars.name)},</p>`);
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">It's been a little while since you were looking at ${vars.product ? `<strong>${esc(vars.product)}</strong>` : 'flooring options'} with us. If the timing wasn't right before, no worries — just wanted to let you know we're still here when you're ready.</p>`);
      if (vars.product) {
        lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">We still carry ${esc(vars.product)} and our team is ready to help with a <strong>free in-home measurement</strong> whenever it works for you.</p>`);
      }
      return lines.join('\n');
    },
  },
  // ── Automated instant-quote sequence (lead-followup cron): day 1 → day 3 → day 7 ──
  quote_day1: {
    subject: (vars) => `Your ${vars.product_short || 'flooring'} quote — quick question`,
    title: 'Your Quote',
    body: (vars) => {
      const lines = [];
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(vars.name)},</p>`);
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Abram here from BBS Flooring. You priced <strong>${esc(vars.product || 'flooring')}</strong>${vars.sqft ? ` for ${esc(vars.sqft)} sq ft` : ''} on our site${vars.quote_date ? ` on ${esc(vars.quote_date)}` : ''} — wanted to make sure it landed and see if you had questions.</p>`);
      if (vars.quote_total) {
        lines.push(`<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;margin:16px 0;text-align:center;">`);
        lines.push(`<p style="margin:0 0 4px;font-size:13px;color:#64748b;">YOUR QUOTE${vars.includes_install ? ' (MATERIALS + INSTALL)' : ' (MATERIALS)'}</p>`);
        lines.push(`<p style="margin:0;font-size:24px;font-weight:800;color:#f59e0b;">$${esc(vars.quote_total)} CAD</p>`);
        if (vars.monthly) lines.push(`<p style="margin:6px 0 0;font-size:14px;color:#475569;">Or about <strong style="color:#1e40af;">C$${esc(vars.monthly)} a month</strong> with Financeit, on approved credit.</p>`);
        lines.push(`</div>`);
      }
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Two things worth knowing:</p>`);
      lines.push(`<ul style="font-size:15px;color:#334155;line-height:1.6;padding-left:20px;margin:0 0 16px;">`);
      lines.push(`<li>The fastest way to firm this up is a <strong>free in-home measurement</strong>. We confirm the square footage, subfloor and transitions so the number doesn't move on you later.</li>`);
      lines.push(`<li>If you'd rather see the floor first, our showroom is in Markham (6061 Hwy 7, Unit B), Mon–Sat 10–5.${holidayHoursSentence() ? ` ${esc(holidayHoursSentence())}` : ''} Borrow a sample board and see it in your own light. $20 deposit per board, refunded when you bring it back or taken off your invoice.</li>`);
      lines.push(`</ul>`);
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Reply to this email with any question — it comes straight to me.</p>`);
      return lines.join('\n');
    },
  },
  quote_day3: {
    subject: (vars) => `Want to see ${vars.product_short || 'it'} in person?`,
    title: 'See It Before You Decide',
    body: (vars) => {
      const lines = [];
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(vars.name)},</p>`);
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Photos only go so far with flooring — the colour shifts with your light, your cabinets, your trim. ${vars.product ? `<strong>${esc(vars.product)}</strong> is` : 'The floor you priced is'} in our Markham showroom, and you can borrow a sample board to see it in your own light: $20 deposit per board, refunded when you bring it back or taken off your invoice.</p>`);
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Can't make it in? Tell me the address and I'll bring samples with me to the free measurement.</p>`);
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;"><strong>6061 Hwy 7, Unit B, Markham</strong> · Mon–Sat 10–5${holidayHoursSentence() ? `. ${esc(holidayHoursSentence())}` : ' · no appointment needed.'}</p>`);
      return lines.join('\n');
    },
  },
  quote_day7: {
    subject: (vars) => `Still thinking about ${vars.product_short || 'new floors'}?`,
    title: 'Last Note From Me',
    body: (vars) => {
      const lines = [];
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(vars.name)},</p>`);
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Last note from me on this — no pressure. If the timing isn't right yet, that's fine. Just reply when you're ready and I'll re-check stock and pricing on <strong>${esc(vars.product || 'your floor')}</strong> before you commit to anything.</p>`);
      if (vars.monthly) lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">If the total is what is holding it up, it can also be about <strong>C$${esc(vars.monthly)} a month</strong> with Financeit, on approved credit. Reply and I will send you the application.</p>`);
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">And if you went another way, no hard feelings — a one-line reply saying so means I stop emailing you.</p>`);
      return lines.join('\n');
    },
  },
  // ── Email A (lead-followup cron): a text, or a CRM email, got no reply for 2 business days ──
  // Abram's own words, approved Dec 28 2026 (msg 41936, 41939, 41948), as is the materials-only 'Yes' line. Do not
  // reword. Sent as a plain letter: no banner, no button, no second sign-off. vars.contact_day = 'Tuesday'.
  quote_text_noreply: noReplyLetter('texted'),
  quote_email_noreply: noReplyLetter('emailed'),
  // ── Automated cart-quote sequence (lead-followup cron), approved by Abram Dec 20 2026 ──
  // For the cart's 'price in writing' quotes: materials only, so no install wording, and the
  // button goes back to the cart (never the quote calculator). vars: quote_total, quote_date,
  // held_to ('December 27'), hold_state ('active' | 'last_day' | 'ended'), monthly, unsubscribe_url.
  cart_day1: {
    subject: (vars) => (vars.hold_state === 'ended' ? 'Your BBS Flooring price: did it arrive?' : `Your BBS Flooring price is held to ${vars.held_to}`),
    title: 'Your Price in Writing',
    cta: cartFollowUpCta,
    body: (vars) => {
      const lines = [];
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Hi,</p>`);
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Abram here from BBS Flooring. You asked for the price on your cart${vars.quote_date ? ` on ${esc(vars.quote_date)}` : ''}, and I wanted to make sure the email reached you.</p>`);
      lines.push(cartFollowUpPriceBox(vars));
      if (vars.hold_state !== 'ended') {
        lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">If the price on the site is higher when you come back, reply to this email and we bill you the price above.</p>`);
      }
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Not sure about the quantity? Reply with your room sizes and I check the box count before you pay.</p>`);
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Reply to this email with any question. It comes straight to me.</p>`);
      return lines.join('\n');
    },
  },
  cart_day3: {
    subject: () => 'Pickup, delivery and paying for your floor',
    title: 'Before You Decide',
    cta: cartFollowUpCta,
    body: (vars) => {
      const lines = [];
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Hi,</p>`);
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">${vars.hold_state === 'ended'
        ? `The hold on your written price${vars.quote_total ? ` of C$${esc(vars.quote_total)}` : ''} ended on ${esc(vars.held_to)}. Reply and I re-check the price and the stock for you.`
        : `Your written price${vars.quote_total ? ` of C$${esc(vars.quote_total)}` : ''} is held ${vars.hold_state === 'last_day' ? 'until the end of today' : `to ${esc(vars.held_to)}`}, while stock lasts.`} Three things that usually decide it:</p>`);
      lines.push(`<ul style="font-size:15px;color:#334155;line-height:1.6;padding-left:20px;margin:0 0 16px;">`);
      lines.push(`<li><strong>Getting it home.</strong> Pickup at our Markham warehouse has no charge. Delivery in the GTA is $140 to your garage or $200 inside, plus HST.</li>`);
      lines.push(`<li><strong>Paying.</strong> Interac e-Transfer has no fee. Card adds a 2.9% processing fee.${vars.monthly ? ` Or about C$${esc(vars.monthly)} a month with Financeit, on approved credit.` : ''}</li>`);
      lines.push(`<li><strong>Seeing it first.</strong> Photos only go so far with flooring. Reply and we set a time for you to see the floor at our Markham showroom.</li>`);
      lines.push(`</ul>`);
      return lines.join('\n');
    },
  },
  cart_day7: {
    subject: (vars) => (vars.hold_state === 'last_day' ? 'Your written price ends today'
      : vars.hold_state === 'active' ? `Your written price ends ${vars.held_to}`
      : `Your written price ended ${vars.held_to}`),
    title: 'Last Note From Me',
    cta: cartFollowUpCta,
    body: (vars) => {
      const lines = [];
      const price = vars.quote_total ? ` of C$${esc(vars.quote_total)}` : '';
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Hi,</p>`);
      if (vars.hold_state === 'ended') {
        lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Last note from me on this, no pressure. The hold on your written price${price} ended on ${esc(vars.held_to)}. If you still want the floor, reply and I re-check the price and the stock before you commit to anything.</p>`);
      } else {
        lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Last note from me on this, no pressure. Your written price${price} holds ${vars.hold_state === 'last_day' ? 'until the end of today' : `to ${esc(vars.held_to)}`}, while stock lasts.</p>`);
        lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Still deciding? Reply and tell me what is holding you back: the quantity, the colour, the timing. It comes straight to me.</p>`);
      }
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">And if you went another way, no hard feelings. A one-line reply saying so means I stop emailing you.</p>`);
      return lines.join('\n');
    },
  },
  abandoned_cart_followup: {
    subject: (vars) => `You Had ${vars.product || 'Something Great'} in Your Cart`,
    body: (vars) => {
      const lines = [];
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(vars.name)},</p>`);
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">Looks like you were checking out ${vars.product ? `<strong>${esc(vars.product)}</strong>` : 'some flooring'} but didn't finish your order. No pressure at all — just wanted to make sure everything was okay.</p>`);
      if (vars.quote_total) {
        lines.push(`<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;margin:16px 0;text-align:center;">`);
        lines.push(`<p style="margin:0 0 4px;font-size:13px;color:#64748b;">YOUR ESTIMATE</p>`);
        lines.push(`<p style="margin:0;font-size:24px;font-weight:800;color:#f59e0b;">$${vars.quote_total} CAD</p>`);
        lines.push(`</div>`);
      }
      lines.push(`<p style="font-size:15px;color:#334155;line-height:1.6;">If you ran into any issues during checkout or have questions about the product, just reply to this email or give me a call — I'm happy to help sort it out.</p>`);
      return lines.join('\n');
    },
  },
};

// Cart-quote follow-ups: the price box and the one button (back to the cart).
function cartFollowUpPriceBox(vars) {
  if (!vars.quote_total) return '';
  const held = vars.hold_state === 'ended' ? `The hold ended ${esc(vars.held_to)}`
    : vars.hold_state === 'last_day' ? 'Held until the end of today, while stock lasts'
    : `Held to ${esc(vars.held_to)}, while stock lasts`;
  return `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;margin:16px 0;text-align:center;">
    <p style="margin:0 0 4px;font-size:13px;color:#64748b;">YOUR PRICE (MATERIALS, PICKUP, HST INCLUDED)</p>
    <p style="margin:0;font-size:24px;font-weight:800;color:#f59e0b;">C$${esc(vars.quote_total)}</p>
    ${vars.held_to ? `<p style="margin:6px 0 0;font-size:13px;color:#475569;">${held}</p>` : ''}
    ${holidayHoursSentence() ? `<p style="margin:6px 0 0;font-size:13px;color:#92400e;">${esc(holidayHoursSentence())} Online checkout stays open.</p>` : ''}
  </div>`;
}

function cartFollowUpCta() {
  return `
    <div style="text-align:center;margin:24px 0;">
      <a href="${SITE_URL}/cart" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Go back to my cart</a>
      <p style="margin:8px 0 0;font-size:13px;color:#64748b;">Your cart is saved on the phone or computer you used. On another one, the links in your quote email open each product.</p>
    </div>
  `;
}

/**
 * Build a follow-up email using a template or custom body.
 * Always uses the branded BBS emailWrapper.
 * 
 * @param {Object} params
 * @param {string} params.to - Recipient email
 * @param {string} params.template - Template key from FOLLOW_UP_TEMPLATES
 * @param {Object} params.vars - Template variables: { name, product, sqft, quote_total, address, resume_url, unsubscribe_url }
 * @param {string} [params.customSubject] - Override subject line
 * @param {string} [params.customBody] - Override body HTML (replaces template body entirely)
 * @returns {Promise<{success: boolean, error?: string}>}
 */
export async function sendFollowUpEmail({ to, template, vars = {}, customSubject, customBody }) {
  if (!to) return { success: false, reason: 'no_email' };

  const tmpl = FOLLOW_UP_TEMPLATES[template];
  if (!tmpl && !customBody) return { success: false, reason: 'invalid_template' };

  const subject = customSubject || (tmpl ? tmpl.subject(vars) : 'Following Up — BBS Flooring');
  const bodyContent = customBody || tmpl.body(vars);

  // CASL: automated sends carry a one-click unsubscribe. Admin-initiated sends don't pass one.
  const unsub = vars.unsubscribe_url
    ? `<p style="font-size:12px;color:#94a3b8;text-align:center;margin:20px 0 0;">You're getting this because you requested a flooring quote from BBS Flooring. <a href="${esc(vars.unsubscribe_url)}" style="color:#94a3b8;">Unsubscribe from follow-ups</a>.</p>`
    : '';

  // A plain letter: the words, then only the unsubscribe line every automatic email carries (CASL).
  if (tmpl?.plain && !customBody) {
    const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#222;">
${bodyContent}
${unsub}
</body>
</html>`;
    return sendEmail({ to, subject, html, replyTo: ADMIN_EMAIL });
  }

  // Standard sign-off with Abram's contact info
  const signOff = `
    <div style="margin-top:24px;padding-top:20px;border-top:1px solid #e2e8f0;">
      <p style="font-size:14px;color:#334155;line-height:1.6;margin:0;">Talk soon,</p>
      <p style="font-size:15px;color:#1e293b;font-weight:600;margin:4px 0 0;">Abram — BBS Flooring</p>
      <div style="margin-top:12px;">
        <a href="tel:+16474281111" style="display:inline-block;color:#f59e0b;font-weight:600;font-size:14px;text-decoration:none;margin-right:16px;">📞 ${PHONE}</a>
        <a href="https://bbsflooring.ca" style="display:inline-block;color:#f59e0b;font-weight:600;font-size:14px;text-decoration:none;">🌐 bbsflooring.ca</a>
      </div>
    </div>
  `;

  // CTA button (+ optional "view your quote" secondary when the lead has a resume link).
  // A template may bring its own (the cart-quote sequence: back to the cart, no measurement button).
  const cta = tmpl?.cta ? tmpl.cta(vars) : `
    <div style="text-align:center;margin:24px 0;">
      <a href="https://bbsflooring.ca/free-measurement" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Book Free Measurement →</a>
      ${vars.resume_url ? `<div style="margin-top:12px;"><a href="${esc(vars.resume_url)}" style="display:inline-block;background:#f1f5f9;color:#475569;font-weight:600;padding:10px 24px;border-radius:10px;text-decoration:none;font-size:14px;border:1px solid #e2e8f0;">📋 View &amp; Edit Your Quote</a></div>` : ''}
    </div>
  `;

  const title = tmpl?.title || (template === 'price_quote' ? 'Your Pricing' : 'Following Up');
  const html = emailWrapper(title, `
    ${bodyContent}
    ${cta}
    ${signOff}
    ${unsub}
  `);

  return sendEmail({
    to,
    subject,
    html,
    replyTo: ADMIN_EMAIL,
  });
}

/** Get available follow-up template names and labels */
export function getFollowUpTemplates() {
  return [
    { key: 'quote_followup', label: 'Quote Follow-Up', description: 'For leads who got a quote on the website' },
    { key: 'measurement_followup', label: 'Measurement Follow-Up', description: 'After a measurement visit' },
    { key: 'general_checkin', label: 'General Check-In', description: 'Casual check-in on their project' },
    { key: 'cold_reengagement', label: 'Cold Re-engagement', description: 'For older leads who went quiet' },
    { key: 'abandoned_cart_followup', label: 'Abandoned Cart', description: 'For leads who left items in cart' },
  ];
}

/** Generate preview of a template with given vars (returns { subject, body } as HTML strings) */
export function previewFollowUpTemplate(template, vars = {}) {
  const tmpl = FOLLOW_UP_TEMPLATES[template];
  if (!tmpl) return null;
  return {
    subject: tmpl.subject(vars),
    body: tmpl.body(vars),
  };
}

// ── Review follow-up (3 days after delivery) ───────────────────

export async function sendReviewFollowUp({ order }) {
  if (!order?.customer_email) return { success: false, reason: 'no_email' };

  const firstName = esc(order.customer_name?.split(' ')[0] || 'there');
  const reviewUrl = GOOGLE_WRITE_REVIEW_URL;

  const html = emailWrapper('How\'s Your New Flooring?', `
    <p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${firstName},</p>
    <p style="font-size:15px;color:#334155;line-height:1.6;">It's been a few days since your order was ${isPickupOrder(order.delivery_preference) ? 'picked up' : 'delivered'} — we hope you're loving your new floors!</p>

    <div style="background:linear-gradient(135deg,#fffbeb,#fef3c7);border:2px solid #f59e0b;border-radius:16px;padding:28px;text-align:center;margin:28px 0;">
      <p style="font-size:36px;margin:0 0 8px;">⭐⭐⭐⭐⭐</p>
      <p style="font-size:18px;font-weight:700;color:#1e293b;margin:0 0 8px;">Your review means the world to us</p>
      <p style="font-size:14px;color:#64748b;margin:0 0 20px;">We're a small, family-run business in Markham. Every review helps other homeowners find us.</p>
      <a href="${reviewUrl}" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:800;padding:16px 40px;border-radius:12px;text-decoration:none;font-size:17px;box-shadow:0 4px 12px rgba(245,158,11,0.3);">Leave a Google Review →</a>
    </div>

    <p style="font-size:14px;color:#64748b;line-height:1.6;">
      Not 100% happy? We want to make it right. Reply to this email or call us at 
      <a href="tel:+16474281111" style="color:#f59e0b;font-weight:600;">${PHONE}</a> — 
      we'll do whatever it takes.
    </p>

    <p style="font-size:14px;color:#94a3b8;text-align:center;margin-top:24px;">Thank you for choosing BBS Flooring, ${firstName}. 🙏</p>
  `);

  return sendEmail({
    to: order.customer_email,
    subject: `How's your new flooring? ⭐ | BBS Flooring`,
    html,
  });
}

// ── Schedule notification (delivery/pickup date set by admin) ───

export async function sendScheduleNotification({ order }) {
  const isPickup = isPickupOrder(order.delivery_preference);
  const isCreditCard = order.payment_method === 'credit_card';
  const dateStr = new Date(order.scheduled_date + 'T12:00:00').toLocaleDateString('en-CA', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
  });

  const title = isPickup ? '🏪 Your Pickup Date is Confirmed' : '🚚 Your Delivery Date is Confirmed';
  const typeLabel = isPickup ? 'Pickup' : 'Delivery';

  const html = emailWrapper(title, `
    <p style="font-size:16px;color:#334155;">Hi ${esc(order.customer_name?.split(' ')[0] || 'there')},</p>
    <p style="font-size:16px;color:#334155;">Your order <strong>${esc(order.order_number)}</strong> is scheduled for ${typeLabel.toLowerCase()}:</p>
    
    <div style="background:#fffbeb;border:2px solid #f59e0b;border-radius:12px;padding:20px;text-align:center;margin:20px 0;">
      <p style="font-size:14px;color:#92400e;margin:0 0 4px;font-weight:600;">${typeLabel} Date</p>
      <p style="font-size:24px;font-weight:800;color:#1e293b;margin:0;">${dateStr}</p>
      ${order.scheduled_note ? `<p style="font-size:14px;color:#64748b;margin:8px 0 0;">${esc(order.scheduled_note)}</p>` : ''}
    </div>

    ${isPickup && resolvePickupAddress(order) ? `
    <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:12px;padding:16px;margin:16px 0;">
      <p style="font-size:14px;font-weight:600;color:#166534;margin:0 0 4px;">📍 Pickup Address</p>
      <p style="font-size:16px;color:#1e293b;margin:0;">${esc(resolvePickupAddress(order))}</p>
      ${order.pickup_reference ? `<p style="font-size:14px;font-weight:600;color:#166534;margin:12px 0 4px;">🔖 Pickup Reference</p>
      <p style="font-size:18px;color:#1e293b;margin:0;font-weight:700;letter-spacing:0.5px;">${esc(order.pickup_reference)}</p>
      <p style="font-size:13px;color:#64748b;margin:4px 0 0;">Show this reference number to warehouse staff when you arrive.</p>` : ''}
    </div>
    ` : ''}

    ${isPickup && isCreditCard ? `
    <div style="background:#fff7ed;border:1px solid #fdba74;border-radius:12px;padding:16px;margin:16px 0;">
      <p style="font-size:14px;font-weight:600;color:#9a3412;margin:0 0 4px;">🪪 Please bring photo ID</p>
      <p style="font-size:14px;color:#7c2d12;margin:0 0 8px;line-height:1.5;">Because this order was paid by credit card, the cardholder should bring government-issued photo ID matching the name on the order.</p>
      <p style="font-size:14px;color:#7c2d12;margin:0;line-height:1.5;"><strong>Can&rsquo;t come in person?</strong> Reply to this email with a photo of your ID and the name of the person picking up, and we&rsquo;ll authorize them.</p>
    </div>
    ` : ''}

    ${buildOrderItemsTable(order.items || [])}
    ${buildOrderTotals(order)}

    <p style="font-size:14px;color:#64748b;margin-top:20px;">Need to reschedule? Call us at <a href="tel:+16474281111" style="color:#f59e0b;font-weight:600;">${PHONE}</a></p>
  `);

  return sendEmail({
    to: order.customer_email,
    subject: `${typeLabel} Scheduled: ${dateStr} | BBS Flooring`,
    html,
  });
}

// Qty in the abandoned checkout email: a floor is boxes and sq ft, anything else its piece count.
function abandonedQty(item) {
  const count = (v, unit) => (Number(v) > 0 ? `${Number(v).toLocaleString('en-CA', { maximumFractionDigits: 0 })}${unit}` : null);
  const boxes = count(item.boxes_required, Number(item.boxes_required) === 1 ? ' box' : ' boxes');
  const floor = [boxes, count(item.actual_sqft, ' sq ft')].filter(Boolean).join(', ');
  return esc(floor || item.quantity || 1);
}

/**
 * Abandoned checkout email — sent when a customer enters their email on the
 * checkout page but leaves before completing payment (pre-Stripe session).
 * Different from sendAbandonedCartRecovery which handles Stripe session expiry.
 */
export async function sendAbandonedCheckoutEmail({ customerName, customerEmail, cartItems, cartValue, unsubscribeUrl }) {
  if (!customerEmail) return { success: false, reason: 'no_email' };

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://bbsflooring.ca';

  const itemRows = (cartItems || []).map(item => `
    <tr>
      <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:14px;color:#334155;">${esc(item.product_name || item.name || 'Flooring Product')}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:14px;color:#334155;text-align:right;">${abandonedQty(item)}</td>
    </tr>
  `).join('');

  const html = emailWrapper('Still Thinking It Over?', `
    <p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${esc(customerName) || 'there'},</p>
    <p style="font-size:15px;color:#334155;line-height:1.6;">We noticed you were checking out some great flooring options but didn't finish your order. No pressure — we just wanted to make sure everything was okay.</p>

    ${itemRows ? `
    <h3 style="color:#1e293b;font-size:16px;margin:24px 0 8px;">What You Were Looking At</h3>
    <table style="width:100%;border-collapse:collapse;margin:8px 0 16px;">
      <thead>
        <tr style="background:#f8fafc;">
          <th style="padding:8px 12px;text-align:left;font-size:13px;color:#64748b;border-bottom:2px solid #e2e8f0;">Product</th>
          <th style="padding:8px 12px;text-align:right;font-size:13px;color:#64748b;border-bottom:2px solid #e2e8f0;">Qty</th>
        </tr>
      </thead>
      <tbody>${itemRows}</tbody>
    </table>
    ${cartValue ? `<p style="font-size:15px;color:#1e293b;font-weight:700;text-align:right;">Subtotal before HST and delivery: C$${Number(cartValue).toFixed(2)}</p>` : ''}
    ` : ''}

    <div style="text-align:center;margin:32px 0;">
      <a href="${siteUrl}/cart" style="display:inline-block;background:linear-gradient(135deg,#f59e0b,#d97706);color:#1e293b;font-weight:800;padding:16px 40px;border-radius:12px;text-decoration:none;font-size:18px;box-shadow:0 4px 12px rgba(245,158,11,0.4);">Return to Your Cart →</a>
    </div>

    <div style="background:#fef3c7;border:1px solid #fcd34d;border-radius:12px;padding:16px 20px;margin:16px 0;">
      <p style="margin:0;color:#92400e;font-size:14px;">
        <strong>💡 Need help deciding?</strong> Book a free in-home measurement and we'll bring samples to your door.
        <a href="${siteUrl}/free-measurement" style="color:#92400e;font-weight:600;">Book here →</a>
      </p>
    </div>

    <p style="font-size:14px;color:#64748b;line-height:1.6;margin-top:20px;">
      Questions? Just reply to this email or call us at <a href="tel:+16474281111" style="color:#f59e0b;font-weight:600;">${PHONE}</a>.
      We're happy to help with product recommendations, pricing, or anything else.
    </p>

    <p style="font-size:12px;color:#94a3b8;text-align:center;margin-top:24px;">If you've already completed your purchase, please ignore this email.${unsubscribeUrl ? ` <a href="${esc(unsubscribeUrl)}" style="color:#94a3b8;">Unsubscribe from follow-ups</a>.` : ''}</p>
  `);

  return sendEmail({
    to: customerEmail,
    subject: 'Still thinking it over? Your flooring picks are waiting | BBS Flooring',
    html,
    replyTo: ADMIN_EMAIL,
  });
}

// ── Cart quote ('send me this price in writing', the cart at $1,000+) ─────────
// `quote` comes from app/api/quotes/cart: every figure is the server's
// (lib/cart-quote.js), the same pricing the order route bills.

const cartMoney = (n) => `C$${Number(n).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const cartNum = (n) => Number(n).toLocaleString('en-CA', { maximumFractionDigits: 2 });

function cartQuoteDate(iso) {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: 'long', day: 'numeric' });
}

function cartQuoteRows(lines, { links }) {
  return lines.map((l) => {
    const title = esc([l.name, l.option].filter(Boolean).join(' · '));
    const name = links && l.kind === 'floor' && l.slug
      ? `<a href="${SITE_URL}/products/${encodeURIComponent(l.slug)}" style="color:#1e293b;font-weight:600;">${title}</a>`
      : `<span style="color:#1e293b;font-weight:600;">${title}</span>`;
    const detail = l.kind === 'floor'
      ? [l.boxes ? `${cartNum(l.boxes)} boxes` : null, `${cartNum(l.sqft)} sq ft`, `${cartMoney(l.unit)} per sq ft${l.trade ? ' (your trade price)' : ''}`].filter(Boolean).join(' · ')
      : (l.qty ? `Quantity ${cartNum(l.qty)}` : '');
    return `<tr>
      <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;font-size:14px;">${name}${detail ? `<br><span style="font-size:13px;color:#64748b;">${esc(detail)}</span>` : ''}</td>
      <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;font-size:14px;color:#1e293b;text-align:right;white-space:nowrap;vertical-align:top;">${cartMoney(l.total)}</td>
    </tr>`;
  }).join('');
}

function cartQuoteTable(quote, opts) {
  const row = (label, value, bold) => `<tr>
      <td style="padding:6px 0;font-size:${bold ? 16 : 14}px;color:${bold ? '#1e293b' : '#475569'};${bold ? 'font-weight:700;' : ''}">${label}</td>
      <td style="padding:6px 0;font-size:${bold ? 16 : 14}px;color:#1e293b;text-align:right;${bold ? 'font-weight:700;' : ''}">${value}</td>
    </tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:16px 0 4px;">${cartQuoteRows(quote.lines, opts)}</table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:8px 0 16px;">
      ${row('Subtotal', cartMoney(quote.subtotal))}
      ${row('HST 13%', cartMoney(quote.tax))}
      ${row('Total', cartMoney(quote.total), true)}
    </table>`;
}

// The price hold, as the shopper reads it. quote.hold = cartQuoteHold() (lib/cart-quote-hold.js).
function cartQuoteHoldHtml(quote) {
  const hold = quote.hold;
  if (!hold?.heldTo) return '';
  const day = (ymd) => esc(holdDateLabel(ymd, { year: true }));
  const promo = hold.promoLines?.length
    ? ` ${hold.promoLines.map((l) => `The supplier promotion price on ${esc(l.name)} ends ${day(l.until)}.`).join(' ')}${hold.allPromo ? '' : ` Every other line is held to ${day(hold.baseTo)}.`}`
    : '';
  return `<p style="font-size:14px;color:#475569;line-height:1.6;"><strong style="color:#1e293b;">This price is held to ${day(hold.heldTo)}, while stock lasts.</strong>${promo} If the price on the site is higher when you come back, reply to this email or call <a href="tel:+16474281111" style="color:#b45309;font-weight:600;">${PHONE}</a> and we bill you this one.</p>`;
}

export async function sendCartQuoteToCustomer({ quote }) {
  const date = cartQuoteDate(quote.created_at);
  const unsub = unsubscribeUrl(quote.email);
  const monthly = getMonthlyPayment(Math.round(quote.total));
  const html = emailWrapper('Your price in writing', `
    <p style="font-size:15px;color:#334155;line-height:1.6;">Here is the price for the cart you built on bbsflooring.ca on ${esc(date)}.</p>
    ${cartQuoteTable(quote, { links: true })}
    <p style="font-size:14px;color:#475569;line-height:1.6;">The total is for pickup at our Markham warehouse, paid by Interac e-Transfer. Paying by card adds a 2.9% processing fee. Delivery in the GTA is $140 to your garage or $200 inside, plus HST.</p>
    ${cartQuoteHoldHtml(quote)}
    <div style="text-align:center;margin:24px 0;">
      <a href="${SITE_URL}/cart" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Go back to my cart</a>
      <p style="margin:8px 0 0;font-size:13px;color:#64748b;">Your cart is saved on the phone or computer you used. On another one, the links above open each product.</p>
    </div>
    ${monthly ? `<p style="font-size:14px;color:#475569;line-height:1.6;">Prefer to pay monthly? About C$${monthly} a month with Financeit, on approved credit. <a href="${FINANCEIT_LINKS.freeProgram}" style="color:#b45309;font-weight:600;">Apply with Financeit</a></p>` : ''}
    <p style="font-size:14px;color:#475569;line-height:1.6;">Want it installed? <a href="${SITE_URL}/free-measurement" style="color:#b45309;font-weight:600;">Book a free measurement</a> or call us at <a href="tel:+16474281111" style="color:#b45309;font-weight:600;">${PHONE}</a>. You can also reply to this email.</p>
    <p style="font-size:12px;color:#94a3b8;line-height:1.6;">You asked for this quote on bbsflooring.ca. We check in by email before the price hold ends${unsub ? `; <a href="${esc(unsub)}" style="color:#94a3b8;">stop those emails</a>` : ''}.</p>
  `);

  return sendEmail({
    to: quote.email,
    subject: `Your BBS Flooring price in writing: ${cartMoney(quote.total)}`,
    html,
    replyTo: ADMIN_EMAIL,
  });
}

export async function sendCartQuoteAdminNotification({ quote, saved = true }) {
  const html = emailWrapper('Cart quote sent', `
    <p style="font-size:15px;color:#334155;line-height:1.6;"><strong>${esc(quote.email)}</strong> asked for the cart price in writing (${esc(cartQuoteDate(quote.created_at))}). Materials only, pickup, no install asked for.</p>
    ${cartQuoteTable(quote, { links: true })}
    ${quote.hold?.heldTo ? `<p style="font-size:14px;color:#334155;line-height:1.6;"><strong>Price held to ${esc(holdDateLabel(quote.hold.heldTo, { year: true }))}, while stock lasts.</strong>${(quote.hold.promoLines || []).map((l) => ` Supplier promo price on ${esc(l.name)} ends ${esc(holdDateLabel(l.until, { year: true }))}.`).join('')}${quote.hold.promoLines?.length && !quote.hold.allPromo ? ` Lines not on a promo are held to ${esc(holdDateLabel(quote.hold.baseTo, { year: true }))}.` : ''} Checkout bills the database price on the day it is paid, so if a price on this quote goes up before the hold ends, honour this quote by hand.</p>` : ''}
    <p style="font-size:13px;color:#64748b;line-height:1.6;">${saved ? 'Saved to quotes. The day 1 / 3 / 7 follow-up emails run on this quote with the cart wording. They stop if the customer orders, books a measurement, unsubscribes, or you follow up from the CRM.' : 'NOT saved to quotes (the insert failed): this email is the record, and no follow-up emails run.'}</p>
  `);

  return sendEmail({
    to: ADMIN_EMAIL,
    subject: `Cart quote sent: ${cartMoney(quote.total)} to ${quote.email}`,
    html,
    replyTo: quote.email,
  });
}
