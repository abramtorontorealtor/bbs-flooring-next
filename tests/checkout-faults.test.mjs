// The checkout on a phone (Jan 2 2027): a tap on the edge of a delivery row did nothing, a 4th order line hid in a
// scroll box, and under 340 px the e-Transfer address and the order button's words were cut. Run: npm test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../components/CheckoutClient.jsx', import.meta.url), 'utf8');
const classOf = (tag) => tag.match(/className="([^"]*)"/)[1].split(/\s+/);

test('the e-Transfer address is never cut', () => {
  const line = page.split('\n').filter((l) => l.includes('Send to: info@bbsflooring.ca'));
  assert.equal(line.length, 1);
  assert.doesNotMatch(line[0], /truncate|text-ellipsis|whitespace-nowrap|line-clamp/);
});

test('the order button can wrap', () => {
  const buttons = [...page.matchAll(/<Button\b[^>]*type="submit"[^>]*>/g)].map((m) => m[0]);
  assert.equal(buttons.length, 1);
  for (const c of ['h-auto', 'min-h-[48px]', 'whitespace-normal']) assert.ok(classOf(buttons[0]).includes(c), c);
  assert.match(buttons[0], /ref=\{submitRef\}/);
});

test('every order line is in the page', () => {
  const list = page.slice(page.indexOf('{/* Items */}'), page.indexOf('{cartItems.map((item) => ('));
  assert.match(list, /<div className="space-y-3">/);
  assert.doesNotMatch(page, /max-h-64/);
  assert.doesNotMatch(list, /overflow-(y-)?(auto|scroll|hidden)|max-h-/);
});

test('a delivery row is one label', () => {
  const rows = [...page.matchAll(/<label\b[^>]*htmlFor="(delivery|inside|pickup)"/g)].map((m) => m[1]);
  assert.deepEqual(rows, ['delivery', 'inside', 'pickup']);
  assert.doesNotMatch(page, /<Label\b[^>]*htmlFor="(delivery|inside|pickup)"/);
  for (const id of rows) { // the radio sits inside its own row
    const row = page.slice(page.indexOf(`htmlFor="${id}"`)).split('</label>')[0];
    assert.ok(row.includes(`<RadioGroupItem value="${id}" id="${id}"`), id);
  }
});
