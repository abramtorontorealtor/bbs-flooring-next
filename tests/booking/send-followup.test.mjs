// Parent finding on R14: send-followup must not report a log-only call as logged when
// the lead_follow_ups insert (or next_follow_up_date update) failed. Real handler core,
// fake Supabase transport; no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleSendFollowup } from '../../lib/followup/send-followup.js';
import { buildBookingFollowUpLog } from '../../lib/booking/crm-followup.js';

const silent = { error() {}, warn() {}, log() {} };

function fakeSb({ insertError = null, insertThrows = false, updateError = null, updateRows = 1, suppressed = [], recent = [], selectError = null } = {}) {
  const calls = [];
  return {
    calls,
    from(table) {
      return {
        // Guard reads (email_suppressions, lead_follow_ups): chainable, resolved by limit().
        select(cols) {
          const filters = [];
          const q = {
            eq(c, v) { filters.push(['eq', c, v]); return q; },
            ilike(c, v) { filters.push(['ilike', c, v]); return q; },
            gte(c, v) { filters.push(['gte', c, v]); return q; },
            order() { return q; },
            limit() {
              calls.push(['select', table, cols, filters]);
              if (selectError) return Promise.resolve({ data: null, error: selectError });
              return Promise.resolve({ data: table === 'email_suppressions' ? suppressed : recent, error: null });
            },
          };
          return q;
        },
        insert(row) {
          calls.push(['insert', table, row]);
          if (insertThrows) throw new Error('socket');
          return Promise.resolve({ error: insertError });
        },
        update(body) {
          const q = {
            eq(c, v) { calls.push(['update', table, body, c, v]); return q; },
            select() { return Promise.resolve(updateError ? { data: null, error: updateError } : { data: Array.from({ length: updateRows }, () => ({ id: 'x' })), error: null }); },
          };
          return q;
        },
      };
    },
  };
}

function deps(sb, { emailOk = true, admin = true } = {}) {
  const sent = [];
  return {
    sent,
    requireAdmin: async () => (admin ? { error: null } : { error: { status: 403 } }),
    getSupabase: () => sb,
    sendFollowUpEmail: async (a) => { sent.push(a); return emailOk ? { success: true } : { success: false, reason: 'brevo' }; },
    logger: silent,
  };
}
const req = (body) => ({ json: async () => body });
const lead = { source: 'booking', entityId: 'b-1', email: 'k@example.com' };
const logOnly = (over = {}) => ({ ...buildBookingFollowUpLog(lead, { outcome: 'contacted', nextFollowUpDate: '2026-09-30' }), ...over });

test('log-only booking follow-up: insert + next date ok → 200 logged, no email, bookings gets next_follow_up_date only', async () => {
  const sb = fakeSb();
  const d = deps(sb);
  const r = await handleSendFollowup(req(logOnly()), d);
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.success, r.body.logged, r.body.emailSent, r.body.nextFollowUpSaved], [true, true, false, true]);
  assert.equal(d.sent.length, 0);
  const upd = sb.calls.find((c) => c[0] === 'update');
  assert.deepEqual([upd[1], upd[2]], ['bookings', { next_follow_up_date: '2026-09-30' }]);
  assert.ok(!('status' in upd[2]));
});

for (const [label, opts] of [['insert error', { insertError: { message: 'rls' } }], ['insert throws', { insertThrows: true }]]) {
  test(`log-only: ${label} → 500 success:false logged:false, no date write, no email`, async () => {
    const sb = fakeSb(opts);
    const d = deps(sb);
    const r = await handleSendFollowup(req(logOnly()), d);
    assert.equal(r.status, 500);
    assert.deepEqual([r.body.success, r.body.logged], [false, false]);
    assert.equal(sb.calls.filter((c) => c[0] === 'update').length, 0);
    assert.equal(d.sent.length, 0);
  });
}

test('log-only: next_follow_up_date update fails / row missing → 500, logged:true, nextFollowUpSaved:false', async () => {
  for (const opts of [{ updateError: { message: 'boom' } }, { updateRows: 0 }]) {
    const r = await handleSendFollowup(req(logOnly()), deps(fakeSb(opts)));
    assert.equal(r.status, 500);
    assert.deepEqual([r.body.success, r.body.logged, r.body.nextFollowUpSaved], [false, true, false]);
    assert.match(r.body.error, /no email is sent/);
  }
});

