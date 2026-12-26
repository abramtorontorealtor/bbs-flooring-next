// The /cheap-flooring-gta shelf (lib/cheapest-floors.js) and the page's own price filter.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cheapestFloorGroups } from '../lib/cheapest-floors.js';
import { cheapFlooringGtaData } from '../data/landingPages.js';

const floor = (slug, price, more = {}) => ({ id: slug, slug, name: slug, brand: 'B', collection: slug, image_url: 'x.jpg', in_stock: true, is_variant: false, price_per_sqft: price, ...more });

test('cheapest first, sale price counts, one card per collection led by its cheapest colour', () => {
  const g = cheapestFloorGroups([
    floor('c', 2.4), floor('a1', 2.3, { collection: 'A' }), floor('a2', 2.6, { collection: 'A', sale_price_per_sqft: 1.49 }), floor('b', 1.99),
  ], cheapFlooringGtaData.productFilter);
  assert.deepEqual(g.map((x) => [x.hero.slug, x.count]), [['a2', 2], ['b', 1], ['c', 1]]);
});

test('sold out, hidden price, no picture, too dear and option rows stay off the shelf', () => {
  const g = cheapestFloorGroups([
    floor('sold', 1.5, { in_stock: false }), floor('hidden', 1.5, { hide_price: true }), floor('blank', 1.5, { image_url: null }),
    floor('dear', 4), floor('option', 1.5, { is_variant: true }), floor('noprice', null),
  ], cheapFlooringGtaData.productFilter);
  assert.deepEqual(g, []);
});
