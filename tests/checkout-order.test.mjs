// What the checkout posts to /api/orders/create: the same bytes as before the payment method stopped
// being pre-selected, and nothing at all while no method is picked. Run: npm test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { orderRequest } from '../lib/checkout-order.js';
import { isOutOfZone, paymentTotals } from '../lib/checkout-totals.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const { carts, cases } = JSON.parse(read('./fixtures/checkout-order-bodies.json'));

const build = ({ cart, method, delivery, form, priceLinkCode }) => {
  const formData = { ...form, delivery_preference: delivery, delivery_location: 'garage', payment_method: method ?? '' };
  const cartItems = carts[cart];
  const postalCode = formData.shipping_postal_code;
  const totals = paymentTotals({ subtotal: cartItems.reduce((sum, i) => sum + i.line_total, 0), delivery, postalCode, method: formData.payment_method });
  return orderRequest({ formData, cartItems, totals, isCustomZone: isOutOfZone(postalCode), termsAcceptedAt: '2026-12-26T12:00:00.000Z', priceLinkCode });
};

test('the body for each method, delivery and cart is byte for byte what the page sent before', () => {
  for (const c of cases) assert.equal(JSON.stringify(build(c)), c.body, `${c.cart} ${c.method} ${c.delivery}`);
  const seen = new Set(cases.map((c) => JSON.parse(c.body).paymentMethod));
  assert.deepEqual([...seen].sort(), ['credit_card', 'etransfer', 'financing', 'quote_request']);
});

test('no method, no request; a freight quote needs none', () => {
  for (const c of cases) for (const method of ['', undefined, null, 'cash']) {
    const req = build({ ...c, method });
    if (isOutOfZone(c.form.shipping_postal_code)) assert.equal(req.paymentMethod, 'quote_request');
    else assert.equal(req, null);
  }
});

test('the page starts with no method, never sets one itself, and posts only what orderRequest() returns', () => {
  const src = read('../components/CheckoutClient.jsx');
  // The one method named in a set is Pay monthly, by the shopper's tap on the line under the total.
  assert.deepEqual([...src.matchAll(/payment_method: ([^,\n}]+)/g)].map((m) => m[1].trim()), ["''", "''", 'value', "'financing'"]);
  assert.equal(src.split("fetch('/api/orders/create'").length, 2);
  assert.match(src, /if \(!orderBody\) throw[\s\S]{0,300}body: JSON\.stringify\(orderBody\)/);
});
