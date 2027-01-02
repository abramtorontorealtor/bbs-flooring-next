// The cart on a phone (Jan 2 2027): rows that fit at 320 px, one control per Checkout, no new spoken word, and the
// hooks the phone bar hangs on. Reads the source. Run: npm test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const file = (path) => readFileSync(new URL(`../components/${path}`, import.meta.url), 'utf8');
const C = file('CartClient.jsx'), A = file('CartFloorAddons.jsx'), Q = file('CartQuoteBox.jsx');
const count = (src, s) => src.split(s).length - 1;

test('the accessory Qty row wraps', () => {
  const block = C.slice(C.indexOf('{accessoryItems.map('), C.indexOf('{transitionItems.map('));
  const at = block.search(/<span[^>]*>Qty:<\/span>/);
  assert.ok(at > 0, 'the accessory block has its Qty: label');
  const row = block.slice(0, at).match(/<div className="([^"]*)">\s*$/);
  assert.ok(row, 'the label sits directly in its row');
  assert.ok(row[1].split(/\s+/).includes('flex-wrap'), row[1]);
});

test('one control per action', () => {
  assert.doesNotMatch(C, /<Link\b(?:(?!<\/?Link\b)[\s\S])*?<Button\b/, 'no <Link> holds a <Button>');
  const checkout = C.slice(C.indexOf('const checkoutButton = '), C.indexOf('Checkout · C$'));
  assert.match(checkout, /<Button\b[^>]*\basChild\b/);
  assert.equal(count(checkout, 'onClick='), 1);
  assert.equal(count(C, "'begin_checkout'"), 1);
  assert.equal(count(C, "'InitiateCheckout'"), 1);
});

test('no new spoken word', () => {
  for (const [name, src] of Object.entries({ C, A, Q })) assert.equal(count(src, 'aria-label='), 0, name);
});

test('the cart bar keeps its hooks, and nothing reads through it', () => {
  const tag = C.match(/<div [^<]*data-cart-sticky[^<]*?>/)?.[0];
  assert.ok(tag);
  const cls = tag.match(/className="([^"]*)"/)?.[1]; // a plain string: tests/cookie-strip.test.mjs reads it
  assert.ok(cls);
  for (const c of ['cart-checkout-bar', 'lg:hidden', 'fixed bottom-0 inset-x-0']) assert.ok(cls.includes(c), c);
  assert.doesNotMatch(tag, /data-sticky-bar/);
  assert.doesNotMatch(tag, /backdrop-blur/);
});

test('the quote trap is untouched', () => {
  for (const s of ['name="website"', 'tabIndex={-1}', '-left-[9999px]']) assert.ok(Q.includes(s), s);
});
