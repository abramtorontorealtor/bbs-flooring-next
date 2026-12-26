// GET /api/cron/lead-followup, the real route on a stand-in database: the owner's alert backstop and the
// abandoned checkout emails. The clock is fixed: 15:15Z = 10:15 in Toronto (open), 06:15Z = 01:15 (shut).
import test, { beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { FAKE_ENV, fakeRest } from './fixtures/fake-rest.mjs';

Object.assign(process.env, FAKE_ENV);
register('./fixtures/jsx-hooks.mjs', import.meta.url); // extensionless imports, next/*
let world;
globalThis.fetch = (...a) => world.fetch(...a);
const { GET } = await import('@/app/api/cron/lead-followup/route.js');

const MINUTE = 60_000; const HOUR = 60 * MINUTE;
const OPEN = Date.parse('2027-01-12T15:15:00Z'); const SHUT = Date.parse('2027-01-12T06:15:00Z');
const at = (now) => { mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now }); };
const CART = [{ product_name: 'Oak 7in', boxes_required: 12, actual_sqft: 268.4, quantity: null }];
let n = 0;
/** An abandoned checkout lead, `age` old. */
const lead = (age, over = {}) => {
  n += 1;
  return {
    id: `l${n}`, source: 'abandoned_checkout', status: 'new', customer_name: 'Ann Lee', customer_email: `s${n}@example.com`, customer_phone: '',
    created_at: new Date(Date.now() - age).toISOString(), metadata: { followup_stage: 0, cart_value: 1000, cart_items: CART, alerted: true }, ...over,
  };
};
const meta = (over) => ({ metadata: { followup_stage: 0, cart_value: 1000, cart_items: CART, ...over } });
beforeEach(() => { at(OPEN); world = fakeRest({}); });
const run = async (rows, { dry = false, orders = [] } = {}) => {
  Object.assign(world.tables, { contact_leads: rows, orders });
  const res = await GET(new Request(`https://bbsflooring.ca/api/cron/lead-followup${dry ? '?dry=1' : ''}`, { headers: { authorization: 'Bearer cron' } }));
  assert.equal(res.status, 200);
  return res.json();
};

test('backstop: only rows marked not alerted, 15 minutes to 24 hours old, without an order', async () => {
  at(SHUT);
  const rows = [
    lead(20 * MINUTE, { ...meta({ alerted: false }), customer_phone: '647-555-0000' }),
    lead(14 * MINUTE, meta({ alerted: false })),
    lead(25 * HOUR, meta({ alerted: false })),
    lead(HOUR, meta({ alerted: true })),
    lead(HOUR, meta({})),
    lead(HOUR, { metadata: null }),
    lead(2 * HOUR, { ...meta({ alerted: false }), customer_email: 'Buyer@Example.com' }),
  ];
  const out = await run(rows, { orders: [{ id: 'o', customer_email: 'buyer@example.com', created_at: new Date().toISOString() }] });
  assert.equal(out.note, 'outside send window', 'it runs at night too');
  assert.equal(out.abandoned_alerts, 1);
  assert.deepEqual(out.errors, []);
  assert.deepEqual(world.alerts, [`🛒 <b>Abandoned Cart — $1000.00</b>\n👤 Ann Lee\n📞 647-555-0000\n📧 ${rows[0].customer_email}\n  • Oak 7in — 268 sqft`]);
  assert.deepEqual(rows[0].metadata, { followup_stage: 0, cart_value: 1000, cart_items: CART, alerted: true });
  assert.equal(world.emails.length, 0);
  assert.equal((await run(rows)).abandoned_alerts, 1, 'only the buyer row is left, and without its order it is owed');
  assert.equal((await run(rows)).abandoned_alerts, 0);
});

test('backstop: a dry run counts and sends nothing; a refused alert stays owed', async () => {
  const rows = [lead(30 * MINUTE, meta({ alerted: false }))];
  assert.equal((await run(rows, { dry: true })).abandoned_alerts, 1);
  assert.deepEqual([world.alerts.length, world.writes], [0, 0]);
  world.telegramOk = false;
  const out = await run(rows);
  assert.equal(out.abandoned_alerts, 0);
  assert.equal(out.errors[0].step, 'abandoned_alert');
  assert.equal(rows[0].metadata.alerted, false);
});

test('backstop: when its own query fails the emails still go out', async () => {
  world.fail = (table, method, url) => url.searchParams.has('metadata->>alerted');
  const out = await run([lead(2 * HOUR)]);
  assert.equal(out.errors[0].step, 'abandoned_alert');
  assert.equal(out.abandoned_first, 1);
  assert.equal(world.emails.length, 1);
});
