// The quote follow-up flow Abram approved on Dec 28 2026, through the real cron route on a stand-in
// database: email A after an unanswered text, what counts as a reply, and nobody gets too many emails.
// The clock starts on Tuesday Jan 12 2027, 10:15 in Toronto. No closed days nearby except Sundays.
import test, { beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { FAKE_ENV, fakeRest } from './fixtures/fake-rest.mjs';

Object.assign(process.env, FAKE_ENV);
register('./fixtures/jsx-hooks.mjs', import.meta.url);
let world;
globalThis.fetch = (...a) => world.fetch(...a);
const { GET } = await import('@/app/api/cron/lead-followup/route.js');

const HOUR = 3_600_000; const DAY = 24 * HOUR;
const START = Date.parse('2027-01-12T15:15:00Z');
const PHONE = '4165550101'; const SHOP = '+16474281111';
const at = (now) => { mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now: typeof now === 'string' ? Date.parse(now) : now }); };
const iso = (t) => new Date(t).toISOString();
let n;
const add = (table, row) => { n += 1; (world.tables[table] ||= []).push(row); return row; };
const quote = (created, over = {}) => add('quotes', {
  id: `q${n + 1}`, created_at: iso(created), lead_status: 'new', customer_name: 'Ann Lee', customer_email: 'ann@example.com', customer_phone: '416-555-0101',
  product_name: 'Ariel - NAF 12mm Waterproof Laminate', square_footage: 277, total: 2413.94, installation_cost: 600, resume_token: 't', notes: null, ...over,
});
const text = (when, over = {}) => add('comms_events', {
  id: n + 1, event_type: 1, event_subtype: '0', direction: 'Outbound', from_number: SHOP, to_number: `+1${PHONE}`, transcription: 'Hi Ann, it\'s Abram',
  is_missed: false, is_voicemail: false, event_time: iso(when), ...over,
});
const theirs = { direction: 'Inbound', from_number: `+1${PHONE}`, to_number: SHOP };
const call = (when, over = {}) => text(when, { ...theirs, event_type: 200, event_subtype: 'Call', transcription: null, ...over });
const sent = (q, template, when, over = {}) => add('lead_follow_ups', {
  id: `f${n + 1}`, lead_id: q.id, lead_source: 'quote', method: 'email', template, recipient_email: q.customer_email, sent_by: 'auto', sent_at: iso(when), created_at: iso(when), ...over,
});
const byAbram = { sent_by: 'admin' };
beforeEach(() => { n = 0; at(START); world = fakeRest({}); });
const run = async (dry = false) => {
  const before = world.emails.length;
  const res = await GET(new Request(`https://bbsflooring.ca/api/cron/lead-followup${dry ? '?dry=1' : ''}`, { headers: { authorization: 'Bearer cron' } }));
  const out = await res.json();
  assert.deepEqual([res.status, out.errors], [200, []]);
  return { ...out, mails: world.emails.slice(before) };
};
/** Every hour from `from` for `days`: [template, Toronto day and hour] of what went out. */
const hourly = async (from, days) => {
  const had = (world.tables.lead_follow_ups || []).length;
  for (let t = from; t < from + days * DAY; t += HOUR) { at(t); await run(); }
  return (world.tables.lead_follow_ups || []).slice(had).map((r) => [r.template, new Date(r.sent_at).toLocaleString('en-CA', { timeZone: 'America/Toronto', weekday: 'short', day: 'numeric', hour: '2-digit', hour12: false })]);
};
const templates = (list) => list.map(([t]) => t);
const words = (html) => html.replace(/<head>[\s\S]*?<\/head>/, '').replace(/<br>\n?/g, '\n').replace(/<\/p>\s*/g, '\n\n').replace(/<[^>]+>/g, '').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();

test('email A: Abram\'s exact words, 2 business days after his text, plain look', async () => {
  quote(START - 26 * HOUR);
  text(START - 25 * HOUR); // Monday 9:15
  assert.equal((await run()).mails.length, 0, 'Tuesday: still waiting for a reply');
  at(START + 22 * HOUR); assert.equal((await run()).mails.length, 0, 'Wednesday 8:15 is before the hour of the text, and before 9');
  at(START + DAY);
  const { mails, quote_text_noreply: count } = await run();
  assert.deepEqual([mails.length, count], [1, 1]);
  assert.equal(mails[0].subject, 'I texted you about your Ariel Laminate quote');
  assert.equal(words(mails[0].htmlContent), `Hi Ann,

Abram from BBS Flooring. I texted you on Monday about the Ariel - NAF 12mm Waterproof Laminate you priced on our site, and I'm not sure it reached you.

Your quote: $2,413.94 CAD (materials + install).

One question, and a one-word reply is fine. Is this still a project for you?

Yes: tell me a day that works and I'll come measure. It's free, and it's what makes the number firm.
Not yet: tell me roughly when and I'll leave you alone until then.
No: say so and this is the last you hear from me.

Reply here, or text or call me at (647) 428-1111.

Abram
BBS Flooring, 6061 Highway 7, Unit B, Markham

You're getting this because you requested a flooring quote from BBS Flooring. Unsubscribe from follow-ups.`);
  assert.doesNotMatch(mails[0].htmlContent, /gradient|free-measurement|Talk soon|📞/);
  assert.match(mails[0].htmlContent, /api\/followup\/unsubscribe\?e=ann/);
  assert.equal(mails[0].replyTo.email, 'info@bbsflooring.ca');
  assert.equal(world.tables.lead_follow_ups[0].subject, mails[0].subject);
});