test('email sent but log fails → 200 success (never resend) with logged:false + warning', async () => {
  const sb = fakeSb({ insertError: { message: 'x' }, updateError: { message: 'y' } });
  const d = deps(sb);
  const r = await handleSendFollowup(req({ leadId: 'q1', leadSource: 'quote', to: 'a@b.co', template: 'quote_followup', nextFollowUpDate: '2026-10-01' }), d);
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.success, r.body.emailSent, r.body.logged, r.body.nextFollowUpSaved], [true, true, false, false]);
  assert.match(r.body.warning, /Email sent, but/);
  assert.equal(d.sent.length, 1);
});

test('email failure → 500, nothing logged (unchanged)', async () => {
  const sb = fakeSb();
  const r = await handleSendFollowup(req({ leadId: 'q1', leadSource: 'quote', to: 'a@b.co', template: 't' }), deps(sb, { emailOk: false }));
  assert.equal(r.status, 500);
  assert.match(r.body.error, /Email failed: brevo/);
  // Guard reads (select) run before the send since Dec 22 2026; nothing is WRITTEN.
  assert.equal(sb.calls.filter((c) => c[0] !== 'select').length, 0);
});

test('no service client → 503 before any email; admin denied → passthrough; bad input → 400', async () => {
  const d = deps(null);
  const r = await handleSendFollowup(req({ leadId: 'q1', leadSource: 'quote', to: 'a@b.co', template: 't' }), d);
  assert.equal(r.status, 503);
  assert.equal(d.sent.length, 0);
  assert.deepEqual((await handleSendFollowup(req(logOnly()), deps(fakeSb(), { admin: false }))).passthrough, { status: 403 });
  assert.equal((await handleSendFollowup(req({ leadId: 'x' }), deps(fakeSb()))).status, 400);
  assert.equal((await handleSendFollowup(req({ leadId: 'x', leadSource: 'orders', template: 't' }), deps(fakeSb()))).status, 400);
  assert.equal((await handleSendFollowup({ json: async () => { throw new Error('bad'); } }, deps(fakeSb()))).status, 400);
});

// ── CRM stress test round 1 (Dec 22 2026): guards before a customer email leaves ──
const NOW = Date.parse('2026-12-22T15:00:00Z');
const wrap = (t) => `<div style="font-size:15px;white-space:pre-wrap;">${t.replace(/\n/g, '<br/>')}</div>`;
const emailReq = (over = {}) => ({
  leadId: 'q-1', leadSource: 'quote', to: 'kim@example.com', template: 'price_quote',
  customSubject: 'Oak Pricing', customBody: wrap('Hi Kim,\n\nMaterial: $4.99/sq ft'), ...over,
});
const gdeps = (sb, o) => ({ ...deps(sb, o), now: () => NOW });
const nothingHappened = (sb, d) => {
  assert.equal(d.sent.length, 0, 'no email');
  assert.equal(sb.calls.filter((c) => c[0] === 'insert').length, 0, 'no history row');
};

test('guards: a clean email sends and is logged', async () => {
  const sb = fakeSb(); const d = gdeps(sb);
  const r = await handleSendFollowup(req(emailReq()), d);
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.success, r.body.emailSent, r.body.logged], [true, true, true]);
  assert.equal(d.sent.length, 1);
});

for (const [label, body] of [
  ['[$__.__/sq ft]', 'Hi Kim,\n\nMaterial: [$__.__/sq ft]'],
  ['[$______]', 'Hi Kim,\n\n500 sq ft: approx. [$______]'],
]) {
  test(`guards: blank price ${label} → 422 placeholder, nothing sent or logged`, async () => {
    const sb = fakeSb(); const d = gdeps(sb);
    const r = await handleSendFollowup(req(emailReq({ customBody: wrap(body) })), d);
    assert.equal(r.status, 422);
    assert.deepEqual([r.body.success, r.body.code, r.body.emailSent], [false, 'placeholder', false]);
    nothingHappened(sb, d);
  });
}

