// Price links (lib/price-link/*), on a fake Supabase. Abram, Dec 25 2026: he sets a price for one
// customer, the customer checks out at it. The price is never read from the browser.
// Run: node --test tests/price-link.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const core = await import('../lib/price-link/core.js');
const h = await import('../lib/price-link/handlers.js');
const { matchLinkLines, carriesQuotedPrice } = await import('../lib/price-link/match.js');

const NOW = new Date('2026-12-25T15:00:00Z'); // Dec 25 in Toronto
const P_PLAIN = '11111111-1111-4111-8111-111111111111';
const P_VIDAR = '22222222-2222-4222-8222-222222222222';
const P_OUT = '33333333-3333-4333-8333-333333333333';
const P_CHILD = '44444444-4444-4444-8444-444444444444';

const products = () => [
  { id: P_PLAIN, name: 'Oak Natural Vinyl', slug: 'oak-natural', sku: 'OAK-NAT', image_url: 'https://x/a.jpg', price_per_sqft: 3.49, sale_price_per_sqft: null, in_stock: true, sqft_per_box: 20, lot_boxes_left: null, hide_price: false, has_variants: false },
  {
    id: P_VIDAR, name: 'Sky - Vidar White Oak', slug: 'vidar-sky', sku: 'VID-SKY', image_url: null, price_per_sqft: 4.29, in_stock: true, hide_price: true, has_variants: true, promo: null,
    variants_json: [
      { sku: 'VID-SKY-6-CHAR', pattern: 'Standard', width: '6"', grade: 'Character (ABCD)', label: 'Character', in_stock: true, sqft_box: 21.32, price_per_sqft: 4.49 },
      { sku: 'VID-SKY-7-SEL', pattern: 'Standard', width: '7 1/2"', grade: 'Select (ABC)', label: 'Select', in_stock: false, sqft_box: 24.56, price_per_sqft: 5.29 },
    ],
  },
  { id: P_OUT, name: 'Gone Floor', sku: 'GONE', price_per_sqft: 2.99, in_stock: false, sqft_per_box: 20, has_variants: false },
  { id: P_CHILD, name: 'Sky child row', sku: 'VID-SKY-C', is_variant: true, hide_price: true, in_stock: true, sqft_per_box: 21.32 },
];
const QUOTES = [{ product_id: P_VIDAR, option_key: 'Standard|6"|Character (ABCD)', price_per_sqft: 4.49 }];

/** Minimal PostgREST-style fake: eq / is / in filters, select, insert, update, delete. */
function fakeDb(seed = {}) {
  const tables = { products: products(), product_quote_prices: QUOTES.map((r) => ({ ...r })), price_links: [], orders: [], cart_items: [], ...seed };
  let n = 0;
  const from = (table) => {
    const filters = [];
    let op = 'select'; let payload = null;
    const match = (row) => filters.every(([k, v, kind]) => (kind === 'in' ? v.includes(row[k]) : kind === 'is' ? (row[k] ?? null) === v : row[k] === v));
    const run = () => {
      if (op === 'insert') {
        const rows = (Array.isArray(payload) ? payload : [payload]).map((r) => ({ id: `row-${++n}`, order_id: null, open_count: 0, ...r }));
        if (table === 'price_links' && rows.some((r) => tables.price_links.some((x) => x.code === r.code))) return { data: null, error: { code: '23505' } };
        tables[table].push(...rows);
        return { data: rows.map((r) => ({ ...r })), error: null };
      }
      const rows = tables[table].filter(match);
      if (op === 'update') rows.forEach((r) => Object.assign(r, payload));
      if (op === 'delete') tables[table] = tables[table].filter((r) => !rows.includes(r));
      return { data: rows.map((r) => ({ ...r })), error: null };
    };
    const q = {
      select() { return q; },
      insert(p) { op = 'insert'; payload = p; return q; },
      update(p) { op = 'update'; payload = p; return q; },
      delete() { op = 'delete'; return q; },
      eq(k, v) { filters.push([k, v, 'eq']); return q; },
      is(k, v) { filters.push([k, v, 'is']); return q; },
      in(k, v) { filters.push([k, v, 'in']); return q; },
      order() { return q; },
      limit() { return q; },
      async maybeSingle() { const r = run(); return { data: r.data?.[0] || null, error: r.error }; },
      async single() { const r = run(); return { data: r.data?.[0] || null, error: r.error }; },
      then(res, rej) { return Promise.resolve(run()).then(res, rej); },
    };
    return q;
  };
  return { tables, sb: { from } };
}

