// Booking a measurement from a finished quote (Dec 27 2026): the customer gets no second quote email,
// the shop keeps one record with its cost lines and is still told, and no contact details sit in an
// address. The real POST /api/quotes/send, emails and alert run; the network and the cookie jar are
// stand-ins, so what is asserted is what would have left the building. Run: npm test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register, registerHooks } from 'node:module';
import { cleanQuoteAddress, quoteBookingHref, readQuoteHandoff } from '../lib/quote-handoff.js';

Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: 'https://db.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service',
  BREVO_API_KEY: 'x', TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_CHAT_ID: '1',
});
register('./fixtures/jsx-hooks.mjs', import.meta.url);
const cookieJar = `data:text/javascript,${encodeURIComponent('export const cookies = async () => ({ getAll: () => globalThis.__testCookies || [] });')}`;
registerHooks({ resolve: (spec, ctx, next) => (spec === 'next/headers' ? { url: cookieJar, shortCircuit: true } : next(spec, ctx)) });

let world;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
/** quotes rows that pass the eq. filters of a PostgREST address */
const pick = (url) => world.quotes.filter((row) => [...url.searchParams].every(([k, v]) => !v.startsWith('eq.') || String(row[k]) === v.slice(3)));
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url || input);
  const body = init.body ? JSON.parse(init.body) : null;
  if (url.host === 'api.brevo.com') { world.emails.push(body); return json({ messageId: 'm' }, 201); }
  if (url.host === 'api.telegram.org') { world.alerts.push(body.text); return json({ ok: true }); }
  if (url.host !== 'db.test') throw new Error(`no network in tests: ${url.host}`);
  if (url.pathname === '/auth/v1/user') return json({ id: 'u1', email: 't@example.com', aud: 'authenticated' });
  const table = url.pathname.replace('/rest/v1/', '');
  if (table === 'quotes') {
    if (world.dbDown) return json({ message: 'down' }, 500);
    if (init.method === 'POST') {
      const row = { id: `00000000-0000-4000-8000-00000000000${world.quotes.length + 1}`, created_at: new Date().toISOString(), ...(Array.isArray(body) ? body[0] : body) };
      world.quotes.push(row);
      return json(row, 201);
    }
    if (init.method === 'PATCH') { world.updates.push(body); pick(url).forEach((r) => Object.assign(r, body)); return json([]); }
    return json(pick(url).reverse());
  }
  if (table === 'products') return json([{ id: 'p1', brand: 'Northernest', price_per_sqft: 4.99, sale_price_per_sqft: null, is_on_sale: false, is_clearance: false, hide_price: false, has_variants: false, variants_json: null }]);
  if (table === 'users' && url.searchParams.get('select') === 'role') return json([{ role: world.role }]);
  return json([]);
};
const { POST } = await import('@/app/api/quotes/send/route.js');
let shopper = 0; // one IP each: the route takes 5 per IP (tests/quote-send-guard.test.mjs)

