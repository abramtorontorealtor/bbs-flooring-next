// An order link carries a key (Jan 2 2027): order numbers run in a row, so a number alone must not open a
// pay page or say anything about an order. Rules: lib/order-link.js. The real routes, email, price link page
// and checkout page run; the database, Stripe and the browser are stand-ins. No network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register, registerHooks } from 'node:module';
import React from 'react';
import { fakeRest, FAKE_ENV } from './fixtures/fake-rest.mjs';
import { mount } from './fixtures/drive-form.mjs';

Object.assign(process.env, FAKE_ENV, { STRIPE_SECRET_KEY: 'sk_test_none', NEXT_PUBLIC_SITE_URL: 'https://bbsflooring.ca' });
delete process.env.ORDER_LINK_SECRET;
register('./fixtures/jsx-hooks.mjs', import.meta.url);
const js = (code) => ({ url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true });
const SWAP = {
  '@/lib/api-auth': js('export const getSessionUser = async () => globalThis.__signedIn || null;'),
  '@tanstack/react-query': js('export const useQueryClient = () => ({}); export const useQuery = () => ({ data: [], isLoading: false, isFetching: false });'),
  sonner: js('export const toast = { error: (m) => globalThis.__toasts.push(m), success() {} };'),
};
registerHooks({ resolve: (spec, ctx, next) => SWAP[spec] || next(spec, ctx) });

const DAY = 864e5;
const LINE = 'Unable to resume this order. Please call us or start a new order.';
const { orderKey, keyMatches, BARE_LINK_CUTOFF } = await import('@/lib/order-link.js');
const { withoutOrderKey, resumePath } = await import('@/lib/order-link-address.js');
const resume = (await import('@/app/api/orders/resume/route.js')).POST;
const lookup = (await import('@/app/api/orders/lookup/route.js')).GET;
const checkout = (await import('@/app/api/stripe/checkout/route.js')).POST;
const mine = (await import('@/app/api/orders/mine/route.js')).GET;
const { sendAbandonedCartRecovery } = await import('@/lib/email.js');
const { default: PriceLinkPage } = await import('@/app/q/[code]/page.jsx');
const { default: CheckoutClient } = await import('@/components/CheckoutClient.jsx');

let world, stripeCalls, stripeFails;
globalThis.require = (name) => {
  assert.equal(name, 'stripe');
  return () => ({ checkout: { sessions: { create: async (args) => {
    if (stripeFails) throw new Error('No such customer: cus_secret');
    stripeCalls.push(args);
    return { url: 'https://pay.test/session' };
  } } } });
};
const ID = '1a1a1a1a-2b2b-4c3c-8d4d-5e5e5e5e5555';
const row = (over = {}) => ({
  id: ID, order_number: 'BBS-10999', customer_name: 'Sam', customer_email: 'sam@example.com', status: 'abandoned', payment_status: 'expired',
  payment_method: 'credit_card', delivery_preference: 'pickup', items: [{ product_id: 'p1', product_name: 'Oak', actual_sqft: 100, price_per_sqft: 5, line_total: 500 }],
  subtotal: 500, tax: 65, total: 581.39, created_at: new Date().toISOString(), ...over,
});
/** A database holding these orders: only the columns asked for, a uuid found in any case, and `.single()`
 *  gets one row or the error the real one gives. */
