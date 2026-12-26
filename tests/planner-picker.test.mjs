// The /planner floor picker, pure parts: one row per collection from calculator-shaped rows,
// search, order, labels, and every price through the planner's own unitPrice().
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildPickerRows, buildSearchIndex, colourLabel, colourMap, colourNote, floorsInOtherRooms, plankWidth, recentFloors, specLine,
} from '../lib/planner-picker.js';
import { COVER_SLUGS } from '../lib/collection-groups.js';

// The real unitPrice() out of PlannerClient.jsx (what a room is charged), not a copy of it.
const source = readFileSync(new URL('../components/PlannerClient.jsx', import.meta.url), 'utf8');
const unitPrice = new Function(`${source.match(/function unitPrice\(p\) \{[\s\S]*?\n\}/)[0]}; return unitPrice;`)();

let n = 0;
const row = (name, more = {}) => ({
  id: `id${(n += 1)}`, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, sku: `SKU-${n}`, category: 'vinyl', subcategory: null,
  brand: 'Woden Flooring', collection: '10 Collection', colour: name.split(' - ')[0], price_per_sqft: 3.99, sale_price_per_sqft: null,
  is_on_sale: false, hide_price: false, image_url: `https://cdn.bbsflooring.ca/${n}.webp`, sqft_per_box: 15, in_stock: true, thickness: '10mm',
  specifications: '', species: null, dimensions: '10mm x 9" x 60"', wear_layer: '22mil', is_waterproof: true, sort_score: 50, sort_score_all: 50, ...more,
});
const wood = (name, more = {}) => row(name, {
  brand: 'NAF Flooring', collection: 'Classic Hardwood', category: 'engineered_hardwood', thickness: '3/4"', species: 'White Oak',
  dimensions: '6 1/2" x 3/4" x RL', wear_layer: '1.5mm', is_waterproof: false, price_per_sqft: 4.89, ...more,
});
const build = (products, filters = {}) => buildPickerRows(buildSearchIndex(products), filters, unitPrice);

test('one row per brand + collection, with every colour inside', () => {
  const floors = [row('1001 Sandy Cove - Woden 10mm Vinyl Flooring'), row('1002 Beach Bluff - Woden 10mm Vinyl Flooring'), wood('Latte - NAF Oak'),
    row('Lone - Other 10mm', { brand: 'Other' })];
  const { rows, counts, colourCount } = build(floors);
  assert.equal(rows.length, 3);
  assert.equal(rows.reduce((s, r) => s + r.colours.length, 0), 4);
  assert.equal(colourCount, 4);
  assert.deepEqual(counts, { all: 3, engineered_hardwood: 1, vinyl: 2, laminate: 0, solid_hardwood: 0 });
});

test('order: sort_score_all for all categories, sort_score inside one, never A to Z', () => {
  const a = row('Aaa - x', { collection: 'A', sort_score: 90, sort_score_all: 10 });
  const z = row('Zzz - x', { collection: 'Z', sort_score: 10, sort_score_all: 90 });
  assert.deepEqual(build([a, z]).rows.map((r) => r.name), ['Z', 'A']);
  assert.deepEqual(build([a, z], { cat: 'vinyl' }).rows.map((r) => r.name), ['A', 'Z']);
});

test('the photo is the top ranked colour, and the top ranked MATCH in a search', () => {
  const floors = [row('Amber - x', { sort_score_all: 1 }), row('Best - x', { sort_score_all: 99 }), row('Storm Grey - x', { sort_score_all: 5 })];
  assert.equal(build(floors).rows[0].hero.colour, 'Best');
  const [r] = build(floors, { query: 'grey' }).rows;
  assert.equal(r.hero.colour, 'Storm Grey');
  assert.deepEqual(r.colours.map((c) => c.colour), ['Storm Grey']);
  assert.deepEqual(r.others.map((c) => c.colour), ['Best', 'Amber']);
  assert.equal(r.total, 3);
});

test("the owner's cover colour leads its row, but not a search it does not match", () => {
  const cover = wood('Bronte - x', { slug: [...COVER_SLUGS][0], sort_score_all: 1 });
  const floors = [wood('Grey Mist - x', { sort_score_all: 90 }), cover];
  assert.equal(build(floors).rows[0].hero.colour, 'Bronte');
  assert.equal(build(floors, { query: 'grey' }).rows[0].hero.colour, 'Grey Mist');
});

test('a colour with no photo does not stand for the collection', () => {
  const [r] = build([row('A - x', { image_url: null, sort_score_all: 99 }), row('B - x')]).rows;
  assert.equal(r.hero.colour, 'B');
});

test('search: gray = grey, brand, SKU, species, category words, waterproof, nonsense', () => {
  const floors = [row('Cloud Grey - x'), wood('Latte - y', { species: 'Hickory', sku: 'NAF-LATTE' })];
  const names = (query) => build(floors, { query }).rows.map((r) => r.name);
  assert.deepEqual(names('gray'), names('grey'));
  assert.deepEqual(names('GRAY'), ['10 Collection']);
  assert.deepEqual(names('woden'), ['10 Collection']);
  assert.deepEqual(names('naf-latte'), ['Classic Hardwood']);
  assert.deepEqual(names('hickory'), ['Classic Hardwood']);
  assert.deepEqual(names('engineered'), ['Classic Hardwood']);
  assert.deepEqual(names('vinyl'), ['10 Collection']);
  assert.deepEqual(names('waterproof'), ['10 Collection']);
  assert.deepEqual(names('zzqqx'), []);
});

