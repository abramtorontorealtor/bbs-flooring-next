// Trade price on the product cards and in the quote calculator (Dec 25 2026). Run: npm test.
// The first half pins lib/trade/shown-price.js; the second half renders the real components for a
// trade account, a signed-in member and a visitor. What is charged is the order route's business
// (tests/trade-price.test.mjs): here every figure on screen is checked against the same call.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { priceOrderLine } from '../lib/order-line-price.js';
import { tradeCardPrice, tradePriceAt, tradePricer, tradeFields, NO_TRADE } from '../lib/trade/shown-price.js';
import { shownPrice, groupByCollection } from '../lib/collection-groups.js';

register('./fixtures/jsx-hooks.mjs', import.meta.url);
const React = (await import('react')).default;
const { renderToStaticMarkup } = await import('react-dom/server');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const load = async (path) => (await import(path)).default;
const ProductCard = await load('@/components/ProductCard');
const ProductCardStatic = await load('@/components/ProductCardStatic');
const CollectionCard = await load('@/components/CollectionCard');
const ProductGridServer = await load('@/components/ProductGridServer');
const { default: QuoteCalculatorClient, getQuotePrice } = await import('@/components/QuoteCalculatorClient');

const floor = (over = {}) => ({
  id: 'p1', slug: 'oak', name: 'Oak Natural', sku: 'OAK-1', brand: 'Northernest', category: 'vinyl', image_url: '/oak.jpg',
  price_per_sqft: 3.99, sale_price_per_sqft: null, starting_price: null, has_variants: false, variant_count: 0,
  is_on_sale: false, is_clearance: false, hide_price: false, in_stock: true, collection: null, ...over,
});
const optionCard = (over = {}) => floor({ id: 'p2', slug: 'imp', name: 'Impressive Oak', brand: 'Impressive', price_per_sqft: 4.59, has_variants: true, starting_price: 4.59, variant_count: 2, ...over });
const withOptions = (card, options) => ({ ...card, variants_json: options });
const five = { sku: 'IMP-5', price_per_sqft: 4.59, in_stock: true };
const seven = { sku: 'IMP-7', price_per_sqft: 5.29, in_stock: true };

test('card: a regular-price floor gets the figure the order route bills', () => {
  const p = floor();
  assert.deepEqual(tradeCardPrice(p), { unit: 3.69, regular: 3.99 });
  assert.equal(tradeCardPrice(p).unit, priceOrderLine(p, {}, undefined, { trade: true }).unit);
});

test('card: no trade price on sale, clearance, call-for-price, Vidar, or a sale price on the row', () => {
  for (const over of [{ is_on_sale: true }, { is_clearance: true }, { hide_price: true }, { brand: 'Vidar Design Flooring' },
    { sale_price_per_sqft: 3.49 }, { sale_price_per_sqft: 3.99 }, { price_per_sqft: 0 }, { price_per_sqft: null }]) {
    assert.equal(tradeCardPrice(floor(over)), null, JSON.stringify(over));
  }
});

test('a row that arrives without a field the rule reads gets no trade price', () => {
  // e.g. /api/products/calculator, whose cached answers from before this change carry no flags.
  for (const k of ['brand', 'sale_price_per_sqft', 'is_on_sale', 'is_clearance', 'hide_price', 'has_variants']) {
    const p = floor(); delete p[k];
    assert.equal(tradePriceAt(p, 3.99), null, k);
    assert.equal(tradeCardPrice(p), null, k);
  }
});

test('a printed price that is not the regular price gets no trade price', () => {
  assert.equal(tradePriceAt(floor(), 3.49), null);
  assert.equal(tradePriceAt(floor(), 0), null);
  assert.deepEqual(tradePriceAt(floor(), '3.99'), { unit: 3.69, regular: 3.99 });
});

test("card of a floor sold by option: 'From' its cheapest option at trade prices", () => {
  const card = optionCard();
  assert.equal(tradeCardPrice(card), null, 'options not read yet: nothing changes');
  assert.deepEqual(tradeCardPrice(card, withOptions(card, [five, seven])), { unit: 4.29, regular: 4.59 });
  assert.deepEqual(tradeCardPrice(card, withOptions(card, JSON.stringify([five, seven]))), { unit: 4.29, regular: 4.59 });
  // 'From' counts a sold-out option today, so it does here too.
  assert.deepEqual(tradeCardPrice(card, withOptions(card, [{ ...five, in_stock: false }, seven])), { unit: 4.29, regular: 4.59 });
  // Cheapest option on sale, out of reach of the trade price: the card stays as it is.
  const sale = optionCard({ starting_price: 3.99 });
  assert.equal(tradeCardPrice(sale, withOptions(sale, [{ ...five, on_sale: true, sale_price: 3.99 }, seven])), null);
  // Cheapest option on sale, but another is lower at the trade price: that one, with its own regular price.
  const near = optionCard({ starting_price: 4.49 });
  assert.deepEqual(tradeCardPrice(near, withOptions(near, [{ ...seven, on_sale: true, sale_price: 4.49 }, five])), { unit: 4.29, regular: 4.59 });
  // 'From' on the card does not match the options: stale, so no trade price.
  const stale = optionCard({ starting_price: 4.19 });
  assert.equal(tradeCardPrice(stale, withOptions(stale, [five, seven])), null);
  const clearance = optionCard({ is_clearance: true });
  assert.equal(tradeCardPrice(clearance, withOptions(clearance, [five, seven])), null);
});

test('calculator price of a floor sold by option: only an option sold at that regular price', () => {
  const card = optionCard();
  assert.deepEqual(tradePriceAt(card, 4.59, withOptions(card, [five, seven])), { unit: 4.29, regular: 4.59 });
  assert.equal(tradePriceAt(card, 4.79, withOptions(card, [five, seven])), null);
  assert.equal(tradePriceAt(card, 4.59, withOptions(card, [{ ...five, on_sale: true, sale_price: 4.19 }, seven])), null);
});

