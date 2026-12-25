// Trade account applications (lib/trade/application.js + lib/trade/handlers.js), on a fake Supabase.
// Abram, Dec 2026 trade plan Step 0 + 1: an approved account is the gate; nothing is flagged by itself.
// Run: node --test tests/trade-application.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.TRADE_LINK_SECRET = 'test-secret-for-trade-links';
const {
  tradeToken, verifyTradeToken, tradeLink, siteOrigin, applicationRow, tradeStatus, tradeApprovedEmail, isUuid,
} = await import('../lib/trade/application.js');
const { decideApplication, activateApplication, setTradeRole, tradeStatusForUser } = await import('../lib/trade/handlers.js');

const APP = '11111111-1111-4111-8111-111111111111';
const APP2 = '22222222-2222-4222-8222-222222222222';
const U1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const U2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ADMIN = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

/** Minimal PostgREST-style fake: filters eq / is, update ... select, select ... maybeSingle / list. */
function fakeDb({ users = [], apps = [] } = {}) {
  const tables = { users: users.map((u) => ({ ...u })), trade_applications: apps.map((a) => ({ ...a })) };
  const from = (table) => {
    const filters = [];
    let patch = null;
    const match = (row) => filters.every(([k, v, op]) => (op === 'is' ? (row[k] ?? null) === v : row[k] === v));
    const run = () => {
      const rows = tables[table].filter(match);
      if (patch) rows.forEach((r) => Object.assign(r, patch));
      return rows.map((r) => ({ ...r }));
    };
    const q = {
      select() { return q; },
      update(p) { patch = p; return q; },
      eq(k, v) { filters.push([k, v, 'eq']); return q; },
      is(k, v) { filters.push([k, v, 'is']); return q; },
      order() { return q; },
      limit() { return q; },
      async maybeSingle() { const rows = run(); return { data: rows[0] || null, error: null }; },
      then(res, rej) { return Promise.resolve({ data: run(), error: null }).then(res, rej); },
    };
    return q;
  };
  return { tables, sb: { from } };
}

const user = (id, role = 'member', extra = {}) => ({ id, role, company_name: null, ...extra });
const app = (id, extra = {}) => ({
  id, email: 'sam@rightpath.ca', contact_name: 'Sam Farhad', company_name: 'Right Path Flooring',
  status: 'pending', user_id: null, activated_at: null, decided_at: null, created_at: '2026-12-25T05:00:00Z', ...extra,
});

test('links: a token is bound to its purpose and its application', () => {
  const t = tradeToken('decide', APP);
  assert.ok(t.startsWith('v1.'));
  assert.equal(verifyTradeToken('decide', APP, t), true);
  assert.equal(verifyTradeToken('activate', APP, t), false, 'the review token must not activate');
  assert.equal(verifyTradeToken('decide', APP2, t), false, 'not valid for another application');
  assert.equal(verifyTradeToken('decide', APP, t.slice(0, -1) + 'x'), false);
  assert.equal(verifyTradeToken('decide', APP, ''), false);
  assert.equal(verifyTradeToken('decide', APP, undefined), false);
  assert.equal(tradeToken('other', APP), null);
  assert.equal(tradeToken('decide', 'not-a-uuid'), null);
  assert.equal(isUuid(APP), true);
});

test('links: no secret = no link, and nothing verifies', () => {
  const keep = [process.env.TRADE_LINK_SECRET, process.env.CRON_SECRET];
  const t = tradeToken('decide', APP);
  delete process.env.TRADE_LINK_SECRET; delete process.env.CRON_SECRET;
  try {
    assert.equal(tradeToken('decide', APP), null);
    assert.equal(tradeLink('https://bbsflooring.ca', 'decide', APP), null);
    assert.equal(verifyTradeToken('decide', APP, t), false);
  } finally {
    process.env.TRADE_LINK_SECRET = keep[0];
    if (keep[1]) process.env.CRON_SECRET = keep[1];
  }
});

