// POST /api/stripe/capture takes the ORDER'S total when it is lower than the card hold, and refuses when it is
// higher or unusable (Jan 2 2027). The real route, the real Stripe library and the real email run; Stripe's
// server, the database and the mail service are stand-ins behind fetch: any other address throws. No card, no key.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire, register, registerHooks } from 'node:module';
import { captureAmount } from '../lib/capture-amount.js';
import { FAKE_ENV } from './fixtures/fake-rest.mjs';

Object.assign(process.env, FAKE_ENV, { STRIPE_SECRET_KEY: 'sk_test_stand_in' });
register('./fixtures/jsx-hooks.mjs', import.meta.url);
const signedIn = `data:text/javascript,${encodeURIComponent('export const requireAdmin = async () => globalThis.__admin();')}`;
registerHooks({ resolve: (spec, ctx, next) => (spec === '@/lib/api-auth' ? { url: signedIn, shortCircuit: true } : next(spec, ctx)) });
const RealStripe = createRequire(import.meta.url)('stripe');
// The route asks for Stripe with `require`: it gets the real library, talking through the fetch below.
globalThis.require = (name) => {
  assert.equal(name, 'stripe');
  return (key) => new RealStripe(key, { httpClient: RealStripe.createFetchHttpClient((...a) => globalThis.fetch(...a)), maxNetworkRetries: 0, telemetry: false });
};

let world;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url || input);
  const method = init.method || 'GET';
  if (url.host === 'api.brevo.com') { world.log.push('email'); world.emails.push(JSON.parse(init.body)); return json({ messageId: 'm' }, 201); }
  if (url.host === 'db.test') {
    assert.equal(url.pathname, '/rest/v1/orders');
    if (method === 'PATCH') { world.log.push('row'); Object.assign(world.order, JSON.parse(init.body)); return json([{ id: world.order.id }]); }
    return world.order && url.searchParams.get('id') === `eq.${world.order.id}` ? json(world.order) : json({ code: 'PGRST116', message: 'no rows' }, 406);
  }
  if (url.host !== 'api.stripe.com') throw new Error(`no network in tests: ${url.host}`);
  const { intent } = world;
  const key = new Headers(init.headers).get('idempotency-key');
  const body = Object.fromEntries(new URLSearchParams(init.body || ''));
  world.stripe.push({ method, path: url.pathname, body, key });
  if (method === 'GET') return json(intent);
  world.log.push('capture');
  if (key && world.saved[key]) return json(world.saved[key]); // Stripe answers a repeated key with the saved answer
  if (intent.status !== 'requires_capture') {
    return json({ error: { type: 'invalid_request_error', code: 'payment_intent_unexpected_state', message: `This PaymentIntent could not be captured because it has a status of ${intent.status}.` } }, 400);
  }
  const taken = body.amount_to_capture ? Number(body.amount_to_capture) : intent.amount_capturable;
  world.charges.push(taken);
  Object.assign(intent, { status: 'succeeded', amount_capturable: 0, amount_received: taken, amount_captured: taken });
  world.saved[key] = { ...intent };
  return json(intent);
};
const { POST } = await import('@/app/api/stripe/capture/route.js');

const PI = 'pi_1';
function setup(order = {}, intent = {}) {
  globalThis.__admin = () => ({ error: null });
  world = {
    log: [], emails: [], stripe: [], charges: [], saved: {},
    order: {
      id: 'o1', order_number: 'BBS-10999', status: 'pending', payment_status: 'authorized', payment_method: 'credit_card', stripe_payment_intent_id: PI,
      customer_name: 'Sam', customer_email: 'c@example.com', delivery_preference: 'delivery', subtotal: 1110.23, delivery_fee: 140, tax: 162.53, processing_fee: 40.97, total: 1453.73,
      items: [{ product_name: 'Stair nosing', quantity: 1, line_total: 40 }], ...order,
    },
    intent: { id: PI, object: 'payment_intent', amount: 145373, amount_capturable: 145373, amount_received: 0, currency: 'cad', status: 'requires_capture', ...intent },
  };
}
async function press(body = { orderId: 'o1' }) {
  const res = await POST(new Request('https://bbs.test/api/stripe/capture', { method: 'POST', body: JSON.stringify(body) }));
  return { status: res.status, data: await res.json() };
}
const captures = () => world.stripe.filter((c) => c.method === 'POST');
const PATH = `/v1/payment_intents/${PI}/capture`;
const nothingTaken = () => assert.deepEqual([captures(), world.charges, world.emails, world.order?.payment_status === 'captured'], [[], [], [], false]);

test('the total equals the hold: the whole hold, no amount sent', async () => {
  setup();
  const r = await press();
  assert.deepEqual(captures(), [{ method: 'POST', path: PATH, body: {}, key: 'capture-pi_1-145373' }]);
  assert.deepEqual(r, { status: 200, data: { success: true, status: 'succeeded', amount_captured: 1453.73, partial: false, hold_amount: 1453.73, orderUpdated: true, emailSent: true } });
  assert.deepEqual(world.log, ['capture', 'row', 'email']);
});

