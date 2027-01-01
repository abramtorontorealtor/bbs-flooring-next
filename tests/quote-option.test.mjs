// The calculator quotes the current price of the exact option picked (Dec 28 2026). Run: npm test.
// lib/quote-option.js and lib/quote-price-check.js first, then the calculator on screen, then the real
// /api/quotes/send, /api/quotes/resume and follow-up emails: only the network and the cookie jar are stand-ins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register, registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { defaultVariant } from '../lib/promo-price.js';
import { priceOrderLine } from '../lib/order-line-price.js';
import { tradePricer, NO_TRADE } from '../lib/trade/shown-price.js';
import { confirmQuoteTrade } from '../lib/trade/quote-price.js';
import { optionSkuFromNotes, optionTag, postedOption, quotedOption, quotedUnit, withOptionNote, withQuoteOptions } from '../lib/quote-option.js';
import { checkQuotePrice, customerEmailFor, priceCheckAdminLine } from '../lib/quote-price-check.js';

Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: 'https://db.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service',
  BREVO_API_KEY: 'x', TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_CHAT_ID: '1', CRON_SECRET: 'cron',
});
register('./fixtures/jsx-hooks.mjs', import.meta.url);
const cookieJar = `data:text/javascript,${encodeURIComponent('export const cookies = async () => ({ getAll: () => [] });')}`;
registerHooks({ resolve: (spec, ctx, next) => (spec === 'next/headers' ? { url: cookieJar, shortCircuit: true } : next(spec, ctx)) });

const opt = (sku, width, grade, price, over = {}) => ({ sku, label: `${width}" ${grade}`, pattern: 'Standard', width: `${width}"`, grade, price_per_sqft: price, sale_price: null, on_sale: false, in_stock: true, sqft_box: 20, ...over });
const oak = (over = {}, options = null) => ({
  id: 'p1', slug: 'oak', name: 'Red Oak', brand: 'Impressive', category: 'solid_hardwood', price_per_sqft: 5.4, sale_price_per_sqft: null,
  is_on_sale: false, is_clearance: false, in_stock: true, hide_price: false, has_variants: true,
  variants_json: options || [opt('A', '3 1/4', 'Select (ABC)', 5.4), opt('B', '3 1/4', 'Select & Better (AB)', 6.25), opt('C', '4 1/4', 'Select (ABC)', 5.65), opt('D', '4 1/4', 'Select & Better (AB)', 6.5)], ...over,
});
const plain = (over = {}) => ({ ...oak(over), has_variants: false, variants_json: null });
const priceOf = (p, sku) => quotedUnit(p, quotedOption(p, sku));

test('option: the one picked, else the one the product page opens on', () => {
  assert.equal(quotedOption(oak(), 'D').sku, 'D');
  for (const sku of [undefined, null, '', 'GONE', 7, {}]) assert.deepEqual(quotedOption(oak(), sku), defaultVariant(oak()), String(sku));
  const soldOut = oak({}, [opt('A', '5', 'Select', 5, { in_stock: false }), opt('B', '5', 'Better', 6)]);
  assert.equal(quotedOption(soldOut).sku, 'B', 'opens on an option we have');
  assert.equal(quotedOption(soldOut, 'A').sku, 'A', 'a sold-out option that was picked stays the pick');
  assert.equal(quotedOption(oak({ variants_json: JSON.stringify(oak().variants_json) }), 'C').sku, 'C', 'stored as text');
  for (const p of [null, plain(), oak({ variants_json: null })]) assert.equal(quotedOption(p, 'D'), null);
  assert.deepEqual(optionTag(quotedOption(oak(), 'D')), { sku: 'D', label: '4 1/4" Select & Better (AB)' });
});

test('price: the figure the cart charges for that option, sale included', () => {
  for (const { sku, price_per_sqft } of oak().variants_json) {
    assert.equal(priceOf(oak(), sku), price_per_sqft);
    assert.equal(priceOf(oak(), sku), priceOrderLine(oak(), { sku }).unit);
  }
  const sale = oak({}, [opt('A', '5', 'Select', 5, { on_sale: true, sale_price: 4.29 }), opt('B', '5', 'Better', 6, { sale_price: 1 })]);
  assert.deepEqual([priceOf(sale, 'A'), priceOf(sale, 'B')], [4.29, 6]);
  // Shown on the product page, though the cart refuses the first and never offers the second.
  const odd = oak({}, [opt('A', '5', 'Select', 5, { in_stock: false }), opt('B', '5', 'Better', 6, { in_stock: false, made_to_order: true })]);
  assert.equal(priceOrderLine(odd, { sku: 'A' }).refuse, 'OUT_OF_STOCK');
  assert.deepEqual([priceOf(odd, 'A'), priceOf(odd, 'B')], [5, 6]);
});

