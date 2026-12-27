// Preferred delivery timing (lib/delivery-timing.js): what is saved, what is said, and that it can
// never cost an order. Run: npm test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  addDays, adminTimingText, customerTimingText, emptyTiming, normalizeTiming, saveTiming, TIMING_DATE_HINT, TIMING_NO_DATE_HINT, TIMING_NOTE, timingLabel, torontoToday, weekOptions,
} from '../lib/delivery-timing.js';
import { orderRequest } from '../lib/checkout-order.js';
import { freightQuoteCustomerBody } from '../lib/freight-quote.js';

const NOW = new Date('2026-12-27T21:00:00Z'); // a Sunday afternoon in Toronto
const norm = (raw) => normalizeTiming(raw, NOW);
const ASAP = { requested_timing: 'asap', requested_from: null, requested_to: null, install_date: null, needs_installer: false };

test('today is the day in Toronto, not in UTC', () => {
  assert.equal(torontoToday(new Date('2026-12-28T04:30:00Z')), '2026-12-27');
  assert.equal(torontoToday(new Date('2026-12-28T05:30:00Z')), '2026-12-28');
});

test('six weeks, Monday to Sunday, from the first Monday after today (no closure listed)', () => {
  const weeks = weekOptions('2026-12-27');
  assert.deepEqual(weeks.map((w) => w.label), ['Week of Dec 28', 'Week of Jan 4', 'Week of Jan 11', 'Week of Jan 18', 'Week of Jan 25', 'Week of Feb 1']);
  assert.deepEqual([weeks[0].from, weeks[0].to], ['2026-12-28', '2027-01-03']);
  assert.equal(weekOptions('2026-12-28')[0].from, '2027-01-04', 'on a Monday: next Monday');
  assert.equal(weekOptions('2026-12-29')[0].from, '2027-01-04');
  assert.equal(weekOptions('2027-03-10')[0].from, '2027-03-15', 'across the clock change');
});

const closed = (from, to) => (day) => day >= from && day <= to;
const sundays = (day) => new Date(`${day}T12:00:00Z`).getUTCDay() === 0;
// What isClosedDay() of lib/business-hours.js says in winter 2026-27. Written out, so taking that closure off the list later breaks nothing here.
const winter = (day) => sundays(day) || closed('2026-12-24', '2027-01-02')(day);

test('a week wholly inside a showroom closure is not offered, and six still are', () => {
  const weeks = weekOptions('2026-12-27', winter);
  assert.deepEqual(weeks.map((w) => w.from), ['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01', '2027-02-08']);
  assert.deepEqual(weeks.map((w) => w.label), ['Week of Jan 4', 'Week of Jan 11', 'Week of Jan 18', 'Week of Jan 25', 'Week of Feb 1', 'Week of Feb 8']);
  assert.deepEqual(weekOptions('2026-12-20', winter).map((w) => w.from).slice(0, 2), ['2026-12-21', '2027-01-04'], 'closed from the Thursday: offered');
});

test('one open day keeps the week, whichever day it is', () => {
  const all = weekOptions('2027-02-28').map((w) => w.from);
  for (let d = 0; d < 7; d++) {
    const open = addDays('2027-03-08', d);
    assert.deepEqual(weekOptions('2027-02-28', (day) => day !== open && closed('2027-03-08', '2027-03-14')(day)).map((w) => w.from), all, open);
  }
  const skipped = [all[0], ...all.slice(2), '2027-04-12'];
  assert.deepEqual(weekOptions('2027-02-28', closed('2027-03-08', '2027-03-14')).map((w) => w.from), skipped, 'Monday to Sunday closed');
  assert.deepEqual(weekOptions('2027-02-28', (day) => sundays(day) || closed('2027-03-08', '2027-03-13')(day)).map((w) => w.from), skipped, 'Monday to Saturday closed, plus the Sunday');
  assert.deepEqual(weekOptions('2027-02-28', sundays).map((w) => w.from), all, 'no closure: the old list');
  assert.deepEqual(weekOptions('2027-02-28', () => true), [], 'closed for good: no weeks, and it ends');
});

test('a week inside a closure that a page still sends is kept, not turned down', () => {
  assert.deepEqual(norm({ requested_timing: 'week', requested_from: '2026-12-28' }), { ...ASAP, requested_timing: 'week', requested_from: '2026-12-28', requested_to: '2027-01-03' });
});

