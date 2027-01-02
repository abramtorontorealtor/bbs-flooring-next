// lib/filter-values.js: what the grid filters mean by a value. Run with `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  sameValue, readValues, cleanSelection, cleanSearch, matchesValue, belongsInList, filterOptionsFor,
  plankWidth, widthBucket, WIDTH_BUCKETS,
} from '../lib/filter-values.js';

const BONA = 'BONA UV Lacquer, Ultra-Matte, Wire-Brushed';
const EIR = 'Embossed (EIR), Medium Gloss';
const times = (n, row) => Array.from({ length: n }, () => row);

test('thickness: 8.0mm and 8mm are one box, its count is the sum', () => {
  const rows = [...times(3, { thickness: '8mm' }), ...times(2, { thickness: '8.0mm' }), { thickness: '6.5mm' }];
  assert.deepEqual(filterOptionsFor(rows, 'thickness'), [
    { value: '6.5mm', label: '6.5mm', count: 1 },
    { value: '8mm', label: '8mm', count: 5 },
  ]);
  for (const n of [5, 7, 8, 9]) assert.equal(sameValue('thickness', `${n}.0mm`), `${n}mm`);
});

test('wear layer: 20 mil = 20mil, and the Top Layer wording = the plain number', () => {
  assert.equal(sameValue('wear_layer', '20 mil'), '20mil');
  assert.equal(sameValue('wear_layer', '2mm Top Layer'), '2mm');
  assert.equal(sameValue('wear_layer', '3mm Top Layer'), '3mm');
});

test('grade: the two word orders are one grade', () => {
  assert.equal(sameValue('grade', 'AB (Select & Better)'), 'Select & Better (AB)');
  assert.equal(sameValue('grade', 'ABCD (Character)'), 'Character (ABCD)');
});

test('wear layer: a vinyl given in mm sits in the mil box within half a mil of it, and only that one', () => {
  const vinyl = (wear_layer) => ({ category: 'vinyl', wear_layer });
  const boxes = (rows) => filterOptionsFor(rows, 'wear_layer').map((o) => `${o.value} ${o.count}`);
  assert.deepEqual(boxes(['20mil', '20 mil', '0.5mm', '20mil (0.5mm)', '0.5mm (20mil)'].map(vinyl)), ['20mil 5']);
  assert.deepEqual(boxes(['0.3mm', '0.5mm', '0.55mm', '0.7mm'].map(vinyl)), ['12mil 1', '20mil 1', '22mil 1', '28mil 1']);
  assert.deepEqual(boxes(['0.53mm', '20mil', '22mil'].map(vinyl)), ['0.53mm 1', '20mil 1', '22mil 1'], '0.87 mil away is not half a mil');
  assert.deepEqual(boxes(['0.4mm', '0.6mm', '1mm', '2mm', '3mm'].map(vinyl)), ['0.4mm 1', '0.6mm 1', '1mm 1', '2mm 1', '3mm 1'], 'no box within half a mil: its own box');
  assert.deepEqual(boxes(['0.76mm', '30mil'].map(vinyl)), ['30mil 2'], 'a mil size the page brings along counts too');
  assert.deepEqual(['0.5mm', '20mil (0.5mm)', '20 mil', '12mil', '0.6mm'].filter((v) => matchesValue(vinyl(v), 'wear_layer', ['20mil'])), ['0.5mm', '20mil (0.5mm)', '20 mil']);
});

for (const category of ['engineered_hardwood', 'solid_hardwood']) test(`the veneer of a hardwood never moves into a mil box: ${category}`, () => {
  const rows = ['2mm', '3mm', '0.5mm', '0.7mm'].map((wear_layer) => ({ category, wear_layer })).concat({ category: 'vinyl', wear_layer: '20mil' });
  assert.deepEqual(filterOptionsFor(rows, 'wear_layer').map((o) => `${o.value} ${o.count}`), ['0.5mm 1', '0.7mm 1', '20mil 1', '2mm 1', '3mm 1']);
  assert.equal(rows.filter((p) => matchesValue(p, 'wear_layer', ['20mil'])).length, 1);
  for (const v of ['2mm', '3mm', '4mm', '2mm or less', '3mm or thicker', 'Under 3mm']) assert.deepEqual(readValues(v, rows, 'wear_layer'), [v]);
});

test('thickness: the size before the note, never the one inside it; 6.55mm is the one named exception', () => {
  assert.equal(sameValue('thickness', '6.5mm (5+1.5mm IXPE underpad)'), '6.5mm');
  assert.equal(sameValue('thickness', '8mm (6+2mm IXPE underpad)'), '8mm');
  assert.equal(sameValue('thickness', '14mm (12+2mm IXPE underpad)'), '14mm');
  assert.equal(sameValue('thickness', '6.55mm'), '6.5mm');
  for (const v of ['6.45mm', '6.6mm', '12.3mm', '12mm', '7.5mm']) assert.equal(sameValue('thickness', v), v, 'not a rounding rule');
});

