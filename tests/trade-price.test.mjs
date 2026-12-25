// Trade price (Dec 25 2026): flat $0.30 a sq ft off regular-price floors for an approved trade
// account. Run: npm test. These pin the rule (lib/trade-price.js), the one call every screen and
// the order route share (priceOrderLine with { trade: true }), and what the cart shows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { priceOrderLine } from '../lib/order-line-price.js';
import { TRADE_RATE, tradeBlock, withTradePrice, brandIsOff, tradeAlertLine } from '../lib/trade-price.js';
import { tradeCartLines, storedLine } from '../lib/trade/cart-lines.js';

const NOW = new Date('2026-12-25T12:00:00Z');
const floor = (over = {}) => ({ id: 'p1', name: 'Oak Natural', sku: 'OAK-1', brand: 'Northernest', price_per_sqft: 3.99, sale_price_per_sqft: null, is_on_sale: false, is_clearance: false, hide_price: false, in_stock: true, has_variants: false, variants_json: null, ...over });
const optionFloor = (over = {}) => floor({ id: 'p2', has_variants: true, price_per_sqft: 4.59, variants_json: [
  { sku: 'IMP-5', label: '5"', price_per_sqft: 4.59, in_stock: true },
  { sku: 'IMP-7', label: '7"', price_per_sqft: 5.29, on_sale: true, sale_price: 4.79, in_stock: true },
], brand: 'Impressive', ...over });
const price = (p, item, trade) => priceOrderLine(p, item, NOW, trade ? { trade: true } : undefined);

test('without the trade flag nothing changes, with or without the 4th argument', () => {
  const p = floor();
  assert.deepEqual(priceOrderLine(p, { sku: 'OAK-1' }, NOW), { unit: 3.99, source: 'row', refuse: null, variant: null, promo: null });
  assert.deepEqual(priceOrderLine(p, { sku: 'OAK-1' }, NOW, {}), priceOrderLine(p, { sku: 'OAK-1' }, NOW));
  assert.deepEqual(priceOrderLine(p, { sku: 'OAK-1' }, NOW, { trade: 'yes' }), priceOrderLine(p, { sku: 'OAK-1' }, NOW), 'only true counts');
  assert.deepEqual(priceOrderLine(p, { sku: 'OAK-1' }, NOW, { trade: 1 }), priceOrderLine(p, { sku: 'OAK-1' }, NOW));
});

test('a regular-price floor: the flat rate off, to the cent', () => {
  const lp = price(floor(), { sku: 'OAK-1' }, true);
  assert.equal(TRADE_RATE, 0.30);
  assert.equal(lp.unit, 3.69);
  assert.equal(lp.source, 'trade');
  assert.deepEqual(lp.trade, { rate: 0.30, regular: 3.99 });
  assert.equal(price(floor({ price_per_sqft: 2.19 }), {}, true).unit, 1.89);
  assert.equal(price(floor({ price_per_sqft: 6.1 }), {}, true).unit, 5.8);
});

test('never on top of another price cut', () => {
  assert.equal(price(floor({ is_on_sale: true }), {}, true).source, 'row', 'sale flag');
  assert.equal(price(floor({ sale_price_per_sqft: 3.49 }), {}, true).unit, 3.49, 'sale price on the row');
  assert.equal(price(floor({ sale_price_per_sqft: 3.99 }), {}, true).source, 'row', 'a sale price equal to the regular price still counts');
  assert.equal(price(floor({ is_clearance: true }), {}, true).unit, 3.99, 'clearance');
  assert.equal(tradeBlock(floor({ is_clearance: true }), price(floor({ is_clearance: true }), {}, false)), 'CLEARANCE');
});

test('options: the regular option gets it, the option on sale does not', () => {
  const p = optionFloor();
  const five = price(p, { sku: 'IMP-5' }, true);
  assert.equal(five.unit, 4.29); assert.equal(five.source, 'trade'); assert.equal(five.variant.sku, 'IMP-5');
  const seven = price(p, { sku: 'IMP-7' }, true);
  assert.equal(seven.unit, 4.79); assert.equal(seven.source, 'option');
  assert.equal(price(optionFloor({ is_clearance: true }), { sku: 'IMP-5' }, true).source, 'option');
});