test('the words under the choices', () => {
  assert.equal(TIMING_NOTE, 'Preferred timing. We confirm the exact day with you by email.');
  assert.equal(TIMING_DATE_HINT, 'Choose a date from tomorrow to 12 months from now.');
  assert.equal(TIMING_NO_DATE_HINT, 'Choose a date from tomorrow to 12 months from now. If you leave it empty, we note "As soon as possible".');
});

test('no flooring in the order: no installation answer is sent, even one left over from before', () => {
  const formData = { delivery_preference: 'delivery', payment_method: 'etransfer', shipping_address: '1 Main St', shipping_city: 'Markham', shipping_postal_code: 'L3P 3B2' };
  const floor = { product_name: 'Vinyl', item_type: 'product' }, glue = { product_name: 'Glue', item_type: 'accessory' }, trim = { product_name: 'Reducer', item_type: 'transition' };
  const sent = (cartItems, timing) => orderRequest({ formData, cartItems, totals: {}, timing }).deliveryTiming;
  const week = { requested_timing: 'week', requested_from: weekOptions(torontoToday())[1].from };
  const dated = { ...week, install_date: addDays(torontoToday(), 30) }, lead = { ...week, needs_installer: true };
  for (const cart of [[glue], [trim], [glue, trim]]) for (const t of [dated, lead]) {
    const got = sent(cart, t);
    assert.deepEqual([got.install_date, got.needs_installer], [null, false]);
    assert.deepEqual([got.requested_timing, got.requested_from], ['week', week.requested_from], 'the timing itself stays');
  }
  for (const cart of [[floor], [glue, floor], [{ product_name: 'Vinyl' }]]) {
    assert.equal(sent(cart, dated).install_date, dated.install_date);
    assert.equal(sent(cart, lead).needs_installer, true);
  }
  assert.equal(sent([glue], undefined), undefined, 'never asked stays never asked');
});

test('each answer keeps its own columns', () => {
  assert.deepEqual(norm(emptyTiming()), ASAP);
  assert.deepEqual(norm({ requested_timing: 'week', requested_from: '2027-01-04' }), { ...ASAP, requested_timing: 'week', requested_from: '2027-01-04', requested_to: '2027-01-10' });
  assert.deepEqual(norm({ requested_timing: 'not_before', requested_from: '2027-02-10' }), { ...ASAP, requested_timing: 'not_before', requested_from: '2027-02-10' });
  assert.equal(norm({ install_date: '2027-01-12' }).install_date, '2027-01-12');
  assert.deepEqual(norm({ install_date: '2027-01-12', needs_installer: true }), { ...ASAP, needs_installer: true }, 'no installer: no install date');
  for (const w of weekOptions('2026-12-27')) assert.equal(norm({ requested_timing: 'week', requested_from: w.from }).requested_to, w.to);
  assert.equal(norm({ requested_timing: 'week', requested_from: '2026-12-21' }).requested_timing, 'week', 'the page was left open: the week is not over');
});

test('normalizing twice (page, then server) changes nothing', () => {
  for (const raw of [emptyTiming(), { requested_timing: 'week', requested_from: '2027-01-04', install_date: '2027-01-12' }, { requested_timing: 'not_before', requested_from: '2027-02-10', needs_installer: true }]) {
    assert.deepEqual(norm(norm(raw)), norm(raw));
  }
});

test('anything unusable falls back to as soon as possible, with no dates', () => {
  for (const raw of [
    {}, 'week', 7, [], { requested_timing: 'tomorrow' }, { requested_timing: 'toString', requested_from: '2027-01-04' },
    { requested_timing: 'week' }, { requested_timing: 'week', requested_from: '2026-12-14' }, { requested_timing: 'week', requested_from: '2027-01-05' },
    { requested_timing: 'week', requested_from: '2027-01-04', requested_to: '2027-01-01' }, { requested_timing: 'week', requested_from: '2030-01-07' },
    { requested_timing: 'not_before' }, { requested_timing: 'not_before', requested_from: '2026-12-26' }, { requested_timing: 'not_before', requested_from: '2027-12-28' },
    { requested_timing: 'not_before', requested_from: '2027-02-10', requested_to: '2027-02-01' },
    ...['2027-02-30', '0027-01-04', '10/02/2027', "2027-02-10'; drop", 20270210, {}, ['2027-02-10']].map((d) => ({ requested_timing: 'not_before', requested_from: d, install_date: d })),
    { install_date: '2026-12-01', needs_installer: 'yes' },
  ]) assert.deepEqual(norm(raw), ASAP, JSON.stringify(raw));
});

