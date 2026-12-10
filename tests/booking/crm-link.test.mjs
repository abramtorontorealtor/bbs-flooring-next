import test from 'node:test';
import assert from 'node:assert/strict';
import { __test } from '@/lib/google-calendar';

const base = { customer_name: 'Frank', service_type: 'free_measurement', status: 'pending' };

test('calendar event links to that booking in the CRM, path only', () => {
  const id = 'd2d8dd55-8d01-4a2d-ac9c-df71d9864050';
  const { description } = __test.buildEventDetails({ ...base, id });
  assert.ok(description.endsWith('\n🔗 CRM: https://bbsflooring.ca/admin/bookings/' + id));
  const link = description.split('CRM: ')[1];
  assert.ok(!link.includes('?') && !link.includes('='), 'no query string to lose');
});

test('no usable id falls back to the bookings list, never the dashboard', () => {
  for (const id of [undefined, '', 'abc', '1 or 1=1']) {
    const { description } = __test.buildEventDetails({ ...base, id });
    assert.ok(description.endsWith('🔗 CRM: https://bbsflooring.ca/admin/bookings'), String(id));
    assert.ok(!description.includes('tab=crm'));
  }
});
