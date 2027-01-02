// POST /api/quotes/send takes no sign-in and emails the posted address (Jan 1 2027): how often, to
// whom, and what of the posted text reaches the emails and the alert. The real route, emails and alert
// run; the network and the cookie jar are stand-ins. Run: npm test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register, registerHooks } from 'node:module';
import { cleanPostedQuote, isOneEmail, REMOVAL_TYPES } from '../lib/quote-posted.js';

Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: 'https://db.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service',
  BREVO_API_KEY: 'x', TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_CHAT_ID: '1',
});
register('./fixtures/jsx-hooks.mjs', import.meta.url);
const cookieJar = `data:text/javascript,${encodeURIComponent('export const cookies = async () => ({ getAll: () => [] });')}`;
registerHooks({ resolve: (spec, ctx, next) => (spec === 'next/headers' ? { url: cookieJar, shortCircuit: true } : next(spec, ctx)) });

let world;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url || input);
  const body = init.body ? JSON.parse(init.body) : null;
  if (url.host === 'api.brevo.com') { world.emails.push(body); return json({ messageId: 'm' }, 201); }
  if (url.host === 'api.telegram.org') { world.alerts.push(body.text); return json({ ok: true }); }
  if (url.host !== 'db.test') throw new Error(`no network in tests: ${url.host}`);
  world.db += 1;
  if (url.pathname === '/rest/v1/visitor_identities') world.identities.push(...[].concat(body));
  if (url.pathname === '/rest/v1/quotes' && init.method === 'POST') {
    const row = Array.isArray(body) ? body[0] : body;
    world.saved.push(row);
    return world.dbDown ? json({ message: 'invalid input syntax' }, 400) : json({ id: 'q1', ...row }, 201);
  }
  return json([]);
};
const { POST } = await import('@/app/api/quotes/send/route.js');

let shopper = 0;
async function send(quote, { ip = `guard-${++shopper}`, dbDown = false } = {}) {
  world = { emails: [], alerts: [], saved: [], identities: [], db: 0, dbDown };
  const res = await POST(new Request('https://bbsflooring.ca/api/quotes/send', { method: 'POST', headers: { 'x-forwarded-for': ip }, body: JSON.stringify({ quote }) }));
  return { ...world, status: res.status, retryAfter: res.headers.get('retry-after'), data: await res.json() };
}
const quote = (over = {}) => ({
  product_id: 'p1', product_name: 'Oak Natural', square_footage: 500, price_per_sqft: 4.99, removal_type: 'carpet', removal_cost: 500,
  needs_baseboards: false, needs_shoe_moulding: false, flooring_cost: 2495, installation_cost: 1000, install_method: 'floating_house',
  delivery_cost: 200, subtotal: 4195, tax: 545.35, total: 4740.35, customer_name: 'Sam', customer_email: 'c@example.com', customer_phone: '6470000000', ...over,
});
const stairs = (over = {}) => ({
  customer_name: 'Sam', customer_email: 'c@example.com', customer_phone: '6470000000', product_name: 'Stair Renovation', total: 3655, subtotal: 3655, tax: 0,
  square_footage: null, stair_tread_count: 13, stair_pie_count: 1, stair_refinish: false, stair_posts: 1, stair_pickets: 26, stair_stringers: { count: 1, type: 'white' },
  stair_nosing: { lf: 10, type: 'new' }, stair_railing: { lf: 8, type: 'new' }, stair_landing: { size: 'small' }, stair_species: 'white_oak', ...over,
});
const silent = (r) => assert.deepEqual([r.emails.length, r.alerts.length, r.saved.length, r.db], [0, 0, 0, 0]);

test('the 6th quote from one IP in 15 minutes: 429 + Retry-After, nothing sent, nothing written', async () => {
  for (let i = 1; i <= 5; i += 1) assert.equal((await send(quote(), { ip: '1.1.1.1' })).status, 200, `quote ${i}`);
  const sixth = await send(quote(), { ip: '1.1.1.1' });
  assert.equal(sixth.status, 429);
  assert.ok(Number(sixth.retryAfter) > 0 && Number(sixth.retryAfter) <= 900, sixth.retryAfter);
  assert.equal(sixth.data.success, false);
  silent(sixth);
  assert.equal((await send(quote(), { ip: '2.2.2.2' })).status, 200, 'another shopper is not touched');
});

