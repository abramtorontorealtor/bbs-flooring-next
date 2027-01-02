// The road to the quote calculator on a phone, and how far a visitor gets in it: the real bottom bar, page,
// flooring wizard, stair calculator and lib/track.js, without a browser. Run: npm test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import postcss from 'postcss';

register('./fixtures/jsx-hooks.mjs', import.meta.url);
const { mount } = await import('./fixtures/drive-form.mjs');
const { QueryClient, QueryClientContext } = await import('@tanstack/react-query');
const { default: StickyMobileCTA } = await import('@/components/StickyMobileCTA');
const { default: QuoteCalculatorPage } = await import('@/app/quote-calculator/page.jsx');
const { default: QuoteCalculatorClient } = await import('@/components/QuoteCalculatorClient');
const { default: StairCalculatorWidget } = await import('@/components/StairCalculatorWidget');
const { default: MidArticleCTA } = await import('@/components/MidArticleCTA');

const words = (node) => (Array.isArray(node) ? node.map(words).join('') : typeof node === 'string' ? node : words(node?.props?.children ?? ''));
const button = (text) => (p) => p.onClick && words(p.children).includes(text);

// ── a stand-in browser: every beacon is caught, every request answered here ──────────────────────
const store = { getItem: () => null, setItem() {} };
const beacons = [];
const observers = [];
let posts, reply;
const define = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
define('localStorage', store); define('sessionStorage', store);
define('navigator', { sendBeacon: (url, blob) => beacons.push(blob) > 0 });
define('IntersectionObserver', class {
  constructor(seen, options) { Object.assign(this, { seen, options }); observers.push(this); }
  observe() {} disconnect() { this.off = true; }
});
define('fetch', async (url, init) => { posts.push(url); return Response.json(reply.body, { status: reply.status }); });

/** A fresh visit: the dedupe window is keyed by path, so each test gets its own `path`. */
let visit = 0;
function arrive(t, { search = '', path = `/quote-calculator/${visit += 1}` } = {}) {
  beacons.length = observers.length = 0; posts = []; reply = { status: 200, body: { success: true, quoteId: 'q1' } };
  globalThis.__testSearch = search;
  define('location', { pathname: path, search: '', protocol: 'https:' });
  define('document', { cookie: '', referrer: '' });
  define('window', globalThis);
  t.after(() => { delete globalThis.window; delete globalThis.document; globalThis.__testSearch = ''; globalThis.__testUser = null; });
}
const rows = async () => Promise.all(beacons.map(async (b) => JSON.parse(await b.text())));
const steps = async () => (await rows()).filter((r) => r.event_type === 'calculator_step').map((r) => r.meta);
const shows = (step) => { // the browser says this part of the stair calculator came on screen
  const at = observers.findLast((o) => !o.off && o.step === step);
  at.seen([{ isIntersecting: true }]);
};
/** React would hand the element to its ref; the harness does not draw, so the test does. */
const attach = (form) => form.has((p) => {
  if (typeof p.ref === 'function' && p['data-calc-step']) { p.ref({}); observers.at(-1).step = p['data-calc-step']; }
  return false;
});
const FLOOR = { id: 'p1', slug: 'oak', name: 'Oak Natural', category: 'vinyl', price_per_sqft: 3.99, variants_json: [] };
function wizard(client = new QueryClient(), floors = [FLOOR]) {
  if (floors) client.setQueryData(['calculator-products'], floors);
  const form = mount(QuoteCalculatorClient, { contexts: new Map([[QueryClientContext, client]]) });
  form.renderAgain(); // the first paint
  return form;
}
const unlock = async (form, name, action) => {
  for (const [key, value] of [[name, 'Jane Smith'], [name === 'Your Name *' ? 'Phone Number *' : 'Phone number *', '647-527-6077'],
    [name === 'Your Name *' ? 'Email Address *' : 'Email address *', 'jane@example.com']]) form.type(key, value);
  const sent = form.find(button(action)).onClick();
  form.renderAgain(); // the screen changes before the server answers
  await sent;
};

