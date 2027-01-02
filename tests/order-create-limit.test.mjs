// POST /api/orders/create holds clearance boxes and emails the posted address before any payment: 8 per
// IP in 15 minutes, to one plain email address, posted text escaped (Jan 1 2027). The real route runs; the network and the cookie jar are stand-ins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register, registerHooks } from 'node:module';

Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: 'https://db.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service',
  BREVO_API_KEY: 'x', TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_CHAT_ID: '1',
});
register('./fixtures/jsx-hooks.mjs', import.meta.url);
const cookieJar = `data:text/javascript,${encodeURIComponent('export const cookies = async () => ({ getAll: () => [] });')}`;
registerHooks({ resolve: (spec, ctx, next) => (spec === 'next/headers' ? { url: cookieJar, shortCircuit: true } : next(spec, ctx)) });

let world;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const FLOOR = { id: 'p1', name: 'Oak Natural', brand: 'Northernest', price_per_sqft: 4.99, sale_price_per_sqft: null, is_on_sale: false, is_clearance: false, in_stock: true, sqft_per_box: 20, lot_boxes_left: null, hide_price: false, promo: null, has_variants: false, variants_json: null };
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url || input);
  const body = init.body ? JSON.parse(init.body) : null;
  if (url.host === 'api.brevo.com') { world.emails.push(body); return json({ messageId: 'm' }, 201); }
  if (url.host === 'api.telegram.org') { world.alerts.push(body.text); return json({ ok: true }); }
  if (url.host !== 'db.test') throw new Error(`no network in tests: ${url.host}`);
  world.db += 1;
  const table = url.pathname.replace('/rest/v1/', '');
  if (table === 'rpc/next_order_number') return json('BBS-10999');
  if (table === 'products') return json([FLOOR]);
  if (table === 'orders' && init.method === 'POST') { const row = Array.isArray(body) ? body[0] : body; world.orders.push(row); return json(row, 201); }
  return json([]);
};
const { POST } = await import('@/app/api/orders/create/route.js');

async function order(ip, over = {}, extra = {}) {
  world = { emails: [], alerts: [], orders: [], db: 0 };
  const orderData = {
    customer_name: 'Sam', customer_email: 'c@example.com', customer_phone: '6470000000', delivery_preference: 'pickup',
    items: [{ product_id: 'p1', product_name: 'Oak Natural', actual_sqft: 500, boxes_required: 25, price_per_sqft: 4.99, line_total: 2495 }], ...over,
  };
  const res = await POST(new Request('https://bbsflooring.ca/api/orders/create', { method: 'POST', headers: { 'x-forwarded-for': ip }, body: JSON.stringify({ orderData, paymentMethod: 'etransfer', ...extra }) }));
  return { ...world, status: res.status, retryAfter: res.headers.get('retry-after'), data: await res.json() };
}

test('a normal order is as it was: priced on the server, saved, both emails, the alert', async () => {
  const r = await order('1.1.1.1');
  assert.deepEqual([r.status, r.data.success, r.data.orderNumber], [200, true, 'BBS-10999']);
  const [row] = r.orders;
  assert.deepEqual([row.subtotal, row.tax, row.delivery_fee, row.total, row.status], [2495, 324.35, 0, 2819.35, 'pending_payment']);
  assert.deepEqual(r.emails.map((m) => m.to[0].email).sort(), ['c@example.com', 'info@bbsflooring.ca']);
  assert.equal(r.alerts.length, 1);
});

test('the 9th order from one IP in 15 minutes: 429 + Retry-After, before any read, hold, row or email', async () => {
  for (let i = 1; i <= 8; i += 1) assert.equal((await order('2.2.2.2')).status, 200, `order ${i}`);
  const ninth = await order('2.2.2.2');
  assert.equal(ninth.status, 429);
  assert.ok(Number(ninth.retryAfter) > 0 && Number(ninth.retryAfter) <= 900, ninth.retryAfter);
  assert.equal(ninth.data.success, false);
  assert.ok(ninth.data.error, 'the checkout prints this line');
  assert.deepEqual([ninth.db, ninth.orders.length, ninth.emails.length, ninth.alerts.length], [0, 0, 0, 0]);
  assert.equal((await order('3.3.3.3')).status, 200, 'another shopper is not touched');
});

test('customer_email that is not one plain address: 400 in the words of a missing one, no order, no try used', async () => {
  const bad = [undefined, null, '', 'sam', '12345', 'a@b', ' a@b.ca', 'a@b.ca,c@d.ca', 'a@b.ca;c@d.ca', 'Sam <a@b.ca>', 'a@b.ca\nBcc: c@d.ca', `${'a'.repeat(250)}@b.ca`, ['a@b.ca'], { email: 'a@b.ca' }, 42];
  await new Promise((r) => { setTimeout(r, 50); }); // the order before this one marks its cart lead without waiting
  for (const customer_email of bad) {
    const r = await order('4.4.4.4', { customer_email });
    assert.deepEqual([r.status, r.data], [400, { success: false, error: 'Missing required order data (customer_email, items)' }], JSON.stringify(customer_email));
    assert.deepEqual([r.db, r.orders.length, r.emails.length, r.alerts.length], [0, 0, 0, 0]);
  }
  assert.equal((await order('4.4.4.4', { customer_email: "o'neil+floor@example.co.uk" })).status, 200);
});

test('a custom-zone order with a made-up delivery choice and a tag in the phone: plain text in both emails and the alert', async () => {
  const r = await order('5.5.5.5', { delivery_preference: '<i id=evil>x', customer_phone: '6470000000<i id=evil>' }, { isCustomZone: true });
  assert.equal(r.status, 200);
  assert.deepEqual([r.emails.length, r.alerts.length], [2, 1]);
  assert.doesNotMatch([...r.emails.map((m) => m.htmlContent), ...r.alerts].join(), /<i id=evil/);
  assert.ok(r.alerts[0].includes('📦 &lt;i id=evil&gt;x'), r.alerts[0]);
  assert.ok(r.alerts[0].includes('📞 6470000000&lt;i id=evil&gt;'));
  const shop = r.emails.find((m) => m.to[0].email === 'info@bbsflooring.ca').htmlContent;
  assert.ok(shop.includes('>&lt;i id=evil&gt;x</td>'), 'the shop email names it; the freight email to the customer has no delivery line');
});
