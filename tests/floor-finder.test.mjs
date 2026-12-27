// The floor finder: ranking, one colour per collection, no silent relaxing, answers in the address,
// and one site_events row per action. Run: npm test. No network, no database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { findFloors, fits, isRecommendable, requirements, tonesOf, wearOf, PLACEHOLDER_IMAGE } from '../lib/floor-finder.js';
import { ANSWER_VALUES, isComplete, QUESTIONS, readAnswers, relaxedNote, writeAnswers } from '../lib/floor-finder-answers.js';
import { collectionKey, COVER_SLUGS, shownPrice } from '../lib/collection-groups.js';

let n = 0;
const floor = (more = {}) => {
  n += 1;
  return {
    id: `id${n}`, slug: `floor-${n}`, name: `Plain ${n} - Test Vinyl`, brand: `Brand ${n}`, collection: `Collection ${n}`, category: 'vinyl', colour: null,
    species: null, price_per_sqft: 2.5, sale_price_per_sqft: null, is_on_sale: false, is_clearance: false, is_waterproof: true, is_new_arrival: false,
    image_url: `https://cdn.bbsflooring.ca/${n}.webp`, thickness: '7mm', dimensions: '7mm x 7" x 48"', wear_layer: '20mil', ac_rating: null, finish: null,
    hide_price: false, in_stock: true, is_variant: false, is_archived_variant: false, has_variants: false, sort_score: 100, sort_score_all: 100, product_description: '', ...more,
  };
};
const wood = (more = {}) => floor({ category: 'engineered_hardwood', is_waterproof: false, price_per_sqft: 6.5, wear_layer: '2mm', thickness: '3/4"', dimensions: '6 1/2" x 3/4" x RL', ...more });
const ask = (more = {}) => ({ room: 'kitchen', priority: 'style', budget: 'unsure', style: 'no_preference', lifestyle: 'no', ...more });
const ids = (r) => r.products.map((p) => p.id);
const everyAnswer = () => QUESTIONS.reduce((sets, q) => sets.flatMap((a) => ANSWER_VALUES[q].map((v) => ({ ...a, [q]: v }))), [{}]);

test('best ranked first: a HIGHER sort_score_all wins, wherever it sits in a pool of 300', () => {
  const pool = Array.from({ length: 300 }, (_, i) => floor({ sort_score_all: 1000 + i, sort_score: 5000 - i }));
  const { products, relaxed, exact } = findFloors(pool, ask());
  assert.deepEqual(products.map((p) => p.sort_score_all), [1299, 1298, 1297, 1296, 1295, 1294]);
  assert.deepEqual(relaxed, []);
  assert.equal(exact, 6);
  // The order the database hands the rows over in changes nothing.
  assert.deepEqual(ids(findFloors([...pool].reverse(), ask())), products.map((p) => p.id));
});

test('at most one colour per brand + collection, for every answer set', () => {
  const pool = [];
  for (let c = 0; c < 12; c += 1) for (let k = 0; k < 5; k += 1) {
    const make = c % 3 === 0 ? wood : floor;
    pool.push(make({ brand: `B${c % 4}`, collection: `Same ${c}`, price_per_sqft: 1.5 + c / 2, sort_score_all: 1000 - c * 10 - k, name: `${['Honey', 'White', 'Espresso', 'Grey', 'Natural'][k]} - x` }));
  }
  for (const answers of everyAnswer()) {
    const { products } = findFloors(pool, answers);
    assert.ok(products.length >= 3, JSON.stringify(answers));
    assert.equal(new Set(products.map(collectionKey)).size, products.length, JSON.stringify(answers));
  }
});

test('a small stock gives fewer floors, never two colours of one collection', () => {
  const pool = Array.from({ length: 9 }, (_, i) => floor({ brand: 'One', collection: i < 5 ? 'A' : 'B' }));
  assert.equal(findFloors(pool, ask()).products.length, 2);
  assert.deepEqual(findFloors([], ask()), { products: [], relaxed: [], exact: 0 });
});

test('the asked look picks the colour of the collection; with no preference the owner\'s cover leads', () => {
  const [cover] = COVER_SLUGS;
  const same = { brand: 'BBS Reserve', collection: 'Engineered Hardwood' };
  const pool = [wood({ ...same, slug: cover, name: 'Bronte - x', sort_score_all: 1 }), wood({ ...same, name: 'Espresso - x', sort_score_all: 90 }), wood({ ...same, name: 'Honey - x', sort_score_all: 80 })];
  const lead = (style) => findFloors(pool, ask({ room: 'living_room', style })).products[0].name;
  assert.equal(lead('no_preference'), 'Bronte - x');
  assert.equal(lead('dark_rich'), 'Espresso - x');
  assert.equal(lead('classic_warm'), 'Honey - x');
});