test('guards: greeting that is the email address or its first part → 422 greeting', async () => {
  for (const [to, first] of [['jsmith99@example.com', 'Hi jsmith99,'], ['kim@example.com', 'Hi kim@example.com,'], ['Kim.Lee@example.com', 'Hello kim.lee,']]) {
    const sb = fakeSb(); const d = gdeps(sb);
    const r = await handleSendFollowup(req(emailReq({ to, customBody: wrap(`${first}\n\nMaterial: $4.99/sq ft`) })), d);
    assert.deepEqual([r.status, r.body.code], [422, 'greeting'], first);
    nothingHappened(sb, d);
  }
  // A real first name that happens to differ from the address goes through.
  const sb = fakeSb(); const d = gdeps(sb);
  const ok = await handleSendFollowup(req(emailReq({ to: 'kim@example.com', customBody: wrap('Hi Kimberly,\n\nMaterial: $4.99/sq ft') })), d);
  assert.equal(ok.status, 200);
});

test('guards: not an email address → 422 bad_recipient', async () => {
  const sb = fakeSb(); const d = gdeps(sb);
  const r = await handleSendFollowup(req(emailReq({ to: 'kim at example' })), d);
  assert.deepEqual([r.status, r.body.code], [422, 'bad_recipient']);
  nothingHappened(sb, d);
});

test('guards: unsubscribed address → 409 suppressed; LIKE wildcards in the address are escaped', async () => {
  const sb = fakeSb({ suppressed: [{ email: 'k_im@example.com', created_at: '2026-11-01T00:00:00Z' }] });
  const d = gdeps(sb);
  const r = await handleSendFollowup(req(emailReq({ to: 'k_im@example.com', customBody: wrap('Hi Kim,\n\nMaterial: $4.99/sq ft') })), d);
  assert.deepEqual([r.status, r.body.code, r.body.success], [409, 'suppressed', false]);
  nothingHappened(sb, d);
  const sel = sb.calls.find((c) => c[0] === 'select' && c[1] === 'email_suppressions');
  assert.deepEqual(sel[3][0], ['ilike', 'email', 'k\\_im@example.com']);
});

test('guards: same subject + text to the same lead inside 10 minutes → 409 duplicate; changed text sends', async () => {
  const first = emailReq();
  const recent = [{ subject: first.customSubject, body: first.customBody, sent_at: new Date(NOW - 3 * 60000).toISOString(), recipient_email: 'kim@example.com' }];
  const sb = fakeSb({ recent }); const d = gdeps(sb);
  const r = await handleSendFollowup(req(first), d);
  assert.deepEqual([r.status, r.body.code], [409, 'duplicate']);
  assert.match(r.body.error, /3 minutes ago/);
  nothingHappened(sb, d);
  const sel = sb.calls.find((c) => c[0] === 'select' && c[1] === 'lead_follow_ups');
  assert.deepEqual(sel[3].find((f) => f[0] === 'gte'), ['gte', 'sent_at', new Date(NOW - 10 * 60000).toISOString()]);

  const sb2 = fakeSb({ recent }); const d2 = gdeps(sb2);
  const r2 = await handleSendFollowup(req(emailReq({ customBody: wrap('Hi Kim,\n\nMaterial: $4.79/sq ft') })), d2);
  assert.equal(r2.status, 200);
  assert.equal(d2.sent.length, 1);
});

test('guards: a guard read that fails refuses the send (503 guard_unavailable), never sends blind', async () => {
  const sb = fakeSb({ selectError: { message: 'timeout' } }); const d = gdeps(sb);
  const r = await handleSendFollowup(req(emailReq()), d);
  assert.deepEqual([r.status, r.body.code], [503, 'guard_unavailable']);
  nothingHappened(sb, d);
});

test('guards: a log-only call (skipEmail) runs no guard read and still logs', async () => {
  const sb = fakeSb({ suppressed: [{ email: 'k@example.com' }], selectError: { message: 'x' } }); const d = gdeps(sb);
  const r = await handleSendFollowup(req(logOnly()), d);
  assert.equal(r.status, 200);
  assert.equal(sb.calls.filter((c) => c[0] === 'select').length, 0);
});
