// CRM stress test round 1 (Dec 22 2026): pure guards behind the admin buttons.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePriceAdjustment, applyPriceAdjustment } from '../lib/admin/guards.js';
import { checkFollowUpContent, sameEmail, plainText } from '../lib/followup/send-guards.js';

test('bulk price box: +, - and = with a dot are read; anything else is refused', () => {
  assert.deepEqual(parsePriceAdjustment('+0.50'), { ok: true, mode: 'add', amount: 0.5 });
  assert.deepEqual(parsePriceAdjustment(' -0.25 '), { ok: true, mode: 'add', amount: -0.25 });
  assert.deepEqual(parsePriceAdjustment('=4.99'), { ok: true, mode: 'set', amount: 4.99 });
  assert.deepEqual(parsePriceAdjustment('=$4.99'), { ok: true, mode: 'set', amount: 4.99 });
  for (const bad of ['4,99', '=4,99', '=abc', '0.50', '+', '=', '=0', '+1.999', '=4.99x', '']) {
    assert.equal(parsePriceAdjustment(bad).ok, false, bad);
  }
});

test('bulk price box: new price is rounded to cents and never $0 or less', () => {
  assert.equal(applyPriceAdjustment(4.29, { mode: 'add', amount: 0.5 }), 4.79);
  assert.equal(applyPriceAdjustment(4.29, { mode: 'set', amount: 3.99 }), 3.99);
  assert.equal(applyPriceAdjustment(0.25, { mode: 'add', amount: -0.25 }), null);
  assert.equal(applyPriceAdjustment(undefined, { mode: 'add', amount: -1 }), null);
});

test('email content check: a filled-in email passes; blanks, bad greetings and bad addresses do not', () => {
  const ok = { to: 'kim@example.com', subject: 'Oak Pricing', body: 'Hi Kim,\n\nMaterial: $4.99/sq ft\n500 sq ft: approx. $2,495.00' };
  assert.equal(checkFollowUpContent(ok), null);
  assert.equal(checkFollowUpContent({ ...ok, body: 'Hi,\n\nMaterial: $4.99/sq ft' }), null);
  assert.equal(checkFollowUpContent({ ...ok, body: 'Hi Kim,\nMaterial: [$__.__/sq ft]' }).code, 'placeholder');
  assert.equal(checkFollowUpContent({ ...ok, subject: 'Your quote: [$______]' }).code, 'placeholder');
  assert.equal(checkFollowUpContent({ ...ok, body: 'Hi kim,\nMaterial: $4.99' }).code, 'greeting');
  assert.equal(checkFollowUpContent({ ...ok, to: '' }).code, 'bad_recipient');
  assert.equal(checkFollowUpContent({ ...ok, to: 'no-email@logged' }).code, 'bad_recipient');
});

test('email content check reads through the composer HTML wrapper', () => {
  const html = '<div style="x">Hi Kim,<br/><br/>Material: [$__.__/sq ft] &lt;b&gt;</div>';
  assert.equal(plainText(html), 'Hi Kim,\n\nMaterial: [$__.__/sq ft] <b>');
  assert.equal(checkFollowUpContent({ to: 'kim@example.com', subject: 's', body: html }).code, 'placeholder');
  assert.ok(sameEmail({ subject: 'A ', body: '<div>Hi  Kim</div>' }, { subject: 'A', body: 'Hi Kim' }));
  assert.ok(!sameEmail({ subject: 'A', body: 'Hi Kim' }, { subject: 'A', body: 'Hi Kim, $4.79' }));
});
