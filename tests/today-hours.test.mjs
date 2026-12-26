// The "today" line on the contact page (lib/today-hours.js), on fixed Toronto times.
import test from 'node:test';
import assert from 'node:assert/strict';
import { todayHours } from '../lib/today-hours.js';

const at = (iso) => todayHours(new Date(iso));

test('ordinary week: open, before opening, after closing, Sunday', () => {
  assert.deepEqual(at('2026-10-14T16:00:00-04:00'), { state: 'Open now', line: 'Wednesday 10am to 5pm' });
  assert.deepEqual(at('2026-10-14T08:00:00-04:00'), { state: 'Closed now', line: 'Opens again 10am today' });
  assert.deepEqual(at('2026-10-14T18:00:00-04:00'), { state: 'Closed now', line: 'Opens again 10am tomorrow' });
  assert.deepEqual(at('2026-10-18T12:00:00-04:00'), { state: 'Closed today', line: 'Opens again 10am Monday' });
});

test('holiday closure and by-appointment days', () => {
  assert.deepEqual(at('2026-12-26T12:00:00-05:00'), { state: 'Closed today', line: 'Opens again 10am Monday, Jan 4, by appointment' });
  assert.deepEqual(at('2027-01-04T12:00:00-05:00'), { state: 'By appointment today', line: 'Monday 10am to 5pm, call or text first' });
});
