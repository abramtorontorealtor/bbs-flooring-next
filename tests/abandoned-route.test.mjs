// POST /api/tracking/abandoned, the real route: one lead row per shopper that ends up with the name and
// phone, and the owner's Telegram alert only when they really left. Network and database are stand-ins.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { FAKE_ENV, fakeRest } from './fixtures/fake-rest.mjs';

Object.assign(process.env, FAKE_ENV);
register('./fixtures/jsx-hooks.mjs', import.meta.url); // extensionless imports, next/*
let world;
globalThis.fetch = (...a) => world.fetch(...a);
const { POST } = await import('@/app/api/tracking/abandoned/route.js');

const FLOOR = { product_name: 'Oak 7in', boxes_required: 12, actual_sqft: 268.4, line_total: 1000 };
const MINUTE = 60_000;
const ago = (ms) => new Date(Date.now() - ms).toISOString();
let ip = 0;
beforeEach(() => { world = fakeRest({ contact_leads: [], orders: [] }); ip += 1; });
const leads = () => world.tables.contact_leads;
const post = async (over = {}, addr = `10.0.0.${ip}`) => {
  const res = await POST(new Request('https://bbsflooring.ca/api/tracking/abandoned', {
    method: 'POST', headers: { 'x-forwarded-for': addr },
    body: JSON.stringify({ customerEmail: 'ann@example.com', customerName: '', customerPhone: '', cartItems: [FLOOR], cartValue: 1000, stage: 'save', ...over }),
  }));
  assert.equal(res.status, 200);
  const out = await res.json();
  assert.equal(out.success, true);
  return out;
};

test('saves: one row, quiet, and it ends up with the name and phone', async () => {
  await post();
  assert.equal(leads()[0].metadata.alerted, false);
  await post({ customerName: 'Ann Lee', customerEmail: 'Ann@Example.com' });
  await post({ customerName: 'Ann Lee', customerPhone: '647-555-0000', cartItems: [{ ...FLOOR, boxes_required: 13 }, { product_name: 'Underlay', quantity: 2, line_total: 50 }], cartValue: 1050 });
  assert.equal(leads().length, 1);
  const [lead] = leads();
  assert.deepEqual([lead.customer_name, lead.customer_email, lead.customer_phone, lead.status], ['Ann Lee', 'ann@example.com', '647-555-0000', 'new']);
  assert.deepEqual(lead.metadata, {
    followup_stage: 0, alerted: false, cart_value: 1050,
    cart_items: [
      { product_name: 'Oak 7in', boxes_required: 13, actual_sqft: 268.4, quantity: null },
      { product_name: 'Underlay', boxes_required: null, actual_sqft: null, quantity: 2 },
    ],
  });
  assert.equal(lead.message, 'Abandoned checkout — Cart value: C$1050.00 — Items: Oak 7in, Underlay');
  assert.equal(world.alerts.length, 0);
});

test('an empty field never wipes one that had a value', async () => {
  await post({ customerName: 'Ann', customerPhone: '6475550000' });
  const before = structuredClone(leads()[0]);
  await post({ customerName: ' ', customerPhone: null, cartItems: [], cartValue: 0 });
  assert.deepEqual(leads()[0], before);
});

test('the update keeps what else is on the row, and only touches this address', async () => {
  leads().push(
    { id: 'other', source: 'abandoned_checkout', customer_email: 'annXb@example.com', customer_name: 'Other', created_at: ago(5 * MINUTE), metadata: null },
    { id: 'mine', source: 'abandoned_checkout', customer_email: 'ann_b@example.com', customer_name: '', created_at: ago(9 * MINUTE), metadata: { followup_stage: 0, alerted: true, note: 'x' } },
    { id: 'form', source: 'contact', customer_email: 'ann_b@example.com', customer_name: 'Form', created_at: ago(MINUTE), metadata: null },
  );
  await post({ customerEmail: 'ann_b@example.com', customerName: 'Ann B' });
  await post({ customerEmail: 'ann*@example.com', customerName: 'Star' });
  assert.deepEqual(leads().map((l) => l.customer_name), ['Other', 'Ann B', 'Form', 'Star']);
  assert.equal(leads()[1].metadata.note, 'x');
  assert.equal(leads()[1].metadata.alerted, true);
});

test('a row older than an hour is left alone: a new one is written', async () => {
  leads().push({ id: 'old', source: 'abandoned_checkout', customer_email: 'ann@example.com', customer_name: '', created_at: ago(61 * MINUTE), metadata: { followup_stage: 1 } });
  await post({ customerName: 'Ann' });
  assert.deepEqual(leads().map((l) => l.customer_name), ['', 'Ann']);
});

