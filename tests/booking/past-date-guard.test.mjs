// CRM stress test round 1 (Dec 22 2026): Confirm refuses a booking whose date has passed,
// and nobody (customer or admin) can reschedule into the past. Today itself is allowed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBookingLifecycle } from '../../lib/booking/lifecycle.js';
import { createCalendarSync } from '../../lib/booking/calendar-sync.js';
import { createFakeDb, createFakeGoogle, createFakeNotify, silentLogger } from './fakes.mjs';

const REQUEST = {
  customer_name: 'Karen', customer_email: 'karen@example.com', customer_phone: '416-555-0100',
  preferred_date: '2026-10-05', preferred_time: '1:30 PM', service_type: 'free_measurement',
};

function setup() {
  let now = new Date('2026-10-01T15:00:00Z');
  const db = createFakeDb();
  const notify = createFakeNotify();
  const svc = createBookingLifecycle({
    db, calendar: createCalendarSync(createFakeGoogle().adapter), notify, now: () => now, logger: silentLogger,
  });
  return { db, notify, svc, setNow: (iso) => { now = new Date(iso); } };
}
const confirmedMails = (notify) => notify.sent.filter((c) => c.type === 'confirmed').length;

test('confirm: a booking whose date has passed is refused (409 past_date), row and customer untouched', async () => {
  const { db, notify, svc, setNow } = setup();
  const { booking } = await svc.create(REQUEST);
  const before = confirmedMails(notify);
  setNow('2026-10-06T14:00:00Z'); // the day after the visit, Toronto morning
  const r = await svc.confirm(booking.id);
  assert.equal(r.success, false);
  assert.deepEqual([r.code, r.httpStatus], ['past_date', 409]);
  assert.match(r.error, /2026-10-05.*has passed/);
  assert.equal(db.row(booking.id).status, 'pending');
  assert.equal(before, 0);
  assert.equal(confirmedMails(notify), 0);
});

test('confirm: on the day of the visit (Toronto date) it still goes through', async () => {
  const { db, notify, svc, setNow } = setup();
  const { booking } = await svc.create(REQUEST);
  setNow('2026-10-06T03:30:00Z'); // 11:30 pm Oct 5 in Toronto
  const r = await svc.confirm(booking.id);
  assert.equal(r.success, true);
  assert.equal(db.row(booking.id).status, 'confirmed');
  assert.equal(confirmedMails(notify), 1);
});

test('reschedule: admin cannot move a booking into the past; today and later are fine', async () => {
  const { db, svc } = setup();
  const { booking } = await svc.create(REQUEST);
  const bad = await svc.reschedule(booking.id, { date: '2026-09-30', time: '2:00 PM' }, 'admin');
  assert.equal(bad.success, false);
  assert.equal(bad.httpStatus, 400);
  assert.match(bad.error, /2026-09-30 has already passed/);
  assert.equal(db.row(booking.id).preferred_date, '2026-10-05');
  const ok = await svc.reschedule(booking.id, { date: '2026-10-01', time: '2:00 PM' }, 'admin');
  assert.equal(ok.success, true);
  assert.equal(db.row(booking.id).preferred_date, '2026-10-01');
});