test('grade: AB and Select & Better are Select & Better (AB), Character is Character (ABCD)', () => {
  for (const v of ['AB', 'Select & Better', 'AB (Select & Better)']) assert.equal(sameValue('grade', v), 'Select & Better (AB)');
  assert.equal(sameValue('grade', 'Character'), 'Character (ABCD)');
});

test('what the owner keeps apart stays apart', () => {
  for (const v of ['Select', 'ABC', 'Select (ABC)', 'Rustic', 'Distressed', 'ABCD']) assert.equal(sameValue('grade', v), v);
  for (const v of ['12.3mm', '10mm', '3/4"']) assert.equal(sameValue('thickness', v), v);
  const same = (column, values) => assert.deepEqual(filterOptionsFor(values.map((v) => ({ [column]: v })), column).map((o) => o.value), values);
  same('species', ['American White Oak', 'European White Oak', 'Northern Red Oak', 'Oak', 'Red Oak', 'White Oak']);
  same('finish', [BONA, EIR, 'Embossed In Register (EIR)', 'Wire Brushed']);
  same('collection', ['6 1/2 Monte Rosa Collection', 'Monte Rosa Collection']);
  // a rule belongs to its own column, and a blank stays blank
  assert.equal(sameValue('collection', '8.0mm'), '8.0mm');
  assert.equal(sameValue('thickness', null), null);
});

test('an address is read whatever its case and with spaces around a value', () => {
  const rows = [{ thickness: '8.0mm', wear_layer: '20 mil', grade: 'AB (Select & Better)', finish: BONA, category: 'vinyl' }, { thickness: '8mm', wear_layer: '0.5mm', grade: 'Select (ABC)', finish: 'Smooth', category: 'vinyl' }];
  for (const v of ['8.0MM', '8.0mm ', ' 8MM', '8.0mm,8MM']) assert.deepEqual(readValues(v, rows, 'thickness'), ['8mm'], v);
  for (const v of ['20MIL', '20 MIL', '0.5mm', '0.5MM', '20mil (0.5mm)']) assert.deepEqual(readValues(v, rows, 'wear_layer'), ['20mil'], v);
  for (const v of ['ab (select & better)', 'AB', 'select & better ']) assert.deepEqual(readValues(v, rows, 'grade'), ['Select & Better (AB)'], v);
  assert.deepEqual(readValues('select (abc)', rows, 'grade'), ['Select (ABC)']);
  assert.deepEqual(readValues(`SMOOTH,${BONA.toUpperCase()}`, rows, 'finish'), ['Smooth', BONA]);
  assert.deepEqual(readValues(` Smooth ,  ${BONA.replace(', ', ',  ')} `, rows, 'finish'), ['Smooth', BONA]);
  assert.deepEqual(readValues(' Simba  Flooring ,Vidar ', [{ brand: 'Simba Flooring' }, { brand: 'Vidar' }], 'brand'), ['Simba Flooring', 'Vidar']);
  assert.deepEqual(readValues('99mm', rows, 'thickness'), ['99mm']);
});

test('an address or saved choice with either spelling ticks the one box, once', () => {
  const f = cleanSelection({ thicknesses: ['8.0mm', '8mm', '6.55mm'], wearLayers: ['20 mil', '0.5mm'], grades: ['ABCD (Character)'], finishes: ['x'], sortBy: 'newest' });
  assert.deepEqual(f, { thicknesses: ['8mm', '6.5mm'], wearLayers: ['20mil'], grades: ['Character (ABCD)'], finishes: ['x'], sortBy: 'newest' });
  assert.deepEqual(cleanSelection({ search: 'oak' }), { search: 'oak' }); // an older saved shape
});

test('an address with an old spelling already says the same thing: no rewrite on arrival', () => {
  const now = (q) => cleanSearch(new URLSearchParams(q));
  const one = (o) => new URLSearchParams(o).toString();
  assert.equal(now('thickness=8.0mm,8mm&sort=newest'), one({ thickness: '8mm', sort: 'newest' }));
  assert.equal(now('wearLayer=20%20mil'), one({ wearLayer: '20mil' }));
  assert.equal(now('category=vinyl&grade=ABCD%20(Character)'), one({ category: 'vinyl', grade: 'Character (ABCD)' }));
  assert.equal(now('brand=8.0mm&width=wide'), 'brand=8.0mm&width=wide');
});