test('everyone else: the pricer never names a trade price', () => {
  assert.equal(NO_TRADE.card(floor()), null);
  assert.equal(NO_TRADE.at(floor(), 3.99), null);
  for (const p of [floor(), floor({ sale_price_per_sqft: 2.99 }), optionCard()]) assert.equal(NO_TRADE.pay(p), shownPrice(p));
  assert.deepEqual(getQuotePrice(floor(), NO_TRADE.at), { unit: 3.99, regular: null });
});

test('calculator price: trade on a regular floor, the sale price on a sale floor', () => {
  const { at } = tradePricer({});
  assert.deepEqual(getQuotePrice(floor(), at), { unit: 3.69, regular: 3.99 });
  assert.deepEqual(getQuotePrice(floor({ is_on_sale: true, sale_price_per_sqft: 3.49 }), at), { unit: 3.49, regular: null });
  assert.deepEqual(getQuotePrice(floor({ is_clearance: true }), at), { unit: 3.99, regular: null });
});

// ---- rendered ----

const USERS = { visitor: null, member: { id: 'u1', email: 'm@example.com', role: 'member' }, admin: { id: 'u3', email: 'a@example.com', role: 'admin' }, trade: { id: 'u2', email: 't@example.com', role: 'trade' } };
function render(el, who, { optionRows, products } = {}) {
  globalThis.__testUser = USERS[who];
  const client = new QueryClient();
  if (optionRows) client.setQueryData(['trade-option-floors'], optionRows);
  if (products) client.setQueryData(['calculator-products'], products);
  return renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, el));
}
const h = React.createElement;
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('cards on screen: trade sees 3.69 and its regular price, nobody else sees a change', () => {
  for (const Card of [ProductCard, ProductCardStatic]) {
    const el = h(Card, { product: floor() });
    const trade = text(render(el, 'trade'));
    assert.match(trade, /C\$3\.69 \/sq ft Trade price · regular C\$3\.99\/sq ft/);
    for (const who of ['visitor', 'member', 'admin']) {
      const t = render(el, who);
      assert.match(text(t), /C\$3\.99 \/sq ft/);
      assert.doesNotMatch(t, /3\.69|[Tt]rade/, who);
    }
    // A floor with no trade price: the price block of a trade account is everyone's.
    for (const over of [{ is_clearance: true }, { is_on_sale: true, sale_price_per_sqft: 2.99 }, { hide_price: true }, { price_per_sqft: null }]) {
      const same = h(Card, { product: floor(over) });
      assert.equal(render(same, 'trade'), render(same, 'member'), JSON.stringify(over));
    }
  }
});

test("option card on screen: 'From' at the trade price once the options are read", () => {
  const card = optionCard();
  const optionRows = { p2: withOptions(card, [five, seven]) };
  assert.match(text(render(h(ProductCard, { product: card }), 'trade', { optionRows })), /From C\$4\.29 \/sq ft 2 options Trade price · regular C\$4\.59\/sq ft/);
  assert.match(text(render(h(ProductCard, { product: card }), 'trade')), /From C\$4\.59/);
  assert.match(text(render(h(ProductCard, { product: card }), 'visitor', { optionRows })), /From C\$4\.59/);
});

test('collection strip: a trade account gets its own range, everyone else the same strip', () => {
  const c = (id, over) => floor({ id, slug: id, name: `Colour ${id}`, collection: 'Aqua', ...over });
  const oneprice = [c('a'), c('b'), c('d', { is_clearance: true })];
  const card = (list) => h(CollectionCard, { group: groupByCollection(list)[0], index: 0 });
  // One regular price, but the clearance colour gets no trade price: the strip has to say so.
  assert.doesNotMatch(render(card(oneprice), 'visitor'), /data-price-range/);
  assert.match(text(render(card(oneprice), 'trade')), /C\$3\.69 to C\$3\.99/);
  const mixed = [c('a'), c('b', { price_per_sqft: 4.49 })];
  assert.match(text(render(card(mixed), 'visitor')), /C\$3\.99 to C\$4\.49/);
  assert.match(text(render(card(mixed), 'trade')), /C\$3\.69 to C\$4\.19/);
  // The server grid that nothing replaces (/commercial-vinyl-flooring).
  const grid = h(ProductGridServer, { products: mixed, standalone: true });
  assert.match(text(render(grid, 'trade')), /C\$3\.69 to C\$4\.19/);
  assert.equal(render(grid, 'visitor'), render(h(ProductGridServer, { products: mixed }), 'visitor'));
});

test('server cards hand the browser only price fields', () => {
  assert.deepEqual(Object.keys(tradeFields({ ...floor(), cost: 1, sort_score: 5 })).sort(),
    ['brand', 'has_variants', 'hide_price', 'id', 'is_clearance', 'is_on_sale', 'price_per_sqft', 'sale_price_per_sqft', 'starting_price', 'variant_count']);
});

test('quote calculator on screen: the chosen floor carries the trade price for a trade account only', () => {
  globalThis.__testSearch = 'product_id=p1';
  const el = h(QuoteCalculatorClient);
  const products = [floor()];
  assert.match(text(render(el, 'trade', { products })), /C\$3\.69\/sqft Trade price · regular C\$3\.99\/sq ft/);
  for (const who of ['visitor', 'member']) {
    const html = render(el, who, { products });
    assert.match(text(html), /C\$3\.99\/sqft/);
    assert.doesNotMatch(html, /3\.69|Trade price/);
  }
});