function db(...orders) {
  world = fakeRest({ orders });
  stripeCalls = []; stripeFails = false;
  const rest = world.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(input);
    if (url.searchParams.has('id')) url.searchParams.set('id', url.searchParams.get('id').toLowerCase());
    const res = await rest(url.href, init);
    if ((init.method || 'GET') !== 'GET') return res;
    const columns = (url.searchParams.get('select') || '*').split(',');
    const rows = (await res.json()).map((r) => (columns[0] === '*' ? r : Object.fromEntries(columns.map((c) => [c, r[c] ?? null]))));
    if (!/pgrst\.object/.test(new Headers(init.headers).get('accept') || '')) return Response.json(rows, { headers: { 'content-range': res.headers.get('content-range') } });
    return rows.length === 1 ? Response.json(rows[0]) : Response.json({ code: 'PGRST116', message: 'no rows' }, { status: 406 });
  };
}
let ips = 0;
const answer = async (res) => ({ status: res.status, body: await res.text(), retry: res.headers.get('retry-after') });
const askResume = async (body, ip = `10.0.0.${ips += 1}`) => answer(await resume(new Request('https://bbsflooring.ca/api/orders/resume', { method: 'POST', headers: { 'x-forwarded-for': ip }, body: JSON.stringify(body) })));
const askLookup = async (params, ip = `10.0.1.${ips += 1}`) => answer(await lookup(new Request(`https://bbsflooring.ca/api/orders/lookup?${new URLSearchParams(params)}`, { headers: { 'x-forwarded-for': ip } })));
const REFUSED = { status: 400, body: JSON.stringify({ error: LINE }), retry: null };
const OPENED = { status: 200, body: JSON.stringify({ checkoutUrl: 'https://pay.test/session' }), retry: null };
const UNKNOWN = { status: 404, body: JSON.stringify({ error: 'Order not found' }), retry: null };
const at = (t, when) => t.mock.timers.enable({ apis: ['Date'], now: Date.parse(when) });
const ago = (ms) => new Date(Date.now() - ms).toISOString();
const keyIn = (link) => new URL(link, 'https://bbsflooring.ca').searchParams.get('k');

test('the key: 32 safe characters, its own for every order, without the id in it, ORDER_LINK_SECRET first', () => {
  const a = orderKey({ id: ID });
  const b = orderKey({ id: ID.replace('5555', '5556') });
  assert.match(a, /^[A-Za-z0-9_-]{32}$/);
  assert.notEqual(a, b);
  assert.ok(!a.includes(ID) && !a.includes(ID.slice(0, 8)));
  assert.ok(keyMatches({ id: ID }, a));
  for (const wrong of [b, '', null, undefined, a.slice(1), `${a}x`, a.toLowerCase(), 'é'.repeat(16), [a], { k: a }, 5]) assert.equal(keyMatches({ id: ID }, wrong), false, String(wrong));
  process.env.ORDER_LINK_SECRET = 'another';
  try { assert.notEqual(orderKey({ id: ID }), a); } finally { delete process.env.ORDER_LINK_SECRET; }
  const { SUPABASE_SERVICE_ROLE_KEY: kept } = process.env;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  try { assert.throws(() => orderKey({ id: ID }), /no secret/); } finally { process.env.SUPABASE_SERVICE_ROLE_KEY = kept; }
  assert.throws(() => orderKey({ order_number: 'BBS-10999' }), /no id/);
});

test('resume with the right key: opens at any age, and the order waits for its payment again', async (t) => {
  at(t, '2027-06-01T12:00:00Z');
  for (const age of [0, 29 * DAY, 400 * DAY]) {
    db(row({ created_at: ago(age) }));
    assert.deepEqual(await askResume({ orderNumber: 'BBS-10999', k: orderKey({ id: ID }) }), OPENED, `${age / DAY} days`);
    assert.deepEqual([world.tables.orders[0].status, world.tables.orders[0].payment_status], ['awaiting_payment', 'awaiting_payment']);
  }
});

test('resume without the right key: only an order from before the cutoff, under 30 days old', async (t) => {
  assert.equal(BARE_LINK_CUTOFF, '2027-01-05T00:00:00Z');
  at(t, '2027-01-20T12:00:00Z');
  const other = orderKey({ id: 'another-order' });
  for (const k of [undefined, '', other]) {
    for (const [created_at, want] of [[ago(29 * DAY), OPENED], [ago(31 * DAY), REFUSED], ['2027-01-04T23:59:59Z', OPENED], ['2027-01-05T00:00:00Z', REFUSED], [ago(0), REFUSED], [null, REFUSED]]) {
      db(row({ created_at }));
      assert.deepEqual(await askResume({ orderNumber: 'BBS-10999', k }), want, `${created_at} k=${k}`);
      if (want === REFUSED) assert.deepEqual([world.writes, stripeCalls.length], [0, 0], 'refused: nothing written, no pay page');
    }
  }
  t.mock.timers.setTime(Date.parse('2027-02-03T23:59:58Z'));
  db(row({ created_at: '2027-01-04T23:59:59Z' }));
  assert.deepEqual(await askResume({ orderNumber: 'BBS-10999' }), OPENED, 'one second short of 30 days');
  t.mock.timers.setTime(Date.parse('2027-02-04T00:00:00Z'));
  assert.deepEqual(await askResume({ orderNumber: 'BBS-10999' }), REFUSED, 'from Feb 4 no bare number opens');
});

