// /clearance title + description (Dec 28 2026). The price in the search-result title is computed
// from the same in-stock rows as the page's JSON-LD lowPrice; it used to be typed and went stale
// ('From $1.79/sqft' while the cheapest floor was 1.49). Run: npm test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clearanceInStock, clearancePrices, clearanceLowPrice, clearanceMeta } from '../lib/clearance-meta.js';

const row = (over = {}) => ({ id: 'p', price_per_sqft: 3.99, sale_price_per_sqft: null, is_variant: false, hide_price: false, in_stock: true, ...over });

test('the price set: sale price wins, sold-out, variant, call-for-pricing and unpriced rows are out', () => {
  const all = [
    row({ id: 'a', price_per_sqft: 3.99, sale_price_per_sqft: 2.49 }),
    row({ id: 'b', price_per_sqft: 1.49 }),
    row({ id: 'sold-out', price_per_sqft: 0.99, in_stock: false }),
    row({ id: 'variant', price_per_sqft: 0.89, is_variant: true }),
    row({ id: 'call', price_per_sqft: 0.79, hide_price: true }),
    row({ id: 'zero', price_per_sqft: 0 }),
    row({ id: 'text', price_per_sqft: 'abc' }),
    row({ id: 'stock-unknown', price_per_sqft: 5.1, in_stock: null }),
  ];
  const prices = clearancePrices(clearanceInStock(all));
  assert.deepEqual([...prices].sort((x, y) => x - y), [1.49, 2.49, 5.1]);
  assert.equal(clearanceLowPrice(prices), '1.49');
});

test('nothing priced = no price, and bad input does not throw', () => {
  assert.equal(clearanceLowPrice([]), null);
  assert.equal(clearanceLowPrice(undefined), null);
  assert.deepEqual(clearancePrices(null), []);
  assert.deepEqual(clearanceInStock(undefined), []);
});

test('the title carries the computed price, fits a search result, and types no price of its own', () => {
  const { title, description } = clearanceMeta('1.49');
  assert.equal(title, 'Flooring Sale & Clearance: Hardwood, Vinyl from $1.49/sq ft');
  assert.ok(title.length <= 60, `title is ${title.length} characters`);
  assert.ok(description.includes('up to 30% off, from $1.49/sq ft. First-quality'));
  assert.equal(clearanceMeta('2.05').title, 'Flooring Sale & Clearance: Hardwood, Vinyl from $2.05/sq ft');
  // A two-digit price still fits.
  assert.ok(clearanceMeta('10.99').title.length <= 60);
});

test('with no price the title and description still read as sentences', () => {
  const { title, description } = clearanceMeta(null);
  assert.equal(title, 'Flooring Sale & Clearance: Hardwood, Vinyl & Laminate');
  assert.ok(!/\$|undefined|null|NaN/.test(title + description));
  assert.ok(description.includes('up to 30% off. First-quality'));
});

test('the page builds its title and its JSON-LD lowPrice from this one module, canonical unchanged', () => {
  const src = readFileSync(new URL('../app/clearance/page.jsx', import.meta.url), 'utf8');
  assert.ok(!/\$\d/.test(src), 'no typed dollar figure in app/clearance/page.jsx');
  assert.ok(src.includes('lowPrice: clearanceLowPrice(prices)'));
  assert.ok(src.includes('clearanceMeta(clearanceLowPrice(clearancePrices(products)))'));
  assert.ok(src.includes("alternates: { canonical: '/clearance' }"));
  assert.ok(!/robots|noindex/.test(src));
});