const input = (extra = {}) => ({
  customer_name: 'George Kanaan', customer_phone: '613 555 0100',
  lines: [{ product_id: P_VIDAR, sku: 'VID-SKY-6-CHAR', sqft: 700, price_per_sqft: 3.29 }],
  confirmed: true, ...extra,
});
const cartLine = (line, extra = {}) => ({ product_id: line.product_id, sku: line.sku, boxes_required: line.boxes, actual_sqft: line.sqft, price_per_sqft: line.price_per_sqft, item_type: 'product', product_name: line.product_name, ...extra });

test('code: 12 safe characters, read back whatever the customer typed', () => {
  const code = core.newLinkCode();
  assert.match(code, /^[A-HJKMNP-TV-Z2-9]{12}$/);
  assert.equal(core.normalizeLinkCode(core.prettyLinkCode(code).toLowerCase()), code);
  assert.equal(core.normalizeLinkCode(` ${core.prettyLinkCode(code)} `), code);
  assert.equal(core.normalizeLinkCode('short'), null);
  assert.equal(core.normalizeLinkCode('0000-1111-OOOO'), null, 'characters outside the alphabet');
  assert.equal(core.normalizeLinkCode(undefined), null);
  assert.equal(core.priceLinkUrl('https://bbsflooring.ca/', 'ABCDEFGHJKMN'), 'https://bbsflooring.ca/q/ABCD-EFGH-JKMN');
});

test('hold date: 7 days by default, a date or days when given, never past or over 60 days', () => {
  assert.equal(core.resolveHeldTo({}, NOW).heldTo, '2027-01-01');
  assert.equal(core.resolveHeldTo({ hold_days: 14 }, NOW).heldTo, '2027-01-08');
  assert.equal(core.resolveHeldTo({ held_to: '2027-01-08' }, NOW).heldTo, '2027-01-08');
  assert.ok(core.resolveHeldTo({ held_to: '2026-12-24' }, NOW).error);
  assert.ok(core.resolveHeldTo({ held_to: '2027-06-01' }, NOW).error);
  assert.ok(core.resolveHeldTo({ hold_days: 0 }, NOW).error);
  assert.ok(core.resolveHeldTo({ held_to: 'next week' }, NOW).error);
});

test('create: the line is built from the product row, quantity rounds up to whole boxes', async () => {
  const { sb, tables } = fakeDb();
  const r = await h.createPriceLink(sb, input(), { via: 'chat', now: NOW });
  assert.equal(r.ok, true);
  const l = r.link.lines[0];
  assert.equal(l.boxes, 33, '700 sq ft / 21.32 = 32.8 -> 33 boxes');
  assert.equal(l.sqft, 703.56);
  assert.equal(l.price_per_sqft, 3.29);
  assert.equal(l.line_total, 2314.71);
  assert.equal(l.variant_label, '6" · Character (ABCD)');
  assert.equal(l.site_price, null, 'a hidden-price floor has no site price');
  assert.equal(l.usual_price, 4.49, 'the hidden quote price is the reference');
  assert.equal(r.link.held_to, '2027-01-01');
  assert.equal(r.link.created_via, 'chat');
  assert.equal(tables.price_links.length, 1);
});