test('the 15 minutes end: the same IP can quote again', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  for (let i = 0; i < 6; i += 1) await send(quote(), { ip: '3.3.3.3' });
  t.mock.timers.tick(15 * 60 * 1000 + 1);
  assert.equal((await send(quote(), { ip: '3.3.3.3' })).status, 200);
});

test('no customer_email at all: 400 as before, nothing goes out', async () => {
  for (const customer_email of [undefined, null, '']) {
    const r = await send(quote({ customer_email, email: 'other@example.com' }));
    assert.deepEqual([r.status, r.data], [400, { success: false, error: 'Customer email is required' }], JSON.stringify(customer_email));
    silent(r);
  }
});

const BAD = ['a@b.ca,c@d.ca', 'a@b.ca;c@d.ca', 'a@b.ca c@d.ca', ' a@b.ca', ' ', 'Sam <a@b.ca>', 'a@b.ca\nBcc: c@d.ca', 'a@b.ca\r\n', 'a@b', 'sam', '12345', 'a@b@c.ca',
  `${'a'.repeat(250)}@b.ca`, `${'a'.repeat(249)}@b.ca.example.com`, ['a@b.ca'], { email: 'a@b.ca' }, 42, true];
test('a bad customer_email: the lead is saved and the shop told, nothing is emailed to it', async () => {
  for (const customer_email of BAD) {
    // `email` is the field name an older caller used: it must not slip in as the address.
    const r = await send(quote({ customer_email, email: 'other@example.com', visitor_id: '11111111-1111-4111-8111-111111111111' }));
    const why = JSON.stringify(customer_email);
    assert.deepEqual([r.status, r.data], [200, { success: true, emailSent: false, quoteId: 'q1' }], why);
    assert.deepEqual(r.emails.map((m) => m.to), [[{ email: 'info@bbsflooring.ca' }]], why);
    assert.deepEqual(['replyTo', 'cc', 'bcc'].filter((k) => k in r.emails[0]), [], why);
    assert.equal(r.saved.length, 1);
    assert.deepEqual([r.saved[0].customer_email, r.saved[0].customer_phone, r.saved[0].total], [null, '6470000000', 4740.35], why);
    assert.deepEqual(r.identities.map((i) => [i.email, i.phone]), [[null, '6470000000']], why);
    assert.equal(r.alerts.length, 1, why);
    assert.match(r.alerts[0], /📞 6470000000\n/);
  }
});

test('a bad customer_email: the shop sees what was typed, the rest as on any quote', async () => {
  const [bad, good] = [await send(quote({ customer_email: '12345' })), await send(quote())];
  const shop = (r) => r.emails.find((m) => m.to[0].email === 'info@bbsflooring.ca');
  assert.equal(bad.alerts[0], good.alerts[0].replace('c@example.com', '12345'));
  assert.equal(shop(bad).htmlContent, shop(good).htmlContent.replaceAll('c@example.com', '12345'));
  assert.equal(shop(bad).subject, shop(good).subject);
  assert.deepEqual([bad.data.success, bad.data.quoteId, bad.status], [good.data.success, good.data.quoteId, good.status]);
  const down = await send(quote({ customer_email: '12345' }), { dbDown: true });
  assert.deepEqual([down.status, down.emails.map((m) => m.to[0].email), down.alerts.length], [200, ['info@bbsflooring.ca'], 1]);
  const tagged = await send(stairs({ customer_email: '<i id=evil>' }));
  assert.doesNotMatch(tagged.emails[0].htmlContent + tagged.alerts[0], /<i id=evil/);
  assert.ok(tagged.alerts[0].includes('📧 &lt;i id=evil&gt;'));
});