test('materials only and stair quotes: the words that change', async () => {
  quote(START - 4 * DAY, { installation_cost: 0 });
  quote(START - 4 * DAY, { customer_email: 'bo@example.com', customer_phone: '4165550102', product_name: 'Stair Renovation', square_footage: null, installation_cost: null });
  text(START - 4 * DAY); text(START - 4 * DAY, { to_number: '+14165550102' });
  const { mails } = await run();
  assert.equal(mails.length, 2);
  const [floor, stairs] = ['ann', 'bo'].map((who) => mails.find((m) => m.to[0].email.startsWith(who)));
  assert.match(words(floor.htmlContent), /CAD \(materials\)\./);
  assert.equal(stairs.subject, 'I texted you about your stair renovation quote');
  assert.match(words(stairs.htmlContent), /about the stair renovation you priced/);
});

test('a quote with no price gets no email A, and says why', async () => {
  quote(START - 4 * DAY, { total: null }); text(START - 4 * DAY);
  const { mails, skipped } = await run();
  assert.deepEqual([mails.length, skipped], [0, [{ id: 'q1', reason: 'no_total' }]]);
});

test('Sundays and the shop\'s closed days do not count as business days', async () => {
  quote(Date.parse('2027-01-09T20:00:00Z')); text(Date.parse('2027-01-09T20:30:00Z')); // Saturday 15:30
  assert.deepEqual(await hourly(Date.parse('2027-01-10T14:15:00Z'), 4), [['quote_text_noreply', 'Tue 12, 16']]);

  world = fakeRest({}); // Friday Jan 1 is inside the Dec 24 to Jan 2 closure: Monday and Tuesday are the two days
  quote(Date.parse('2026-12-31T20:00:00Z')); text(Date.parse('2027-01-01T14:05:00Z'));
  assert.deepEqual(await hourly(Date.parse('2027-01-02T14:15:00Z'), 7), [['quote_text_noreply', 'Wed 6, 09']]);
});

test('a text from before a long closure: a bare weekday would point at the wrong week, so email A is held', async () => {
  quote(Date.parse('2026-12-23T14:39:00Z')); text(Date.parse('2026-12-23T17:19:00Z'));
  assert.deepEqual(await hourly(Date.parse('2026-12-24T14:15:00Z'), 25), []);
  at(Date.parse('2027-01-05T18:15:00Z'));
  assert.equal((await run()).skipped[0].reason, 'day_name_too_old');
});

test('after email A: day 3 at least 3 days later, day 7 at least 4 days after that, then nothing', async () => {
  quote(START - 26 * HOUR); text(START - 25 * HOUR);
  assert.deepEqual(await hourly(START, 12), [['quote_text_noreply', 'Wed 13, 09'], ['quote_day3', 'Sat 16, 09'], ['quote_day7', 'Wed 20, 09']]);
});

test('no text from the shop: day 1 / 3 / 7 as before', async () => {
  quote(START - HOUR);
  assert.deepEqual(await hourly(START, 12), [['quote_day1', 'Wed 13, 09'], ['quote_day3', 'Fri 15, 09'], ['quote_day7', 'Tue 19, 09']]);
});

test('a call only the phone AI answered does not stop the emails, nor does the line\'s missed-call text', async () => {
  quote(START - 26 * HOUR);
  const c = call(START - 25 * HOUR); add('phone_ai_calls', { call_id: 'x', comms_event_id: c.id });
  const hungUp = call(START - 24 * HOUR, { is_missed: true }); add('phone_ai_calls', { call_id: 'y', comms_event_id: hungUp.id });
  text(START - 24 * HOUR, { transcription: 'BBS Flooring: sorry we missed your call. Text us here what you need' });
  assert.deepEqual((await run()).mails.map((m) => m.subject), ['Your Ariel Laminate quote — quick question']);
});

test('a call only the phone AI answered does not stop email A either', async () => {
  quote(START - 4 * DAY); text(START - 4 * DAY);
  const c = call(START - DAY); add('phone_ai_calls', { call_id: 'x', comms_event_id: c.id });
  assert.equal((await run()).quote_text_noreply, 1);
});

