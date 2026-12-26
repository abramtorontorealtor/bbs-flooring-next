// Checkout email capture: what is sent to /api/tracking/abandoned and when it is NOT sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_MAX, buildCapture, captureKey, createCaptureQueue, isCompleteEmail, saveKey } from '../lib/checkout-capture.js';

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
  q.queue(p, c);
};
// A checkout page: `sent` = the requests that went out. `page` is fresh unless handed in.
function open(over = {}) {
  const sent = [];
  return { sent, q: createCaptureQueue({ send: (p) => sent.push(p) > 0, page: { sent: 0 }, ...over }) };
}

test('complete addresses only', () => {
  for (const ok of ['a@b.ca', ' a.b+c@mail.co.uk ', 'x@y-z.com']) assert.equal(isCompleteEmail(ok), true, ok);
  for (const no of ['', null, undefined, 'a', 'a@', 'a@b', 'a@b.', 'a@b.c', 'a b@c.com', '@b.com', 'a@@b.com', 'a@b..com']) assert.equal(isCompleteEmail(no), false, String(no));
});

test('payload has the same fields the route already reads', () => {
  assert.deepEqual(buildCapture({ form, cartItems: cart, pageUrl: 'u' }), {
    customerName: 'Ann', customerEmail: 'ann@example.com', customerPhone: '416',
    cartItems: [
      { product_name: 'Oak 7in', boxes_required: 10, actual_sqft: 220, quantity: undefined, line_total: 1000 },
      { product_name: 'Underlay', boxes_required: undefined, actual_sqft: undefined, quantity: 2, line_total: 50 },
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

test('save key: name and phone digits count, how the phone is written does not', () => {
  const k = (over) => saveKey(buildCapture({ form: { ...form, ...over }, cartItems: cart }), cart);
  assert.equal(k({ customer_phone: '(647) 555-0000' }), k({ customer_phone: '647 555 0000', customer_name: 'Ann ' }));
  assert.notEqual(k({ customer_phone: '6475550000' }), k({ customer_phone: '6475550001' }));
  assert.notEqual(k({}), k({ customer_name: 'Ann B' }));
});

test('save: identical data goes out once, across page loads too; a new name, phone or cart goes out again', () => {
  const storage = store(); const { sent, q } = open({ storage });
  assert.equal(q.save(), false);
  queueUp(q, { customer_email: form.customer_email }); assert.equal(q.save(), true); assert.equal(q.save(), false);
  queueUp(q); assert.equal(q.save(), true); assert.equal(q.save(), false);
  queueUp(q, { ...form, customer_phone: '4165550000' }); assert.equal(q.save(), true);
  const next = open({ storage });
  queueUp(next.q, { ...form, customer_phone: '416-555-0000' }); assert.equal(next.q.save(), false);
  queueUp(next.q, form, [{ ...cart[0], boxes_required: 12 }]); assert.equal(next.q.save(), true);
  queueUp(next.q, { ...form, customer_email: 'ann@other.com' }); assert.equal(next.q.save(), true);
  assert.deepEqual([...sent, ...next.sent].map((p) => [p.stage, p.customerName, p.customerPhone]), [
    ['save', '', ''], ['save', 'Ann', '416'], ['save', 'Ann', '4165550000'], ['save', 'Ann', '416'], ['save', 'Ann', '416'],
  ]);
  assert.ok(!/ann|416/i.test(JSON.stringify(storage.data)), 'neither the address nor the phone is kept in storage');
});

test('left: goes out once per email + cart, also after a save of the same data, with the newest name', () => {
  const storage = store(); const { sent, q } = open({ storage });
  queueUp(q); q.save();
  assert.equal(q.left(), true); assert.equal(q.left(), false);
  queueUp(q, { ...form, customer_name: 'Ann B' }); assert.equal(q.left(), false, 'a new name is not a new leave');
  assert.equal(q.save(), true, 'but it is saved');
  queueUp(q, form, [cart[0]]); assert.equal(q.left(), true);
  assert.equal(q.save(), false, 'the leave already carried it');
  const next = open({ storage }); queueUp(next.q); assert.equal(next.q.left(), false);
  assert.deepEqual(sent.map((p) => [p.stage, p.customerName, p.cartItems.length]), [['save', 'Ann', 2], ['left', 'Ann', 2], ['save', 'Ann B', 2], ['left', 'Ann', 1]]);
});

test('never more than 10 requests from one page life, the last one kept for a leave', () => {
  const page = { sent: 0 }; const { sent, q } = open({ page });
  for (let i = 0; i < 30; i += 1) { queueUp(q, { ...form, customer_name: `Ann ${i}` }); q.save(); }
  assert.equal(sent.length, PAGE_MAX - 1);
  const again = open({ page }); // back on /checkout without a reload: the same count
  queueUp(again.q); assert.equal(again.q.save(), false); assert.equal(again.q.left(), true);
  queueUp(again.q, form, [cart[0]]); assert.equal(again.q.left(), false);
  assert.equal(PAGE_MAX, 10); assert.equal(page.sent, 10);
});

test('clear (order placed) and an unfinished address leave nothing to send', () => {
  const { sent, q } = open();
  queueUp(q); q.clear(); assert.equal(q.save(), false); assert.equal(q.left(), false);
  queueUp(q); queueUp(q, { ...form, customer_email: 'ann@' }); assert.equal(q.save(), false); assert.equal(q.left(), false);
  assert.equal(sent.length, 0);
});

test('a send the browser refused is kept and tried again', () => {
  let ok = false; let tries = 0; const page = { sent: 0 };
  const { q } = open({ page, storage: store(), send: () => { tries += 1; return ok; } });
  queueUp(q); assert.equal(q.save(), false); ok = true; assert.equal(q.save(), true); assert.equal(q.save(), false);
  assert.equal(tries, 2); assert.equal(page.sent, 1);
});

test('blocked or corrupt storage still sends once per page', () => {
  const bad = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  for (const storage of [bad, null, store({ bbs_checkout_captured: '{oops', bbs_checkout_left: '7' })]) {
    const { sent, q } = open({ storage });
    queueUp(q); q.save(); queueUp(q); q.save(); q.left(); q.left();
    assert.deepEqual(sent.map((p) => p.stage), ['save', 'left']);
  }
});