test('only floors in stock, priced and pictured are recommended', () => {
  const bad = [{ in_stock: false }, { price_per_sqft: null }, { price_per_sqft: 0 }, { hide_price: true }, { image_url: null }, { image_url: `https://x/${PLACEHOLDER_IMAGE}.webp` },
    { is_variant: true }, { is_archived_variant: true }, { category: 'supplies' }].map((more) => floor({ sort_score_all: 9999, ...more }));
  assert.ok(bad.every((p) => !isRecommendable(p)));
  const good = floor();
  assert.deepEqual(ids(findFloors([...bad, good], ask())), [good.id]);
});

test('the price on the card is inside the range tapped, sale price included', () => {
  const pool = [2.5, 2.99, 3.0, 3.01, 4.99, 5.0, 5.01, 7].map((price) => floor({ price_per_sqft: price }));
  pool.push(floor({ price_per_sqft: 3.99, sale_price_per_sqft: 2.79, is_on_sale: true }));
  const prices = (budget) => findFloors(pool, ask({ budget })).products.map(shownPrice).sort();
  assert.deepEqual(prices('budget'), [2.5, 2.79, 2.99, 3]);
  assert.deepEqual(prices('mid'), [3, 3.01, 4.99, 5]);
  assert.deepEqual(prices('premium'), [5, 5.01, 7]);
});

test('too few floors fit: the relaxed answer is named, the nearest price leads, the room is kept', () => {
  const pool = [...[2, 3, 4.35, 4.1].map((price) => floor({ price_per_sqft: price })), ...Array.from({ length: 8 }, () => wood())];
  const wet = findFloors(pool, ask({ room: 'bathroom', budget: 'premium' }));
  assert.deepEqual(wet.relaxed, ['budget']);
  assert.equal(wet.exact, 0);
  assert.deepEqual(wet.products.map(shownPrice), [4.35, 4.1, 3, 2]);
  // A living room with pets at $5+: the price is kept and the pets answer is the one named.
  const pets = findFloors(pool, ask({ room: 'living_room', budget: 'premium', lifestyle: 'pets_kids' }));
  assert.deepEqual(pets.relaxed, ['lifestyle']);
  assert.ok(pets.products.every((p) => shownPrice(p) >= 5));
  // 'Waterproof' as the top concern outlasts the budget.
  const top = findFloors(pool, ask({ room: 'living_room', priority: 'waterproof', budget: 'premium' }));
  assert.deepEqual(top.relaxed, ['budget']);
  assert.ok(top.products.every((p) => p.is_waterproof));
});

test('one or two floors fit: they come first, the rest are counted apart', () => {
  const pool = [floor({ price_per_sqft: 5.5, sort_score_all: 1 }), ...Array.from({ length: 6 }, () => floor({ price_per_sqft: 4, sort_score_all: 500 }))];
  const r = findFloors(pool, ask({ budget: 'premium' }));
  assert.equal(r.exact, 1);
  assert.equal(r.products[0].id, pool[0].id);
  assert.deepEqual(r.relaxed, ['budget']);
  assert.equal(r.products.length, 6);
});

test('no answer set breaks a price or type answer without naming it', () => {
  const pool = [];
  for (let i = 0; i < 40; i += 1) pool.push(floor({ price_per_sqft: 1.5 + (i % 12) / 4, category: i % 3 ? 'vinyl' : 'laminate', is_waterproof: i % 6 !== 0, sort_score_all: i }), wood({ price_per_sqft: 3.2 + (i % 10) / 2, sort_score_all: i }));
  for (const answers of everyAnswer()) {
    const { products, relaxed, exact } = findFloors(pool, answers);
    products.forEach((p, i) => assert.ok(fits(p, requirements(answers, i < exact ? [] : relaxed)), JSON.stringify(answers)));
  }
});

test('durability, value and pets answers each move the order by a fact on the product', () => {
  const pool = [floor({ wear_layer: '12mil', sort_score_all: 103, price_per_sqft: 2.4 }), floor({ wear_layer: '28mil', sort_score_all: 102, price_per_sqft: 2.9 }), floor({ wear_layer: null, sort_score_all: 101, price_per_sqft: 1.4 }), floor({ wear_layer: '12mil', sort_score_all: 100, price_per_sqft: 2.9 })];
  const first = (more) => findFloors(pool, ask(more)).products[0].id;
  assert.equal(first(), pool[0].id);
  assert.equal(first({ priority: 'durability' }), pool[1].id);
  const close = [floor({ sort_score_all: 101, price_per_sqft: 2.9 }), floor({ sort_score_all: 100, price_per_sqft: 1.4 }), floor({ sort_score_all: 90 }), floor({ sort_score_all: 80 })];
  assert.equal(findFloors(close, ask()).products[0].id, close[0].id);
  assert.equal(findFloors(close, ask({ priority: 'budget' })).products[0].id, close[1].id);
  assert.equal(first({ priority: 'durability', lifestyle: 'pets_kids' }), pool[1].id);
  assert.equal(wearOf(floor({ wear_layer: '0.5mm' })).toFixed(1), wearOf(floor({ wear_layer: '20 mil' })).toFixed(1));
});