test('create: refused with a plain reason', async () => {
  const { sb } = fakeDb();
  const bad = async (extra) => (await h.createPriceLink(sb, input(extra), { now: NOW }));
  assert.match((await bad({ customer_name: ' ' })).message, /name/);
  assert.match((await bad({ lines: [] })).message, /at least one floor/);
  assert.match((await bad({ lines: [{ product_id: P_VIDAR, sqft: 700, price_per_sqft: 3.29 }] })).message, /width and grade/);
  assert.match((await bad({ lines: [{ product_id: P_VIDAR, sku: 'VID-SKY-7-SEL', sqft: 700, price_per_sqft: 3.29 }] })).message, /out of stock/);
  assert.match((await bad({ lines: [{ product_id: P_OUT, sqft: 100, price_per_sqft: 2 }] })).message, /out of stock/);
  assert.match((await bad({ lines: [{ product_id: P_CHILD, sqft: 100, price_per_sqft: 2 }] })).message, /main product page/);
  assert.match((await bad({ lines: [{ product_id: P_PLAIN, sqft: 100, price_per_sqft: 0 }] })).message, /price per square foot/);
  assert.match((await bad({ lines: [{ product_id: P_PLAIN, price_per_sqft: 3 }] })).message, /square feet or the number of boxes/);
  assert.match((await bad({ lines: [{ product_id: 'nope', sqft: 100, price_per_sqft: 3 }] })).message, /not found/);
  assert.match((await bad({ lines: [{ product_id: P_PLAIN, sqft: 100, price_per_sqft: 3 }, { product_id: P_PLAIN, boxes: 2, price_per_sqft: 3 }] })).message, /twice/);
  assert.match((await bad({ customer_email: 'not-an-email' })).message, /email/);
});

test('create: a price far under, or above, the reference needs a second confirm', async () => {
  const { sb, tables } = fakeDb();
  const low = await h.createPriceLink(sb, input({ confirmed: false }), { now: NOW }); // 3.29 vs usual 4.49 = 27% under
  assert.equal(low.ok, false);
  assert.equal(low.error, 'needs_confirm');
  assert.match(low.warnings[0].text, /27% under your usual quote price/);
  assert.equal(tables.price_links.length, 0, 'nothing saved before the confirm');
  const high = await h.createPriceLink(sb, { customer_name: 'Sam', lines: [{ product_id: P_PLAIN, boxes: 5, price_per_sqft: 3.99 }] }, { now: NOW });
  assert.equal(high.error, 'needs_confirm');
  assert.match(high.warnings[0].text, /HIGHER than the price on the site/);
  const near = await h.createPriceLink(sb, { customer_name: 'Sam', lines: [{ product_id: P_PLAIN, boxes: 5, price_per_sqft: 2.99 }] }, { now: NOW });
  assert.equal(near.ok, true, '14% under the site price needs no confirm');
  assert.equal(near.link.lines[0].site_price, 3.49);
});

test('state: open, expired the day after the hold date, cancelled, ordered; an unpaid order does not use it up', () => {
  const link = { status: 'open', held_to: '2027-01-01', order_id: null };
  assert.equal(core.linkState(link, null, NOW).state, 'open');
  assert.equal(core.linkState(link, null, new Date('2027-01-02T04:30:00Z')).state, 'open', 'still Jan 1 in Toronto');
  assert.equal(core.linkState(link, null, new Date('2027-01-02T06:00:00Z')).state, 'expired');
  assert.equal(core.linkState({ ...link, status: 'cancelled' }, null, NOW).state, 'cancelled');
  assert.equal(core.linkState(null, null, NOW).state, 'not_found');
  const withOrder = { ...link, order_id: 'o1' };
  assert.equal(core.linkState(withOrder, { status: 'pending_payment', payment_method: 'etransfer' }, NOW).state, 'ordered');
  assert.equal(core.linkState(withOrder, { status: 'confirmed', payment_method: 'credit_card' }, NOW).state, 'ordered');
  const unpaid = core.linkState(withOrder, { status: 'awaiting_payment', payment_method: 'credit_card', order_number: 'BBS-10200' }, NOW);
  assert.equal(unpaid.state, 'open');
  assert.equal(unpaid.resume.order_number, 'BBS-10200');
  assert.equal(core.linkState(withOrder, { status: 'cancelled', payment_method: 'etransfer' }, NOW).state, 'open');
  assert.equal(core.linkState(withOrder, null, NOW).state, 'open', 'the order row is gone');
});