test('price: a floor without options reads as it always did, whatever sku comes along', () => {
  for (const [regular, sale, want] of [[4.29, null, 4.29], [4.29, 3.59, 3.59], [3.49, 3.49, 3.49], [3, 4, 3], [null, 2, 2], [null, null, 0]]) {
    assert.equal(priceOf(plain({ price_per_sqft: regular, sale_price_per_sqft: sale }), 'D'), want);
  }
});

test('feed: options cut down, no other floor changed, never a hidden price', () => {
  const row = withQuoteOptions(oak({}, [opt('A', '5', 'Select', 5, { promo_price: 1, quote_price: 2, lead_time: '2 weeks' }), opt('B', '5', 'Better', 6, { in_stock: false })]));
  assert.deepEqual(row.variants_json[0], { sku: 'A', label: '5" Select', pattern: 'Standard', width: '5"', grade: 'Select', price_per_sqft: 5, on_sale: false, in_stock: true });
  assert.equal(row.variants_json[1].in_stock, false);
  for (const p of [plain(), oak({ hide_price: true }), oak({ hide_price: null })]) {
    const { variants_json, ...rest } = p;
    assert.deepEqual(withQuoteOptions(p), rest);
  }
  const full = oak();
  assert.equal(defaultVariant(withQuoteOptions(full)).sku, defaultVariant(full).sku);
  for (const v of full.variants_json) assert.equal(priceOf(withQuoteOptions(full), v.sku), priceOf(full, v.sku));
});

test('notes: the option goes in as one line and comes back, with other notes around it', () => {
  const o = optionTag(quotedOption(oak(), 'D'));
  assert.equal(withOptionNote(undefined, o), 'Option: 4 1/4" Select & Better (AB) [D]');
  assert.equal(withOptionNote('Hi', null), 'Hi');
  assert.equal(withOptionNote(undefined, null), undefined);
  const notes = `💳 Financing requested\n${withOptionNote('Ring the bell', o)}\n[2027-01-02, 9:00] called`;
  assert.equal(optionSkuFromNotes(notes), 'D');
  for (const none of [null, '', 'Ring the bell', '[2027-01-02] Option: x']) assert.equal(optionSkuFromNotes(none), null);
  assert.equal(postedOption({}), null);
  assert.equal(postedOption({ option_sku: { a: 1 } }), null);
  assert.deepEqual(postedOption({ option_sku: 'A]\nB', option_label: 'x\ny' }), { sku: 'A B', label: 'x y' });
});

// ---- the price check ----

const quoteFor = (unit, over = {}) => ({ product_id: 'p1', square_footage: 400, price_per_sqft: unit, flooring_cost: 400 * unit, ...over });
const check = (quote, product = oak(), tradeNote = null) => checkQuotePrice({ quote, product, tradeNote });

test('check: right price, made-up price, another option\'s price', () => {
  assert.deepEqual(check(quoteFor(6.5, { option_sku: 'D' })), { ok: true, quoted: 6.5, current: 6.5, label: '4 1/4" Select & Better (AB)' });
  assert.deepEqual(check(quoteFor(1, { option_sku: 'D' })), { ok: false, quoted: 1, current: 6.5, label: '4 1/4" Select & Better (AB)' });
  assert.equal(check(quoteFor(5.4, { option_sku: 'D' })).ok, false, 'the row price is not this option\'s price');
  assert.equal(check(quoteFor(6.49, { option_sku: 'D' })).ok, false, 'to the cent');
  assert.deepEqual([check(quoteFor(4.29), plain({ price_per_sqft: 4.99, sale_price_per_sqft: 4.29 })).ok, check(quoteFor(4.99), plain({ price_per_sqft: 4.99, sale_price_per_sqft: 4.29 })).ok], [true, false]);
  // The unit price is right but the material line is not worked out at it.
  assert.deepEqual(check(quoteFor(6.5, { option_sku: 'D', flooring_cost: 400 })), { ok: false, quoted: 1, current: 6.5, label: '4 1/4" Select & Better (AB)' });
  assert.equal(check(quoteFor(6.5, { option_sku: 'D', square_footage: 333.33, flooring_cost: 333.33 * 6.5 })).ok, true);
});

