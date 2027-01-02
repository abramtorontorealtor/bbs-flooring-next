// checkout_step rows, from lib/track.js in the browser to the row /api/track saves. Run: npm test.
// The real client helper and the real route; only the browser globals and the network are stand-ins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: 'https://db.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service',
});
register('./fixtures/jsx-hooks.mjs', import.meta.url); // extensionless imports, next/*

const beacons = [];
const rows = [];
globalThis.location = { pathname: '/checkout', search: '', protocol: 'https:' };
globalThis.sessionStorage = { getItem: () => null, setItem: () => {} };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { sendBeacon: (url, blob) => beacons.push({ url, blob }) > 0 } });
globalThis.fetch = async (input, init = {}) => {
  const url = String(typeof input === 'string' ? input : input.url || input);
  assert.match(url, /^https:\/\/db\.test\/rest\/v1\/site_events/, `unexpected network call: ${url}`);
  rows.push(JSON.parse(init.body));
  return new Response(null, { status: 201 });
};

const client = await import('../lib/track.js');
// window and document exist only while the browser helper runs: left in place, the Supabase client in
// the route takes the test for a browser and its refresh timer keeps the process open.
const track = (...args) => {
  globalThis.window = globalThis;
  globalThis.document = { cookie: '', referrer: '' };
  try { client.track(...args); } finally { delete globalThis.window; delete globalThis.document; }
};
const { POST } = await import('../app/api/track/route.js');

const deliver = async () => {
  for (const { url, blob } of beacons.splice(0)) {
    const res = await POST(new Request(`https://bbsflooring.ca${url}`, { method: 'POST', body: await blob.text(), headers: { 'user-agent': 'Mozilla/5.0 (iPhone)' } }));
    assert.equal(res.status, 204);
  }
  return rows.splice(0);
};

test('contact_start is saved, and is not swallowed by the steps fired in the same moment', async () => {
  track('checkout_step', { meta: { step: 'view', value: 100, lines: 1 } });
  track('checkout_step', { meta: { step: 'contact_start', via: 'input' } });
  track('checkout_step', { meta: { step: 'contact_done' } });
  track('checkout_step', { meta: { step: 'address_done' } });
  const saved = await deliver();
  assert.deepEqual(saved.map((r) => r.event_type), Array(4).fill('checkout_step'));
  assert.deepEqual(saved.map((r) => r.meta.step), ['view', 'contact_start', 'contact_done', 'address_done']);
  assert.equal(saved[1].meta.via, 'input');
});

test('calculator_step is saved: different steps in the same moment are all kept, a repeat of one is not', async () => {
  const step = (calc, name) => track('calculator_step', { meta: { calc, step: name, from: 'product' } });
  step('flooring', 'room'); step('flooring', 'addons'); step('flooring', 'addons'); step('flooring', 'contact');
  step('stairs', 'contact'); // the same word in the other calculator is its own step
  const saved = await deliver();
  assert.deepEqual(saved.map((r) => [r.event_type, r.meta.calc, r.meta.step]), [
    ['calculator_step', 'flooring', 'room'], ['calculator_step', 'flooring', 'addons'], ['calculator_step', 'flooring', 'contact'],
    ['calculator_step', 'stairs', 'contact'],
  ]);
  assert.deepEqual(saved[0].meta, { calc: 'flooring', step: 'room', from: 'product' });
});

test('photo_open is saved with its page and nothing about the photo; a second photo in the same moment is not a second row', async () => {
  location.pathname = '/stairs';
  track('photo_open'); track('photo_open');
  location.pathname = '/gallery';
  track('photo_open');
  location.pathname = '/checkout';
  const saved = await deliver();
  assert.deepEqual(saved.map((r) => [r.event_type, r.path, r.meta, r.product_name]), [['photo_open', '/stairs', null, null], ['photo_open', '/gallery', null, null]]);
});

test('an event name the route does not know is dropped', async () => {
  track('not_a_real_event');
  track('calculator_steps');
  assert.deepEqual(await deliver(), []);
});