// ── the bottom bar ──────────────────────────────────────────────────────────────────────────────
// In the order of the calendar: the 5 second dedupe in lib/track.js remembers the last tap.
for (const [when, iso] of [['a closed day', '2027-01-02T11:00:00-05:00'], ['open', '2027-01-12T11:00:00-05:00'], ['after closing', '2027-01-12T20:00:00-05:00']]) {
  test(`bottom bar, ${when}: the third cell is Free Quote, with the link of the page and the quote tracking`, async (t) => {
    t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: new Date(iso) });
    t.after(() => { globalThis.__testPath = ''; });
    for (const [path, href] of [['/', '/quote-calculator'], ['/floor-finder', '/quote-calculator'], ['/stairs', '/quote-calculator?intent=stairs'],
      ['/removal/tile', '/quote-calculator?intent=removal']]) {
      arrive(t, { path });
      globalThis.__testPath = path;
      const cells = [];
      const bar = mount(StickyMobileCTA);
      bar.has((p) => { if (p.href) cells.push([words(p.children).trim(), p]); return false; });
      assert.deepEqual(cells.map(([text]) => text), ['Call Now', 'WhatsApp', 'Free Quote', 'Directions'], path);
      assert.equal(cells[2][1].href, href);
      cells[2][1].onClick();
      assert.deepEqual((await rows()).map((r) => [r.event_type, r.meta]), [['cta_click', { cta: 'quote' }]]);
    }
  });
}

test('bottom bar: not on the quote calculator, whatever the hour', (t) => {
  t.after(() => { globalThis.__testPath = ''; });
  globalThis.__testPath = '/quote-calculator'; // usePathname leaves the query string out
  for (const iso of ['2027-01-12T11:00:00-05:00', '2027-01-12T20:00:00-05:00']) {
    t.mock.timers.reset();
    t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: new Date(iso) });
    assert.equal(mount(StickyMobileCTA).has(() => true), false);
  }
});

// ── the page: only the order on a phone changed ─────────────────────────────────────────────────
test('calculator page on a phone: title, two sentences, the wizard, then the rest; not one word changed', () => {
  const page = mount(QuoteCalculatorPage);
  const order = (n) => { const out = []; page.has((p) => { if (p.className?.split(' ').includes(`max-lg:order-${n}`)) out.push(p); return false; }); return out; };
  assert.deepEqual(order(1).map((p) => words(p.children)),
    ['Build an itemized quote in about a minute: materials, installation and extras. At the last step, add your name, phone and email to see the total.']);
  assert.equal(order(2).length, 1);
  assert.equal(order(2)[0].children.props.children.type, QuoteCalculatorClient);
  assert.equal(order(3).length, 3);
  const intro = page.find((p) => 'data-intro' in p);
  assert.equal(words(intro.children).replace(/\s+/g, ' ').trim(), 'Build an itemized quote in about a minute: materials, installation and extras. At the last step, add your name, phone and email to see the total. We email you a copy. Choose from over 1,000 flooring products including engineered hardwood, solid hardwood, vinyl, and laminate from top brands like Vidar, Wickham, NAF, and more. Have a written quote from another store? Send it over.');
});

test('calculator page on a phone with a floor picked: the wizard first, both sentences under it', () => {
  const place = (selector) => { // the order app/globals.css gives this selector, when its rule holds at every width
    const found = [];
    postcss.parse(readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8')).each((rule) => {
      if (rule.selectors?.includes(selector)) rule.walkDecls('order', (d) => { found.push(Number(d.value)); });
    });
    return found;
  };
  const arrival = '[data-install-path]:has([data-floor-arrival]) [data-intro]';
  assert.deepEqual(place(`${arrival} span:first-child`), [3]); // the wizard is 2, the other pieces are 3
  assert.deepEqual(place(arrival), [1]); // from lg up: the whole intro, after the wizard (0)
  const intro = mount(QuoteCalculatorPage).find((p) => 'data-intro' in p);
  assert.match(words(intro.children[0].props.children[0]), /^Build an itemized quote/); // the span the rule moves
});

test('calculator page: "or use the calculator below" shows from lg up only, the Call button everywhere', () => {
  const page = mount(QuoteCalculatorPage);
  const lines = [];
  page.has((p) => { if (typeof p.children === 'string' && p.children.includes('or use the calculator below')) lines.push(p.className.split(' ')); return false; });
  assert.equal(lines.length, 2);
  assert.ok(['hidden', 'lg:block'].every((c) => lines[0].includes(c)) && !lines[0].includes('sm:block'));
  assert.ok(['sm:hidden', 'max-lg:hidden'].every((c) => lines[1].includes(c))); // never from sm up before, so now at no width
  assert.doesNotMatch(page.find((p) => p.href === 'tel:6474281111').className ?? '', /hidden/);
});

test('blog, the box in the middle of an article: a stair reader lands on the stair calculator', (t) => {
  const link = (productType) => mount(MidArticleCTA, { props: { productType } }).find((p) => p.href?.startsWith('/quote-calculator')).href;
  assert.equal(link('stair'), '/quote-calculator?intent=stairs');
  for (const other of ['vinyl', 'hardwood', 'solid-hardwood', 'laminate', null]) assert.equal(link(other), '/quote-calculator');
  arrive(t, { search: link('stair').split('?')[1] }); // and the page reads that link as stairs
  assert.equal(wizard().find((p) => p.intent && p.onChange).intent, 'stairs');
});

