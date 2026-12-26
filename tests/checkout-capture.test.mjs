// Checkout email capture: what is sent to /api/tracking/abandoned and when it is NOT sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCapture, captureKey, createCaptureQueue, isCompleteEmail } from '../lib/checkout-capture.js';

const cart = [
  { id: 'r1', product_id: 'p1', product_name: 'Oak 7in', sku: 'OAK7', boxes_required: 10, actual_sqft: 220, line_total: 1000, sqft_per_box: 22 },
  { id: 'r2', item_type: 'accessory', product_name: 'Underlay', quantity: 2, line_total: 50 },
];
const form = { customer_name: 'Ann', customer_email: ' ann@example.com ', customer_phone: '416' };

function store(initial = {}) {
  const data = { ...initial };
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); } };
}
const queueUp = (q, f = form, c = cart) => {
  const p = buildCapture({ form: f, cartItems: c, pageUrl: 'https://x/checkout' });
  q.queue(p, p && captureKey(p.customerEmail, c));
};

test('complete addresses only', () => {
  for (const ok of ['a@b.ca', ' a.b+c@mail.co.uk ', 'x@y-z.com']) assert.equal(isCompleteEmail(ok), true, ok);
  for (const no of ['', null, undefined, 'a', 'a@', 'a@b', 'a@b.', 'a@b.c', 'a b@c.com', '@b.com', 'a@@b.com', 'a@b..com']) assert.equal(isCompleteEmail(no), false, String(no));
});

test('payload has the same fields the route already reads', () => {
  assert.deepEqual(buildCapture({ form, cartItems: cart, pageUrl: 'u' }), {
    customerName: 'Ann', customerEmail: 'ann@example.com', customerPhone: '416',
    cartItems: [
      { product_name: 'Oak 7in', boxes_required: 10, actual_sqft: 220, line_total: 1000 },
      { product_name: 'Underlay', boxes_required: undefined, actual_sqft: undefined, line_total: 50 },
    ],
    cartValue: 1050, pageUrl: 'u',
  });
  assert.equal(buildCapture({ form: { customer_email: 'ann@' }, cartItems: cart }), null);
  assert.equal(buildCapture({ form, cartItems: [] }), null);
});

test('key: case, row order and price do not matter; email and quantities do', () => {
  const k = captureKey('ann@example.com', cart);
  assert.equal(captureKey('ANN@example.com ', [...cart].reverse()), k);
  assert.equal(captureKey('ann@example.com', cart.map((i) => ({ ...i, line_total: 1 }))), k);
  assert.notEqual(captureKey('bob@example.com', cart), k);
  assert.notEqual(captureKey('ann@example.com', [{ ...cart[0], boxes_required: 11 }, cart[1]]), k);
  assert.notEqual(captureKey('ann@example.com', [cart[0], { ...cart[1], quantity: 3 }]), k);
});

test('same email + same cart goes out once, across page loads too', () => {
  const sent = []; const storage = store();
  const q = createCaptureQueue({ storage, send: (p) => sent.push(p) > 0 });
  assert.equal(q.flush(), false);
  queueUp(q); assert.equal(q.flush(), true); assert.equal(q.flush(), false);
  queueUp(q, { ...form, customer_name: 'Ann B', customer_phone: '4165550000' });
  assert.equal(q.flush(), false);
  const next = createCaptureQueue({ storage, send: (p) => sent.push(p) > 0 });
  queueUp(next); assert.equal(next.flush(), false);
  assert.equal(sent.length, 1);
  assert.ok(!JSON.stringify(storage.data).includes('ann'), 'the address is not kept in storage');
  queueUp(next, form, [{ ...cart[0], boxes_required: 12 }]); assert.equal(next.flush(), true);
  queueUp(next, { ...form, customer_email: 'ann@other.com' }); assert.equal(next.flush(), true);
  assert.equal(sent.length, 3);
});

test('clear (order placed) and an unfinished address leave nothing to send', () => {
  const sent = []; const q = createCaptureQueue({ send: (p) => sent.push(p) > 0 });
  queueUp(q); q.clear(); assert.equal(q.flush(), false);
  queueUp(q); queueUp(q, { ...form, customer_email: 'ann@' }); assert.equal(q.flush(), false);
  assert.equal(sent.length, 0);
});

test('a send the browser refused is kept and tried again', () => {
  let ok = false; let tries = 0;
  const q = createCaptureQueue({ storage: store(), send: () => { tries += 1; return ok; } });
  queueUp(q); assert.equal(q.flush(), false); ok = true; assert.equal(q.flush(), true); assert.equal(q.flush(), false);
  assert.equal(tries, 2);
});

test('blocked or corrupt storage still sends once per page', () => {
  const bad = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  for (const storage of [bad, null, store({ bbs_checkout_captured: '{oops' })]) {
    let n = 0; const q = createCaptureQueue({ storage, send: () => { n += 1; return true; } });
    queueUp(q); q.flush(); queueUp(q); q.flush();
    assert.equal(n, 1);
  }
});
