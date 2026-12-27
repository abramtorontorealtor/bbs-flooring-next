// Which option a product page opens on (lib/promo-price.js defaultVariant). Dec 27 2026: two Vidar
// floors we had in stock opened on a sold-out option, so the page said 'Out of Stock' at first sight.
import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultVariant, inStockOpening } from '../lib/promo-price.js';

const opt = (sku, grade, in_stock, extra = {}) => ({ sku, pattern: 'Standard', width: '7 1/2"', grade, in_stock, ...extra });
const floor = (variants_json, extra = {}) => ({ has_variants: true, variants_json, ...extra });
const opens = (p, now) => defaultVariant(p, now)?.sku;

test('usual option in stock: same pick, no swap', () => {
  const p = floor([opt('char', 'Character', true), opt('sel', 'Select', false), opt('ab', 'Select & Better', true)]);
  assert.equal(opens(p), 'char');
  assert.equal(inStockOpening(p), null);
});

test('usual option out, others in: first in-stock grade', () => {
  const p = floor([opt('char', 'Character', false), opt('sel', 'Select', true), opt('ab', 'Select & Better', true)]);
  assert.equal(opens(p), 'sel');
  assert.equal(inStockOpening(p).sku, 'sel');
});

test('usual option out: the pattern ranking counts in-stock options only', () => {
  const click = { pattern: 'Click System', width: '5"' };
  const p = floor([
    opt('std', 'Select', false), opt('hb', 'Select & Better', true, { pattern: 'Herringbone', width: '5"' }),
    opt('ch', 'Select & Better', true, { pattern: 'Chevron', width: '5"' }),
    opt('c1', 'Character', false, click), opt('c2', 'Select', false, click), opt('c3', 'Select & Better', false, click),
  ]);
  assert.equal(opens(p), 'hb');
});

test('every option out: same pick as before, no swap', () => {
  const p = floor([opt('sel', 'Select', false), opt('ab', 'Select & Better', false)]);
  assert.equal(opens(p), 'sel');
  assert.equal(inStockOpening(p), null);
});

test('whole floor marked out: same pick as before, whatever its options say', () => {
  const p = floor([opt('sel', 'Select', false), opt('ab', 'Select & Better', true)], { in_stock: false });
  assert.equal(opens(p), 'sel');
  assert.equal(inStockOpening(p), null);
});

test('made to order is not out of stock: it stays the pick, and it can be the fallback', () => {
  assert.equal(opens(floor([opt('mto', 'Select', false, { made_to_order: true }), opt('ab', 'Select & Better', true)])), 'mto');
  assert.equal(opens(floor([opt('sel', 'Select', false), opt('mto', 'Select & Better', false, { made_to_order: true })])), 'mto');
});

test('a missing stock flag is not out of stock', () => {
  assert.equal(opens(floor([opt('sel', 'Select', undefined), opt('ab', 'Select & Better', true)])), 'sel');
});

test('a live promo option still leads', () => {
  const p = floor([opt('char', 'Character', false), opt('sel', 'Select', true), opt('ab', 'Select & Better', true, { promo_price: 5.49 })],
    { hide_price: true, promo: { until: '2026-12-31' } });
  assert.equal(opens(p, new Date('2026-12-20T17:00:00Z')), 'ab');
  assert.equal(opens(p, new Date('2027-01-02T17:00:00Z')), 'sel');
});

test('options stored as text, and no options at all', () => {
  assert.equal(opens(floor(JSON.stringify([opt('a', 'Character', false), opt('b', 'Select', true)]))), 'b');
  assert.equal(defaultVariant(floor([])), null);
  assert.equal(inStockOpening(floor([])), null);
});