// ── step events ─────────────────────────────────────────────────────────────────────────────────
const flooring = (from, ...names) => names.map((step) => ({ calc: 'flooring', step, from }));
const stairs = (from, ...names) => names.map((step) => ({ calc: 'stairs', step, from }));

test('flooring, no floor picked yet: one row per step in the order shown, one when saved, and nothing typed', async (t) => {
  arrive(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const form = wizard();
  assert.deepEqual(await steps(), flooring('bare', 'product'));
  form.find((p) => p.value === 'Oak Natural' && p.onSelect).onSelect();
  form.find(button('Continue to Room Details')).onClick();
  form.find(button('500 sqft')).onClick();
  form.find(button('Continue to Add-Ons')).onClick();
  form.renderAgain();
  t.mock.timers.tick(10_000); // past the 5 second dedupe of lib/track.js
  form.find(button('Back')).onClick(); // back and forth: still one row each
  form.find(button('Continue to Add-Ons')).onClick();
  form.find(button('Get My Free Quote')).onClick();
  form.renderAgain();
  assert.deepEqual(await steps(), flooring('bare', 'product', 'room', 'addons', 'contact'));
  await unlock(form, 'Your Name *', 'Unlock My Quote');
  form.renderAgain();
  assert.deepEqual(await steps(), flooring('bare', 'product', 'room', 'addons', 'contact', 'quote', 'saved'));
  for (const row of (await rows()).filter((r) => r.event_type === 'calculator_step')) {
    assert.deepEqual([row.product_id, row.product_slug, row.product_name], [null, null, null]);
    assert.doesNotMatch(JSON.stringify(row), /jane|smith|647|example|Oak|500/i);
  }
  assert.deepEqual(posts, ['/api/quotes/send']);
});

test('flooring from a product page: the first row is the room step, also when the floors load late', async (t) => {
  arrive(t, { search: 'product_id=p1' });
  wizard();
  assert.deepEqual(await steps(), flooring('product', 'room'));

  arrive(t, { search: 'product_id=p1' });
  const client = new QueryClient();
  const form = wizard(client, null);
  assert.deepEqual(await steps(), [], 'Loading products… is not a step');
  client.setQueryData(['calculator-products'], [FLOOR]);
  form.renderAgain();
  assert.deepEqual(await steps(), flooring('product', 'room'));
  form.find(button('Back')).onClick();
  form.renderAgain();
  assert.deepEqual(await steps(), flooring('product', 'room', 'product'));
});

test('flooring from a product page whose floor is not in the calculator: the product step, which is what is on screen', async (t) => {
  arrive(t, { search: 'product_id=hidden' });
  wizard();
  assert.deepEqual(await steps(), flooring('product', 'product'));
});

test('flooring: a send the server refused shows the total but is not a save', async (t) => {
  t.mock.method(console, 'error', () => {});
  arrive(t, { search: 'product_id=p1&sqft=400' });
  reply = { status: 500, body: { success: false } };
  const form = wizard();
  form.find(button('Continue to Add-Ons')).onClick();
  form.find(button('Get My Free Quote')).onClick();
  await unlock(form, 'Your Name *', 'Unlock My Quote');
  form.renderAgain();
  assert.deepEqual((await steps()).map((m) => m.step), ['room', 'addons', 'contact', 'quote']);
});

test('stairs on a stair page: nothing until it is on screen, then one row per part, one when saved', async (t) => {
  arrive(t);
  const form = mount(StairCalculatorWidget);
  attach(form);
  assert.deepEqual(await steps(), []);
  observers[0].seen([{ isIntersecting: false }]);
  assert.deepEqual(await steps(), []);
  shows('configure'); shows('contact');
  attach(form); shows('configure'); // drawn again
  await unlock(form, 'Your name *', 'Unlock My Stair Quote');
  assert.deepEqual(await steps(), stairs('stairs', 'configure', 'contact', 'quote', 'saved'));
  assert.doesNotMatch(JSON.stringify(await rows()), /jane|smith|647|example/i);
});

test('stairs on the quote page: from says how the visitor arrived, and opening the tab twice is one row', async (t) => {
  for (const [search, from] of [['intent=stairs', 'stairs'], ['', 'bare'], ['product_id=p1', 'product']]) {
    arrive(t, { search });
    const form = wizard();
    if (from !== 'stairs') form.find((p) => p.intent && p.onChange).onChange('stairs');
    const { logStep } = form.find((p) => p.storefront && p.logStep);
    for (let i = 0; i < 2; i += 1) { attach(mount(StairCalculatorWidget, { props: { storefront: true, logStep } })); shows('configure'); }
    assert.deepEqual((await steps()).filter((m) => m.calc === 'stairs'), stairs(from, 'configure'), search);
  }
});
