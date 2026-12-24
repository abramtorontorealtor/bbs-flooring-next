// /api/contact + the automatic price reply (lib/contact/contact-handler.js + lib/contact/price-reply.js),
// run against a fake Supabase holding one real product row from the fixture. Abram, Dec 24 2026.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleContact } from '../lib/contact/contact-handler.js';
import { buildPriceReply, priceReplyMode, priceTextMode } from '../lib/contact/price-reply.js';
import { autoPriceAlertLine } from '../lib/price-request-reply.js';

const { cases } = JSON.parse(readFileSync(new URL('./fixtures/price-requests.json', import.meta.url), 'utf8'));
const SNOW = cases.find((c) => c.label.startsWith('Snowwhite'));
const WICK = cases.find((c) => c.label.startsWith('Natural - Wickham'));
const CHILD = cases.find((c) => c.label.startsWith('Macaroon - 7 1/2"'));

function fakeDb({ prior = [], failProducts = false } = {}) {
  const products = [SNOW.product, WICK.product, CHILD.product, CHILD.parent];
  const quotes = { [SNOW.product.id]: SNOW.quotePrices, [CHILD.parent.id]: CHILD.quotePrices };
  const calls = { insert: [], update: [], selects: [] };
  const chain = (table) => {
    const f = {};
    const q = {
      select() { return q; },
      eq(k, v) { f[k] = v; return q; },
      neq() { return q; }, gte() { return q; }, limit() { return q; },
      async maybeSingle() {
        calls.selects.push([table, { ...f }]);
        if (table === 'products') return failProducts ? { data: null, error: new Error('db down') } : { data: products.find((p) => p.id === f.id) || null, error: null };
        return { data: null, error: null };
      },
      then(res, rej) {
        calls.selects.push([table, { ...f }]);
        let data = [];
        if (table === 'product_quote_prices') data = Object.entries(quotes[f.product_id] || {}).map(([option_key, price_per_sqft]) => ({ option_key, price_per_sqft }));
        if (table === 'contact_leads') data = prior;
        return Promise.resolve({ data, error: null }).then(res, rej);
      },
      insert(row) { calls.insert.push(row); return { select: () => ({ maybeSingle: async () => ({ data: { id: 'lead-1' }, error: null }) }) }; },
      update(row) { return { eq: async (k, v) => { calls.update.push([row, k, v]); return { error: null }; } }; },
    };
    return q;
  };
  return { calls, sb: { from: chain } };
}

function setup({ mode, text = 'off', db = fakeDb(), build = buildPriceReply } = {}) {
  const mailed = [];
  const alerts = [];
  const mailFn = (n) => async (a) => { mailed.push([n, a]); return { success: true }; };
  return {
    db, mailed, alerts,
    deps: {
      getSupabase: () => db.sb,
      checkRateLimit: () => ({ ok: true, resetAt: Date.now() + 1000 }),
      getClientIP: () => 'ip',
      detectSpamLead: () => ({ spam: false }),
      getVisitorIdFromRequest: () => null,
      identifyVisitor: async () => {},
      email: { sendContactAdminNotification: mailFn('admin'), sendContactCustomerConfirmation: mailFn('generic'), sendPriceRequestReply: mailFn('price') },
      sendTelegramAlert: async (x) => { alerts.push(x); },
      formatContactAlert: (x) => x,
      logger: { warn() {}, error() {}, log() {} },
      ...(mode !== undefined && { buildPriceReply: build, priceReplyMode: mode, priceTextMode: text, autoPriceAlertLine }),
    },
  };
}
const req = (over = {}) => ({ json: async () => ({
  name: 'Sam Tester', phone: '416-555-0100', email: 'sam@example.com', source: 'pdp_quote_request',
  message: 'Product: Snowwhite\nSquare feet: 1000', product_id: SNOW.product.id, variant: { ...SNOW.asked }, sqft: '1000', ...over,
}) });
const names = (s) => s.mailed.map((m) => m[0]);

test('switch off (default) or not wired: the form behaves as before', async () => {
  for (const s of [setup(), setup({ mode: 'off' }), setup({ mode: 'nonsense' })]) {
    const r = await handleContact(req(), s.deps);
    assert.deepEqual(r.body, { success: true, saved: true, id: 'lead-1' });
    assert.deepEqual(names(s), ['admin', 'generic']);
    assert.equal(s.db.calls.selects.length, 0); assert.equal(s.db.calls.update.length, 0);
    assert.equal(s.alerts[0].autoPriceLine, undefined);
  }
  assert.equal(priceReplyMode({}), 'off'); assert.equal(priceReplyMode({ PRICE_REQUEST_AUTO_REPLY: ' ON ' }), 'on');
  assert.equal(priceReplyMode({ PRICE_REQUEST_AUTO_REPLY: 'dry' }), 'dry'); assert.equal(priceReplyMode({ PRICE_REQUEST_AUTO_REPLY: 'true' }), 'off');
  assert.equal(priceTextMode({}), 'off'); assert.equal(priceTextMode({ PRICE_REQUEST_AUTO_TEXT: 'on' }), 'on');
});