const CUSTOMER = 'c@example.com';
function fresh(role = null) {
  world = { emails: [], alerts: [], quotes: [], updates: [], role, dbDown: false };
  const session = { access_token: 'a.b.c', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u1' } };
  globalThis.__testCookies = role ? [{ name: 'sb-db-auth-token', value: JSON.stringify(session) }] : [];
}
async function send(body) {
  world.emails = []; world.alerts = [];
  const res = await POST(new Request('https://bbsflooring.ca/api/quotes/send', { method: 'POST', headers: { 'x-forwarded-for': `shopper-${++shopper}` }, body: JSON.stringify(body) }));
  assert.equal(res.status, 200);
  const to = (mine) => world.emails.filter((m) => (m.to[0].email === CUSTOMER) === mine);
  return { data: await res.json(), toCustomer: to(true), toShop: to(false), alerts: world.alerts };
}

/** 500 sq ft with install and carpet removal, as the calculator builds it. */
const quote = (over = {}) => ({
  product_id: 'p1', product_name: 'Oak Natural', square_footage: 500, price_per_sqft: 4.99, removal_type: 'carpet', removal_cost: 500,
  needs_baseboards: false, baseboard_cost: 0, needs_shoe_moulding: false, shoe_moulding_cost: 0, flooring_cost: 2495, installation_cost: 1000,
  install_method: 'floating_house', delivery_cost: 200, subtotal: 4195, tax: 545.35, total: 4740.35,
  customer_name: 'Sam', customer_email: CUSTOMER, customer_phone: '6470000000', ...over,
});
const trade = (over = {}) => quote({ price_per_sqft: 4.69, flooring_cost: 2345, subtotal: 4045, tax: 525.85, total: 4570.85, trade_price: { unit: 4.69, regular: 4.99 }, ...over });
const booked = (q) => ({ ...q, customer_name: 'Sam', customer_email: CUSTOMER, customer_phone: '6470000000', customer_address: '1 Test St', preferred_date: '2027-01-12', preferred_time: '11:00 AM', notes: 'Ring the bell' });
/** What an old ?quote= address held. */
const bare = (q) => Object.fromEntries(['product_id', 'product_name', 'square_footage', 'total', 'trade_price'].map((k) => [k, q[k]]));
const LINES = ['flooring_cost', 'installation_cost', 'removal_cost', 'delivery_cost', 'subtotal', 'tax', 'total'];

function assertShopTold(r, q) {
  assert.equal(r.toCustomer.length, 0, 'no quote email to the customer');
  assert.equal(r.toShop.length, 1);
  assert.equal(r.alerts.length, 1);
  assert.match(r.toShop[0].htmlContent, new RegExp(`Subtotal</td><td[^>]*>\\$${q.subtotal.toFixed(2)}`));
  assert.match(r.toShop[0].htmlContent, new RegExp(`HST \\(13%\\)</td><td[^>]*>\\$${q.tax.toFixed(2)}`));
  assert.match(r.alerts[0], /Install: .*@ \$2\.00\/sqft = \$1000\.00/);
  assert.match(r.alerts[0], /Removal: Carpet/);
  assert.match(r.alerts[0], /Preferred: 2027-01-12 @ 11:00 AM/);
  assert.match(r.alerts[0], /1 Test St/);
  assert.match(r.alerts[0], /Ring the bell/);
  assert.doesNotMatch(r.alerts[0] + r.toShop[0].htmlContent, /\$0\.00/);
  assert.doesNotMatch(r.alerts[0], /none/);
  assert.equal(r.data.quoteId, null);
}

test('unlock is as it was: one row, the customer email, the shop email, the alert, the id', async () => {
  fresh();
  const r = await send({ quote: quote(), is_member: false });
  assert.deepEqual([r.toCustomer.length, r.toShop.length, r.alerts.length, world.quotes.length], [1, 1, 1, 1]);
  assert.equal(r.data.emailSent, true);
  assert.equal(r.data.quoteId, world.quotes[0].id);
});

test('(i) guest who unlocked: the booking goes on the saved row, the customer is not emailed', async () => {
  fresh();
  const { data } = await send({ quote: quote() });
  const line = '💳 Financing requested Dec 27, 2026: tapped Apply';
  Object.assign(world.quotes[0], { notes: line, lead_status: 'new' });
  const before = { ...world.quotes[0] };

  const r = await send({ quote: booked(quote()), quote_id: data.quoteId, is_member: false });
  assertShopTold(r, quote());
  assert.equal(world.quotes.length, 1, 'no second row');
  assert.deepEqual(world.quotes[0], { ...before, customer_address: '1 Test St', preferred_date: '2027-01-12', preferred_time: '11:00 AM', notes: `${line}\nRing the bell` });

  await send({ quote: booked(quote()), quote_id: data.quoteId });
  assert.equal(world.quotes[0].notes, `${line}\nRing the bell`, 'sent twice, noted once');
});

test('(i) a missing, bad or foreign id: found by email, floor, size and total, else saved with its lines', async () => {
  for (const quote_id of [undefined, null, 'x', 42, { a: 1 }, '11111111-1111-4111-8111-111111111111']) {
    fresh();
    await send({ quote: quote() });
    assertShopTold(await send({ quote: booked(quote()), quote_id }), quote());
    assert.equal(world.quotes.length, 1, String(quote_id));
    assert.equal(world.quotes[0].preferred_date, '2027-01-12');
  }
  // The id of another quote: that row is left alone and the booked one gets a full row of its own.
  fresh();
  const { data } = await send({ quote: quote({ product_name: 'Maple', customer_email: 'other@example.com' }) });
  const other = { ...world.quotes[0] };
  assertShopTold(await send({ quote: booked(quote()), quote_id: data.quoteId }), quote());
  assert.deepEqual(world.quotes[0], other);
  assert.equal(world.quotes[1].subtotal, 4195);
});

test('(ii) signed-in shopper: one row is created with every cost line, the shop is told, the customer is not emailed', async () => {
  fresh('member');
  const r = await send({ quote: booked(quote({ customer_name: '', customer_email: '', customer_phone: '' })) });
  assertShopTold(r, quote());
  assert.equal(world.quotes.length, 1);
  for (const k of LINES) assert.equal(world.quotes[0][k], quote()[k], k);
  assert.equal(world.quotes[0].customer_email, CUSTOMER);
});

test('trade price at the booking step: same check, same line to the shop', async () => {
  const applied = /TRADE PRICE ALREADY IN THIS QUOTE: \$4\.99 → \$4\.69\/sqft\. Do not take it off again\./;
  for (const [role, line] of [['trade', applied], ['member', /TRADE PRICE NOT CONFIRMED/], [null, /TRADE PRICE NOT CONFIRMED/]]) {
    for (const unlockedFirst of [true, false]) {
      fresh(role);
      const id = unlockedFirst ? (await send({ quote: trade() })).data.quoteId : undefined;
      const r = await send({ quote: booked(trade()), quote_id: id, is_member: false });
      assertShopTold(r, trade());
      assert.match(r.alerts[0], line, `${role}, ${unlockedFirst}`);
      assert.match(r.toShop[0].htmlContent, line);
      assert.equal(world.quotes.length, 1);
      assert.equal(world.quotes[0].is_member, role === 'trade');
    }
  }
});

test('an old ?quote= address (total only): joins the saved quote, or writes and sends nothing with zeros in it', async () => {
  fresh();
  await send({ quote: quote() });
  const r = await send({ quote: booked(bare(quote())), is_member: false });
  assert.equal(r.toCustomer.length, 0);
  assert.equal(world.quotes.length, 1);
  assert.match(r.toShop[0].htmlContent, /\$4195\.00/);
  assert.match(r.alerts[0], /Removal: Carpet/);
  assert.doesNotMatch(r.alerts[0], /\$0\.00|none/);

  fresh();
  const none = await send({ quote: booked(bare(quote())) });
  assert.deepEqual([none.data.success, world.quotes.length, world.emails.length, none.alerts.length], [true, 0, 0, 0]);

  // A trade price in it is still checked and still told.
  fresh('trade');
  const t = await send({ quote: booked(bare(trade())) });
  assert.deepEqual([world.quotes.length, world.emails.length, t.alerts.length], [0, 0, 1]);
  assert.match(t.alerts[0], /TRADE PRICE ALREADY IN THIS QUOTE/);
  assert.doesNotMatch(t.alerts[0], /\$0\.00|none/);
});

test('database down at the booking step: the shop still hears the full quote, the customer gets nothing', async () => {
  fresh();
  world.dbDown = true;
  assertShopTold(await send({ quote: booked(quote()), quote_id: '11111111-1111-4111-8111-111111111111' }), quote());
});

// ---- the hand-off from the calculator to the booking page ----

function browser(address = 'https://bbsflooring.ca/quote-calculator') {
  const store = new Map();
  globalThis.window = {
    location: { href: address },
    history: { replaceState: (_s, _t, to) => { window.location.href = new URL(to, address).href; } },
    sessionStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { if (window.full) throw new Error('blocked'); store.set(k, v); } },
  };
}
const open = (href) => readQuoteHandoff(new URL(href, 'https://bbsflooring.ca').searchParams);
const PERSONAL = /Sam|example\.com|%40|@|647|0000000/;