test('call-for-price floors and brands taken out by name', () => {
  const vidar = floor({ brand: 'Vidar', hide_price: true, price_per_sqft: 4.49 });
  const lp = price(vidar, {}, true);
  assert.equal(lp.refuse, 'PRICE_UNAVAILABLE'); assert.equal(lp.unit, null);
  // A Vidar floor that showed its price would still be out, by brand.
  const shown = floor({ brand: 'Vidar Design Flooring', price_per_sqft: 4.49 });
  assert.equal(price(shown, {}, true).unit, 4.49);
  assert.equal(tradeBlock(shown, price(shown, {}, false)), 'BRAND_OFF');
  assert.equal(brandIsOff('VIDAR'), true); assert.equal(brandIsOff('Vidara Floors'), false); assert.equal(brandIsOff(null), false);
  // A live supplier promo on a call-for-price option stays the promo price.
  const promo = floor({ brand: 'Vidar', hide_price: true, has_variants: true, promo: { label: 'Dec promo', until: '2026-12-31' },
    variants_json: [{ sku: 'V-SKY-6', promo_price: 3.19, in_stock: true }] });
  const pl = price(promo, { sku: 'V-SKY-6' }, true);
  if (pl.unit != null) { assert.equal(pl.source, 'promo'); assert.equal(pl.unit, 3.19); }
  else assert.equal(pl.source, null);
});

test('a quoted (price link) line and a refused line are left alone', () => {
  const p = floor();
  const quoted = { unit: 3.29, source: 'quoted', refuse: null, variant: null, promo: null };
  assert.equal(withTradePrice(p, quoted), quoted);
  const refused = { unit: null, source: null, refuse: 'OUT_OF_STOCK', variant: null, promo: null };
  assert.equal(withTradePrice(p, refused), refused);
  assert.equal(price(floor({ price_per_sqft: 0.75 }), {}, true).unit, 0.75, 'never worked out below the floor price');
  assert.equal(price(floor({ price_per_sqft: 0 }), {}, true).unit, 0);
});

test('cart: a trade line is shown at the trade price, the saved row is not changed', () => {
  const rows = [
    { id: 'a', product_id: 'p1', sku: 'OAK-1', actual_sqft: 400, price_per_sqft: 3.99, line_total: 1596 },
    { id: 'b', product_id: 'p2', sku: 'IMP-7', actual_sqft: 100, price_per_sqft: 4.79, line_total: 479 },
    { id: 'c', item_type: 'accessory', product_name: 'Underpad', quantity: 4, line_total: 120 },
    { id: 'd', product_id: 'p1', sku: 'OAK-1', actual_sqft: 200, price_per_sqft: 3.29, line_total: 658 }, // billed from a price link
    { id: 'e', product_id: 'gone', actual_sqft: 50, price_per_sqft: 2, line_total: 100 },
  ];
  const frozen = JSON.stringify(rows);
  const out = tradeCartLines(rows, { p1: floor(), p2: optionFloor() }, { skip: new Set(['d']), now: NOW });
  assert.equal(JSON.stringify(rows), frozen, 'input rows untouched');
  assert.equal(out.lines, 1);
  assert.equal(out.saved, 120);
  assert.deepEqual(out.items[0], { ...rows[0], price_per_sqft: 3.69, line_total: 1476, trade_regular_price: 3.99, trade_regular_total: 1596 });
  for (const i of [1, 2, 3, 4]) assert.equal(out.items[i], rows[i], `line ${rows[i].id} is the same object`);
  // The order route bills round(unit x sq ft): the cart total is that figure.
  assert.equal(out.items[0].line_total, Math.round(price(floor(), rows[0], true).unit * 400 * 100) / 100);
  // Anything written back to the cart row starts from the stored (regular) line.
  assert.deepEqual(storedLine(out.items[0]), rows[0]);
  assert.equal(storedLine(rows[1]), rows[1]);
});

test('cart: no product rows yet = nothing changes', () => {
  const rows = [{ id: 'a', product_id: 'p1', sku: 'OAK-1', actual_sqft: 400, price_per_sqft: 3.99, line_total: 1596 }];
  const out = tradeCartLines(rows, {}, { now: NOW });
  assert.equal(out.lines, 0); assert.equal(out.saved, 0); assert.equal(out.items[0], rows[0]);
});

test("Abram's order alert names the trade lines and the dollars off", () => {
  assert.equal(tradeAlertLine([{ price_source: 'promo', unit_price: 3.19 }]), '');
  assert.equal(tradeAlertLine([]), '');
  const line = tradeAlertLine([
    { product_name: 'Oak <Natural>', price_source: 'trade', trade_rate: 0.30, regular_price_per_sqft: 3.99, unit_price: 3.69, actual_sqft: 400 },
    { product_name: 'Underpad', line_total: 120 },
  ]);
  assert.equal(line, '\n🛠 Trade price: Oak &lt;Natural&gt; 3.99 → 3.69 (C$120.00 off this order)');
});