test('tile-look vinyl leads a bathroom, and trails planks in a living room', () => {
  const pool = [floor({ name: 'Stone - Test Vinyl Tile', sort_score_all: 104 }), ...[103, 102, 101, 100].map((s) => floor({ sort_score_all: s }))];
  assert.equal(findFloors(pool, ask({ room: 'bathroom' })).products[0].id, pool[0].id);
  assert.equal(findFloors(pool, ask({ room: 'living_room' })).products.at(-1).id, pool[0].id);
});

test('shade: from the colour name, not the species; the description only when the name is silent', () => {
  const tone = (more) => [...tonesOf(wood(more))].sort();
  assert.deepEqual(tone({ name: 'Bristol - NAF 6 1/2" White Oak Engineered', species: 'White Oak' }), []);
  assert.deepEqual(tone({ name: 'TFL 621 — Espresso Cedar' }), ['classic_warm', 'dark_rich']);
  assert.deepEqual(tone({ name: 'TF SPC 251 — Cashmere Light Brown' }), ['modern_light']);
  assert.deepEqual(tone({ name: 'Natural - NAF Exotic Walnut', species: 'Walnut' }), ['classic_warm']);
  assert.deepEqual(tone({ name: 'Lyon - x', product_description: '<p>Lyon is a dark blue-grey charcoal.</p>' }), ['dark_rich']);
  assert.deepEqual(tone({ name: 'Ivory - x', product_description: 'A dark brown.' }), ['modern_light']);
});

// ── The address ─────────────────────────────────────────────────────────────
test('answers survive the address, and nonsense in it is ignored', () => {
  const all = ask({ budget: 'mid' });
  assert.deepEqual(readAnswers(writeAnswers(all, 5)), { answers: all, step: 5, more: false });
  assert.deepEqual(readAnswers(writeAnswers(all, 5, true)).more, true);
  assert.deepEqual(readAnswers(writeAnswers(all, 2)), { answers: all, step: 2, more: false });
  assert.equal(writeAnswers({}, 0), '');
  assert.deepEqual(readAnswers(''), { answers: {}, step: 0, more: false });
  assert.deepEqual(readAnswers('#room=moon&budget=mid'), { answers: { budget: 'mid' }, step: 0, more: false });
  assert.equal(readAnswers('#room=kitchen&q=5').step, 1); // cannot jump past an unanswered question
  assert.equal(isComplete(all), true);
  assert.equal(isComplete({ ...all, style: 'x' }), false);
});

test('the quiz offers exactly the answers the ranking knows', () => {
  const source = readFileSync(new URL('../components/FloorFinderQuiz.jsx', import.meta.url), 'utf8');
  const steps = source.slice(source.indexOf('const STEPS'), source.indexOf('const CATEGORY_LABELS'));
  const offered = Object.fromEntries(steps.split(/\n    id: /).slice(1).map((s) => [s.match(/^'(\w+)'/)[1], [...s.matchAll(/value: '(\w+)'/g)].map((m) => m[1])]));
  assert.deepEqual(offered, ANSWER_VALUES);
});

test('the relaxed line names the answer, and says nothing when nothing was relaxed', () => {
  assert.equal(relaxedNote({ relaxed: [], exact: 6 }), null);
  assert.equal(relaxedNote(undefined), null);
  assert.equal(relaxedNote({ relaxed: ['budget'], exact: 0 }, { budget: '$5+/sqft' }), 'No floor fits every answer, so these are the closest matches. We relaxed your budget ($5+/sqft).');
  const [wet, dry] = [{ is_waterproof: true }, { is_waterproof: false }];
  assert.equal(relaxedNote({ relaxed: ['lifestyle', 'budget'], exact: 2, products: [wet, wet, dry] }, { budget: '$5+/sqft' }),
    'Only the first 2 floors here fit every answer. The rest are the closest matches. We relaxed pets and kids (not every floor here is waterproof) and your budget ($5+/sqft).');
  assert.equal(relaxedNote({ relaxed: ['budget'], exact: 1, products: [wet, wet, wet] }, { budget: '$5+/sqft' }),
    'Only the first floor here fits every answer. The rest are the closest matches. We relaxed your budget ($5+/sqft).');
  // None is waterproof: the line must not read as if some were.
  assert.equal(relaxedNote({ relaxed: ['lifestyle'], exact: 0, products: [dry, dry, dry] }),
    'No floor fits every answer, so these are the closest matches. We relaxed pets and kids (not waterproof).');
});

