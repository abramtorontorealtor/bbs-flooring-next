// A quote is marked trade by the server, never on the browser's word (Dec 25 2026). Run: npm test.
// First the check itself (lib/trade/quote-price.js), then the real POST /api/quotes/send with the
// real session, email and Telegram code: only the cookie jar and the network are stand-ins, so
// what is asserted is what would have left the building.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register, registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { confirmQuoteTrade, tradeQuoteAdminLine } from '../lib/trade/quote-price.js';
import { tradePricer } from '../lib/trade/shown-price.js';

const floor = (over = {}) => ({
  id: 'p1', brand: 'Northernest', price_per_sqft: 4.99, sale_price_per_sqft: null, is_on_sale: false,
  is_clearance: false, hide_price: false, has_variants: false, variants_json: null, ...over,
});
const claim = (over = {}) => ({ product_id: 'p1', square_footage: 500, price_per_sqft: 4.69, flooring_cost: 2345, trade_price: { unit: 4.69, regular: 4.99 }, ...over });
const check = (over = {}) => confirmQuoteTrade({ quote: claim(), product: floor(), sessionTrade: true, ...over });

test('check: no trade price claimed = null, whoever sends it', () => {
  for (const quote of [null, {}, { trade_price: null }, { trade_price: 'yes' }]) {
    assert.equal(confirmQuoteTrade({ quote, product: floor(), sessionTrade: true }), null);
  }
});

test("check: confirmed only for a signed-in trade account, on the floor's own trade price", () => {
  assert.deepEqual(check(), { applied: true, unit: 4.69, regular: 4.99 });
  assert.equal(check({ quote: claim({ price_per_sqft: undefined, flooring_cost: undefined }) }).applied, true, 'the booking link sends the total only');
  for (const sessionTrade of [false, undefined, 'true', 1]) assert.equal(check({ sessionTrade }).reason, 'NOT_TRADE');
  assert.equal(check({ product: null }).reason, 'NO_PRODUCT');
  for (const over of [{ is_clearance: true }, { is_on_sale: true }, { sale_price_per_sqft: 4.49 }, { hide_price: true }, { brand: 'Vidar' }, { price_per_sqft: 5.49 }]) {
    assert.equal(check({ product: floor(over) }).reason, 'NO_TRADE_PRICE', JSON.stringify(over));
  }
  assert.equal(check({ quote: claim({ trade_price: { unit: 3.99, regular: 4.99 } }) }).reason, 'PRICE_CHANGED');
  assert.equal(check({ quote: claim({ price_per_sqft: 3.99 }) }).reason, 'PRICE_MISMATCH');
  assert.equal(check({ quote: claim({ flooring_cost: 1000 }) }).reason, 'COST_MISMATCH');
  for (const trade_price of [{}, { unit: 'x', regular: 4.99 }]) assert.equal(check({ quote: claim({ trade_price }) }).reason, 'BAD_CLAIM');
});

test('check: a floor sold by option, which this calculator does quote at the trade price', () => {
  const p = floor({ has_variants: true, variants_json: [{ sku: 'A', price_per_sqft: 4.99, in_stock: true }, { sku: 'B', price_per_sqft: 5.49, in_stock: true }] });
  const shown = tradePricer({ p1: p }).at(p, 4.99);
  assert.deepEqual(check({ product: p, quote: claim({ trade_price: shown }) }), { applied: true, unit: 4.69, regular: 4.99 });
  const onSale = { ...p, variants_json: [{ sku: 'A', price_per_sqft: 4.99, on_sale: true, sale_price: 4.49, in_stock: true }] };
  assert.equal(check({ product: onSale }).reason, 'NO_TRADE_PRICE');
});

test('check: the words the owner reads', () => {
  assert.equal(tradeQuoteAdminLine(null), '');
  assert.equal(tradeQuoteAdminLine(check()), '🛠 TRADE PRICE ALREADY IN THIS QUOTE: $4.99 → $4.69/sqft. Do not take it off again.');
  const no = tradeQuoteAdminLine(check({ sessionTrade: false }));
  assert.match(no, /^⚠️ TRADE PRICE NOT CONFIRMED: this quote was worked out at \$4\.69\/sqft \(regular \$4\.99\)/);
  assert.doesNotMatch(no, /[<>&]/, 'safe inside the Telegram HTML alert');
});