test('order: quoted lines are billed from the link; everything else is priced as usual', async () => {
  const { sb } = fakeDb();
  const { link } = await h.createPriceLink(sb, input(), { now: NOW });
  const quoted = cartLine(link.lines[0], { price_per_sqft: 0.01, actual_sqft: 99999 }); // the browser's figures are not read
  const other = { product_id: P_PLAIN, sku: 'OAK-NAT', boxes_required: 4, actual_sqft: 80, item_type: 'product' };
  const d = core.decideLinkForOrder(link, 'open', [other, quoted], { phone: '(647) 428-1111' });
  assert.equal(d.use, true);
  assert.equal(d.pairs.size, 1);
  assert.equal(d.pairs.get(quoted).price_per_sqft, 3.29);
  assert.equal(d.pairs.get(quoted).sqft, 703.56);
  assert.equal(d.pairs.has(other), false);
  const prod = products().find((p) => p.id === P_VIDAR);
  assert.deepEqual({ unit: 3.29, source: 'quoted', refuse: null }, (({ unit, source, refuse }) => ({ unit, source, refuse }))(core.priceLinkedLine(prod, link.lines[0])));
  prod.variants_json[0].in_stock = false;
  assert.equal(core.priceLinkedLine(prod, link.lines[0]).refuse, 'OUT_OF_STOCK', 'a sold-out option is refused even with a link');
});

test('order: no quoted line in the cart, or an unknown code = the link is ignored', async () => {
  const { sb } = fakeDb();
  const { link } = await h.createPriceLink(sb, input(), { now: NOW });
  const other = { product_id: P_PLAIN, sku: 'OAK-NAT', boxes_required: 4, actual_sqft: 80, item_type: 'product', price_per_sqft: 3.49 };
  assert.deepEqual(core.decideLinkForOrder(link, 'open', [other]), { use: false });
  assert.deepEqual(core.decideLinkForOrder(null, 'not_found', [other]), { use: false });
  assert.deepEqual(core.decideLinkForOrder(link, 'expired', [other]), { use: false });
});

test('order: refused when the cart shows a quoted price that cannot be billed', async () => {
  const { sb } = fakeDb();
  const { link } = await h.createPriceLink(sb, input(), { now: NOW });
  const quoted = cartLine(link.lines[0]);
  for (const [state, words] of [['expired', /held to January 1 and has ended/], ['cancelled', /no longer active/], ['ordered', /already used on an order/]]) {
    const d = core.decideLinkForOrder(link, state, [quoted], { phone: '(647) 428-1111' });
    assert.equal(d.refuse.code, 'PRICE_LINK_ENDED');
    assert.match(d.refuse.error, words);
    assert.match(d.refuse.error, /\(647\) 428-1111/);
  }
  const more = core.decideLinkForOrder(link, 'open', [cartLine(link.lines[0], { boxes_required: 40 })]);
  assert.equal(more.refuse.code, 'PRICE_LINK_CHANGED');
  assert.match(more.refuse.error, /is for 33 boxes; the cart has 40 boxes/);
});