for (const [what, reason, does] of [
  ['an inbound text', 'replied', () => text(START - DAY, theirs)],
  ['a call a person answered', 'replied', () => call(START - DAY)],
  ['a voicemail', 'replied', () => call(START - DAY, { is_voicemail: true, is_missed: true })],
  ['an email from their address', 'replied', () => add('emails', { id: 1, direction: 'inbound', from_address: 'Ann@Example.com', received_at: iso(START - DAY) })],
  ['an order', 'ordered', () => add('orders', { id: 'o', customer_email: 'ann@example.com', created_at: iso(START - DAY) })],
  ['a booking', 'booked', () => add('bookings', { id: 'b', customer_phone: '(416) 555-0101', created_at: iso(START - DAY) })],
  ['an unsubscribe', 'unsubscribed', () => add('email_suppressions', { email: 'ann@example.com' })],
  ['a call Abram placed', 'in_conversation', () => call(START - DAY, { direction: 'Outbound', from_number: SHOP, to_number: `+1${PHONE}` })],
  ['a missed call from them', 'in_conversation', () => call(START - DAY, { is_missed: true })],
  ['a call logged in the CRM', 'manual_followup', () => sent(world.tables.quotes[0], 'general_checkin', START - DAY, { ...byAbram, method: 'call' })],
]) {
  test(`${what} stops email A and everything after it (${reason})`, async () => {
    quote(START - 4 * DAY); text(START - 4 * DAY);
    assert.equal((await run(true)).would_send[0]?.template, 'quote_text_noreply', 'without it, email A goes out now');
    does();
    const { mails, skipped } = await run();
    assert.deepEqual([mails.length, skipped[0]?.reason], [0, reason]);
    assert.deepEqual(await hourly(START, 12), []);
  });
  test(`${what} between email A and day 3 stops the rest`, async () => {
    const q = quote(START - 10 * DAY); text(START - 9 * DAY); sent(q, 'quote_text_noreply', START - 5 * DAY);
    assert.equal((await run(true)).would_send[0]?.template, 'quote_day3', 'without it, day 3 goes out now');
    does();
    assert.deepEqual(await hourly(START, 12), []);
  });
}

test('an email reply also stops day 1 / 3 / 7 and the cart emails', async () => {
  quote(START - 2 * DAY);
  quote(START - 2 * DAY, { customer_email: 'cy@example.com', customer_phone: null, notes: 'CART QUOTE' });
  for (const from_address of ['ann@example.com', 'cy@example.com']) add('emails', { id: from_address, direction: 'inbound', from_address, received_at: iso(START - DAY) });
  assert.deepEqual(await hourly(START, 10), []);
});

test('a lead that is no longer new gets nothing', async () => {
  quote(START - 4 * DAY, { lead_status: 'contacted' }); text(START - 4 * DAY);
  const { mails, quote_plan } = await run(true);
  assert.deepEqual([mails.length, quote_plan[0].reason], [0, 'lead_contacted']);
});

for (const last of ['quote_day7', 'cart_day7']) {
  test(`${last} said 'last note from me': no email after it, on this quote or a new one`, async () => {
    const old = quote(START - 12 * DAY, last === 'cart_day7' ? { notes: 'CART QUOTE' } : {}); sent(old, last, START - 5 * DAY);
    quote(START - 4 * DAY); text(START - 4 * DAY);
    quote(START - 3 * DAY, { notes: 'CART QUOTE' });
    assert.deepEqual(await hourly(START, 12), []);
  });
}

test('last note reached them by another address on the same phone: still nothing', async () => {
  sent(quote(START - 12 * DAY, { customer_email: 'ann.old@example.com' }), 'quote_day7', START - 5 * DAY);
  quote(START - 4 * DAY);
  assert.deepEqual(await hourly(START, 12), []);
});

test('several quotes from one person: one sequence, on the newest', async () => {
  for (const h of [30, 29, 28]) quote(START - h * HOUR, { total: 1000 * h });
  assert.deepEqual(templates(await hourly(START, 12)), ['quote_day1', 'quote_day3', 'quote_day7']);
  assert.match(world.emails[0].htmlContent, /\$28,000\.00 CAD/);
});

test('inside the old sequence on ship day: day 1 and 3 are never sent twice, and never more than 3 emails', async () => {
  const q = quote(START - 6 * DAY); sent(q, 'quote_day1', START - 5 * DAY); sent(q, 'quote_day3', START - 4 * DAY);
  assert.deepEqual(templates(await hourly(START, 12)), ['quote_day7'], 'no text: the old sequence ends as it would have');

  world = fakeRest({});
  const w = quote(START - 6 * DAY); sent(w, 'quote_day1', START - 5 * DAY); sent(w, 'quote_day3', START - 4.5 * DAY); text(START - 4 * DAY);
  assert.deepEqual(templates(await hourly(START, 12)), ['quote_text_noreply'], 'day 1 + day 3 + email A = 3, the end');

  world = fakeRest({});
  sent(quote(START - 5 * DAY), 'quote_day1', START - 4.5 * DAY); text(START - 4 * DAY);
  assert.deepEqual(templates(await hourly(START, 12)), ['quote_text_noreply'], 'day 1 + email A: what may follow is Abram\'s call, so nothing');
});