test('never asked (a page from before this shipped): nothing saved, nothing said', () => {
  assert.equal(norm(undefined), null);
  assert.equal(norm(null), null);
  const throws = { get needs_installer() { throw new Error('x'); } };
  assert.equal(norm(throws), null);
  for (const order of [null, undefined, {}, { requested_timing: null, needs_installer: null }, { requested_timing: 'week' }, { requested_timing: 'cash', requested_from: '2027-01-04' }]) {
    assert.equal(customerTimingText(order), '');
    assert.equal(adminTimingText(order), '');
  }
});

test('the line people read', () => {
  assert.equal(timingLabel({ requested_timing: 'asap' }), 'As soon as possible');
  assert.equal(timingLabel({ requested_timing: 'week', requested_from: '2027-01-04' }), 'Week of Jan 4');
  assert.equal(timingLabel({ requested_timing: 'not_before', requested_from: '2027-02-10' }), 'Not before Feb 10');
  const dated = { requested_timing: 'week', requested_from: '2027-01-04', install_date: '2027-01-12' };
  assert.equal(customerTimingText(dated), 'Week of Jan 4 · Installation booked for Jan 12');
  assert.equal(adminTimingText(dated), customerTimingText(dated));
  const lead = { requested_timing: 'asap', needs_installer: true };
  assert.equal(adminTimingText(lead), 'As soon as possible · INSTALL LEAD: no installer yet');
  assert.equal(customerTimingText(lead), 'As soon as possible', 'the customer never reads "lead"');
});

test('saveTiming never throws and says whether it was saved', async () => {
  const db = (end) => ({ from: () => ({ update: () => ({ eq: () => ({ abortSignal: end }) }) }) });
  const quiet = console.error; console.error = () => {};
  try {
    assert.equal(await saveTiming(db(async () => ({ error: null })), 'id', ASAP), true);
    assert.equal(await saveTiming(db(async () => ({ error: { message: "Could not find the 'install_date' column" } })), 'id', ASAP), false);
    assert.equal(await saveTiming(db(async () => { throw new Error('network'); }), 'id', ASAP), false);
    assert.equal(await saveTiming({}, 'id', ASAP), false);
    assert.equal(await saveTiming(db(() => assert.fail('must not write')), 'id', null), false);
  } finally { console.error = quiet; }
});

test('the order route inserts the order without the new columns, then saves them on their own', () => {
  const src = readFileSync(new URL('../app/api/orders/create/route.js', import.meta.url), 'utf8');
  const insert = src.slice(src.indexOf('.insert({'), src.indexOf('.select()', src.indexOf('.insert({')));
  assert.doesNotMatch(insert, /timing|requested_|install_date|needs_installer/i);
  assert.ok(src.indexOf('saveTiming(supabase') > src.indexOf('throw error;'));
});

test('the order request: the old body, then one new key at the end', () => {
  const { carts, cases } = JSON.parse(readFileSync(new URL('./fixtures/checkout-order-bodies.json', import.meta.url), 'utf8'));
  for (const c of cases) {
    const args = {
      formData: { ...c.form, delivery_preference: c.delivery, payment_method: c.method ?? '' }, cartItems: carts[c.cart], totals: {},
      isCustomZone: JSON.parse(c.body).isCustomZone, termsAcceptedAt: 'T', priceLinkCode: c.priceLinkCode,
    };
    const before = JSON.stringify(orderRequest(args));
    const after = JSON.stringify(orderRequest({ ...args, timing: emptyTiming() }));
    assert.equal(after, `${before.slice(0, -1)},"deliveryTiming":${JSON.stringify(ASAP)}}`);
  }
});

test('the freight quote email is unchanged without a timing line', () => {
  const order = { order_number: 'BBS-1', customer_name: 'A B', shipping_city: 'Ottawa' };
  assert.equal(freightQuoteCustomerBody({ order }), freightQuoteCustomerBody({ order, timingHtml: '' }));
  assert.match(freightQuoteCustomerBody({ order, timingHtml: '<p>X</p>' }), /<p>X<\/p><\/div>/);
});
