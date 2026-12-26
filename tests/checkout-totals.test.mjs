// Delivery fees, HST and the freight rule shared by the cart and the checkout.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PAY_MONTHLY_MIN } from '../lib/financing.js';
import {
  CARD_FEE_LINE, CARD_FEE_NOTE, CARD_FEE_RATE, CART_FEE_NOTE, CART_FEE_SHORT, DELIVERY_OPTIONS, HST_RATE, deliveredTotals, feeLabel, isDeliveryChoice, isOutOfZone,
  isPaymentMethod, paymentTotalText, paymentTotals, readDeliveryChoice, saveDeliveryChoice, totalLabel,
} from '../lib/checkout-totals.js';

const SUBTOTALS = [0, 0.1, 25, 99.99, 884.96, 1000, 1234.565, 3333.33, 4866.42, 27255.07, 0.1 + 0.2];
const CHOICES = ['', 'delivery', 'inside', 'pickup', 'custom_freight', undefined];
const POSTALS = ['', 'M', 'm5v 2t6', 'L3P 3B2', 'l', 'K1A 0B1', 'n2l', ' M5V', undefined];

// The lines CheckoutClient.jsx had inline before they moved (e0330fb :340-366), word for word.
function before({ subtotal, delivery, postalCode, payment }) {
  const taxRate = 0.13;
  let deliveryFee = 0;
  const isCustom = postalCode && !['M', 'L'].includes(postalCode.toUpperCase()[0]);
  if (!isCustom) {
    if (delivery === 'delivery') deliveryFee = 140;
    else if (delivery === 'inside') deliveryFee = 200;
  }
  const tax = (subtotal + deliveryFee) * taxRate;
  const processingFee = !isCustom && payment === 'credit_card' ? (subtotal + tax + deliveryFee) * 0.029 : 0;
  return { isCustom, tax, deliveryFee, base: subtotal + tax + deliveryFee, total: subtotal + tax + deliveryFee + processingFee };
}

test('checkout figures are identical to the inline version, to the last bit', () => {
  for (const subtotal of SUBTOTALS) for (const delivery of CHOICES) for (const postalCode of POSTALS) for (const payment of ['credit_card', 'etransfer', 'financing']) {
    const old = before({ subtotal, delivery, postalCode, payment });
    const now = deliveredTotals({ subtotal, delivery, postalCode });
    const paid = paymentTotals({ subtotal, delivery, postalCode, method: payment });
    const note = JSON.stringify({ subtotal, delivery, postalCode, payment });
    assert.ok(Object.is(isOutOfZone(postalCode), old.isCustom), note);
    assert.ok(Object.is(now.tax, old.tax) && Object.is(now.deliveryFee, old.deliveryFee), note);
    assert.ok(Object.is(now.total, old.base), note);
    assert.ok(Object.is(paid.tax, old.tax) && Object.is(paid.deliveryFee, old.deliveryFee) && Object.is(paid.total, old.total), note);
  }
});

test('cart before a choice: the same HST and total the cart always showed', () => {
  for (const subtotal of SUBTOTALS) {
    const t = deliveredTotals({ subtotal });
    assert.ok(Object.is(t.tax, subtotal * 0.13));
    assert.ok(Object.is(t.total, subtotal + subtotal * 0.13));
  }
});

test('worked example: $1,000 of floor', () => {
  const total = (delivery) => deliveredTotals({ subtotal: 1000, delivery }).total.toFixed(2);
  assert.deepEqual([total('pickup'), total('delivery'), total('inside')], ['1130.00', '1288.20', '1356.00']);
});

test('the order route bills the same rate and fees', () => {
  const src = readFileSync(new URL('../app/api/orders/create/route.js', import.meta.url), 'utf8');
  assert.equal(Number(src.match(/const HST_RATE = ([\d.]+);/)[1]), HST_RATE);
  const fees = Object.fromEntries([...src.match(/const DELIVERY_FEES = \{([^}]+)\}/)[1].matchAll(/(\w+): (\d+)/g)].map((m) => [m[1], Number(m[2])]));
  assert.deepEqual(fees, Object.fromEntries(DELIVERY_OPTIONS.map((o) => [o.value, o.fee])));
});