test('a real leave alerts once, with the newest name and phone', async () => {
  await post();
  await post({ stage: 'left', customerName: 'Ann <Lee>', customerPhone: '647-555-0000' });
  assert.equal(leads().length, 1);
  assert.equal(leads()[0].metadata.alerted, true);
  assert.deepEqual(world.alerts, ['🛒 <b>Abandoned Cart — $1000.00</b>\n👤 Ann &lt;Lee&gt;\n📞 647-555-0000\n📧 ann@example.com\n  • Oak 7in — 268 sqft — $1000.00']);
  await post({ stage: 'left', cartItems: [{ ...FLOOR, boxes_required: 20 }] });
  await post({ customerName: 'Ann Lee' });
  assert.equal(world.alerts.length, 1);
  assert.equal(leads()[0].metadata.alerted, true, 'a later save does not reset it');
});

test('a leave with nothing saved before, and an old page with no stage: row and alert', async () => {
  await post({ stage: 'left' });
  await post({ stage: undefined, customerEmail: 'bob@example.com' });
  assert.deepEqual(leads().map((l) => l.metadata.alerted), [true, true]);
  assert.equal(world.alerts.length, 2);
  assert.doesNotMatch(world.alerts[0], /📞/, 'no phone, no phone line');
});

test('a save and a leave that arrive together stay one lead and one alert', async () => {
  for (const pair of [['save', 'left'], ['left', 'save']]) {
    world = fakeRest({ contact_leads: [], orders: [] });
    await Promise.all(pair.map((stage) => post({ stage, customerName: stage === 'left' ? 'Ann' : '' })));
    assert.equal(leads().length, 1, pair.join());
    assert.deepEqual([leads()[0].customer_name, leads()[0].metadata.alerted], ['Ann', true], pair.join());
    assert.equal(world.alerts.length, 1);
  }
});

test('an alert Telegram did not take stays owed', async () => {
  world.telegramOk = false;
  await post({ stage: 'left' });
  assert.equal(leads()[0].metadata.alerted, false);
});

test('ordered in the last 10 minutes: nothing is written or sent, at either stage', async () => {
  world.tables.orders.push({ id: 'o', customer_email: 'ann@example.com', created_at: ago(9 * MINUTE) });
  for (const stage of ['save', 'left', undefined]) assert.equal((await post({ stage })).suppressed, true);
  assert.equal(leads().length, 0);
  assert.equal(world.alerts.length, 0);
});

test('flood guard: 30 an hour from one address, the rest does nothing', async () => {
  for (let i = 0; i < 33; i += 1) await post({ customerEmail: `a${i}@example.com`, stage: 'left' });
  assert.equal(leads().length, 30);
  assert.equal(world.alerts.length, 30);
  await post({ customerEmail: 'z@example.com' }, '10.9.9.9');
  assert.equal(leads().length, 31, 'someone else is not held up');
});

test('unfinished or missing addresses are ignored', async () => {
  for (const customerEmail of ['', null, 'ann', 'ann@mail', 'a b@mail.com', { x: 1 }, `${'a'.repeat(250)}@mail.com`]) await post({ customerEmail, stage: 'left' });
  assert.equal(leads().length, 0);
  assert.equal(world.alerts.length, 0);
});

test('caps, and a body with the wrong types', async () => {
  await post({ customerName: 'n'.repeat(500), customerPhone: '1'.repeat(90), cartItems: Array.from({ length: 50 }, () => ({ product_name: 'p'.repeat(900), boxes_required: '3', actual_sqft: 'x' })) });
  const [l] = leads();
  assert.deepEqual([l.customer_name.length, l.customer_phone.length, l.metadata.cart_items.length, l.metadata.cart_items[0].product_name.length], [120, 40, 30, 200]);
  assert.deepEqual([l.metadata.cart_items[0].boxes_required, l.metadata.cart_items[0].actual_sqft], [3, null]);
  await post({ customerEmail: 'bob@example.com', cartItems: 'nope', cartValue: 'lots', stage: 'left' });
  await post({ customerEmail: 'cy@example.com', cartItems: [null, 4], cartValue: undefined });
  assert.deepEqual(leads().slice(1).map((x) => [x.customer_email, x.metadata.cart_value, x.metadata.cart_items.length]), [['bob@example.com', null, 0], ['cy@example.com', null, 0]]);
});
