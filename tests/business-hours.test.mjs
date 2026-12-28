import test from 'node:test';
import assert from 'node:assert/strict';
import { isShowroomOpen, nextOpenLabel, showroomNotice, getTorontoClock, nextWalkInDay } from '../lib/business-hours.js';

// Toronto is UTC-5 in winter: 17:00Z = noon, 22:00Z = 5pm, 14:00Z = 9am.
const at = (s) => new Date(s);

test('ordinary days are unchanged', () => {
  assert.equal(getTorontoClock(at('2026-12-21T17:00:00Z')).ymd, '2026-12-21');
  assert.equal(isShowroomOpen(at('2026-12-21T17:00:00Z')), true);            // Mon noon
  assert.equal(isShowroomOpen(at('2026-12-21T22:00:00Z')), false);           // Mon 5pm
  assert.equal(nextOpenLabel(at('2026-12-21T14:00:00Z')), '10am today');
  assert.equal(nextOpenLabel(at('2026-12-21T23:00:00Z')), '10am tomorrow');
  assert.equal(nextOpenLabel(at('2026-12-19T23:00:00Z')), '10am Monday');    // Sat evening
  assert.equal(nextOpenLabel(at('2026-12-20T17:00:00Z')), '10am Monday');    // Sunday
  // Mon Dec 21 was made a by-appointment day that morning (APPOINTMENT_DATES), so its hours are ordinary and its notice is not.
  assert.equal(showroomNotice(at('2026-12-21T17:00:00Z')).kind, 'appointment');
  assert.equal(showroomNotice(at('2027-01-09T17:00:00Z')), null);            // Sat Jan 9: back to normal
});

test('Dec 23: open by appointment, closure starts tomorrow', () => {
  assert.equal(isShowroomOpen(at('2026-12-23T17:00:00Z')), true);
  const n = showroomNotice(at('2026-12-23T17:00:00Z'));
  assert.equal(n.kind, 'appointment');
  assert.equal(n.key, 'appointment-2026-12-23');
  assert.deepEqual(n.closureTomorrow, ['2026-12-24', '2027-01-02']);
  // from 5pm the closure notice takes over
  const eve = showroomNotice(at('2026-12-23T22:00:00Z'));
  assert.equal(eve.kind, 'closure');
  assert.equal(eve.back, '2027-01-04');
  assert.equal(eve.backByAppointment, true);
  assert.equal(nextOpenLabel(at('2026-12-23T23:00:00Z')), '10am Monday, Jan 4');
});

test('Dec 24 to Jan 2: closed all day, back Jan 4', () => {
  for (const d of ['2026-12-24', '2026-12-26', '2026-12-28', '2027-01-02']) {
    assert.equal(isShowroomOpen(at(`${d}T17:00:00Z`)), false, d);
    assert.equal(showroomNotice(at(`${d}T17:00:00Z`)).key, 'closure-2026-12-24', d);
  }
  assert.equal(nextOpenLabel(at('2026-12-24T17:00:00Z')), '10am Monday, Jan 4');
  assert.equal(nextOpenLabel(at('2026-12-29T17:00:00Z')), '10am Monday');    // 6 days out
  assert.equal(nextOpenLabel(at('2027-01-02T17:00:00Z')), '10am Monday');
  // Sunday after: Jan 4 is by appointment, so the day before says so (walk-ins from Jan 5).
  const sun = showroomNotice(at('2027-01-03T17:00:00Z'));
  assert.equal(sun.kind, 'appointment-eve');
  assert.equal(sun.ymd, '2027-01-04');
  assert.equal(sun.nextWalkIn, '2027-01-05');
  assert.equal(nextOpenLabel(at('2027-01-03T17:00:00Z')), '10am Monday');
});

test('Jan 4 to 8: appointment days, Tuesday walk-in', () => {
  const mon = showroomNotice(at('2027-01-04T17:00:00Z'));
  assert.equal(mon.kind, 'appointment');
  assert.equal(mon.closureTomorrow, null);
  assert.equal(mon.nextWalkIn, '2027-01-05');
  assert.equal(showroomNotice(at('2027-01-04T22:00:00Z')), null);            // after 5pm
  assert.equal(showroomNotice(at('2027-01-05T17:00:00Z')), null);            // Tue walk-in
  assert.equal(showroomNotice(at('2027-01-08T17:00:00Z')).nextWalkIn, '2027-01-09');
  assert.equal(nextWalkInDay('2027-01-06'), '2027-01-09');
  assert.equal(isShowroomOpen(at('2027-01-06T17:00:00Z')), true);
});