test('a bad customer_email counts as a try, and never emails the customer at the booking step either', async () => {
  for (let i = 1; i <= 5; i += 1) assert.equal((await send(quote({ customer_email: 'sam' }), { ip: '4.4.4.4' })).status, 200);
  const sixth = await send(quote({ customer_email: 'sam' }), { ip: '4.4.4.4' });
  assert.equal(sixth.status, 429);
  silent(sixth);
  const booked = await send(quote({ customer_email: 'sam', preferred_date: '2027-01-12' }));
  assert.deepEqual([booked.status, booked.saved[0].customer_email, booked.emails.map((m) => m.to[0].email)], [200, null, ['info@bbsflooring.ca']]);
});

test('a plain address is saved and emailed as typed, and the shop can reply to it', async () => {
  for (const good of ['a@b.ca', "o'neil+floor@mail.example.co.uk", `${'a'.repeat(249)}@b.ca`]) assert.ok(isOneEmail(good), good);
  for (const bad of BAD) assert.equal(isOneEmail(bad), false, JSON.stringify(bad));
  const r = await send(quote({ customer_email: "o'neil+floor@example.com" }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.emails.map((m) => m.to), [[{ email: "o'neil+floor@example.com" }], [{ email: 'info@bbsflooring.ca' }]]);
  assert.deepEqual(r.emails[1].replyTo, { email: "o'neil+floor@example.com" });
  assert.equal(r.saved[0].customer_email, "o'neil+floor@example.com");
});

test('removal_type: the calculator\'s own list, anything else is none', async () => {
  const src = readFileSync(new URL('../components/QuoteCalculatorClient.jsx', import.meta.url), 'utf8');
  const keys = [...src.match(/const REMOVAL_PRICING = \{([\s\S]*?)\n\};/)[1].matchAll(/^ {2}'?([\w-]+)'?:/gm)].map((m) => m[1]);
  assert.deepEqual(keys, REMOVAL_TYPES, 'a removal type was added to the calculator: add it to lib/quote-posted.js');

  for (const removal_type of REMOVAL_TYPES) assert.equal((await send(quote({ removal_type }))).saved[0].removal_type, removal_type);
  for (const removal_type of ['<img src=x onerror=alert(1)>', 'Carpet', 'constructor', ['carpet'], { a: 1 }, 7, '']) {
    const r = await send(quote({ removal_type }));
    assert.equal(r.saved[0].removal_type, 'none', JSON.stringify(removal_type));
    assert.doesNotMatch(r.emails.map((m) => m.htmlContent).join(), /<img|onerror/);
    assert.match(r.alerts[0], /Removal: none/);
  }
  assert.equal('removal_type' in (await send(stairs())).saved[0], false, 'a stair quote still sends none at all');
});

test('removal_type already saved on a row is escaped by the emails themselves', async () => {
  const { sendQuoteToCustomer, sendQuoteAdminNotification } = await import('@/lib/email');
  world = { emails: [], alerts: [], saved: [], db: 0 };
  const row = quote({ removal_type: '<i id=evil>x' });
  await sendQuoteToCustomer({ quote: row });
  await sendQuoteAdminNotification({ quote: row });
  const [customer, shop] = world.emails.map((m) => m.htmlContent);
  assert.equal(customer.split('&lt;i id=evil&gt;x').length, 3, 'the cost line and the summary row');
  assert.ok(shop.includes('&lt;i id=evil&gt;x'));
  assert.doesNotMatch(customer + shop, /<i id=evil/);
});

// Every posted field that is printed, one at a time. The quote is posted twice: saved, and with a
// database that refuses the row (text in a number column does that): the emails are then built from the
// posted quote itself, resume_token included.
const TAG = '<i id=evil>x</i>';
const FIELDS = {
  'customer_name': quote({ customer_name: TAG }), 'customer_email': quote({ customer_email: TAG }), 'customer_phone': quote({ customer_phone: `6470000000${TAG}` }), 'customer_address': quote({ customer_address: TAG }),
  'notes': quote({ notes: TAG }), 'product_name': quote({ product_name: TAG }), 'option_label': quote({ option_sku: 'D', option_label: TAG }), 'option_sku': quote({ option_sku: TAG, option_label: 'x' }),
  'square_footage': quote({ square_footage: TAG }), 'price_per_sqft': quote({ price_per_sqft: TAG }), 'removal_type': quote({ removal_type: TAG }), 'install_method': quote({ install_method: TAG }),
  'preferred_date': quote({ preferred_date: TAG }), 'preferred_time': quote({ preferred_date: '2027-01-12', preferred_time: TAG }), 'resume_token': quote({ resume_token: `"></a>${TAG}` }),
  'needs_baseboards': quote({ needs_baseboards: TAG }), 'needs_shoe_moulding': quote({ needs_shoe_moulding: TAG }), 'trade_price': quote({ trade_price: { unit: TAG, regular: TAG } }),
  'stair_stringers.type': stairs({ stair_stringers: { count: 1, type: TAG } }), 'stair_nosing.type': stairs({ stair_nosing: { lf: 10, type: TAG } }),
  'stair_railing.type': stairs({ stair_railing: { lf: 8, type: TAG } }), 'stair_landing.size': stairs({ stair_landing: { size: TAG } }), 'stair_species': stairs({ stair_species: TAG }),
  'stair_refinish': stairs({ stair_refinish: TAG }), 'stair_tread_count': stairs({ stair_tread_count: TAG }), 'stair_stringers.count': stairs({ stair_stringers: { count: TAG, type: 'white' } }),
  ...Object.fromEntries(['subtotal', 'tax', 'total', 'flooring_cost', 'installation_cost', 'removal_cost', 'delivery_cost'].map((k) => [k, quote({ [k]: TAG })])),
};
for (const [field, posted] of Object.entries(FIELDS)) {
  test(`no posted tag survives in the emails or the alert: ${field}`, async () => {
    for (const dbDown of [false, true]) {
      const r = await send(posted, { dbDown });
      assert.equal(r.status, 200);
      const out = [...r.emails.map((m) => m.htmlContent), ...r.alerts].join('\n');
      assert.ok(out.length > 0);
      assert.doesNotMatch(out, /<i id=evil/, dbDown ? 'not saved' : 'saved');
    }
  });
}

test('free text is cut, never refused', async () => {
  const long = 'x'.repeat(5000);
  const r = await send(quote({ customer_name: long, customer_address: long, notes: long, product_name: long, customer_phone: long }));
  assert.equal(r.status, 200);
  const s = r.saved[0];
  assert.deepEqual([s.customer_name, s.customer_address, s.notes, s.product_name, s.customer_phone].map((v) => v.length), [120, 300, 2000, 200, 40]);
  const edge = cleanPostedQuote({ notes: `${'x'.repeat(1999)}🏠` }).notes;
  assert.equal(edge, 'x'.repeat(1999), 'no half emoji at the cut');
  assert.equal(cleanPostedQuote({ customer_name: [long] }).customer_name.length, 120, 'a list is text too');
  const real = quote({ customer_address: '1 Test St', notes: 'Ring the bell 🏠' });
  assert.deepEqual(cleanPostedQuote(real), real, 'a normal quote is not changed');
  assert.deepEqual(cleanPostedQuote(stairs()), stairs());
});

test('a normal quote still goes out whole: both emails, the alert, the row, the id', async () => {
  const r = await send(quote());
  assert.deepEqual([r.status, r.data], [200, { success: true, emailSent: true, quoteId: 'q1' }]);
  assert.deepEqual([r.emails.length, r.alerts.length, r.saved.length], [2, 1, 1]);
  assert.match(r.emails[0].htmlContent, /<div>Carpet Removal<\/div>\s*<div[^>]*>500 sqft × \$1\.00\/sqft<\/div>/);
  assert.match(r.emails[0].htmlContent, /500 sq ft<\/td>/);
  assert.match(r.alerts[0], /📞 6470000000\n/);
});