test('resume: every refusal is the same answer, byte for byte', async (t) => {
  at(t, '2027-01-20T12:00:00Z');
  const k = orderKey({ id: ID });
  db(row());
  const unknown = await askResume({ orderNumber: 'BBS-10998', k });
  assert.deepEqual(unknown, REFUSED);
  assert.deepEqual(await askResume({ orderNumber: 'BBS-10999', k: 'x'.repeat(32) }), unknown);
  assert.deepEqual(await askResume({ orderNumber: 'BBS-10999' }), unknown);
  for (const status of ['paid', 'confirmed', 'cancelled', 'delivered', 'pending_payment']) {
    db(row({ status }));
    assert.deepEqual(await askResume({ orderNumber: 'BBS-10999', k }), unknown, `${status}, right key`);
    db(row({ status, created_at: ago(20 * DAY) }));
    assert.deepEqual(await askResume({ orderNumber: 'BBS-10999' }), unknown, `${status}, old bare link`);
  }
  db(row({ payment_method: 'etransfer', created_at: ago(20 * DAY) }));
  assert.deepEqual(await askResume({ orderNumber: 'BBS-10999' }), unknown, 'e-transfer, no key');
  const withKey = await askResume({ orderNumber: 'BBS-10999', k });
  assert.equal(withKey.status, 400);
  assert.match(withKey.body, /^\{"error":"Only credit card orders can be resumed online\./);
});

test('resume: an error inside is logged, and the caller gets the plain line', async (t) => {
  const logged = t.mock.method(console, 'error', () => {});
  db(row()); stripeFails = true;
  assert.deepEqual(await askResume({ orderNumber: 'BBS-10999', k: orderKey({ id: ID }) }), { ...REFUSED, status: 500 });
  assert.match(String(logged.mock.calls[0].arguments[1]), /cus_secret/);
});

test('resume: the 6th call from one IP in 15 minutes is 429, before the database', async () => {
  db(row());
  for (let i = 1; i <= 5; i += 1) assert.equal((await askResume({ orderNumber: `BBS-1000${i}` }, '9.9.9.9')).status, 400, `call ${i}`);
  globalThis.fetch = () => { throw new Error('the database was asked'); };
  const sixth = await askResume({ orderNumber: 'BBS-10999', k: orderKey({ id: ID }) }, '9.9.9.9');
  assert.deepEqual([sixth.status, sixth.body], [429, REFUSED.body]);
  assert.ok(Number(sixth.retry) > 0 && Number(sixth.retry) <= 900, sixth.retry);
});

test('lookup: the right key as before; no key only before the cutoff and under 48 hours; else an unknown number', async (t) => {
  at(t, '2027-01-06T00:00:00Z');
  const k = orderKey({ id: ID });
  const ask = (extra) => askLookup({ order_number: 'BBS-10999', ...extra });
  db(row({ payment_status: 'authorized', created_at: ago(DAY / 2) }));
  const full = await ask({ k });
  assert.equal(full.status, 200);
  assert.deepEqual(JSON.parse(full.body).order, {
    order_number: 'BBS-10999', delivery_preference: 'pickup', payment_method: 'credit_card', status: 'abandoned', payment_status: 'authorized', pickup_address: null, paid: true,
    created_at: ago(DAY / 2), supplies_only: false,
    analytics: { value: 581.39, tax: 65, subtotal: 500, payment_method: 'credit_card', item_count: 1, items: [{ item_id: 'p1', item_name: 'Oak', price: 5, quantity: 100 }] },
  }, 'the same fields as before, and never the id');
  assert.deepEqual(await ask({ k: 'x'.repeat(32) }), UNKNOWN, 'a wrong key');
  assert.deepEqual(await ask(), UNKNOWN, 'no key, made after the cutoff');
  assert.deepEqual(await askLookup({ order_number: 'BBS-10998', k }), UNKNOWN, 'a number that does not exist');
  for (const [hours, status] of [[36, 200], [47.9, 200], [48, 404], [31 * 24, 404]]) {
    db(row({ created_at: ago(hours * 36e5) }));
    assert.equal((await ask()).status, status, `no key, ${hours} h old`);
    assert.equal((await ask({ k })).status, 200, `right key, ${hours} h old`);
    assert.deepEqual(await ask({ k: 'nope' }), UNKNOWN, `wrong key, ${hours} h old`);
  }
});

test('lookup: 30 calls in 15 minutes, the 31st is 429', async () => {
  db();
  for (let i = 1; i <= 30; i += 1) assert.equal((await askLookup({ order_number: 'BBS-1' }, '9.9.9.8')).status, 404, `call ${i}`);
  const last = await askLookup({ order_number: 'BBS-1' }, '9.9.9.8');
  assert.equal(last.status, 429);
  assert.ok(Number(last.retry) > 0 && Number(last.retry) <= 900);
});

test('every link we build carries the key of its own order: both Stripe pages, the email, the price link page', async () => {
  const good = (link, name) => {
    const url = new URL(link, 'https://bbsflooring.ca');
    assert.deepEqual([url.origin, url.pathname], ['https://bbsflooring.ca', '/checkout']);
    assert.equal(url.searchParams.get(name), 'BBS-10999');
    assert.ok(keyMatches({ id: ID }, keyIn(link)), link);
    assert.ok(!link.toLowerCase().includes(ID), 'never the id');
  };
  db(row());
  await askResume({ orderNumber: 'BBS-10999', k: orderKey({ id: ID }) });
  // Postgres finds a uuid in any case; the key must still be the row's own.
  const first = await checkout(new Request('https://bbsflooring.ca/api/stripe/checkout', { method: 'POST', body: JSON.stringify({ orderId: ID.toUpperCase() }) }));
  assert.equal(first.status, 200);
  assert.equal(stripeCalls.length, 2);
  for (const call of stripeCalls) { good(call.success_url, 'order_number'); assert.match(call.success_url, /payment_success=true/); good(call.cancel_url, 'resume_order'); }

  await sendAbandonedCartRecovery({ order: row() });
  const [href] = world.emails[0].htmlContent.match(/https:\/\/bbsflooring\.ca\/checkout[^"]*/g);
  good(href, 'resume_order');

  const code = 'K7M2QX4P9TRA';
  db(row());
  world.tables.price_links = [{ id: 'pl1', code, status: 'open', customer_name: 'Sam', held_to: '2999-01-01', order_id: ID, order_number: 'BBS-10999', subtotal: 500, lines: [] }];
  const { renderToStaticMarkup } = await import('react-dom/server');
  const html = renderToStaticMarkup(await PriceLinkPage({ params: Promise.resolve({ code }) }));
  good(html.match(/href="(\/checkout[^"]*)"/)[1].replaceAll('&amp;', '&'), 'resume_order');

  const page = readFileSync(new URL('../components/AccountDashboardClient.jsx', import.meta.url), 'utf8');
  assert.ok(page.includes('href={resumePath(order.order_number, order.resume_key)}'));
  good(resumePath('BBS-10999', orderKey({ id: ID })), 'resume_order');
});

test('my orders: a key with each unpaid card order of the signed-in address, and nobody else\'s', async () => {
  db(row(), row({ id: 'paid-1', order_number: 'BBS-2', status: 'paid' }), row({ id: 'et-1', order_number: 'BBS-3', payment_method: 'etransfer', status: 'awaiting_payment' }), row({ id: 'x-1', order_number: 'BBS-4', customer_email: 'other@example.com' }));
  globalThis.__signedIn = { email: 'sam@example.com' };
  const { orders } = await (await mine()).json();
  assert.deepEqual(orders.map((o) => [o.order_number, o.resume_key || null]).sort(), [['BBS-10999', orderKey({ id: ID })], ['BBS-2', null], ['BBS-3', null]]);
  globalThis.__signedIn = null;
  assert.equal((await mine()).status, 401);
});

test('taking the key out of an address keeps the rest as it was written', () => {
  for (const [from, to] of [
    ['/checkout?resume_order=BBS-10999&k=abc', '/checkout?resume_order=BBS-10999'],
    ['/checkout?utm_source=brevo&utm_campaign=a%20b+c&resume_order=%23BBS-1&k=abc&gclid=Cj0-_x#top', '/checkout?utm_source=brevo&utm_campaign=a%20b+c&resume_order=%23BBS-1&gclid=Cj0-_x#top'],
    ['https://bbsflooring.ca/checkout?k=abc', 'https://bbsflooring.ca/checkout'],
    ['/checkout?k=1&k=2&kk=3&sk=4', '/checkout?kk=3&sk=4'],
    ['/checkout', '/checkout'],
  ]) assert.equal(withoutOrderKey(from), to);
});

/** The checkout page opened at an address. `patched` = Next is listening to history already. */
function openPage(search, { store = {}, patched = true, reply } = {}) {
  const calls = [];
  const state = { __NA: true };
  const loc = { pathname: '/checkout', hash: '', search };
  Object.defineProperty(loc, 'href', { get: () => `https://bbsflooring.ca/checkout${loc.search}`, set: (v) => { calls.push({ went: v }); } });
  const storage = { getItem: (key) => store[key] ?? null, setItem: (key, v) => { store[key] = v; }, removeItem: (key) => { delete store[key]; } };
  let app;
  const history = { state, replaceState: (next, _t, url) => {
    history.state = next || (patched ? { __NA: true } : null);
    loc.search = url.includes('?') ? url.slice(url.indexOf('?')) : '';
    globalThis.__testSearch = loc.search; // Next hands useSearchParams the new address
    queueMicrotask(() => app?.renderAgain());
  } };
  globalThis.__testSearch = search;
  globalThis.__toasts = [];
  Object.assign(globalThis, { sessionStorage: storage, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, document: { addEventListener() {}, removeEventListener() {}, cookie: '', referrer: '' } });
  globalThis.window = { location: loc, history, sessionStorage: storage, localStorage: globalThis.localStorage, addEventListener() {}, removeEventListener() {}, scrollTo() {}, innerHeight: 800 };
  globalThis.fetch = async (url, init) => { calls.push({ url, body: init?.body && JSON.parse(init.body) }); return Response.json(reply(url), { status: 200 }); };
  app = mount(CheckoutClient);
  app.renderAgain();
  return { app, loc, history, calls, store, close: () => { delete globalThis.window; delete globalThis.document; delete globalThis.__testSearch; } };
}
const settle = async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => { setImmediate(r); }); };

test('the page after a payment: asks with the key, 6 times at most, and the key leaves the address', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const patched of [true, false]) {
    const p = openPage('?payment_success=true&order_number=BBS-10999&k=KEY_1&gclid=g1', { patched, reply: () => ({ order: { order_number: 'BBS-10999', paid: false, payment_status: 'awaiting_payment', delivery_preference: 'pickup' } }) });
    try {
      for (let i = 0; i < 10; i += 1) { await settle(); t.mock.timers.tick(15000); }
      await settle();
      const asked = p.calls.filter((c) => c.url?.startsWith('/api/orders/lookup'));
      assert.deepEqual(asked.map((c) => c.url), Array(6).fill('/api/orders/lookup?order_number=BBS-10999&k=KEY_1'));
      assert.equal(p.loc.search, '?payment_success=true&order_number=BBS-10999&gclid=g1');
      assert.deepEqual(p.history.state, { __NA: true }, 'Next keeps its state, so Back works');
    } finally { p.close(); }
  }
});

