/**
 * Freight quote requests (out-of-zone checkout). Pure copy helpers, no imports, so the
 * node tests can load this file directly.
 *
 * An order placed from a postal code outside the local delivery area is saved with
 * payment_method 'quote_request' and status 'quote_requested'. Checkout tells that shopper
 * 'No payment now. We email you the freight quote first.' Until Dec 22 2026 every email and
 * alert treated any non-card order as an e-Transfer, so this shopper was emailed
 * 'Action Required: Complete Payment' for the goods-only total and the admin copy read
 * '[PENDING E-TRANSFER]'. Everything a freight request says now comes from this file.
 */

function esc(str) {
  if (str === null || str === undefined || str === '') return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const money = (n) => `$${(Number(n) || 0).toFixed(2)}`;

/** True while the order is a freight quote request: nothing is owed and nothing was asked for. */
export function isFreightQuoteRequest(order) {
  return order?.payment_method === 'quote_request' || order?.status === 'quote_requested';
}

/** 'Ottawa', or a neutral fallback when the city is blank. Escaped. */
function cityOf(order, fallback) {
  const city = String(order?.shipping_city || '').trim();
  return city ? esc(city) : fallback;
}

export const FREIGHT_QUOTE_CUSTOMER_TITLE = 'We Have Your Freight Quote Request';

export function freightQuoteCustomerSubject(order) {
  return `Freight Quote Request Received: ${esc(order?.order_number)} | BBS Flooring`;
}

/**
 * Customer email body. Never asks for money, never shows e-Transfer steps.
 * itemsTableHtml = the order items table lib/email.js already builds.
 */
export function freightQuoteCustomerBody({ order, itemsTableHtml = '', timingHtml = '', phone = '(647) 428-1111' }) {
  const firstName = esc(String(order?.customer_name || '').trim().split(/\s+/)[0]) || 'there';
  const city = cityOf(order, 'your address');
  const note = String(order?.notes || '').trim();
  const step = (n, text) => `
        <tr>
          <td style="padding:8px 12px 8px 0;vertical-align:top;width:36px;"><div style="width:28px;height:28px;background:#dbeafe;border-radius:50%;text-align:center;line-height:28px;font-weight:700;color:#1e40af;font-size:14px;">${n}</div></td>
          <td style="padding:8px 0;font-size:15px;color:#1e293b;line-height:1.5;">${text}</td>
        </tr>`;
  return `
      <p style="font-size:15px;color:#334155;line-height:1.6;">Hi ${firstName},</p>
      <p style="font-size:15px;color:#334155;line-height:1.6;">Thank you for your request. Your delivery address in ${city} is outside our local delivery area, so this order ships by freight. <strong>There is nothing to pay right now.</strong></p>
      <div style="background:#f8fafc;border:2px solid #f59e0b;border-radius:12px;padding:16px 20px;margin:20px 0;text-align:center;">
        <p style="margin:0;font-size:13px;color:#64748b;letter-spacing:1px;text-transform:uppercase;">Reference Number</p>
        <p style="margin:6px 0 0;font-size:22px;font-weight:800;color:#1e293b;">${esc(order?.order_number)}</p>
      </div>
      <div style="background:#eff6ff;padding:20px 24px;border-radius:12px;margin:24px 0;border:1px solid #bfdbfe;">
        <h3 style="color:#1e40af;margin:0 0 8px;font-size:17px;">What happens next</h3>
        <table style="width:100%;border-collapse:collapse;">${step(1, `We price freight to ${city} for the items below.`)}${step(2, 'We email you the complete quote: flooring, freight and tax.')}${step(3, 'You approve it and choose how to pay. Nothing is charged before then.')}
        </table>
      </div>
      <h3 style="color:#1e293b;font-size:16px;margin:24px 0 8px;">Your Request</h3>
      ${itemsTableHtml}
      <table style="width:100%;border-collapse:collapse;margin:16px 0;">
        <tr><td style="padding:6px 0;font-size:14px;color:#64748b;">Subtotal</td><td style="padding:6px 0;font-size:14px;text-align:right;color:#334155;">${money(order?.subtotal)}</td></tr>
        <tr><td style="padding:6px 0;font-size:14px;color:#64748b;">Tax (HST)</td><td style="padding:6px 0;font-size:14px;text-align:right;color:#334155;">${money(order?.tax)}</td></tr>
        <tr><td style="padding:6px 0;font-size:14px;color:#64748b;">Freight to ${city}</td><td style="padding:6px 0;font-size:14px;text-align:right;color:#334155;">Coming in your quote</td></tr>
        <tr style="border-top:2px solid #e2e8f0;">
          <td style="padding:12px 0 6px;font-size:16px;font-weight:700;color:#1e293b;">Total before freight</td>
          <td style="padding:12px 0 6px;font-size:20px;font-weight:800;text-align:right;color:#1e293b;">${money(order?.total)}</td>
        </tr>
      </table>${timingHtml && `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;margin:16px 0;">${timingHtml}</div>`}
      ${note ? `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;margin:16px 0;">
        <p style="margin:0 0 6px;font-size:13px;color:#64748b;">Your note to us</p>
        <p style="margin:0;font-size:14px;color:#334155;line-height:1.6;white-space:pre-wrap;">${esc(note)}</p>
        <p style="margin:10px 0 0;font-size:13px;color:#64748b;">We have it and will answer it in your quote.</p>
      </div>` : ''}
      <p style="font-size:15px;color:#334155;line-height:1.6;margin-top:20px;">Want a different quantity or another product priced too? Reply to this email and we will include it.</p>
      <div style="text-align:center;margin:24px 0;">
        <a href="tel:+16474281111" style="display:inline-block;background:#f59e0b;color:#1e293b;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;font-size:16px;">Questions? Call ${esc(phone)}</a>
      </div>
      <p style="font-size:14px;color:#94a3b8;text-align:center;">Thank you for choosing BBS Flooring!</p>
    `;
}

/** Admin email: subject prefix, banner, payment row text. */
export const FREIGHT_QUOTE_ADMIN_PREFIX = '🚛 [FREIGHT QUOTE REQUEST]';
export const FREIGHT_QUOTE_PAYMENT_LABEL = 'Freight quote first. No payment asked for';

export function freightQuoteAdminBanner(order) {
  const where = [cityOf(order, ''), esc(order?.shipping_postal_code)].filter(Boolean).join(' ') || 'the delivery address';
  return `<div style="background:#ecfeff;border:2px solid #06b6d4;border-radius:8px;padding:12px 16px;margin:0 0 16px;">
        <p style="margin:0;color:#155e75;font-size:14px;font-weight:700;">🚛 FREIGHT QUOTE REQUEST. Nothing is owed and the customer was NOT asked to pay. Price freight to ${where}, then email the complete quote. Do not chase payment.</p>
      </div>`;
}

/** Telegram alert pieces (Telegram HTML: b / i only). */
export function freightQuoteTelegramLabel(order) {
  return `🚛 <b>FREIGHT QUOTE REQUEST</b>: no payment asked for. Price freight to ${cityOf(order, 'their address')}, then send the complete quote.`;
}