test('check: stale sku and an old client without one are held to the opening option', () => {
  for (const option_sku of ['GONE', undefined]) {
    assert.equal(check(quoteFor(5.4, { option_sku })).ok, true);
    assert.deepEqual(check(quoteFor(6.5, { option_sku })), { ok: false, quoted: 6.5, current: 5.4, label: '3 1/4" Select (ABC)' });
  }
});

test('check: nothing to compare = no answer; a hidden price is never named', () => {
  assert.equal(check(quoteFor(6.5), null), null);
  assert.equal(check(null), null);
  assert.equal(check({ product_id: 'p1', square_footage: 400, total: 900 }), null);
  const hidden = check(quoteFor(3), oak({ hide_price: true }));
  assert.deepEqual([hidden.ok, hidden.current], [false, null]);
  assert.match(priceCheckAdminLine(hidden), /quoted \$3\.00\/sqft, the site shows no price/);
});

test('trade: the price of the option picked, not of another option at the same regular price', () => {
  // B costs everyone 5.99 on sale (no trade price); C costs 5.99 regular (trade price).
  const p = oak({ brand: 'Northernest' }, [opt('A', '5', 'x', 4.99), opt('B', '6', 'x', 6.99, { on_sale: true, sale_price: 5.99 }), opt('C', '7', 'x', 5.99)]);
  const { at } = tradePricer({ p1: p });
  assert.deepEqual(at(p, 5.99, 'C'), at(p, 5.99), 'C has the trade price');
  assert.equal(at(p, 5.99, 'B'), null, 'B has none');
  const claim = at(p, 5.99, 'C');
  assert.ok(claim.unit < 5.99);
  const trade = (option_sku) => confirmQuoteTrade({ quote: quoteFor(claim.unit, { option_sku, trade_price: claim }), product: p, sessionTrade: true });
  assert.equal(trade('C').applied, true);
  assert.equal(trade('B').reason, 'NO_TRADE_PRICE');
  assert.equal(trade(undefined).applied, true, 'an old client names no option: any option at that price');
  // A confirmed trade price is the current price; one that is not confirmed is held to the regular price.
  assert.equal(check(quoteFor(claim.unit, { option_sku: 'C' }), p, trade('C')).ok, true);
  assert.equal(check(quoteFor(claim.unit, { option_sku: 'C' }), p, { applied: false }).ok, false);
});

// ---- the calculator on screen ----

const React = (await import('react')).default;
const { renderToStaticMarkup } = await import('react-dom/server');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const { default: QuoteCalculatorClient, getQuotePrice } = await import('@/components/QuoteCalculatorClient');
function calculator(search, products, { user = null, optionRows } = {}) {
  globalThis.__testUser = user; globalThis.__testSearch = search;
  const client = new QueryClient();
  client.setQueryData(['calculator-products'], products.map(withQuoteOptions));
  if (optionRows) client.setQueryData(['trade-option-floors'], optionRows);
  const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, React.createElement(QuoteCalculatorClient)));
  return html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
}