test('links: shape, and production never follows the request host', () => {
  const url = new URL(tradeLink('https://bbsflooring.ca/', 'activate', APP));
  assert.equal(url.origin + url.pathname, 'https://bbsflooring.ca/trade/activate');
  assert.equal(verifyTradeToken('activate', url.searchParams.get('a'), url.searchParams.get('t')), true);
  const keep = [process.env.VERCEL_ENV, process.env.NEXT_PUBLIC_SITE_URL];
  try {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    process.env.VERCEL_ENV = 'production';
    assert.equal(siteOrigin('https://evil.example/api/contractor/register'), 'https://bbsflooring.ca');
    process.env.VERCEL_ENV = 'preview';
    assert.equal(siteOrigin('https://bbs-git-trade.vercel.app/api/contractor/register'), 'https://bbs-git-trade.vercel.app');
  } finally {
    if (keep[0] === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = keep[0];
    if (keep[1] !== undefined) process.env.NEXT_PUBLIC_SITE_URL = keep[1];
  }
});

test('application row: cleaned, pending, account only from the session id passed in', () => {
  const row = applicationRow({ form: { email: ' Sam@RightPath.ca ', contact_name: '  Sam   Farhad ', phone: '6476084765', hst_number: ' 123456789 RT0001 ', status: 'approved', user_id: U2, role: 'trade' }, userId: U1 });
  assert.equal(row.email, 'sam@rightpath.ca');
  assert.equal(row.contact_name, 'Sam Farhad');
  assert.equal(row.hst_number, '123456789 RT0001');
  assert.equal(row.status, 'pending', 'a posted status is ignored');
  assert.equal(row.user_id, U1, 'a posted user_id is ignored');
  assert.equal('role' in row, false);
  assert.equal(applicationRow({ form: { email: 'a@b.ca' } }).user_id, null);
});

test('status shown on the account page', () => {
  assert.equal(tradeStatus({ role: 'trade' }), 'approved');
  assert.equal(tradeStatus({ role: 'member' }), 'none');
  assert.equal(tradeStatus({ role: 'admin', applications: [{ status: 'pending', created_at: '1' }] }), 'none');
  assert.equal(tradeStatus({ role: 'member', applications: [{ status: 'declined', created_at: '1' }, { status: 'pending', created_at: '2' }] }), 'pending');
  assert.equal(tradeStatus({ role: 'member', applications: [{ status: 'declined', created_at: '2' }, { status: 'pending', created_at: '1' }] }), 'declined');
  assert.equal(tradeStatus({ role: 'member', applications: [{ status: 'approved', created_at: '1' }] }), 'none', 'approved on paper but taken off the account');
});

test('approve: applicant was signed in -> that account becomes trade, no link needed', async () => {
  const db = fakeDb({ users: [user(U1)], apps: [app(APP, { user_id: U1 })] });
  const r = await decideApplication(db.sb, { id: APP, decision: 'approved', via: 'telegram_link' });
  assert.deepEqual([r.ok, r.already, r.attached, r.needsActivation], [true, false, true, false]);
  assert.equal(db.tables.users[0].role, 'trade');
  assert.equal(db.tables.users[0].company_name, 'Right Path Flooring');
  assert.equal(db.tables.trade_applications[0].status, 'approved');
  assert.ok(db.tables.trade_applications[0].activated_at);
});

test('approve: no account on the application -> nobody is flagged, the link is needed', async () => {
  // Another member account exists with the applicant's email typed in: it must NOT be touched.
  const db = fakeDb({ users: [user(U2, 'member', { email: 'sam@rightpath.ca' })], apps: [app(APP)] });
  const r = await decideApplication(db.sb, { id: APP, decision: 'approved', via: 'admin' });
  assert.deepEqual([r.ok, r.attached, r.needsActivation], [true, false, true]);
  assert.equal(db.tables.users[0].role, 'member');
  assert.equal(db.tables.trade_applications[0].activated_at, null);
});

test('approve twice = no change, reported as already (no second email)', async () => {
  const db = fakeDb({ users: [user(U1)], apps: [app(APP, { user_id: U1 })] });
  await decideApplication(db.sb, { id: APP, decision: 'approved', via: 'admin' });
  const stamp = db.tables.trade_applications[0].decided_at;
  const r = await decideApplication(db.sb, { id: APP, decision: 'approved', via: 'admin' });
  assert.equal(r.already, true);
  assert.equal(db.tables.trade_applications[0].decided_at, stamp);
});

test('decline: pending -> nothing happens to the account; approved -> the account goes back to member', async () => {
  // The account is trade for another reason (admin switch). Declining a pending application leaves it.
  const db = fakeDb({ users: [user(U1, 'trade')], apps: [app(APP, { user_id: U1 })] });
  await decideApplication(db.sb, { id: APP, decision: 'declined', via: 'admin' });
  assert.equal(db.tables.users[0].role, 'trade');
  assert.equal(db.tables.trade_applications[0].status, 'declined');

  const db2 = fakeDb({ users: [user(U1)], apps: [app(APP, { user_id: U1 })] });
  await decideApplication(db2.sb, { id: APP, decision: 'approved', via: 'admin' });
  await decideApplication(db2.sb, { id: APP, decision: 'declined', via: 'admin' });
  assert.equal(db2.tables.users[0].role, 'member');
  assert.equal(db2.tables.trade_applications[0].activated_at, null);
});

test('an admin account is never changed, by any path', async () => {
  const db = fakeDb({ users: [user(ADMIN, 'admin')], apps: [app(APP, { user_id: ADMIN }), app(APP2, { status: 'approved' })] });
  const r = await decideApplication(db.sb, { id: APP, decision: 'approved', via: 'admin' });
  assert.equal(r.attached, false);
  assert.equal(await setTradeRole(db.sb, ADMIN, true), false);
  assert.equal(await setTradeRole(db.sb, ADMIN, false), false);
  const act = await activateApplication(db.sb, { id: APP2, userId: ADMIN });
  assert.deepEqual([act.ok, act.error], [false, 'role']);
  assert.equal(db.tables.trade_applications[1].activated_at, null, 'the claim is released');
  assert.equal(db.tables.users[0].role, 'admin');
});

test('bad input', async () => {
  const db = fakeDb({ apps: [app(APP)] });
  assert.equal((await decideApplication(db.sb, { id: APP, decision: 'trade' })).error, 'bad_decision');
  assert.equal((await decideApplication(db.sb, { id: APP2, decision: 'approved' })).error, 'not_found');
  assert.equal((await decideApplication(db.sb, { id: "x' or 1=1", decision: 'approved' })).error, 'not_found');
  assert.equal((await activateApplication(db.sb, { id: APP, userId: null })).error, 'no_user');
});

test('activate: only an approved application, one account per application', async () => {
  const db = fakeDb({ users: [user(U1), user(U2)], apps: [app(APP)] });
  assert.equal((await activateApplication(db.sb, { id: APP, userId: U1 })).error, 'not_approved');
  assert.equal(db.tables.users[0].role, 'member');

  await decideApplication(db.sb, { id: APP, decision: 'approved', via: 'telegram_link' });
  const first = await activateApplication(db.sb, { id: APP, userId: U1 });
  assert.deepEqual([first.ok, first.already], [true, false]);
  assert.equal(db.tables.users[0].role, 'trade');
  assert.equal(db.tables.trade_applications[0].user_id, U1);

  const again = await activateApplication(db.sb, { id: APP, userId: U1 });
  assert.deepEqual([again.ok, again.already], [true, true]);

  const other = await activateApplication(db.sb, { id: APP, userId: U2 });
  assert.deepEqual([other.ok, other.error], [false, 'already_used']);
  assert.equal(db.tables.users[1].role, 'member');

  // Declined afterwards: the link stops working and the account is member again.
  await decideApplication(db.sb, { id: APP, decision: 'declined', via: 'admin' });
  assert.equal(db.tables.users[0].role, 'member');
  assert.equal((await activateApplication(db.sb, { id: APP, userId: U1 })).error, 'not_approved');
});

test('account status from the DB', async () => {
  const db = fakeDb({ users: [user(U1), user(U2, 'trade')], apps: [app(APP, { user_id: U1 })] });
  assert.equal((await tradeStatusForUser(db.sb, U1)).status, 'pending');
  assert.equal((await tradeStatusForUser(db.sb, U2)).status, 'approved');
  assert.equal((await tradeStatusForUser(db.sb, 'nope')).status, 'none');
});

test('approval email: says what is true today, names no rate, button matches the case', () => {
  const link = tradeApprovedEmail({ name: 'Sam Farhad', company: 'Right Path Flooring', activateUrl: 'https://bbsflooring.ca/trade/activate?a=1&t=2', accountUrl: 'https://bbsflooring.ca/account' });
  assert.equal(link.lines[0], 'Hi Sam,');
  assert.equal(link.button.url, 'https://bbsflooring.ca/trade/activate?a=1&t=2');
  assert.ok(link.lines.some((l) => l.includes('One step left')));
  const direct = tradeApprovedEmail({ name: 'x9', company: null, accountUrl: 'https://bbsflooring.ca/account' });
  assert.equal(direct.lines[0], 'Hi,');
  assert.equal(direct.button.url, 'https://bbsflooring.ca/account');
  const text = [...link.lines, ...direct.lines].join(' ');
  const price = 'Sign in and your trade price shows on our regular-price floors: it is the price you pay at checkout. Sale and clearance floors are already at their lowest price. For a large job, reply to this email or call (647) 428-1111 and we price the whole job.';
  for (const mail of [link, direct]) assert.ok(mail.lines.includes(price));
  assert.doesNotMatch(text, /list price/i, 'false since the trade price shows on the site');
  assert.equal(/\$\s?\d|\d\s?%|per sq|a sq ft|discount|save /i.test(text), false, 'no rate, no discount claim');
  assert.equal(/refund|cancel|special.order|order.in|in stock/i.test(text), false);
  assert.equal(text.includes('—'), false);
});