test('the total is lower: exactly that many cents, and the email carries the lower total', async () => {
  setup({ subtotal: 1070.23, tax: 157.33, processing_fee: 39.66, total: 1407.22 });
  const r = await press();
  assert.deepEqual(captures(), [{ method: 'POST', path: PATH, body: { amount_to_capture: '140722' }, key: 'capture-pi_1-140722' }]);
  assert.deepEqual(r, { status: 200, data: { success: true, status: 'succeeded', amount_captured: 1407.22, partial: true, hold_amount: 1453.73, orderUpdated: true, emailSent: true } });
  assert.deepEqual(world.log, ['capture', 'row', 'email']);
  assert.deepEqual([world.order.payment_status, world.order.status], ['captured', 'confirmed']);
  assert.match(world.emails[0].htmlContent, /1,?407\.22/);
  assert.doesNotMatch(world.emails[0].htmlContent, /1,?453\.73/);
});

test('a total that is not exact in binary still lands on the cent', async () => {
  for (const [total, cents] of [[1367.56 + 39.66, 140722], [1.1 + 2.2, 330], [1128.35, 112835], ['1407.22', 140722]]) {
    setup({ total });
    await press();
    assert.deepEqual(world.charges, [cents], String(total));
  }
});

test('the total is higher, by a cent or by more: 409, nothing captured', async () => {
  for (const [total, said] of [[1453.74, '1453.74'], [1500, '1500.00']]) {
    setup({ total });
    const r = await press();
    assert.deepEqual([r.status, r.data.error], [409, `BBS-10999 now totals $${said} but the card hold is only $1453.73. The card was NOT charged.`]);
    nothingTaken();
  }
});

test('no usable total, or a hold that cannot be read: 409, nothing captured', async () => {
  for (const total of [null, undefined, 0, -5, 0.99, '', 'abc', '1,407.22', true, [1407.22]]) {
    setup({ total });
    const r = await press();
    assert.deepEqual([r.status, r.data.error], [409, 'BBS-10999 has no usable total. The card was NOT charged.'], JSON.stringify(total));
    nothingTaken();
  }
  setup({}, { amount_capturable: undefined });
  assert.equal((await press()).status, 409);
  nothingTaken();
});

test('not an admin, no such order, cancelled, already captured, no payment intent: refused before any Stripe call', async () => {
  const refused = async (order, status, body) => {
    setup(order);
    if (status === 401) globalThis.__admin = () => ({ error: json({ error: 'Authentication required' }, 401) });
    const r = await press(body);
    assert.equal(r.status, status, JSON.stringify(order));
    assert.deepEqual([world.stripe, world.log], [[], []]);
    return r.data.code;
  };
  await refused({}, 401);
  await refused({}, 404, { orderId: 'other' });
  assert.equal(await refused({ status: 'cancelled' }, 409), 'cancelled');
  assert.equal(await refused({ payment_status: 'captured' }, 409), 'already_captured');
  await refused({ stripe_payment_intent_id: null }, 400);
  await refused({}, 400, {});
});

test("nothing left to capture: Stripe's own error comes back, no row change, no email", async () => {
  for (const status of ['succeeded', 'canceled']) {
    setup({ total: 1407.22 }, { status, amount_capturable: 0 });
    const r = await press();
    assert.deepEqual(r, { status: 500, data: { error: `This PaymentIntent could not be captured because it has a status of ${status}.` } });
    assert.deepEqual([captures()[0].body, world.charges, world.log], [{}, [], ['capture']]);
  }
});

test('a payment intent with no order: the whole hold, as before', async () => {
  setup({ total: 1 });
  const r = await press({ paymentIntentId: PI });
  assert.deepEqual([world.stripe.length, world.stripe[0].method, world.stripe[0].body], [1, 'POST', {}]);
  assert.deepEqual(r.data, { success: true, status: 'succeeded', amount_captured: 1453.73, partial: false, hold_amount: 1453.73, orderUpdated: null, emailSent: null });
  assert.deepEqual(world.log, ['capture']);
});

test('pressed twice, one after the other or at the same moment: one charge', async () => {
  setup({ total: 1407.22 });
  assert.equal((await press()).status, 200);
  assert.equal((await press()).data.code, 'already_captured');
  assert.deepEqual([world.charges, world.emails.length], [[140722], 1]);

  setup({ total: 1407.22 });
  await Promise.all([press(), press()]);
  assert.deepEqual(world.charges, [140722]);
});

test('captureAmount: the table', () => {
  const hold = 145373;
  for (const [total, held, want] of [
    [1453.73, hold, { ok: true, cents: 145373, partial: false }],
    [1407.22, hold, { ok: true, cents: 140722, partial: true }],
    [1453.72, hold, { ok: true, cents: 145372, partial: true }],
    [1, hold, { ok: true, cents: 100, partial: true }],
    [1453.74, hold, { ok: false, reason: 'above_hold', cents: 145374 }],
    [0.99, hold, { ok: false, reason: 'no_total' }],
    [NaN, hold, { ok: false, reason: 'no_total' }],
    [Infinity, hold, { ok: false, reason: 'no_total' }],
    [undefined, hold, { ok: false, reason: 'no_total' }],
    [1407.22, 0, { ok: false, reason: 'no_hold' }],
    [1407.22, undefined, { ok: false, reason: 'no_hold' }],
  ]) assert.deepEqual(captureAmount(total, held), want, `${total} against ${held}`);
});
