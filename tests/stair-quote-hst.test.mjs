// A stair quote is priced before tax: it must say so, and never print 'HST (13%) $0.00' (Dec 27 2026).
// The real POST /api/quotes/send, emails, alert and calculator run; only the network is a stand-in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register, registerHooks } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const LABEL = 'Estimate before HST';
const NOTE = 'HST (13%) is added on your invoice.';
const ZERO_HST = /HST(?:\s*\(?13%\)?)?[\s:]*C?\$\s*0(?:\.0+)?(?![.\d])/i;

Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: 'https://db.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service',
  BREVO_API_KEY: 'x', TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_CHAT_ID: '1',
});
register('./fixtures/jsx-hooks.mjs', import.meta.url);
// The calculator opens locked and unlocks on a click: start it unlocked to render the result.
registerHooks({
  load(url, ctx, next) {
    const out = next(url, ctx);
    if (!url.endsWith('/StairCalculatorWidget.jsx')) return out;
    const code = String(out.source);
    assert.ok(code.includes("useState('locked')"), 'the lock moved: update this test');
    return { ...out, source: code.replace("useState('locked')", "useState('unlocked')") };
  },
});

let world;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url || input);
  const body = init.body ? JSON.parse(init.body) : null;
  if (url.host === 'api.brevo.com') { world.emails.push(body); return json({ messageId: 'm' }, 201); }
  if (url.host === 'api.telegram.org') { world.alerts.push(body.text); return json({ ok: true }); }
  if (url.host !== 'db.test') throw new Error(`no network in tests: ${url.host}`);
  if (url.pathname === '/rest/v1/quotes' && init.method === 'POST') return json({ id: 'q1', ...(Array.isArray(body) ? body[0] : body) }, 201);
  return json([]);
};
const { POST } = await import('@/app/api/quotes/send/route.js');
let shopper = 0; // one IP each: the route takes 5 per IP (tests/quote-send-guard.test.mjs)
const { default: StairCalculatorWidget } = await import('@/components/StairCalculatorWidget.jsx');

/** Tags out, one space between: what a reader sees, in order. */
const text = (html) => html.replace(/<(style|script)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

async function send(quote) {
  world = { emails: [], alerts: [] };
  const res = await POST(new Request('https://bbsflooring.ca/api/quotes/send', { method: 'POST', headers: { 'x-forwarded-for': `shopper-${++shopper}` }, body: JSON.stringify({ quote }) }));
  assert.equal(res.status, 200);
  const to = (mine) => text(world.emails.find((m) => (m.to[0].email === 'c@example.com') === mine).htmlContent);
  return { customer: to(true), admin: to(false), alert: text(world.alerts[0]) };
}
const who = { customer_name: 'Sam', customer_email: 'c@example.com', customer_phone: '6470000000' };
// What the calculator posts: subtotal = total, tax 0.
const stairs = (total, over = {}) => ({
  ...who, product_name: 'Stair Renovation', total, subtotal: total, tax: 0, stair_tread_count: 13, stair_pie_count: 0,
  stair_refinish: false, stair_posts: 0, stair_pickets: 26, stair_stringers: { count: 1, type: 'white' },
  stair_nosing: { lf: 10, type: 'new' }, stair_railing: null, stair_landing: null, stair_species: 'red_oak', stair_total: total, ...over,
});

test('stair quote: both emails and the alert say before HST, with the note under the total', async () => {
  const cases = [
    stairs(3655),
    stairs(3655, { tax: null }),
    // Railing work only: no treads, so nothing may hang on the tread count.
    stairs(650, { stair_tread_count: 0, stair_stringers: { count: 0, type: 'white' }, stair_nosing: { lf: 0, type: 'new' } }),
  ];
  for (const quote of cases) {
    const out = await send(quote);
    const total = `$${quote.total.toFixed(2)}`;
    for (const [name, seen] of Object.entries(out)) {
      assert.ok(seen.includes(`${LABEL} ${total} ${NOTE}`), `${name}: ${seen.slice(-600)}`);
      assert.doesNotMatch(seen, ZERO_HST, name);
      assert.ok(!seen.includes('Estimated Total'), name);
    }
  }
});

test('floor quote: its HST line and total label stay as they were', async () => {
  const out = await send({ ...who, product_name: 'Oak Natural', square_footage: 500, price_per_sqft: 4, flooring_cost: 2000, subtotal: 2000, tax: 260, total: 2260 });
  assert.ok(out.customer.includes('Subtotal $2000.00 HST (13%) $260.00 Estimated Total $2260.00'));
  assert.ok(out.admin.includes('Subtotal $2000.00 HST (13%) $260.00 Total $2260.00'));
  assert.ok(out.alert.includes('Subtotal $2000.00 + HST $260.00 = $2260.00'));
  for (const seen of Object.values(out)) assert.ok(!seen.includes(LABEL) && !seen.includes(NOTE));
});

test('stair quote that does carry tax keeps its HST line', async () => {
  const out = await send(stairs(1130, { subtotal: 1000, tax: 130 }));
  assert.ok(out.customer.includes('HST (13%) $130.00 Estimated Total $1130.00'));
  assert.ok(!out.customer.includes(NOTE));
});

test('calculator result: the same two strings, no other total label, no $0.00 HST', () => {
  const seen = text(renderToStaticMarkup(createElement(StairCalculatorWidget)));
  assert.ok(seen.includes(`${LABEL} $3,655 ${NOTE}`), seen.slice(-900));
  assert.doesNotMatch(seen, /Estimated Total/);
  assert.doesNotMatch(seen, ZERO_HST);
});

test('the zero-HST guard catches what was printed before', () => {
  for (const old of ['HST (13%) $0.00', 'Subtotal $3655.00 + HST $0.00 = $3655.00']) assert.match(old, ZERO_HST);
  for (const fine of [NOTE, 'HST (13%) $260.00', 'HST (13%) $0.65']) assert.doesNotMatch(fine, ZERO_HST);
});