test('quick filters: waterproof and on sale keep the matching colours only', () => {
  const floors = [row('A - x'), row('B - x', { sale_price_per_sqft: 2.99 }), wood('C - y')];
  assert.deepEqual(build(floors, { waterproof: true }).rows.map((r) => r.total), [2]);
  const [r] = build(floors, { sale: true }).rows;
  assert.deepEqual([r.colours.length, r.others.length, r.saleNote, r.priceMin], [1, 1, 'Sale', 2.99]);
  assert.equal(build(floors).rows.find((x) => x.name === '10 Collection').saleNote, 'Sale on 1 of 2 colours');
});

test('prices go through unitPrice: the row never shows a price the room is not charged', () => {
  // A sale price ABOVE the regular one: the room is charged 5.00, the grids would show 3.99.
  const [r] = build([row('A - x', { sale_price_per_sqft: 5 }), row('B - x', { sale_price_per_sqft: 2.59 })]).rows;
  assert.deepEqual([r.priceMin, r.priceMax, r.pricesVary], [2.59, 5, true]);
  assert.equal(r.colours.map(unitPrice).includes(r.priceMax), true);
  const [same] = build([row('A - x'), row('B - x')]).rows;
  assert.deepEqual([same.priceMin, same.pricesVary, same.tilePrices], [3.99, false, false]);
  assert.equal('minPrice' in same, false);
});

test('colour name: a broken or copied colour value is not trusted over the product name', () => {
  assert.equal(colourLabel({ name: '6661-10 - Simba Universe 6.5mm Vinyl Flooring', colour: 'Oct-61' }), '6661-10');
  assert.equal(colourLabel({ name: 'Harbour Oak - Northernest 12mm Laminate', colour: 'Everest Oak' }), 'Harbour Oak');
  assert.equal(colourLabel({ name: 'TF SPC 310 — Maple Nature', colour: 'Maple Nature' }), 'Maple Nature');
  assert.equal(colourLabel({ name: 'XB720165 - Simba Danube 12mm Laminate', colour: null }), 'XB720165');
});

test('plank width from every way the makers write it', () => {
  const w = (dimensions) => plankWidth({ dimensions });
  assert.equal(w('6 1/2" x 3/4" x RL'), 6.5);
  assert.equal(w('7½" x 18mm x 1900mm (RL)'), 7.5);
  assert.equal(w('75" (RL) × 7-1/2" × 5/8"'), 7.5);
  assert.equal(w('60" × 9" (1524mm × 229mm)'), 9);
  assert.equal(w('7mm x 182mm x 1524mm'), 7.2);
  assert.equal(w('1/2" x 5" x 4\' Click'), 5);
  assert.equal(w(null), null);
});

test('spec line says what the rows have and leaves out what they do not', () => {
  assert.equal(specLine([row('A - x')]), 'Waterproof · 10mm thick · 9" wide');
  assert.equal(specLine([wood('A - x'), wood('B - x', { dimensions: '5" x 3/4" x RL' })]), 'White Oak · 3/4" thick · 5" or 6 1/2" wide');
  assert.equal(specLine([row('A - x', { is_waterproof: false, dimensions: null, thickness: '6.5mm (5+1.5mm IXPE underpad)' })]), '6.5mm thick with underpad');
  assert.equal(specLine([row('A - x', { is_waterproof: false, dimensions: null, thickness: null })]), '');
});

test('two colours with one name are told apart by what differs', () => {
  const maple = wood('Natural - x', { species: 'Maple' });
  const walnut = wood('Natural - y', { species: 'Walnut', dimensions: '5" x 3/4" x RL' });
  assert.equal(colourNote(maple, [maple, walnut]), 'Maple, 6 1/2" wide');
  assert.equal(colourNote(walnut, [maple, walnut]), 'Walnut, 5" wide');
  assert.equal(colourNote(maple, [maple]), '');
});

test('shortcuts: floors of the other rooms, recently viewed that can still be picked', () => {
  const a = row('A - x');
  const b = row('B - x');
  const byId = new Map([a, b].map((p) => [p.id, p]));
  const rooms = [{ id: 1, name: 'Living room', productId: a.id }, { id: 2, name: 'Hallway', productId: a.id }, { id: 3, name: 'Office' },
    { id: 4, name: 'Stairs', kind: 'stairs' }, { id: 5, name: 'Old', productId: 'gone' }];
  assert.deepEqual(floorsInOtherRooms(rooms, 3, byId).map((s) => [s.product.id, s.rooms]), [[a.id, ['Living room', 'Hallway']]]);
  assert.deepEqual(floorsInOtherRooms([rooms[0]], 1, byId), []);
  assert.deepEqual(recentFloors([b.id, 'gone', a.id, b.id], byId, [a.id]), [b]);
  assert.deepEqual(recentFloors({ broken: true }, byId), []);
});

test('colour strip map holds every colour of a collection', () => {
  const floors = [row('A - x', { sort_score: 1 }), row('B - x', { sort_score: 9 }), wood('C - y')];
  assert.deepEqual([...colourMap(floors).values()].map((v) => v.map((p) => p.colour)), [['C'], ['B', 'A']]);
});