test('a second text after email A: no second email A, and day 3 waits 2 business days', async () => {
  const q = quote(START - 7 * DAY); text(START - 6 * DAY); sent(q, 'quote_text_noreply', START - 3 * DAY); text(START - HOUR);
  assert.deepEqual(await hourly(START, 12), [['quote_day3', 'Thu 14, 09'], ['quote_day7', 'Mon 18, 09']]);
});

test('no phone, Abram emailed from the CRM: the \'I emailed you\' form once, nothing after', async () => {
  const q = quote(START - 5 * DAY, { customer_phone: null }); sent(q, 'quote_followup', START - 4 * DAY, byAbram); // Friday
  assert.deepEqual(templates(await hourly(START - 3 * DAY, 12)), ['quote_email_noreply']);
  const [mail] = world.emails;
  assert.equal(mail.subject, 'I emailed you about your Ariel Laminate quote');
  assert.match(words(mail.htmlContent), /I emailed you on Friday about the Ariel - NAF 12mm Waterproof Laminate you priced on our site, and I'm not sure it reached you\./);
  assert.doesNotMatch(words(mail.htmlContent), /texted/);
});

test('a phone on the quote and Abram only emailed: nothing automatic, as before', async () => {
  sent(quote(START - 5 * DAY), 'quote_followup', START - 4 * DAY, byAbram);
  assert.deepEqual(await hourly(START, 12), []);
});

test('no phone and nobody wrote: day 1 / 3 / 7', async () => {
  quote(START - HOUR, { customer_phone: null });
  assert.deepEqual(templates(await hourly(START, 12)), ['quote_day1', 'quote_day3', 'quote_day7']);
});

test('cart quotes keep cart_day1 / 3 / 7, an AI call does not stop them, a text from the shop does', async () => {
  quote(START - HOUR, { notes: 'CART QUOTE' });
  const c = call(START); add('phone_ai_calls', { call_id: 'x', comms_event_id: c.id });
  assert.deepEqual(templates(await hourly(START, 12)), ['cart_day1', 'cart_day3', 'cart_day7']);
  world = fakeRest({}); at(START);
  quote(START - 2 * DAY, { notes: 'CART QUOTE' }); text(START - DAY);
  assert.deepEqual(await hourly(START, 12), []);
});

test('dry run: one line per quote, every would-send with its day, nothing sent or written', async () => {
  quote(START - 4 * DAY); text(START - 4 * DAY); // Friday
  quote(START - DAY, { customer_email: 'bo@example.com', customer_phone: '4165550102' }); text(START - HOUR, { to_number: '+14165550102' });
  quote(START - 20 * DAY, { customer_email: 'cy@example.com', customer_phone: '4165550103' });
  quote(START - 2 * DAY, { customer_email: 'di@example.com', customer_phone: null, notes: 'CART QUOTE' });
  const { would_send, quote_plan, mails } = await run(true);
  assert.deepEqual([mails.length, world.writes], [0, 0]);
  assert.deepEqual(would_send.map((w) => [w.email, w.template, w.day]), [['ann@example.com', 'quote_text_noreply', 'Friday'], ['di@example.com', 'cart_day1', undefined]]);
  assert.deepEqual(quote_plan.map((p) => [p.email, p.next, p.due, p.reason]), [
    ['cy@example.com', undefined, undefined, 'quote_too_old'],
    ['ann@example.com', 'quote_text_noreply', '2027-01-11 10:15', undefined],
    ['di@example.com', 'cart_day1', undefined, undefined],
    ['bo@example.com', 'quote_text_noreply', '2027-01-14 09:15', undefined],
  ]);
});

test('a guard that cannot be read sends nothing', async () => {
  for (const table of ['comms_events', 'phone_ai_calls', 'emails', 'orders', 'bookings', 'lead_follow_ups']) {
    world = fakeRest({}); quote(START - 26 * HOUR); call(START - 25 * HOUR);
    add('phone_ai_calls', { call_id: 'x', comms_event_id: world.tables.comms_events[0].id });
    world.fail = (t, method) => t === table && method !== 'POST';
    const res = await GET(new Request('https://bbsflooring.ca/api/cron/lead-followup', { headers: { authorization: 'Bearer cron' } }));
    const out = await res.json();
    assert.deepEqual([table, world.emails.length, out.errors.length], [table, 0, 1]);
  }
});