test('order: a link for two floors is all or nothing', async () => {
  const { sb } = fakeDb();
  const { link } = await h.createPriceLink(sb, input({ lines: [
    { product_id: P_VIDAR, sku: 'VID-SKY-6-CHAR', sqft: 700, price_per_sqft: 3.29 },
    { product_id: P_PLAIN, boxes: 10, price_per_sqft: 2.99 },
  ] }), { now: NOW });
  const a = cartLine(link.lines[0]); const b = cartLine(link.lines[1]);
  assert.equal(core.decideLinkForOrder(link, 'open', [a, b]).pairs.size, 2);
  const partial = core.decideLinkForOrder(link, 'open', [a]);
  assert.equal(partial.refuse.code, 'PRICE_LINK_CHANGED');
  assert.match(partial.refuse.error, /covers 2 floors together, and Oak Natural Vinyl is not in the cart/);
});

test('match: one link line pairs with one cart line; a second copy of the floor stays regular', () => {
  const line = { product_id: P_PLAIN, sku: 'OAK-NAT', boxes: 10, price_per_sqft: 2.99 };
  const a = { product_id: P_PLAIN, sku: 'OAK-NAT', boxes_required: 10 };
  const b = { product_id: P_PLAIN, sku: 'OAK-NAT', boxes_required: 10 };
  const m = matchLinkLines([line], [a, b]);
  assert.equal(m.pairs.size, 1);
  assert.equal(m.pairs.has(a), true);
  assert.equal(matchLinkLines([line], [{ product_id: P_PLAIN, sku: 'OAK-NAT', boxes_required: 10, item_type: 'transition' }]).missing.length, 1, 'only flooring lines');
  assert.equal(carriesQuotedPrice({ product_id: P_PLAIN, sku: 'OAK-NAT', price_per_sqft: 2.99 }, [line]), true);
  assert.equal(carriesQuotedPrice({ product_id: P_PLAIN, sku: 'OAK-NAT', price_per_sqft: 3.49 }, [line]), false);
});

test('one link, one order: the second checkout does not get it; a failed save gives it back', async () => {
  const { sb, tables } = fakeDb();
  const { link } = await h.createPriceLink(sb, input(), { now: NOW });
  assert.equal(await h.attachOrder(sb, link, { id: 'order-A', order_number: 'BBS-10200' }, NOW), true);
  assert.equal(await h.attachOrder(sb, link, { id: 'order-B', order_number: 'BBS-10201' }, NOW), false, 'read before A took it');
  assert.equal(tables.price_links[0].order_id, 'order-A');
  await h.detachOrder(sb, link, 'order-B');
  assert.equal(tables.price_links[0].order_id, 'order-A', 'B cannot release what A holds');
  await h.detachOrder(sb, link, 'order-A');
  assert.equal(tables.price_links[0].order_id, null);

  // An unpaid card order: the customer starts again, and the new order replaces it on the link.
  await h.attachOrder(sb, link, { id: 'order-A', order_number: 'BBS-10200' }, NOW);
  tables.orders.push({ id: 'order-A', order_number: 'BBS-10200', status: 'abandoned', payment_method: 'credit_card' });
  const again = await h.loadPriceLink(sb, core.prettyLinkCode(link.code), NOW);
  assert.equal(again.state, 'open');
  assert.equal(again.resume.order_number, 'BBS-10200');
  assert.equal(await h.attachOrder(sb, again.link, { id: 'order-C', order_number: 'BBS-10202' }, NOW), true);
  tables.orders.push({ id: 'order-C', order_number: 'BBS-10202', status: 'pending_payment', payment_method: 'etransfer' });
  assert.equal((await h.loadPriceLink(sb, link.code, NOW)).state, 'ordered');
});

test('cancel: an open link stops working; cancelling twice changes nothing', async () => {
  const { sb } = fakeDb();
  const { link } = await h.createPriceLink(sb, input(), { now: NOW });
  assert.equal((await h.cancelPriceLink(sb, link.id, NOW)).already, false);
  assert.equal((await h.cancelPriceLink(sb, link.id, NOW)).already, true);
  assert.equal((await h.loadPriceLink(sb, link.code, NOW)).state, 'cancelled');
  assert.equal(await h.attachOrder(sb, link, { id: 'order-A', order_number: 'BBS-1' }, NOW), false, 'a cancelled link takes no order');
  assert.equal((await h.cancelPriceLink(sb, 'nope', NOW)).error, 'not_found');
});

