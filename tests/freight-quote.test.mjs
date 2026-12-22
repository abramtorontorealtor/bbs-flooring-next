// Freight quote requests (lib/freight-quote.js). Dec 22 2026: BBS-10101 (Ottawa) was told at
// checkout 'No payment now. We email you the freight quote first.' and then emailed
// 'Action Required: Complete Payment' with e-Transfer steps. These tests pin the copy a
// freight request gets, and that lib/email.js + lib/telegram.js route to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  isFreightQuoteRequest, freightQuoteCustomerSubject, freightQuoteCustomerBody,
  FREIGHT_QUOTE_ADMIN_PREFIX, freightQuoteAdminBanner, freightQuoteTelegramLabel,
} from '../lib/freight-quote.js';

const order = {
  order_number: 'BBS-10101',
  customer_name: 'Adnan Alrai',
  customer_email: 'a@example.com',
  shipping_city: 'Ottawa',
  shipping_postal_code: 'K2J5Y3',
  subtotal: 2204, tax: 286.52, delivery_fee: 0, total: 2490.52,
  payment_method: 'quote_request', status: 'quote_requested',
  delivery_preference: 'custom_freight',
  notes: 'Can you please quote me for 380 and 850 sq ft.',
};

test('isFreightQuoteRequest: only out-of-zone requests', () => {
  assert.equal(isFreightQuoteRequest(order), true);
  assert.equal(isFreightQuoteRequest({ payment_method: 'quote_request' }), true);
  assert.equal(isFreightQuoteRequest({ status: 'quote_requested', payment_method: null }), true);
  for (const pm of ['etransfer', 'credit_card', 'financing']) {
    assert.equal(isFreightQuoteRequest({ payment_method: pm, status: 'pending_payment' }), false, pm);
  }
  assert.equal(isFreightQuoteRequest(null), false);
});

test('customer email never asks for money', () => {
  const html = freightQuoteCustomerBody({ order, itemsTableHtml: '<table id="items"></table>' });
  const subject = freightQuoteCustomerSubject(order);
  assert.equal(subject, 'Freight Quote Request Received: BBS-10101 | BBS Flooring');
  for (const banned of [/e-?transfer/i, /interac/i, /action required/i, /complete (your )?payment/i, /send to:/i, /memo/i, /awaiting payment/i]) {
    assert.doesNotMatch(html + subject, banned);
  }
  assert.match(html, /Hi Adnan,/);
  assert.match(html, /nothing to pay right now/i);
  assert.match(html, /We price freight to Ottawa/);
  assert.match(html, /Nothing is charged before then/);
  assert.match(html, /Total before freight/);
  assert.match(html, /\$2490\.52/);
  assert.match(html, /BBS-10101/);
  assert.match(html, /380 and 850 sq ft/);
  assert.match(html, /<table id="items">/);
});

test('customer email: blank city, blank note, hostile text', () => {
  const html = freightQuoteCustomerBody({ order: { ...order, shipping_city: '', notes: '', customer_name: '<b>x</b> y' } });
  assert.match(html, /address in your address|freight to your address/);
  assert.doesNotMatch(html, /Your note to us/);
  assert.doesNotMatch(html, /<b>x<\/b>/);
  assert.match(html, /Hi &lt;b&gt;x&lt;\/b&gt;,/);
  assert.match(freightQuoteCustomerBody({ order: { ...order, customer_name: '' } }), /Hi there,/);
});

test('admin + Telegram copy says price freight, not chase payment', () => {
  assert.equal(FREIGHT_QUOTE_ADMIN_PREFIX, '🚛 [FREIGHT QUOTE REQUEST]');
  const banner = freightQuoteAdminBanner(order);
  assert.match(banner, /Price freight to Ottawa K2J5Y3/);
  assert.match(banner, /Do not chase payment/);
  const tg = freightQuoteTelegramLabel(order);
  assert.match(tg, /FREIGHT QUOTE REQUEST/);
  assert.match(tg, /Price freight to Ottawa/);
  assert.doesNotMatch(banner + tg, /e-?transfer/i);
});

test('lib/email.js and lib/telegram.js route a freight request before the e-Transfer branch', () => {
  const email = readFileSync(new URL('../lib/email.js', import.meta.url), 'utf8');
  const fn = email.slice(email.indexOf('export async function sendOrderCustomerConfirmation'));
  const freightAt = fn.indexOf('if (isFreightQuoteRequest(order))');
  const etransferAt = fn.indexOf('if (isEtransfer)');
  assert.ok(freightAt > 0 && etransferAt > 0 && freightAt < etransferAt, 'freight branch must come first');
  assert.match(email, /isFreightQuote \? FREIGHT_QUOTE_ADMIN_PREFIX/);
  const tg = readFileSync(new URL('../lib/telegram.js', import.meta.url), 'utf8');
  assert.match(tg, /isFreightQuote\s*\n?\s*\? freightQuoteTelegramLabel\(order\)/);
});