// ---- the route ----

Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: 'https://db.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service',
  BREVO_API_KEY: 'x', TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_CHAT_ID: '1',
});
register('./fixtures/jsx-hooks.mjs', import.meta.url); // extensionless imports, next/*
const cookieJar = `data:text/javascript,${encodeURIComponent('export const cookies = async () => ({ getAll: () => globalThis.__testCookies || [] });')}`;
registerHooks({ resolve: (spec, ctx, next) => (spec === 'next/headers' ? { url: cookieJar, shortCircuit: true } : next(spec, ctx)) });

let world;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url || input);
  const body = init.body ? JSON.parse(init.body) : null;
  if (url.host === 'api.brevo.com') { world.emails.push(body); return json({ messageId: 'm' }, 201); }
  if (url.host === 'api.telegram.org') { world.alerts.push(body.text); return json({ ok: true }); }
  if (url.host !== 'db.test') throw new Error(`no network in tests: ${url.host}`);
  if (url.pathname === '/auth/v1/user') { world.reads.push('session'); return json({ id: 'u1', email: 't@example.com', aud: 'authenticated' }); }
  const table = url.pathname.replace('/rest/v1/', '');
  if (table === 'quotes' && init.method === 'POST') {
    const row = Array.isArray(body) ? body[0] : body;
    world.saved.push(row);
    return world.dbDown ? json({ message: 'down' }, 500) : json({ id: 'q1', ...row }, 201);
  }
  if (table === 'products') { world.reads.push('product'); return json([world.product]); }
  if (table === 'users' && url.searchParams.get('select') === 'role') { world.reads.push('role'); return json([{ role: world.role }]); }
  return json([]);
};

const { POST } = await import('@/app/api/quotes/send/route.js');
let shopper = 0; // one IP each: the route takes 5 per IP (tests/quote-send-guard.test.mjs)