test('calculator: the picked option\'s price and label; the opening option without one', () => {
  assert.match(calculator('product_id=p1&sku=D', [oak()]), /Red Oak · 4 1\/4" Select & Better \(AB\)Impressive · C\$6\.50\/sqft/);
  for (const search of ['product_id=p1', 'product_id=p1&sku=GONE']) assert.match(calculator(search, [oak()]), /Red Oak · 3 1\/4" Select \(ABC\)Impressive · C\$5\.40\/sqft/);
  const none = calculator('product_id=p1&sku=D', [plain()]);
  assert.match(none, /Red OakImpressive · C\$5\.40\/sqft/);
  assert.deepEqual(getQuotePrice(oak(), NO_TRADE.at, 'D'), { unit: 6.5, regular: null });
});

test('calculator: trade and sale prices follow the option', () => {
  const p = oak({ brand: 'Northernest' }, [opt('A', '5', 'x', 4.99), opt('B', '6', 'x', 6.99, { on_sale: true, sale_price: 5.99 })]);
  const user = { id: 'u2', email: 't@example.com', role: 'trade' };
  const own = tradePricer({ p1: p }).at(p, 4.99, 'A').unit.toFixed(2);
  assert.ok(calculator('product_id=p1&sku=A', [p], { user, optionRows: { p1: p } }).includes(`C$${own}/sqft`));
  for (const u of [user, null]) assert.match(calculator('product_id=p1&sku=B', [p], { user: u, optionRows: { p1: p } }), /C\$5\.99\/sqft/);
});

test('wiring: the product page adds the sku last and only after hydration; the quote carries the option', () => {
  const src = (f) => readFileSync(new URL(`../components/${f}`, import.meta.url), 'utf8');
  const pdp = src('ProductDetailClient.jsx');
  const link = pdp.slice(pdp.indexOf('const buildInstallQuoteUrl'), pdp.indexOf('return `/quote-calculator?${params'));
  assert.deepEqual([...link.matchAll(/product_id|params\.set\('(\w+)'/g)].map((m) => m[1] || m[0]).filter((v, i, a) => a.indexOf(v) === i),
    ['product_id', 'sqft', 'removal_type', 'needs_baseboards', 'needs_shoe_moulding', 'sku']);
  assert.match(link, /if \(product\.has_variants && selectedJsonVariant\?\.sku\) params\.set\('sku', selectedJsonVariant\.sku\)/);
  assert.ok(pdp.includes('href={readySlug === slug ? buildInstallQuoteUrl() : `/quote-calculator?product_id=${encodeURIComponent(product.id)}`}'), 'the server HTML keeps its link');
  assert.match(src('QuoteCalculatorClient.jsx'), /\.\.\.\(quote\.option && \{ option_sku: quote\.option\.sku, option_label: quote\.option\.label \}\)/);
});

// ---- the routes ----

let world;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url || input);
  const body = init.body ? JSON.parse(init.body) : null;
  if (url.host === 'api.brevo.com') { world.emails.push(body); return json({ messageId: 'm' }, 201); }
  if (url.host === 'api.telegram.org') { world.alerts.push(body.text); return json({ ok: true }); }
  if (url.host !== 'db.test') throw new Error(`no network in tests: ${url.host}`);
  const table = url.pathname.replace('/rest/v1/', '');
  if (table === 'products') {
    if (world.floor === 'error') return json({ message: 'down' }, 500);
    if (world.floor === 'throw') throw new Error('socket');
    if (world.floor === 'hang') return new Promise(() => {});
    return json(world.floor ? [world.floor] : []);
  }
  if (table === 'quotes') {
    if (init.method === 'POST') { const row = { id: '00000000-0000-4000-8000-000000000001', created_at: new Date().toISOString(), ...(Array.isArray(body) ? body[0] : body) }; world.quotes.push(row); return json(row, 201); }
    if (init.method === 'PATCH') { Object.assign(world.quotes[0], body); return json([]); }
    return json(new Headers(init.headers).get('accept')?.includes('pgrst.object') ? world.quotes[0] : world.quotes);
  }
  return json([]);
};
const { POST } = await import('@/app/api/quotes/send/route.js');
let shopper = 0; // one IP each: the route takes 5 per IP (tests/quote-send-guard.test.mjs)
const { GET: resume } = await import('@/app/api/quotes/resume/route.js');

const full = (unit, over = {}) => {
  const flooring_cost = 400 * unit; const subtotal = flooring_cost + 900 + 200; const tax = subtotal * 0.13;
  return { product_id: 'p1', product_name: 'Red Oak', square_footage: 400, price_per_sqft: unit, flooring_cost, installation_cost: 900, install_method: 'naildown', removal_type: 'none', removal_cost: 0,
    delivery_cost: 200, subtotal, tax, total: subtotal + tax, customer_name: 'Sam', customer_email: 'c@example.com', customer_phone: '6470000000', ...over };
};
const D = { option_sku: 'D', option_label: '4 1/4" Select & Better (AB)' };
async function send(quote, floor = oak(), quote_id) {
  world = { emails: [], alerts: [], quotes: quote_id ? world.quotes : [], floor };
  const res = await POST(new Request('https://bbsflooring.ca/api/quotes/send', { method: 'POST', headers: { 'x-forwarded-for': `shopper-${++shopper}` }, body: JSON.stringify({ quote, quote_id }) }));
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  const mail = (mine) => world.emails.find((m) => (m.to[0].email === 'c@example.com') === mine);
  return { data, saved: world.quotes[0], alert: world.alerts[0], customer: mail(true), shop: mail(false), count: [world.quotes.length, world.alerts.length] };
}
const WARN = /The price in this quote is not the site's current price: quoted \$1\.00\/sqft, current \$6\.50\/sqft, 4 1\/4" Select &amp; Better \(AB\)\./;
const NAMED = 'Red Oak · 4 1/4&quot; Select &amp; Better (AB)';

test('route: right price. The option is beside the floor everywhere, the name column stays the floor\'s', async () => {
  const r = await send(full(6.5, D));
  assert.deepEqual([r.saved.product_name, r.saved.price_per_sqft, r.saved.notes], ['Red Oak', 6.5, 'Option: 4 1/4" Select & Better (AB) [D]']);
  assert.match(r.alert, /📦 Red Oak · 4 1\/4" Select &amp; Better \(AB\)\n📐 400 sqft @ \$6\.50\/sqft/);
  assert.doesNotMatch(r.alert, /Option:|current price/);
  assert.ok(r.customer.htmlContent.split(NAMED).length === 3 && r.shop.htmlContent.includes(NAMED));
  assert.match(r.customer.htmlContent, /400 sqft × \$6\.50\/sqft/);
  assert.match(r.customer.subject, /— \$4181\.00$/);
  assert.doesNotMatch(r.shop.htmlContent, /Price check/);
});

test('route: made-up price. Saved, the shop is told once in each place, the customer email is the one every quote gets', async () => {
  const r = await send(full(1, D));
  assert.deepEqual([r.count, r.data.emailSent, r.saved.price_per_sqft], [[1, 1], true, 1]);
  assert.match(r.alert, WARN);
  assert.match(r.shop.htmlContent.replace(/&quot;/g, '"').replace(/&#39;/g, "'"), WARN);
  // The switch (lib/quote-price-check.js FLAGGED_QUOTE_EMAIL) is 'full': what a customer reads is the owner's call.
  assert.equal(customerEmailFor({ ok: false }), 'full');
  assert.match(r.customer.subject, /^Your BBS Flooring Quote — \$[\d.,]+$/);
  assert.ok(r.customer.htmlContent.includes(NAMED));
  assert.match(r.customer.htmlContent, /quote-calculator\?resume=/);
  assert.match(r.customer.htmlContent, /\$1\.00\/sqft/);
  assert.doesNotMatch(r.customer.htmlContent, /current price/, 'the warning is for the shop only');
  assert.match(r.saved.notes, /^Option: .*\[D\]\n⚠️ The price in this quote is not/);
});

test('route: no row, a failed read, a read that hangs, no product_id: the quote goes as before', async () => {
  for (const floor of [null, 'error', 'throw', 'hang']) {
    const r = await send(full(1, D), floor);
    assert.deepEqual(r.count, [1, 1], String(floor));
    assert.doesNotMatch(r.alert + r.shop.htmlContent, /current price/);
    assert.match(r.customer.htmlContent, /\$1\.00\/sqft/);
  }
  const old = await send(full(1, { product_id: undefined }));
  assert.deepEqual([old.count, old.saved.notes], [[1, 1], undefined]);
  assert.match(old.customer.htmlContent, /\$1\.00\/sqft/);
});

test('route: a floor without options is saved and mailed with nothing new', async () => {
  const r = await send(full(5.4, { notes: 'Hi' }), plain());
  assert.equal(r.saved.notes, 'Hi');
  assert.match(r.alert, /📦 Red Oak\n/);
  assert.doesNotMatch(r.alert + r.shop.htmlContent + r.customer.htmlContent, /Red Oak ·|current price|Price check/);
});

test('route: the booking step names the option and warns about a price that moved, never the customer', async () => {
  await send(full(6.5, D));
  const id = world.quotes[0].id;
  const booked = full(6.5, { ...D, preferred_date: '2027-01-12', preferred_time: '11:00 AM', customer_address: '1 Test St', notes: 'Ring the bell' });
  const moved = oak({}, oak().variants_json.map((v) => (v.sku === 'D' ? { ...v, price_per_sqft: 6.99 } : v)));
  const r = await send(booked, moved, id);
  assert.deepEqual([r.count, r.customer], [[1, 1], undefined]);
  assert.match(r.alert, /Red Oak · 4 1\/4"[\s\S]*quoted \$6\.50\/sqft, current \$6\.99\/sqft/);
  assert.equal(r.saved.notes, 'Option: 4 1/4" Select & Better (AB) [D]\nRing the bell');
});

test('resume: the option comes back, the notes do not; an older quote answers as before', async () => {
  const get = async (row) => {
    world = { emails: [], alerts: [], quotes: [row] };
    return (await (await resume(new Request('https://bbsflooring.ca/api/quotes/resume?token=aaaaaaaaaaaa'))).json()).quote;
  };
  const row = { product_name: 'Red Oak', price_per_sqft: 6.5 };
  assert.deepEqual(await get({ ...row, notes: 'Option: 4 1/4" Select & Better (AB) [D]\nprivate' }), { ...row, option_sku: 'D' });
  for (const notes of [null, 'private']) assert.deepEqual(await get({ ...row, notes }), row);
});