test('only an answer that a shown floor breaks is named', () => {
  const at6 = ask({ room: 'living_room', priority: 'waterproof', budget: 'premium' });
  // Only dry floors at $6: pets = No and the $5+ are both kept, so only 'Waterproof' was set aside.
  const dry = Array.from({ length: 4 }, () => wood({ price_per_sqft: 6 }));
  const r = findFloors(dry, at6);
  assert.deepEqual(r.relaxed, ['priority']);
  assert.equal(relaxedNote(r, { priority: 'Waterproof', budget: '$5+/sqft' }), 'No floor fits every answer, so these are the closest matches. We relaxed what matters most (Waterproof).');
  // The same floors with pets = Yes break that answer too.
  assert.deepEqual(findFloors(dry, { ...at6, lifestyle: 'pets_kids' }).relaxed, ['lifestyle', 'priority']);
  // One of the added floors is under $5: now the budget is named as well.
  assert.deepEqual(findFloors([...dry, wood({ price_per_sqft: 4 })], at6).relaxed, ['budget', 'priority']);
});

test('every answer named as relaxed is broken by a shown floor, and every broken one is named', () => {
  const pool = [];
  for (let i = 0; i < 24; i += 1) pool.push(floor({ price_per_sqft: 1.5 + (i % 12) / 4, category: i % 3 ? 'vinyl' : 'laminate', is_waterproof: i % 6 === 0, sort_score_all: i }), wood({ price_per_sqft: 3.2 + (i % 10) / 2, sort_score_all: i }));
  const relaxable = ['lifestyle', 'budget', 'priority'];
  let seen = 0;
  for (const answers of everyAnswer()) {
    const { products, relaxed } = findFloors(pool, answers);
    const broken = relaxable.filter((key) => products.some((p) => !fits(p, requirements(answers, relaxable.filter((k) => k !== key)))));
    assert.deepEqual(relaxed, broken, JSON.stringify(answers));
    seen += relaxed.length > 0;
  }
  assert.ok(seen > 0);
});

// ── site_events rows: the real client helper and the real route, network stubbed ─────────────
test('one row per answer, per result list and per tapped floor', async () => {
  Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service' });
  register('./fixtures/jsx-hooks.mjs', import.meta.url);
  const beacons = [];
  const rows = [];
  globalThis.location = { pathname: '/floor-finder', search: '', protocol: 'https:' };
  globalThis.sessionStorage = { getItem: () => null, setItem: () => {} };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { sendBeacon: (url, blob) => beacons.push(blob) > 0 } });
  globalThis.fetch = async (input, init = {}) => {
    assert.match(String(input.url || input), /^https:\/\/db\.test\/rest\/v1\/site_events/);
    rows.push(JSON.parse(init.body));
    return new Response(null, { status: 201 });
  };
  const client = await import('../lib/track.js');
  const track = (...args) => {
    globalThis.window = globalThis;
    globalThis.document = { cookie: '', referrer: '' };
    try { client.track(...args); } finally { delete globalThis.window; delete globalThis.document; }
  };
  const { POST } = await import('../app/api/track/route.js');
  const answers = ask();
  QUESTIONS.forEach((step, i) => track('finder_step', { meta: { step, n: i + 1, answer: answers[step] } }));
  track('finder_step', { meta: { step: 'lifestyle', n: 5, answer: 'no' } }); // a double tap
  track('finder_results', { meta: { ...answers, products: ['a', 'b'], relaxed: [], exact: 6 } });
  track('finder_results', { meta: { ...answers, lifestyle: 'pets_kids', products: ['c'], relaxed: [], exact: 6 } });
  track('finder_pick', { product_id: 'a', product_slug: 'a', product_name: 'A', meta: { ...answers, position: 1 } });
  track('finder_pick', { product_id: 'b', product_slug: 'b', product_name: 'B', meta: { ...answers, position: 2 } });
  for (const blob of beacons) await POST(new Request('https://bbsflooring.ca/api/track', { method: 'POST', body: await blob.text(), headers: { 'user-agent': 'Mozilla/5.0 (iPhone)' } }));
  assert.deepEqual(rows.map((r) => r.event_type), [...Array(5).fill('finder_step'), 'finder_results', 'finder_results', 'finder_pick', 'finder_pick']);
  assert.deepEqual(rows.slice(0, 5).map((r) => r.meta.step), QUESTIONS);
  assert.deepEqual(rows[5].meta.products, ['a', 'b']);
});