test('ticking the one box shows the floors of every spelling', () => {
  const rows = [{ id: 1, thickness: '8mm' }, { id: 2, thickness: '8.0mm' }, { id: 3, thickness: '9.0mm' }, { id: 4, thickness: null }];
  assert.deepEqual(rows.filter((p) => matchesValue(p, 'thickness', ['8mm'])).map((p) => p.id), [1, 2]);
});

test('wear and AC values are not offered as a grade', () => {
  for (const v of ['0.5mm', '12mil', '20mil', '20 mil', '20mil (0.5mm)', 'AC3', 'AC4', 'AC5', 'Commercial']) assert.equal(belongsInList('grade', v), false, v);
  for (const v of ['AB', 'ABC', 'Character (ABCD)', 'Select & Better', 'Rustic', 'ABCD']) assert.equal(belongsInList('grade', v), true, v);
  assert.deepEqual(filterOptionsFor([{ grade: 'AC5' }, { grade: 'Rustic' }, { grade: '20mil' }], 'grade').map((o) => o.value), ['Rustic']);
});

test('AC ratings and Commercial are not offered as a wear layer, LVT is not a species', () => {
  assert.equal(belongsInList('wear_layer', 'AC5'), false);
  assert.equal(belongsInList('wear_layer', 'Commercial'), false);
  for (const v of ['20mil', '0.5mm', '3mm']) assert.equal(belongsInList('wear_layer', v), true, v);
  assert.equal(belongsInList('species', 'LVT'), false);
  assert.equal(belongsInList('species', 'White Oak'), true);
  assert.equal(belongsInList('ac_rating', 'AC5'), true); // its own list keeps it
});

test('width is read from every form the catalogue prints', () => {
  const cases = [
    ['7mm x 182mm x 1524mm', 7.2], ['1220mm x 183mm x 6.5mm', 7.2], ['230mm x 1220mm x 6.5mm+1.5mm', 9.1],
    ['1215mm x 126mm 12.3mm', 5], ['12mm x 125mm x 400-1210mm (RL)', 4.9],
    ['7mm x 7" x 48"', 7], ['7" x 48" x 6mm', 7], ['7" x 5.5mm x 60"', 7], ['12.3mm x 7.68" x 47.8"', 7.68],
    ['7mm x 7 1/4" x 60"', 7.25], ['7 3/4" x 60"', 7.75], ['7.7" x 72" x 12.3mm', 7.7],
    ['60" × 9" (1524mm × 229mm)', 9], ['48" × 7" (1219mm × 178mm)', 7], ['7mm x 305mm x 610mm (12" x 24")', 12],
    ['6 1/2" x 3/4" x RL', 6.5], ['3/4" x 6" x RL', 6], ['3/4" x 7-1/2" x RL', 7.5], ['75" (RL) × 7-1/2" × 5/8"', 7.5],
    ['86-3/4" (RL) × 9-1/2" × 3/4"', 9.5], ['7½" x 18mm x 1900mm (RL)', 7.5], ['1/2" x 5" x 4\' Click', 5],
    ['5.9" x 3/4" x 35.4"', 5.9], ['4 1/4" x 3/4" x RL (Available in 2 1/4 and 3 1/4)', 4.25],
    ['7 1/2" x 3/4" x 1900 mm (6.2 ft), all full length', 7.5], ['1/2" x 5" x random length up to 47" Click', 5],
  ];
  for (const [dimensions, inches] of cases) assert.equal(plankWidth({ dimensions }), inches, dimensions);
});

test('a thickness or a length alone is never taken for the width; no size = null', () => {
  assert.equal(plankWidth({ dimensions: '3/4" x RL' }), null);
  assert.equal(plankWidth({ dimensions: '12mm' }), null);
  // a note in brackets is not the floor's own size
  assert.equal(plankWidth({ dimensions: '4 1/4" x 3/4" x RL (also in 2 1/4" and 3 1/4")' }), 4.25);
  assert.equal(plankWidth({ name: 'Honey Oak 3/4" Engineered (2mm Top Layer)', dimensions: null }), null);
  assert.equal(widthBucket({}), null);
});

test('the name speaks when the size line has no width, or has it in mm only', () => {
  assert.equal(plankWidth({ name: 'Natural Oak 9.5" Wide Plank', dimensions: null }), 9.5);
  assert.equal(plankWidth({ name: 'Golden - NAF 5-inch White Oak Click', dimensions: '12mm x 125mm x 400-1210mm (RL)' }), 5);
  assert.equal(plankWidth({ name: 'Something 5"', dimensions: '3/4" x 6" x RL' }), 6);
});

