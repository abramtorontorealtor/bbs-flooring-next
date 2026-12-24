// Automatic price reply for PDP price requests (lib/price-request-reply.js). Abram, Dec 24 2026.
// The cases are the 18 real requests of Oct 25 to Dec 24 2026 (tests/fixtures/price-requests.json:
// product rows + product_quote_prices as of Dec 24, no customer data). The fixture's options carry
// NO price_per_sqft on purpose: a price here can only come from a live promo or the quote table.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  resolvePriceRequest, priceReplyEmail, priceReplyText, autoPriceRecord, autoPriceAlertLine,
  sqftFromNote, cleanSqft, optionKey, replyProductName,
} from '../lib/price-request-reply.js';

const { cases } = JSON.parse(readFileSync(new URL('./fixtures/price-requests.json', import.meta.url), 'utf8'));
const NOW = new Date('2026-12-24T18:00:00Z');
const run = (c, over = {}) => resolvePriceRequest({ product: c.product, parent: c.parent, asked: c.asked, quotePrices: c.quotePrices, sqft: c.sqft, madeToOrder: c.madeToOrder, now: NOW, ...over });
const find = (date, label) => cases.find((c) => c.date === date && c.label.startsWith(label));
const near = (a, b) => assert.ok(Math.abs(a - b) <= 0.011, `${a} vs ${b}`);

test('the 18 real requests: 8 get a price, 10 are left to Abram', () => {
  assert.equal(cases.length, 18);
  const got = cases.map((c) => run(c));
  assert.equal(got.filter((r) => r.kind !== 'none').length, 8);
  // every Wickham and Woden request: no row in the quote table = no automatic price
  cases.forEach((c, i) => { if (/Wickham|Woden/.test(c.product.brand)) assert.equal(got[i].kind, 'none', c.label); });
});

test('Vidar engineered, option asked: list price (cost + 0.50) from the quote table', () => {
  const daisy = run(find('2026-12-10', 'Daisy'));
  assert.equal(daisy.kind, 'option'); assert.equal(daisy.price, 8.69); assert.equal(daisy.promo, null); assert.equal(daisy.total, null);
  const clear = run(find('2026-11-24', 'Clear'));
  assert.equal(clear.price, 7.99); assert.equal(clear.total.boxes, 39); near(clear.total.total, 7653.14);
  const snow = run(find('2026-12-18', 'Snowwhite'));
  assert.equal(snow.price, 6.49); assert.equal(snow.total.boxes, 40); near(snow.total.total, 6573.07);
});

test('a live promo price wins over the list price, and ends with the promo', () => {
  const c = find('2026-12-11', 'Banff');
  const r = run(c);
  assert.equal(r.price, 4.99); assert.equal(r.promo.until, '2026-12-31');
  const jan = run(c, { now: new Date('2027-01-02T18:00:00Z') });
  assert.equal(jan.promo, null); assert.equal(jan.price, c.quotePrices[optionKey(r.option)]);
  assert.ok(jan.price > 4.99);
});

test('Honey Wheat 6 1/2" Select & Better: the list does not price it, so no automatic price (old DB number was below cost)', () => {
  const c = find('2026-11-13', 'Honey Wheat');
  const r = run(c, { asked: { sku: c.asked.sku } });
  assert.equal(r.kind, 'none'); assert.match(r.why, /no list price/);
  // The request itself said 6 1/2" (the option's width on Nov 13; the row says 6" today): a stale page = no match = no price.
  assert.equal(run(c).why, 'the option asked for is not on the product');
});

test('Vidar SPC vinyl: 2.69 (list + 1.00), boxes rounded up', () => {
  const mac = run(find('2026-11-01', 'Macaroon (VS81)'));
  assert.equal(mac.kind, 'single'); assert.equal(mac.price, 2.69); assert.equal(mac.total.boxes, 25); near(mac.total.total, 1400.15);
  const naked = run(find('2026-11-04', 'Naked Oak'));
  assert.equal(naked.total.boxes, 32); near(naked.total.total, 1792.19);
  const toffee = run(find('2026-12-20', 'Toffee Crunch'));
  assert.equal(toffee.total.boxes, 73); near(toffee.total.total, 4088.42);
});

test('child-row page: priced from its parent by width + grade; out of stock = none', () => {
  const mac = run(find('2026-12-11', 'Macaroon - 7 1/2"'));
  assert.equal(mac.kind, 'option'); assert.equal(mac.price, 4.69); assert.equal(mac.total.boxes, 35); near(mac.total.total, 4010.18);
  assert.equal(mac.product.id, find('2026-12-11', 'Macaroon - 7 1/2"').parent.id);
  const clear = run(find('2026-11-23', 'Clear - 7 1/2"'));
  assert.equal(clear.kind, 'none'); assert.match(clear.why, /not in stock/);
  assert.equal(run(find('2026-12-11', 'Macaroon - 7 1/2"'), { parent: null }).kind, 'none');
});

