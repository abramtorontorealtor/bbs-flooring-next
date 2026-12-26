// A collection card's cover colour: the owner's pick leads when it is in the group.
import test from 'node:test';
import assert from 'node:assert/strict';
import { groupByCollection, COVER_SLUGS } from '../lib/collection-groups.js';

const BRONTE = 'bronte-bbs-reserve-select-better-engineered-american-oak-hardwood-flooring';
const row = (slug, more = {}) => ({ id: slug, slug, name: slug, brand: 'BBS Reserve', collection: 'Engineered Hardwood', category: 'engineered_hardwood', price_per_sqft: 4.29, sale_price_per_sqft: 3.59, ...more });

test('Bronte is the cover of its card even when another colour ranks first', () => {
  assert.equal(COVER_SLUGS.has(BRONTE), true);
  const [g] = groupByCollection([row('playter-x'), row('unionville-x'), row(BRONTE)]);
  assert.equal(g.hero.slug, BRONTE);
  assert.equal(g.count, 3);
  assert.deepEqual(g.colours.map((c) => c.slug), ['playter-x', 'unionville-x', BRONTE]);
});

test('a filter that leaves Bronte out falls back to the first colour', () => {
  const [g] = groupByCollection([row('playter-x'), row('unionville-x')]);
  assert.equal(g.hero.slug, 'playter-x');
});

test('other collections keep their first colour as the cover', () => {
  const [g] = groupByCollection([row('a', { brand: 'Vidar', collection: 'X' }), row('b', { brand: 'Vidar', collection: 'X' })]);
  assert.equal(g.hero.slug, 'a');
});