test('on + email typed: the price email replaces the generic one, the lead records it, Abram is told', async () => {
  const s = setup({ mode: 'on' });
  const r = await handleContact(req(), s.deps);
  assert.deepEqual(r.body, { success: true, saved: true, id: 'lead-1', price_sent: 'email' });
  assert.deepEqual(names(s), ['admin', 'price']);
  const mail = s.mailed[1][1];
  assert.equal(mail.email, 'sam@example.com'); assert.equal(mail.reply.lines[0], 'Hi Sam,');
  assert.ok(mail.reply.lines.includes('$6.49 a sq ft'));
  assert.ok(mail.reply.lines.some((l) => l.startsWith('For 1,000 sq ft: 40 boxes')));
  const [row, k, v] = s.db.calls.update[0];
  assert.equal(k, 'id'); assert.equal(v, 'lead-1');
  const a = row.metadata.auto_price;
  assert.equal(a.price, 6.49); assert.equal(a.email_sent, true); assert.equal(a.text_status, 'off'); assert.equal(a.mode, 'on');
  assert.equal(a.product_id, SNOW.product.id); assert.match(a.text_body, /^BBS Flooring: Snowwhite/);
  assert.equal(s.alerts[0].autoPriceLine, 'Auto price sent by email: $6.49 a sq ft, 7 1/2" Select (ABC), 1,000 sq ft = $6,573.07');
  assert.equal(JSON.stringify(r.body).includes('6.49'), false, 'the price never goes back to the browser');
});

test('on, no email typed: nothing goes to the customer, Abram sees the price to send', async () => {
  const s = setup({ mode: 'on' });
  const r = await handleContact(req({ email: undefined }), s.deps);
  assert.equal(r.body.price_sent, undefined);
  assert.deepEqual(names(s), ['admin']);
  assert.match(s.alerts[0].autoPriceLine, /^Auto price NOT sent \(no email typed\): \$6\.49/);
  assert.equal(s.db.calls.update[0][0].metadata.auto_price.email_sent, false);
});

test('text switch on: the lead is marked for the text job and the page says the price is coming', async () => {
  const s = setup({ mode: 'on', text: 'on' });
  const r = await handleContact(req({ email: undefined }), s.deps);
  assert.equal(r.body.price_sent, 'text');
  assert.equal(s.db.calls.update[0][0].metadata.auto_price.text_status, 'pending');
  assert.equal(s.alerts[0].autoPriceLine.startsWith('Auto price sent by text: $6.49'), true);
});

test('dry (trial): customer gets the generic email only, Abram sees what it would have said', async () => {
  const s = setup({ mode: 'dry', text: 'on' });
  const r = await handleContact(req(), s.deps);
  assert.equal(r.body.price_sent, undefined);
  assert.deepEqual(names(s), ['admin', 'generic']);
  assert.match(s.alerts[0].autoPriceLine, /^Auto price NOT sent \(trial mode\), it would say: \$6\.49/);
  const a = s.db.calls.update[0][0].metadata.auto_price;
  assert.equal(a.mode, 'dry'); assert.equal(a.email_sent, false); assert.equal(a.text_status, 'off');
});

test('no list price (Wickham), no product id, other forms: generic email, reason in the alert', async () => {
  const s = setup({ mode: 'on' });
  await handleContact(req({ product_id: WICK.product.id, variant: undefined }), s.deps);
  assert.deepEqual(names(s), ['admin', 'generic']);
  assert.equal(s.alerts[0].autoPriceLine, 'NO AUTO PRICE: no list price on file');
  const s2 = setup({ mode: 'on' });
  await handleContact(req({ product_id: 'not-a-uuid' }), s2.deps);
  assert.equal(s2.alerts[0].autoPriceLine, 'NO AUTO PRICE: no product id in the request');
  assert.deepEqual(names(s2), ['admin', 'generic']);
  const s3 = setup({ mode: 'on' });
  await handleContact(req({ source: 'contact_form' }), s3.deps);
  assert.equal(s3.db.calls.selects.length, 0); assert.equal(s3.alerts[0].autoPriceLine, undefined);
});

test('child-row page: priced from the parent row, by the id the form sent', async () => {
  const s = setup({ mode: 'dry' });
  await handleContact(req({ product_id: CHILD.product.id, variant: undefined, sqft: undefined, message: 'Product: Macaroon' }), s.deps);
  const a = s.db.calls.update[0][0].metadata.auto_price;
  assert.equal(a.product_id, CHILD.parent.id); assert.equal(a.kind, 'option'); assert.ok(a.price > 0);
});

test('same person, same floor, inside 7 days: no second price', async () => {
  const prior = [{ id: 'old', customer_phone: '(416) 555-0100', customer_email: null, metadata: { auto_price: { product_id: SNOW.product.id, email_sent: true } } }];
  const s = setup({ mode: 'on', db: fakeDb({ prior }) });
  const r = await handleContact(req({ email: 'other@example.com' }), s.deps);
  assert.equal(r.body.price_sent, undefined);
  assert.deepEqual(names(s), ['admin', 'generic']);
  assert.match(s.alerts[0].autoPriceLine, /^NO AUTO PRICE: a price for this floor already went to this person/);
  // an earlier request that sent nothing (trial mode) does not block
  const dryPrior = [{ id: 'old', customer_phone: '4165550100', metadata: { auto_price: { product_id: SNOW.product.id, email_sent: false, text_status: 'off' } } }];
  const s2 = setup({ mode: 'on', db: fakeDb({ prior: dryPrior }) });
  assert.equal((await handleContact(req(), s2.deps)).body.price_sent, 'email');
});

test('the price lookup failing or hanging never costs the lead', async () => {
  const s = setup({ mode: 'on', db: fakeDb({ failProducts: true }) });
  const r = await handleContact(req(), s.deps);
  assert.deepEqual(r.body, { success: true, saved: true, id: 'lead-1' });
  assert.deepEqual(names(s), ['admin', 'generic']);
  const s2 = setup({ mode: 'on', build: () => new Promise(() => {}) });
  s2.deps.budgets = { priceMs: 20 };
  const r2 = await handleContact(req(), s2.deps);
  assert.deepEqual(r2.body, { success: true, saved: true, id: 'lead-1' });
  assert.deepEqual(names(s2), ['admin', 'generic']);
});