test('never automatic: shown price, made to order, wrong option, no option priced', () => {
  const c = find('2026-12-11', 'Banff');
  assert.equal(run(c, { product: { ...c.product, hide_price: false } }).why, 'the page shows the price');
  assert.equal(run(c, { madeToOrder: true }).why, 'made to order');
  assert.equal(run(c, { asked: { sku: 'NOPE' } }).kind, 'none');
  assert.equal(run(c, { product: { ...c.product, in_stock: false } }).why, 'product not in stock');
  assert.equal(run(c, { asked: null, quotePrices: {}, now: new Date('2027-01-02T18:00:00Z') }).why, 'no priced option in stock');
  assert.equal(resolvePriceRequest({ product: null }).kind, 'none');
});

test('no option picked: every priced in-stock option, cheapest first', () => {
  const r = run(find('2026-12-11', 'Banff'), { asked: null });
  assert.equal(r.kind, 'list'); assert.ok(r.rows.length >= 2);
  for (let i = 1; i < r.rows.length; i++) assert.ok(r.rows[i - 1].price <= r.rows[i].price);
  assert.equal(r.rows[0].price, 4.99);
  const mail = priceReplyEmail({ firstName: 'Sam', result: r });
  assert.ok(mail.lines.some((l) => l.includes('$4.99 a sq ft (December promo, until Dec 31)')));
  assert.match(priceReplyText(r), /^BBS Flooring: Banff, Vidar .*\n\nFrom \$4\.99 a sqft, promo price until Dec 31, by width and grade\./);
});

test('email + text wording', () => {
  const r = run(find('2026-12-18', 'Snowwhite'));
  const mail = priceReplyEmail({ firstName: 'Sam', result: r });
  assert.equal(mail.subject, 'Your price: Snowwhite, Vidar White Oak Engineered Hardwood');
  assert.equal(mail.lines[0], 'Hi Sam,');
  assert.ok(mail.lines.includes('$6.49 a sq ft'));
  assert.ok(mail.lines.includes('For 1,000 sq ft: 40 boxes (1,012.80 sq ft) = $6,573.07 before tax. Plan about 10% extra for cuts.'));
  const text = priceReplyText(r);
  assert.equal(text, 'BBS Flooring: Snowwhite, Vidar White Oak Engineered Hardwood\n\n7 1/2" Select (ABC): $6.49 a sqft.\n1,000 sqft = 40 boxes, $6,573.07 before tax and before extra for cuts.\n\nhttps://bbsflooring.ca/products/' + r.product.slug + '\n\nCall or text 647-428-1111.');
  const all = cases.map((c) => run(c)).filter((x) => x.kind !== 'none');
  for (const x of all) {
    const body = priceReplyText(x) + '\n' + priceReplyEmail({ firstName: 'Sam', result: x }).lines.join('\n');
    assert.ok(/^[\x20-\x7e\n]*$/.test(priceReplyText(x)), 'text is plain ASCII (GSM-7)');
    assert.ok(priceReplyText(x).length <= 459, 'text fits 3 segments (153 characters each)');
    assert.doesNotMatch(body, /refund|cancel|in stock|beat|guarantee|undefined|NaN|null/i);
  }
  assert.equal(replyProductName({ name: 'Macaroon (VS81) - 7" SPC Vinyl', brand: 'Vidar Design Flooring' }), 'Vidar Macaroon (VS81) - 7" SPC Vinyl');
  const noSqft = priceReplyEmail({ firstName: '', result: run(find('2026-12-10', 'Daisy')) });
  assert.equal(noSqft.lines[0], 'Hi there,');
  assert.ok(noSqft.lines.includes('Send us your square footage and we will work out the boxes and the total.'));
});

test('square footage: form field or the note, sane range only', () => {
  assert.equal(sqftFromNote('Product: X\n\nCustomer note: I need about 1,250 sq ft for the main floor'), 1250);
  assert.equal(sqftFromNote('Customer note: 800 square feet'), 800);
  assert.equal(sqftFromNote('Product: Oak 2000 sqft special\n\nCustomer note: call me'), null);
  assert.equal(sqftFromNote('Customer note: 12 sq ft'), null);
  assert.equal(cleanSqft('1,000'), 1000); assert.equal(cleanSqft('abc'), null); assert.equal(cleanSqft(999999), null); assert.equal(cleanSqft(''), null);
});

test('record + owner alert line', () => {
  const r = run(find('2026-12-18', 'Snowwhite'));
  const rec = autoPriceRecord(r);
  assert.deepEqual({ kind: rec.kind, price: rec.price, boxes: rec.boxes, option_key: rec.option_key }, { kind: 'option', price: 6.49, boxes: 40, option_key: 'Standard|7 1/2"|Select (ABC)' });
  assert.equal(autoPriceAlertLine(rec, { email: true }), 'Auto price sent by email: $6.49 a sq ft, 7 1/2" Select (ABC), 1,000 sq ft = $6,573.07');
  assert.match(autoPriceAlertLine(rec, { dry: true }), /^Auto price NOT sent \(trial mode\), it would say: \$6\.49/);
  assert.match(autoPriceAlertLine(rec, {}), /^Auto price NOT sent \(no email typed\)/);
  const no = autoPriceRecord(run(find('2026-11-13', 'Honey Wheat'), { asked: { sku: 'VID-HOWH-AWO-61/2-SELBETTER' } }));
  assert.equal(autoPriceAlertLine(no), 'NO AUTO PRICE: no list price on file for this option');
});