test("the card fee: the cart uses the checkout's words, and they name the rate that is billed", () => {
  const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  const checkout = src('components/CheckoutClient.jsx');
  assert.equal(CART_FEE_NOTE, 'Paying by Credit Card? 2.9% processing fee applies at checkout. No fee with E-Transfer.');
  for (const words of [CARD_FEE_NOTE, CARD_FEE_LINE, CART_FEE_NOTE, CART_FEE_SHORT]) assert.match(words, /2\.9%/);
  assert.ok(checkout.includes('>{CARD_FEE_LINE}<'));
  for (const label of ['Credit Card', 'E-Transfer']) assert.ok(checkout.includes(`>${label}</div>`), label);
  assert.equal(Number(src('app/api/orders/create/route.js').match(/deliveryFee\) \* (0\.\d+)/)[1]), CARD_FEE_RATE);
});

const CARTS = [70, 963.64, 3475.66]; // a trim, one floor, a floor with a trim and an underpad
const METHODS = ['etransfer', 'credit_card', 'financing'];

test('nothing picked: no card fee, the same total the cart showed', () => {
  for (const subtotal of CARTS) for (const delivery of ['', 'delivery', 'inside', 'pickup']) for (const method of ['', undefined]) {
    const t = paymentTotals({ subtotal, delivery, method });
    assert.equal(t.processingFee, 0);
    assert.ok(Object.is(t.total, deliveredTotals({ subtotal, delivery }).total));
  }
  assert.deepEqual(['', undefined, null, 'cash', 'toString', 'quote_request'].filter(isPaymentMethod), []);
  assert.deepEqual(METHODS.filter(isPaymentMethod), METHODS);
});

test("each option's figure is the summary's total once that option is picked", () => {
  for (const subtotal of CARTS) for (const delivery of ['', 'delivery', 'inside', 'pickup']) for (const method of METHODS) {
    const summary = `C$${before({ subtotal, delivery, payment: method }).total.toFixed(2)}`; // the page's own sum before this change
    assert.equal(paymentTotalText({ subtotal, delivery, method }).match(/^C\$[\d.]+/)[0], summary);
  }
});

test('the words on the options', () => {
  const text = (method, delivery = 'pickup') => paymentTotalText({ subtotal: 2164.4, delivery, method });
  assert.equal(text('etransfer'), 'C$2445.77, no fee');
  assert.equal(text('credit_card'), 'C$2516.70, includes the 2.9% processing fee');
  assert.equal(text('financing'), 'C$2445.77');
  assert.equal(text('etransfer', ''), 'C$2445.77 before delivery, no fee');
  assert.equal(text('credit_card', ''), 'C$2516.70 before delivery, includes the 2.9% processing fee');
});

test('pay monthly: still offered from $2,500 of goods, HST and delivery, whatever is picked', () => {
  assert.equal(PAY_MONTHLY_MIN, 2500);
  const src = readFileSync(new URL('../components/CheckoutClient.jsx', import.meta.url), 'utf8');
  assert.ok(src.includes('const payMonthlyBase = totals.subtotal + totals.tax + totals.deliveryFee;'));
  assert.ok(src.includes('const payMonthlyOffered = !isCustomZone && payMonthlyBase >= PAY_MONTHLY_MIN;'));
  const offered = (subtotal, method) => { const t = paymentTotals({ subtotal, delivery: 'pickup', method }); return t.subtotal + t.tax + t.deliveryFee >= PAY_MONTHLY_MIN; };
  for (const method of ['', ...METHODS]) assert.deepEqual([offered(2212.38, method), offered(2212.4, method)], [false, true]);
});

test('labels', () => {
  assert.deepEqual(DELIVERY_OPTIONS.map((o) => feeLabel(o.value)), ['$140', '$200', 'Free']);
  assert.equal(totalLabel(), 'Total (before delivery)');
  assert.equal(totalLabel({ delivery: 'pickup' }), 'Total');
  assert.equal(totalLabel({ postalCode: 'K1A' }), 'Total');
});

test('the choice is carried in this tab; anything else is ignored', () => {
  const data = {};
  globalThis.sessionStorage = { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; }, removeItem: (k) => { delete data[k]; } };
  try {
    assert.equal(readDeliveryChoice(), '');
    for (const { value } of DELIVERY_OPTIONS) { saveDeliveryChoice(value); assert.equal(readDeliveryChoice(), value); }
    data.bbs_delivery_choice = 'custom_freight'; assert.equal(readDeliveryChoice(), '');
    data.bbs_delivery_choice = 'toString'; assert.equal(readDeliveryChoice(), '');
    saveDeliveryChoice('inside'); saveDeliveryChoice(''); assert.equal(readDeliveryChoice(), '');
    globalThis.sessionStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
    saveDeliveryChoice('pickup'); assert.equal(readDeliveryChoice(), '');
  } finally { delete globalThis.sessionStorage; }
  assert.equal(isDeliveryChoice(null), false);
});