test('the three width choices and their edges: a 7" plank is a wide plank', () => {
  assert.deepEqual(WIDTH_BUCKETS.map((b) => [b.value, b.label]), [['narrow', 'Narrow (< 5")'], ['standard', 'Standard (5" to under 7")'], ['wide', 'Wide Plank (7"+)']]);
  const at = (d) => widthBucket({ dimensions: d });
  const edges = [
    ['4 3/4" x 3/4"', 'narrow'], ['5" x 3/4"', 'standard'], ['6.6" x 48"', 'standard'], ['6 7/8" x 48"', 'standard'],
    ['7" x 48"', 'wide'], ['1219mm x 177mm', 'wide'], ['1219mm x 178mm', 'wide'], ['1219mm x 179mm', 'wide'], ['7 1/4" x 60"', 'wide'],
  ];
  for (const [dimensions, box] of edges) assert.equal(at(dimensions), box, dimensions);
});

test('both grids read this file and keep no copy of their own', () => {
  for (const f of ['CategoryFilterGrid', 'ProductsClient']) {
    const src = fs.readFileSync(new URL(`../components/${f}.jsx`, import.meta.url), 'utf8');
    assert.match(src, /from '@\/lib\/filter-values'/, f);
    assert.doesNotMatch(src, /const (?:countBy|getProductWidth|WIDTH_BUCKETS)\b/, f);
    for (const from of ['defaults', 'JSON\\.parse\\(saved\\)']) assert.match(src, new RegExp(`return (?:cleanSelection|ready)\\(${from}`), `${f}: address and saved choice`);
    assert.match(src, /syncAddress\(pathname, \w+, params\.toString\(\), \{ products,/, f); // which reads the address with cleanSearch
    for (const column of ['thickness', 'grade', 'wear_layer']) assert.match(src, new RegExp(`matchesValue\\(p, '${column}'`), `${f} ${column}`);
  }
});

// ── An address the site wrote is read back to the same ticks: a value may have commas of its own ──
const FLOORS = [BONA, EIR, 'Wire Brushed', 'Smooth'].map((finish) => ({ finish }));
const q = (o) => new URLSearchParams(o).toString();

test('a value with commas in it is read back whole, alone and next to another, in either order', () => {
  for (const ticks of [[BONA], [EIR], [BONA, 'Smooth'], ['Smooth', BONA], [EIR, BONA], ['Wire Brushed', BONA, 'Smooth']]) assert.deepEqual(readValues(ticks.join(','), FLOORS, 'finish'), ticks);
  assert.deepEqual(readValues('', FLOORS, 'finish'), []);
});

test('the longest value somebody carries wins over its own parts', () => {
  const rows = ['Oak', 'Oak, Natural', 'Oak, Natural, Matte', 'Matte'].map((finish) => ({ finish }));
  assert.deepEqual(readValues('Oak, Natural, Matte', rows, 'finish'), ['Oak, Natural, Matte']);
  assert.deepEqual(readValues('Oak, Natural,Matte', rows, 'finish'), ['Oak, Natural', 'Matte']);
  assert.deepEqual(readValues('Oak,Matte', rows, 'finish'), ['Oak', 'Matte']);
});

test('a value nobody has is cut at its commas as before, and a long typed address is no trouble', () => {
  assert.deepEqual(readValues('Foo, Bar', FLOORS, 'finish'), ['Foo', ' Bar']);
  assert.deepEqual(readValues(`Foo,${BONA}`, FLOORS, 'finish'), ['Foo', BONA]);
  assert.equal(readValues(Array.from({ length: 4000 }, (_, i) => `v${i}`).join(','), FLOORS, 'finish').length, 4000);
});

test('it holds for every list, not only Finish', () => {
  const lists = { brands: ['brand', 'brand'], collections: ['collection', 'collection'], species: ['species', 'species'], colours: ['colour', 'colour'], thicknesses: ['thickness', 'thickness'], finishes: ['finish', 'finish'], grades: ['grade', 'grade'], wearLayers: ['wear_layer', 'wearLayer'], acRatings: ['ac_rating', 'acRating'], categories: ['category', 'cat'] };
  for (const [key, [column, param]] of Object.entries(lists)) {
    const rows = [{ [column]: 'Made, Up' }, { [column]: 'Other' }];
    assert.deepEqual(cleanSelection({ [key]: ['Other', 'Made', ' Up'] }, rows), { [key]: ['Other', 'Made, Up'] }, key);
    const search = q({ [param]: 'Made, Up,Other' });
    assert.equal(cleanSearch(new URLSearchParams(search), rows), search, `${param}: the address already says it`);
  }
});
