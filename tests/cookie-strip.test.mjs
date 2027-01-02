// First visit on a phone (Jan 2 2027): the cookie banner lay on top of every bottom bar, so 'Call Now' and 'Add' did
// nothing until it was answered. While it is up the bars stand above it. Reads app/globals.css. Run: npm test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import postcss from 'postcss';

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const UP = 'html:has([data-cookie-consent])';
const rules = [];
postcss.parse(file('app/globals.css')).walkRules((rule) => {
  if (!rule.selector.includes(UP)) return;
  const set = Object.fromEntries(rule.nodes.filter((n) => n.type === 'decl').map((d) => [d.prop, d.value]));
  rules.push({ selector: rule.selector, set, media: rule.parent.type === 'atrule' ? rule.parent.params : null });
});
const BARS = `${UP} [data-sticky-bar]:not([data-cookie-consent], .checkout-total-bar)`;
const rule = (selector) => { const r = rules.find((x) => x.selector === selector); assert.ok(r, selector); return r; };

test('while the cookie banner is up, every other bottom bar stands above it; the banner itself stays down', () => {
  const bar = rule(BARS), growth = rule(`${BARS}::after`);
  assert.deepEqual(bar.set, { 'margin-bottom': '-5.5rem', transform: 'translateY(-5.5rem)' });
  assert.equal(growth.set.height, '5.5rem');
  for (const r of [bar, growth]) assert.equal(r.media, '(max-width: 1023px)'); // from lg up the bars are gone
});

test('the end of the page grows with the bar; the cart and checkout bars keep their own rule', () => {
  assert.equal(rule(`${UP} body`).set['padding-bottom'], 'calc(72px + 5.5rem)');
  assert.equal(rule(`${UP} body:has([data-product-page] [data-sticky-bar])`).set['padding-bottom'], 'calc(15.5rem + env(safe-area-inset-bottom))');
  assert.deepEqual(rule(`${UP} :is(.checkout-total-bar, .cart-checkout-bar)`).set, { 'padding-bottom': '5.5rem' });
});

test('on a phone the banner has a ceiling of 5.5rem: 1rem outside, 1.25rem inside, 3.25rem of text', () => {
  const src = file('components/CookieConsent.jsx');
  assert.match(src, /data-cookie-consent className="fixed bottom-0 left-0 right-0 z-50 p-2 lg:p-4 /);
  assert.match(src, /px-3 py-2\.5 lg:px-5 lg:py-3\.5/);
  assert.match(src, /max-h-\[3\.25rem\] overflow-y-auto/);
});

test('every bar fixed to the bottom of a phone screen carries the mark the rule looks for', () => {
  const dirs = ['components', 'components/service'];
  const bars = dirs.flatMap((dir) => readdirSync(new URL(`../${dir}/`, import.meta.url)).filter((f) => f.endsWith('.jsx'))
    .flatMap((f) => [...file(`${dir}/${f}`).matchAll(/<\w+[^<]*?className="([^"]*\bfixed\b[^"]*)"[^<]*?>/g)].map((m) => [f, m[0], m[1].split(/\s+/)])))
    .filter(([, , c]) => c.includes('bottom-0') && (c.includes('inset-x-0') || c.includes('left-0')) && (c.includes('lg:hidden') || c.includes('md:hidden')));
  assert.ok(bars.length >= 8, `${bars.length} bars found`);
  for (const [f, tag] of bars) assert.match(tag, /data-sticky-bar|cart-checkout-bar/, f);
});