test('the page of a recovery link: the button sends the key, also after a reload, never for another order', async () => {
  const press = async (search, store, reply = { checkoutUrl: 'https://pay.test/session' }) => {
    const p = openPage(search, { store, reply: () => reply });
    try {
      await p.app.find((x) => x.onClick && JSON.stringify(x.children ?? '').includes('Complete Payment')).onClick();
      await settle();
      return { ...p, sent: p.calls.find((c) => c.url === '/api/orders/resume')?.body, toasts: globalThis.__toasts };
    } finally { p.close(); }
  };
  const store = {};
  const first = await press('?utm_source=email&resume_order=BBS-10999&k=KEY_1', store);
  assert.deepEqual(first.sent, { orderNumber: 'BBS-10999', k: 'KEY_1' });
  assert.equal(first.loc.search, '?utm_source=email&resume_order=BBS-10999&k=KEY_1', 'this screen keeps the key: a copied or forwarded link still opens');
  assert.deepEqual(first.calls.at(-1), { went: 'https://pay.test/session' });
  assert.deepEqual((await press(first.loc.search, {})).sent, { orderNumber: 'BBS-10999', k: 'KEY_1' }, 'the same address in another browser');
  assert.deepEqual((await press('?utm_source=email&resume_order=BBS-10999', store)).sent, { orderNumber: 'BBS-10999', k: 'KEY_1' }, 'an address without it: this tab kept it');
  assert.deepEqual((await press('?resume_order=BBS-10998', store)).sent, { orderNumber: 'BBS-10998' });
  assert.deepEqual((await press('?resume_order=BBS-10999', {})).sent, { orderNumber: 'BBS-10999' }, 'an old link');
  assert.deepEqual((await press('?resume_order=BBS-10999', {}, { error: LINE })).toasts, [LINE]);
});