test('hand-off: nothing personal in the address, everything on the other side', () => {
  browser();
  const id = '22222222-2222-4222-8222-222222222222';
  const href = quoteBookingHref('/quote-booking', { quote: quote(), quoteId: id, estimate: 4740.35 });
  assert.match(href, /^\/quote-booking\?product=Oak\+Natural&sqft=500&estimate=4740\.35&quote_ref=[\w-]+$/);
  assert.doesNotMatch(href.replace(/quote_ref=.*/, ''), PERSONAL);
  assert.doesNotMatch(href, new RegExp(id));
  const got = open(href);
  assert.deepEqual([got.quote, got.quoteId, got.estimate], [quote(), id, 4740.35]);

  // (iii) planner, account page, plain visit, another quote's ref: no quote, so no second send.
  for (const other of ['/quote-booking', '/quote-booking?product=oak&sqft=500&estimate=4740.35', '/quote-booking?quote_ref=else']) {
    assert.deepEqual(open(other), { quote: {}, quoteId: null, estimate: null });
  }
  window.full = true;
  const plain = quoteBookingHref('/quote-booking', { quote: quote(), quoteId: id, estimate: 4740.35 });
  assert.equal(plain, '/quote-booking?product=Oak+Natural&sqft=500&estimate=4740.35', 'storage blocked: still a working page');
});

test('hand-off: an old address still works, is cleaned, and survives a reload', () => {
  const old = { ...bare(quote()), customer_name: 'Sam', customer_email: CUSTOMER, customer_phone: '6470000000' };
  browser(`https://bbsflooring.ca/quote-booking?quote=${encodeURIComponent(JSON.stringify(old))}&service=installation`);
  const got = open(window.location.href);
  assert.equal(got.quote.customer_email, CUSTOMER);
  assert.equal(got.estimate, 4740.35);
  cleanQuoteAddress(got);
  assert.match(window.location.href, /\/quote-booking\?service=installation&quote_ref=[\w-]+$/);
  assert.deepEqual(open(window.location.href).quote, got.quote);
  for (const junk of ['x', '%7B', 'null', '5', '%E0']) assert.deepEqual(open(`/quote-booking?quote=${junk}`).quote, {});
});