test('cart: the link replaces a line of the same floor, leaves the rest, and never doubles', async () => {
  const { sb, tables } = fakeDb();
  const { link } = await h.createPriceLink(sb, input(), { now: NOW });
  const sid = 'session_1766600000000_abc123xyz';
  tables.cart_items.push(
    { id: 'c1', session_id: sid, product_id: P_VIDAR, sku: 'VID-SKY-6-CHAR', item_type: 'product', boxes_required: 5 },
    { id: 'c2', session_id: sid, product_id: P_PLAIN, sku: 'OAK-NAT', item_type: 'product', boxes_required: 2 },
    { id: 'c3', session_id: 'session_other_999999', product_id: P_VIDAR, sku: 'VID-SKY-6-CHAR', item_type: 'product' },
  );
  assert.equal((await h.seedCart(sb, link, sid)).ok, true);
  assert.equal((await h.seedCart(sb, link, sid)).ok, true);
  const mine = tables.cart_items.filter((r) => r.session_id === sid);
  assert.equal(mine.length, 2);
  const q = mine.find((r) => r.product_id === P_VIDAR);
  assert.deepEqual([q.boxes_required, q.actual_sqft, q.price_per_sqft, q.line_total, q.item_type], [33, 703.56, 3.29, 2314.71, 'product']);
  assert.equal(tables.cart_items.some((r) => r.id === 'c3'), true, 'another cart is not touched');
  assert.equal((await h.seedCart(sb, link, 'not-a-session')).error, 'bad_session');
});

test('customer view: no note, no reference prices; the regular price only when the site shows a higher one', async () => {
  const { sb } = fakeDb();
  const { link } = await h.createPriceLink(sb, input({ note: 'matched Home Depot', lines: [
    { product_id: P_VIDAR, sku: 'VID-SKY-6-CHAR', sqft: 700, price_per_sqft: 3.29 },
    { product_id: P_PLAIN, boxes: 10, price_per_sqft: 2.99 },
  ] }), { now: NOW });
  const pub = core.publicLink(link, { state: 'open', resume: null });
  const json = JSON.stringify(pub);
  assert.equal(/Home Depot|usual_price|site_price|4\.49|Kanaan|613/.test(json), false);
  assert.equal(pub.first_name, 'George');
  assert.equal(pub.lines[0].regular_price, null, 'hidden-price floor');
  assert.equal(pub.lines[1].regular_price, 3.49);
  assert.equal(pub.held_label, 'January 1');
  assert.equal(core.publicLink(link, { state: 'expired', resume: null }).lines[1].regular_price, null);
});

test('alerts: the new-link alert names customer, price, reference and date; the order alert names the link', async () => {
  const { sb } = fakeDb();
  const { link } = await h.createPriceLink(sb, input({ customer_name: 'A <b> & Co' }), { via: 'chat', now: NOW });
  const msg = core.formatPriceLinkAlert(link, 'https://bbsflooring.ca/q/ABCD-EFGH-JKMN');
  assert.match(msg, /by chat/);
  assert.match(msg, /A &lt;b&gt; &amp; Co/);
  assert.match(msg, /33 boxes, 703\.56 sq ft at <b>C\$3\.29<\/b>\/sq ft \(usual quote C\$4\.49\) = C\$2,314\.71/);
  assert.match(msg, /Held to January 1, 2027/);
  assert.match(msg, /Nothing was sent to the customer/);
  assert.match(core.orderAlertLine(link, link.lines), /Price link for A b  Co: C\$3\.29\/sq ft/);
  assert.equal(core.orderAlertLine(null, []), '');
});