/** Post a quote. `role` = the signed-in account's users.role; null = signed out. */
async function send(body, { role = null, product = floor(), dbDown = false } = {}) {
  world = { emails: [], alerts: [], saved: [], reads: [], role, product, dbDown };
  const session = { access_token: 'a.b.c', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u1' } };
  globalThis.__testCookies = role ? [{ name: 'sb-db-auth-token', value: JSON.stringify(session) }] : [];
  const res = await POST(new Request('https://bbsflooring.ca/api/quotes/send', { method: 'POST', headers: { 'x-forwarded-for': `shopper-${++shopper}` }, body: JSON.stringify(body) }));
  assert.equal(res.status, 200);
  const to = (mine) => world.emails.find((m) => (m.to[0].email === 'c@example.com') === mine)?.htmlContent;
  return { ...world, saved: world.saved[0], alert: world.alerts[0], customer: to(true), admin: to(false) };
}
const posted = (over = {}) => ({ customer_name: 'Sam', customer_email: 'c@example.com', customer_phone: '6470000000', product_name: 'Oak Natural', subtotal: 2345, tax: 304.85, total: 2649.85, ...claim(), ...over });
const plain = () => posted({ trade_price: undefined, price_per_sqft: 4.99, flooring_cost: 2495 });

function assertNotTrade(r, why) {
  assert.equal(r.saved.is_member, false, `${why}: saved row`);
  assert.doesNotMatch(r.alert, /TRADE ACCOUNT|price as trade|ALREADY IN THIS QUOTE/, `${why}: alert`);
  assert.doesNotMatch(r.admin, /price as trade|ALREADY IN THIS QUOTE/, `${why}: admin email`);
  assert.doesNotMatch(r.customer, /trade/i, `${why}: customer email`);
}

test('route: a forged trade claim while signed out is not trade', async () => {
  const both = await send({ quote: posted({ is_member: true }), is_member: true });
  assertNotTrade(both, 'price and flag');
  assert.match(both.alert, /TRADE PRICE NOT CONFIRMED/);
  assert.match(both.admin, /TRADE PRICE NOT CONFIRMED/);
  assert.deepEqual(both.reads, ['product'], 'no session: the role is not read, the floor is, for the price check');

  // The flag alone, with no trade price: until now this was believed.
  const flag = await send({ quote: { ...plain(), is_member: true }, is_member: true });
  assertNotTrade(flag, 'flag only');
  assert.match(flag.admin, /❌ No/);

  // The row could not be saved: the alert is built from the posted quote, which still decides nothing.
  const down = await send({ quote: posted({ is_member: true, trade_note: { applied: true, unit: 1, regular: 9 } }), is_member: true }, { dbDown: true });
  assertNotTrade(down, 'save failed');
  assert.match(down.alert, /TRADE PRICE NOT CONFIRMED: this quote was worked out at \$4\.69/);
});

test('route: a signed-in account that is not trade is not trade either', async () => {
  for (const role of ['member', 'admin']) {
    assertNotTrade(await send({ quote: posted(), is_member: true }, { role }), role);
    assertNotTrade(await send({ quote: plain(), is_member: true }, { role }), `${role}, flag only`);
  }
});

test('route: an approved trade account is confirmed, and the rate is not taken off twice', async () => {
  // The booking page sends the claim without is_member.
  for (const is_member of [true, false]) {
    const r = await send({ quote: posted(), is_member }, { role: 'trade' });
    assert.equal(r.saved.is_member, true);
    assert.match(r.alert, /TRADE PRICE ALREADY IN THIS QUOTE: \$4\.99 → \$4\.69\/sqft\. Do not take it off again\./);
    assert.match(r.admin, /TRADE PRICE ALREADY IN THIS QUOTE/);
    assert.doesNotMatch(r.alert + r.admin, /price as trade/);
  }
  // No trade price in the quote (a sale floor, say): the old line, now from the session.
  const old = await send({ quote: plain(), is_member: true }, { role: 'trade' });
  assert.equal(old.saved.is_member, true);
  assert.match(old.alert, /TRADE ACCOUNT — price as trade/);
  // The floor went on clearance after the quote was worked out.
  const moved = await send({ quote: posted(), is_member: true }, { role: 'trade', product: floor({ is_clearance: true }) });
  assert.match(moved.alert, /TRADE PRICE NOT CONFIRMED/);
  assert.equal(moved.saved.is_member, true, 'still a trade account');
});

test('route: a quote that claims nothing reads no session and says nothing about trade', async () => {
  const r = await send({ quote: plain() }, { role: 'trade' });
  assertNotTrade(r, 'no claim');
  assert.doesNotMatch(r.alert, /trade/i);
  assert.deepEqual(r.reads, ['product'], 'the price check reads the floor');
});

test("customer email: the price row says 'trade price' only when the server confirmed it", async () => {
  const row = (r) => r.customer.match(/<tr><td[^>]*>💰 Price\/sqft<\/td>.*?<\/tr>/)?.[0];
  // The row as it was before trade prices existed, byte for byte.
  const bare = (price) => `<tr><td style="padding:6px 0;color:#64748b;font-size:14px;">💰 Price/sqft</td><td style="padding:6px 0;font-weight:600;font-size:14px;">$${price}/sqft</td></tr>`;

  const applied = await send({ quote: posted(), is_member: true }, { role: 'trade' });
  assert.equal(row(applied), bare('4.69').replace('/sqft</td></tr>', '/sqft <span style="color:#059669;">(trade price, regular $4.99)</span></td></tr>'));

  // A trade account without a confirmed trade price: a sale floor, then a claim that did not hold.
  const sale = await send({ quote: plain(), is_member: true }, { role: 'trade' });
  const moved = await send({ quote: posted(), is_member: true }, { role: 'trade', product: floor({ is_clearance: true }) });
  assert.equal(sale.saved.is_member && moved.saved.is_member, true);
  assert.equal(row(sale), bare('4.99'));
  assert.equal(row(moved), bare('4.69'));

  // Not a trade account: nothing claimed, then a forged claim.
  assert.equal(row(await send({ quote: plain() })), bare('4.99'));
  assert.equal(row(await send({ quote: posted(), is_member: true })), bare('4.69'));

  for (const r of [applied, sale, moved]) assert.doesNotMatch(r.customer, /final quote|\(list/);
});

test('wiring: both ways out of the calculator send the claim, and the booking page passes on no note of its own', () => {
  const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  const sent = src('components/QuoteCalculatorClient.jsx').match(/trade_price: \{ unit: quote\.pricePerSqft, regular: quote\.regularPricePerSqft \}/g);
  assert.equal(sent?.length, 1, 'built once');
  assert.equal(src('components/QuoteCalculatorClient.jsx').match(/buildQuoteData\(\)/g)?.length, 2, 'and used at unlock and at Book');
  assert.doesNotMatch(src('components/QuoteBookingClient.jsx'), /trade_note/);
});