test('the saved checkout lead never holds the key', () => {
  const page = readFileSync(new URL('../components/CheckoutClient.jsx', import.meta.url), 'utf8');
  assert.ok(page.includes('pageUrl: withoutOrderKey(window.location.href)'));
  assert.equal(page.match(/location\.(href|search)(?! = )/g).length, 1, 'the only place that reads the address');
});

const payFirst = async () => answer(await checkout(new Request('https://bbsflooring.ca/api/stripe/checkout', { method: 'POST', body: JSON.stringify({ orderId: ID }) })));
const payAgain = () => askResume({ orderNumber: 'BBS-10999', k: orderKey({ id: ID }) });

test('a resumed order opens the very same Stripe session as its first checkout', async (t) => {
  at(t, '2027-01-20T12:00:00Z');
  db(row({ customer_name: 'Sam Lee', shipping_city: 'Markham', shipping_postal_code: 'L3P 3B2' }));
  await payFirst();
  await payAgain();
  const [first, again] = stripeCalls;
  assert.deepEqual(again, first);
  const { success_url: _s, cancel_url: _c, line_items: [line], payment_intent_data: pi, ...rest } = first;
  assert.deepEqual([line.price_data.unit_amount, line.price_data.currency, line.quantity], [58139, 'cad', 1]);
  assert.deepEqual([pi.capture_method, pi.statement_descriptor, pi.statement_descriptor_suffix], ['manual', 'BBS FLOORING', 'BBS-10999']);
  assert.deepEqual(pi.metadata, { order_id: ID, order_number: 'BBS-10999', customer_name: 'Sam Lee', shipping_city: 'Markham', shipping_postal_code: 'L3P 3B2' });
  assert.deepEqual([rest.billing_address_collection, rest.payment_method_options.card.request_three_d_secure, rest.customer_email, rest.metadata], ['required', 'automatic', 'sam@example.com', { order_id: ID, order_number: 'BBS-10999' }]);
  assert.equal(rest.expires_at, Date.parse('2027-01-20T13:00:00Z') / 1000, '60 minutes');
});

test('the checks of a first checkout hold for a resumed one: the plain line, no pay page, the order untouched', async () => {
  const soon = (n) => Array.from({ length: n }, (_, i) => row({ id: `o${i}`, order_number: `BBS-${i}` }));
  for (const [orders, words, status] of [
    [[row(), ...soon(2)], /^\{"error":"Too many orders from this email/, 429],
    [[row({ total: 9.99 })], /^\{"error":"Minimum order amount for credit card is \$10\. /, 400],
    [[row({ total: null })], /^\{"error":"Order total is invalid\./, 400],
  ]) {
    db(...orders);
    assert.deepEqual(await payAgain(), REFUSED);
    const first = await payFirst();
    assert.equal(first.status, status);
    assert.match(first.body, words);
    assert.deepEqual([stripeCalls.length, world.writes, world.tables.orders[0].status], [0, 0, 'abandoned']);
  }
  db(row(), ...soon(1));
  assert.deepEqual(await payAgain(), OPENED, 'two orders this hour is fine');
});
