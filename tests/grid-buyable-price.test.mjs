// A grid card speaks for the colours a shopper can buy (Jan 2 2027). Run: npm test.
// Woden Elite said 'C$1.49 to C$4.99, up to -68%' for one sold-out sale colour; its cheapest
// colour in stock was C$4.69, and 'Price: low to high' put the sold-out colour on the card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { groupByCollection, buyableColours, COVER_SLUGS } from '../lib/collection-groups.js';

register('./fixtures/jsx-hooks.mjs', import.meta.url);
const React = (await import('react')).default;
const { renderToStaticMarkup } = await import('react-dom/server');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const load = async (path) => (await import(path)).default;
const CollectionCard = await load('@/components/CollectionCard');
const CollectionSiblings = await load('@/components/CollectionSiblings');
const ProductsClient = await load('@/components/ProductsClient');
const CategoryFilterGrid = await load('@/components/CategoryFilterGrid');

const colour = (id, price, over = {}) => ({
  id, slug: id, name: `Colour ${id}`, colour: id, sku: id, brand: 'Woden', collection: 'Elite', category: 'engineered_hardwood', image_url: `/${id}.jpg`,
  price_per_sqft: price, sale_price_per_sqft: null, starting_price: null, has_variants: false, variant_count: 0,
  is_on_sale: false, is_clearance: false, hide_price: false, in_stock: true, ...over,
});
const out = { in_stock: false };
const card = (...colours) => groupByCollection(colours)[0];
const range = (g) => (g.pricesVary ? [g.priceMin, g.priceMax] : null);
const h = React.createElement;
function render(el, user = null) {
  globalThis.__testUser = user;
  return renderToStaticMarkup(h(QueryClientProvider, { client: new QueryClient() }, el));
}
const strip = (g, user) => render(h(CollectionCard, { group: g, index: 0 }), user);
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
// The swatch links of a card, in order: { slug, soldOut, html }.
const swatches = (html) => [...html.matchAll(/<a\b(?:(?!<a\b).)*?data-swatch="(sold-out|in-stock)".*?<\/a>/gs)]
  .map(([a, state]) => ({ slug: /href="\/products\/([^"]+)"/.exec(a)[1], soldOut: state === 'sold-out', html: a }));
const SALE_GONE = colour('gone', 4.69, { ...out, is_on_sale: true, sale_price_per_sqft: 1.49 });

test('sold-out sale colour is the cheapest: out of the range and out of the badge', () => {
  const g = card(colour('a', 4.69), SALE_GONE, colour('b', 4.99));
  assert.deepEqual(range(g), [4.69, 4.99]);
  assert.equal(g.maxDiscountPct, 0);
  assert.equal(g.discountsVary, false);
  assert.equal(g.count, 3);
  const html = strip(g);
  assert.match(text(html), /3 colours/);
  assert.match(text(html), /C\$4\.69 to C\$4\.99/);
  assert.doesNotMatch(text(html), /1\.49|68%|Up to/); // text: an icon path holds a 1.49
});

test('the badge is the best discount in stock', () => {
  const g = card(colour('a', 2.09), colour('b', 2.09, { sale_price_per_sqft: 1.49 }), colour('c', 2.09, { ...out, sale_price_per_sqft: 1.19 }));
  assert.equal(g.maxDiscountPct, 29);
  assert.match(text(strip(g)), /Up to -29%/);
});

test('sold-out colour is the dearest: out of the range; one price left = no range line', () => {
  assert.deepEqual(range(card(colour('a', 5.35), colour('b', 5.89), colour('c', 6.5, out))), [5.35, 5.89]);
  const g = card(colour('a', 4.99), colour('b', 4.99), colour('c', 5.59, out));
  assert.equal(range(g), null);
  assert.doesNotMatch(strip(g), /data-price-range|5\.59/);
});

test('every colour sold out: price, range, badge and lead stay', () => {
  const g = card(colour('a', 4.99, out), colour('b', 3.99, { ...out, sale_price_per_sqft: 2.99 }));
  assert.deepEqual(range(g), [2.99, 4.99]);
  assert.equal(g.maxDiscountPct, 25);
  assert.equal(g.hero.slug, 'a');
  assert.match(text(strip(g)), /C\$2\.99 to C\$4\.99/);
  assert.deepEqual(buyableColours([]), []);
  assert.deepEqual(buyableColours(undefined), []);
});

test('a call-for-price colour adds nothing, in stock or sold out', () => {
  const hidden = (id, over) => colour(id, 1.11, { hide_price: true, sale_price_per_sqft: 0.99, ...over });
  for (const over of [{}, out]) {
    const g = card(colour('a', 4.69), hidden('x', over), colour('b', 4.99));
    assert.deepEqual(range(g), [4.69, 4.99]);
    assert.equal(g.maxDiscountPct, 0);
    assert.doesNotMatch(strip(g), /1\.11|0\.99/);
  }
  assert.equal(range(card(hidden('x'), hidden('y'))), null);
});

test('a live supplier promo still leads its card', () => {
  const vidar = (id, from, over) => colour(id, 9, { brand: 'Vidar', collection: 'Oak', hide_price: true, has_variants: true, promo: from && { until: '2999-12-31', from_price: from }, ...over });
  assert.equal(card(vidar('first'), vidar('dear', 3.99), vidar('low', 3.49)).hero.slug, 'low');
  assert.equal(card(vidar('gone', null, out), vidar('first'), vidar('b')).hero.slug, 'first');
});

test('the lead is a colour in stock and the card stands where that colour stands', () => {
  const other = colour('o', 2, { collection: 'Other' });
  const groups = groupByCollection([SALE_GONE, other, colour('a', 4.69), colour('b', 4.99)]);
  assert.deepEqual(groups.map((g) => g.hero.slug), ['o', 'a']);
  assert.deepEqual(groups[1].colours.map((c) => c.slug), ['gone', 'a', 'b']);
  assert.equal('at' in groups[0], false);
  // First colour in stock: nothing moves. Nothing in stock: the first colour, where it was.
  assert.deepEqual(groupByCollection([colour('a', 4.69), other, SALE_GONE]).map((g) => g.hero.slug), ['a', 'o']);
  assert.deepEqual(groupByCollection([SALE_GONE, other]).map((g) => g.hero.slug), ['gone', 'o']);
});

test("the owner's cover colour leads only while it is in stock", () => {
  const [bronte] = COVER_SLUGS;
  assert.equal(card(colour('a', 3.59), colour(bronte, 3.59)).hero.slug, bronte);
  assert.equal(card(colour('a', 3.59), colour(bronte, 3.59, out)).hero.slug, 'a');
});

test('price sort on both grids: placed by and led by the cheapest / dearest colour in stock', () => {
  const list = [
    SALE_GONE, colour('a', 4.69), colour('b', 4.99), colour('gone-dear', 9.99, out),
    // On sale: the card prints 2.49, so that is its place, not the regular 6.00.
    colour('s', 6, { collection: 'Sale', is_on_sale: true, sale_price_per_sqft: 2.49 }), colour('t', 5.5, { collection: 'Sale' }),
    colour('m', 3.5, { collection: 'Mid' }),
  ].map((p) => ({ ...p, created_at: '2026-01-01' }));
  const leads = (Grid, sort, props) => {
    globalThis.__testSearch = `sort=${sort}`;
    globalThis.__testUser = null;
    try {
      const html = render(h(Grid, { initialProducts: list, products: list, ...props }));
      return [...html.matchAll(/data-floor-card.*?href="\/products\/([^"]+)"/gs)].map((m) => m[1]);
    } finally { globalThis.__testSearch = ''; }
  };
  for (const [Grid, props] of [[ProductsClient, {}], [CategoryFilterGrid, { category: 'engineered_hardwood' }]]) {
    assert.deepEqual(leads(Grid, 'price_low', props), ['s', 'm', 'a']);
    assert.deepEqual(leads(Grid, 'price_high', props), ['t', 'b', 'm']);
  }
});

test('swatches: sold out last, marked, no price; the count is every colour', () => {
  const html = strip(card(colour('a', 4.99), SALE_GONE, colour('b', 4.69), colour('c', 4.99)));
  const s = swatches(html);
  assert.deepEqual(s.map((x) => x.slug), ['a', 'c', 'b', 'gone']);
  assert.deepEqual(s.map((x) => x.soldOut), [false, false, false, true]);
  assert.match(text(s[3].html), /Sold out/);
  assert.match(s[3].html, /aria-label="Colour gone, Sold out"/);
  assert.doesNotMatch(s[3].html, /C\$/);
  for (const x of s.slice(0, 3)) { assert.match(text(x.html), /C\$4\.\d9/); assert.doesNotMatch(x.html, /Sold out|opacity-50/); }
  assert.match(text(html), /4 colours/);
  // Colours at one price: sold out still last.
  assert.deepEqual(swatches(strip(card(colour('a', 4), colour('x', 4, out), colour('b', 4)))).map((x) => x.slug), ['a', 'b', 'x']);
});

test('trade account: its own range, from the colours in stock', () => {
  const g = card(colour('a', 4.69), colour('b', 4.99), colour('x', 3.19, { ...out, is_clearance: true }));
  const html = strip(g, { id: 'u', email: 't@example.com', role: 'trade' });
  assert.match(text(html), /C\$\d\.\d\d to C\$\d\.\d\d/);
  assert.doesNotMatch(html, /3\.19/);
  assert.deepEqual(swatches(html).map((x) => x.slug), ['a', 'b', 'x']);
});

test('product page and card state the same range', () => {
  const list = [SALE_GONE, colour('a', 4.69), colour('b', 4.99)];
  const page = text(render(h(CollectionSiblings, { siblings: list, current: list[1] })));
  assert.match(page, /Price varies by colour: C\$4\.69 to C\$4\.99/);
});
