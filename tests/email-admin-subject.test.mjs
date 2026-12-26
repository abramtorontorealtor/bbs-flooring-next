// Admin email subjects are plain text: no HTML entities (the owner's inbox showed 6&quot;).
// The HTML body stays escaped. fetch is faked: nothing is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// lib/email.js imports its neighbours without '.js' (webpack style); plain node needs the extension.
registerHooks({
  resolve: (spec, ctx, next) => next(/^\.\.?\//.test(spec) && !/\.\w+$/.test(spec) ? `${spec}.js` : spec, ctx),
});

process.env.BREVO_API_KEY = 'test-key';
const mails = [];
globalThis.fetch = async (_url, init) => {
  mails.push(JSON.parse(init.body));
  return { ok: true, status: 201, json: async () => ({ messageId: 't' }), text: async () => '' };
};
const email = await import('../lib/email.js');
const last = () => mails.at(-1);
const NAME = `Pat O'Neil <b>& Co`;

test('quote notice: the inch mark stays an inch mark in the subject, escaped in the body', async () => {
  await email.sendQuoteAdminNotification({ quote: { total: 100, product_name: 'Oak 6" <i>', customer_name: NAME, customer_email: 'a@b.ca' } });
  assert.equal(last().to[0].email, 'info@bbsflooring.ca');
  assert.equal(last().subject, `💰 New Quote: $100.00 — Oak 6" <i> — ${NAME}`);
  assert.ok(last().htmlContent.includes('Oak 6&quot; &lt;i&gt;'));
  assert.ok(!last().htmlContent.includes('Oak 6" <i>'));
});

test('removal, booking and order notices: plain subject, escaped body', async () => {
  await email.sendRemovalEstimateAdminNotification({ name: NAME, email: 'a@b.ca', removalType: 'Carpet Removal', sqft: 100, total: 175 });
  assert.ok(last().subject.endsWith(`— ${NAME}`));
  assert.ok(!last().htmlContent.includes(NAME));
  await email.sendBookingAdminNotification({ booking: { customer_name: NAME } });
  assert.ok(last().subject.includes(`: ${NAME} — `));
  assert.ok(!last().htmlContent.includes(NAME));
  await email.sendOrderAdminNotification({ order: { order_number: 'BBS-1', customer_name: NAME, total: 10, items: [] } });
  assert.match(last().subject, /BBS-1 — \$10\.00$/);
  assert.ok(!last().htmlContent.includes(NAME));
});
