// The quote follow-up flow Abram approved on Dec 28 2026, through the real cron route on a stand-in
// database: email A after an unanswered text, what counts as a reply, and nobody gets too many emails.
// The clock starts on Tuesday Jan 12 2027, 10:15 in Toronto. No holidays nearby, only Sundays.
import test, { beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { FAKE_ENV, fakeRest } from './fixtures/fake-rest.mjs';

Object.assign(process.env, FAKE_ENV);
register('./fixtures/jsx-hooks.mjs', import.meta.url);
let world;
globalThis.fetch = (...a) => world.fetch(...a);
const { GET } = await import('@/app/api/cron/lead-followup/route.js');
const { STATUTORY_HOLIDAYS, businessDaysAfter, quoteCovers } = await import('@/lib/followup/quote-flow.js');

const HOUR = 3_600_000; const DAY = 24 * HOUR;
const START = Date.parse('2027-01-12T15:15:00Z');
const PHONE = '4165550101'; const SHOP = '+16474281111';
const at = (now) => { mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now: typeof now === 'string' ? Date.parse(now) : now }); };
const iso = (t) => new Date(t).toISOString();
let n;
const add = (table, row) => { n += 1; (world.tables[table] ||= []).push(row); return row; };
const quote = (created, over = {}) => add('quotes', {
  id: `q${n + 1}`, created_at: iso(created), lead_status: 'new', customer_name: 'Ann Lee', customer_email: 'ann@example.com', customer_phone: '416-555-0101',
  product_name: 'Ariel - NAF 12mm Waterproof Laminate', square_footage: 277, subtotal: 2136.23, tax: 277.71, total: 2413.94, installation_cost: 600, resume_token: 't', notes: null, ...over,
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

// /api/quotes/send saves no address when the typed one is not one plain address (tests/quote-send-guard.test.mjs).
test('a quote saved without an address is never picked, on any day, texted or not', async () => {
  const q = quote(START - 26 * HOUR, { customer_email: null });
  assert.equal((await run(true)).quote_plan.find((p) => p.id === q.id).reason, 'no_email');
  assert.deepEqual(await hourly(START, 16), []);
  text(START - 25 * HOUR);
  assert.deepEqual(await hourly(START, 16), []);
  assert.equal(world.emails.length, 0);
  // Why the address is left off: the cron sends to whatever the row holds.
  world.tables.comms_events = []; q.customer_email = '12345'; at(START);
  assert.deepEqual((await run()).mails.map((m) => m.to[0].email), ['12345']);
});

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

const STAIRS = { product_name: 'Stair Renovation', square_footage: null, installation_cost: null, subtotal: 4190, tax: 0, total: 4190, stair_total: 4190, notes: 'Stair Calculator estimate — 13 new straight treads' };

test('materials only and stair quotes: the words that change', async () => {
  quote(START - 4 * DAY, { installation_cost: 0 });
  quote(START - 4 * DAY, { customer_email: 'bo@example.com', customer_phone: '4165550102', ...STAIRS });
  text(START - 4 * DAY); text(START - 4 * DAY, { to_number: '+14165550102' });
  const { mails } = await run();
  assert.equal(mails.length, 2);
  const [floor, stairs] = ['ann', 'bo'].map((who) => mails.find((m) => m.to[0].email.startsWith(who)));
  assert.equal(words(floor.htmlContent), `Hi Ann,

Abram from BBS Flooring. I texted you on Friday about the Ariel - NAF 12mm Waterproof Laminate you priced on our site, and I'm not sure it reached you.

Your quote: $2,413.94 CAD (materials).

One question, and a one-word reply is fine. Is this still a project for you?

Yes: tell me pickup or delivery and I'll confirm stock and a date.
Not yet: tell me roughly when and I'll leave you alone until then.
No: say so and this is the last you hear from me.

Reply here, or text or call me at (647) 428-1111.

Abram
BBS Flooring, 6061 Highway 7, Unit B, Markham

You're getting this because you requested a flooring quote from BBS Flooring. Unsubscribe from follow-ups.`);
  assert.equal(stairs.subject, 'I texted you about your stair renovation quote');
  assert.match(words(stairs.htmlContent), /about the stair renovation you priced/);
  assert.match(words(stairs.htmlContent), /\$4,190\.00 CAD \(materials \+ install\)\.[\s\S]*Yes: tell me a day that works and I'll come measure\./);
});

test('install or materials: read off the row, and an empty cost is not a zero', () => {
  const floor = { product_name: 'Ariel', square_footage: 277, subtotal: 2136.23, tax: 277.71, total: 2413.94, installation_cost: 600, stair_total: null, notes: null };
  const cases = [
    ['install', floor], ['materials', { ...floor, installation_cost: 0 }], ['install', STAIRS],
    [null, { ...floor, installation_cost: null }], [null, { ...floor, installation_cost: '' }],
    [null, { ...floor, installation_cost: 0, tax: null }], [null, { ...floor, installation_cost: 0, total: 2136.23 }], [null, { ...floor, installation_cost: 0, tax: 0, total: 2136.23 }],
    [null, { ...floor, installation_cost: 0, square_footage: null }], [null, { ...floor, installation_cost: 0, product_name: null }],
    [null, { ...STAIRS, installation_cost: 0, stair_total: null }], [null, { ...STAIRS, tax: null }], [null, { ...STAIRS, total: 4000 }], [null, { ...STAIRS, notes: null }],
  ];
  for (const [want, row] of cases) assert.equal(quoteCovers(row), want, JSON.stringify(row));
});

test('cannot tell install from materials: no email A in either form, nothing instead, and the plan says why', async () => {
  quote(START - 4 * DAY, { installation_cost: null }); text(START - 4 * DAY);
  sent(quote(START - 4 * DAY, { customer_email: 'bo@example.com', customer_phone: null, installation_cost: null }), 'quote_followup', START - 4 * DAY, byAbram);
  const { would_send, quote_plan } = await run(true);
  assert.deepEqual([would_send, quote_plan.map((p) => p.reason)], [[], ['install_or_materials_unknown', 'install_or_materials_unknown']]);
  assert.deepEqual(await hourly(START, 12), []);
});

test('a quote with no price gets no email A, and says why', async () => {
  quote(START - 4 * DAY, { total: null }); text(START - 4 * DAY);
  const { mails, skipped } = await run();
  assert.deepEqual([mails.length, skipped], [0, [{ id: 'q1', reason: 'no_total' }]]);
});

test('Sundays and holidays do not count as business days, the showroom closure does', async () => {
  quote(Date.parse('2027-01-09T20:00:00Z')); text(Date.parse('2027-01-09T20:30:00Z')); // Saturday 15:30
  assert.deepEqual(await hourly(Date.parse('2027-01-10T14:15:00Z'), 4), [['quote_text_noreply', 'Tue 12, 16']]);

  world = fakeRest({}); // Friday Jan 1 is a holiday, so the count starts on Saturday Jan 2 (showroom closed): Monday and Tuesday are the two days
  quote(Date.parse('2026-12-31T20:00:00Z')); text(Date.parse('2027-01-01T14:05:00Z'));
  assert.deepEqual(await hourly(Date.parse('2027-01-02T14:15:00Z'), 5), [['quote_text_noreply', 'Tue 5, 09']]);
});

test('texts during the Dec 24 to Jan 2 closure get email A 2 business days later', async () => {
  for (const [texted, due] of [
    ['2026-12-22T17:19:00Z', 'Thu 24, 13'], ['2026-12-23T17:19:00Z', 'Mon 28, 13'], ['2026-12-24T17:19:00Z', 'Tue 29, 13'], ['2026-12-25T17:19:00Z', 'Wed 30, 09'],
    ['2026-12-27T17:19:00Z', 'Wed 30, 09'], ['2026-12-28T17:19:00Z', 'Wed 30, 13'], ['2026-12-30T17:19:00Z', 'Sat 2, 13'], ['2026-12-31T17:19:00Z', 'Mon 4, 13'],
  ]) {
    world = fakeRest({}); quote(Date.parse(texted) - HOUR); text(Date.parse(texted));
    assert.deepEqual(await hourly(Date.parse(texted) + 56 * 60_000, 8).then((l) => l[0]), ['quote_text_noreply', due], texted);
  }
});

test('the holiday list, date by date, and 2 business days never outrun the day name', () => {
  assert.deepEqual(STATUTORY_HOLIDAYS, [
    '2026-12-25', '2026-12-26', '2027-01-01', '2027-02-15', '2027-03-26', '2027-05-24', '2027-07-01',
    '2027-09-06', '2027-10-11', '2027-12-25', '2027-12-26', '2027-12-27', '2027-12-28',
  ]);
  for (let t = Date.parse('2026-12-20T17:00:00Z'); t < Date.parse('2027-12-31T17:00:00Z'); t += DAY) {
    const days = (Date.parse(businessDaysAfter(t).slice(0, 10)) - Date.parse(iso(t).slice(0, 10))) / DAY;
    assert.ok(days >= 2 && days <= 6, `${iso(t)}: ${days}`);
  }
});

test('a text more than 6 days old: a bare weekday would point at the wrong week, so email A is held', async () => {
  quote(START - 8 * DAY); text(START - 6 * DAY); // Wednesday
  assert.equal((await run(true)).would_send[0]?.day, 'Wednesday');
  world = fakeRest({}); quote(START - 8 * DAY); text(START - 7 * DAY);
  assert.equal((await run()).skipped[0].reason, 'day_name_too_old');
  assert.deepEqual(await hourly(START, 12), []);
});

test('after email A: day 3 at least 3 days later, day 7 at least 4 days after that, then nothing', async () => {
  quote(START - 26 * HOUR); text(START - 25 * HOUR);
  assert.deepEqual(await hourly(START, 12), [['quote_text_noreply', 'Wed 13, 09'], ['quote_day3', 'Sat 16, 09'], ['quote_day7', 'Wed 20, 09']]);
});

test('no text from the shop: day 1 / 3 / 7 as before', async () => {
  quote(START - HOUR);
  assert.deepEqual(await hourly(START, 12), [['quote_day1', 'Wed 13, 09'], ['quote_day3', 'Fri 15, 09'], ['quote_day7', 'Tue 19, 09']]);
});

for (const [who, over, greeting] of [
  ['their email address as the name', { customer_name: 'ann@example.com' }, 'Hi there,'],
  ['a one-letter name', { customer_name: 'A' }, 'Hi A,'],
  ['no name', { customer_name: null }, 'Hi there,'],
  ['a quote under $500', { square_footage: 40, subtotal: 371.68, tax: 48.32, total: 420, installation_cost: 100 }, 'Hi Ann,'],
  ['a row that cannot prove install or materials', { installation_cost: null }, 'Hi Ann,'],
]) {
  test(`a phone quote the text lane skips (${who}) still gets day 1 / 3 / 7`, async () => {
    quote(START - HOUR, over);
    assert.deepEqual(await hourly(START, 12), [['quote_day1', 'Wed 13, 09'], ['quote_day3', 'Fri 15, 09'], ['quote_day7', 'Tue 19, 09']]);
    for (const m of world.emails) assert.ok(words(m.htmlContent).includes(greeting), m.subject);
  });
}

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
  for (const table of ['comms_events', 'phone_ai_calls', 'emails', 'contact_leads', 'orders', 'bookings', 'lead_follow_ups']) {
    world = fakeRest({}); quote(START - 26 * HOUR); call(START - 25 * HOUR);
    add('phone_ai_calls', { call_id: 'x', comms_event_id: world.tables.comms_events[0].id });
    world.fail = (t, method, url) => t === table && method !== 'POST' && !url.searchParams.has('source'); // not the abandoned checkouts' own query
    const res = await GET(new Request('https://bbsflooring.ca/api/cron/lead-followup', { headers: { authorization: 'Bearer cron' } }));
    const out = await res.json();
    assert.deepEqual([table, world.emails.length, out.errors.length], [table, 0, 1]);
  }
});

// ── Round 3: the checker's findings ──

const mailbox = (when, over = {}) => add('emails', { id: n + 1, direction: 'outbound', from_address: 'info@bbsflooring.ca', to_addresses: ['ann@example.com'], received_at: iso(when), ...over });
const mailIn = (when, from_address) => add('emails', { id: n + 1, direction: 'inbound', from_address, received_at: iso(when) });
const form = (when, over = {}) => add('contact_leads', { id: `c${n + 1}`, source: 'contact_form', email: 'ann@example.com', customer_email: 'ann@example.com', phone: null, customer_phone: null, created_at: iso(when), metadata: null, ...over });
const CART = { notes: 'CART QUOTE' };
const OLD = 'ann.old@example.com'; const PHONE2 = '4165550199';
const planOf = async (id) => { const { quote_plan } = await run(true); const p = quote_plan.find((l) => l.id === id); return p.reason || p.next; };

test('a new quote after email A waits for its own age: day 3 not before 3 days, day 7 not before 7', async () => {
  sent(quote(START - 10 * DAY), 'quote_text_noreply', START - 5 * DAY);
  quote(START - HOUR); // Tuesday 9:15
  assert.deepEqual(await hourly(START, 14), [['quote_day3', 'Fri 15, 09'], ['quote_day7', 'Tue 19, 09']]);
  world = fakeRest({}); at(START);
  const old = quote(START - 20 * DAY); sent(old, 'quote_text_noreply', START - 12 * DAY); sent(old, 'quote_day3', START - 8 * DAY);
  quote(START - HOUR);
  assert.deepEqual(await hourly(START, 14), [['quote_day7', 'Tue 19, 09']]);
});

for (const status of ['lost', 'won', 'booked', 'contacted']) {
  test(`one quote of theirs is ${status}: nothing more on any of them, calculator or cart`, async () => {
    for (const other of [{}, CART]) {
      for (const [first, second] of [[status, 'new'], ['new', status]]) {
        world = fakeRest({}); n = 0; at(START);
        quote(START - 30 * HOUR, { lead_status: first, customer_phone: null }); const last = quote(START - 28 * HOUR, { ...other, lead_status: second });
        assert.equal(await planOf(last.id), `lead_${status}`);
        assert.deepEqual(await hourly(START, 10), []);
      }
    }
  });
}

test('a cart quote that is no longer new gets nothing, and one that is does', async () => {
  const q = quote(START - 26 * HOUR, CART);
  assert.equal(await planOf(q.id), 'cart_day1');
  q.lead_status = 'contacted';
  assert.equal(await planOf(q.id), 'lead_contacted');
  assert.deepEqual(await hourly(START, 10), []);
});

test('at most 3 automatic emails: the calculator path and the cart path both count every kind', async () => {
  const q = quote(START - 14 * DAY); const cart = quote(START - 13 * DAY, CART);
  sent(q, 'quote_text_noreply', START - 9 * DAY); sent(cart, 'cart_day1', START - 8 * DAY);
  assert.equal(await planOf(q.id), 'quote_day3', 'two so far: the third may go');
  sent(q, 'quote_day3', START - 5 * DAY);
  assert.deepEqual([await planOf(q.id), await planOf(cart.id)], ['three_emails_sent', 'three_emails_sent']);
  assert.deepEqual(await hourly(START, 12), []);
});

test('the \'I emailed you\' form is the last one, also for a later quote', async () => {
  sent(quote(START - 12 * DAY, { customer_phone: null }), 'quote_email_noreply', START - 6 * DAY);
  const later = quote(START - 5 * DAY, { customer_phone: null });
  assert.equal(await planOf(later.id), 'sequence_complete');
  assert.deepEqual(await hourly(START, 12), []);
});

for (const [what, reply] of [
  ['a text', () => text(START - 17 * DAY, theirs)], ['an email', () => mailIn(START - 17 * DAY, 'ann@example.com')], ['a contact form', () => form(START - 17 * DAY)],
]) {
  test(`${what} from them after their FIRST quote stops the newer ones too, before it does not`, async () => {
    for (const kind of [{}, CART]) {
      world = fakeRest({}); n = 0; at(START);
      quote(START - 16 * DAY); const last = quote(START - 2 * DAY, kind); reply();
      assert.match(await planOf(last.id), /^(quote|cart)_day1$/, 'older than every quote read: not about these');
      quote(START - 18 * DAY);
      assert.match(await planOf(last.id), /^(replied|in_conversation)$/);
      assert.deepEqual(await hourly(START, 10), []);
    }
  });
}

// The person is linked across quotes by phone or by address: every check runs over all of both.
for (const [what, reason, does] of [
  ['a text from their other phone', /^(replied|in_conversation)$/, () => text(START - DAY, theirs)],
  ['a call Abram placed to their other phone', /^in_conversation$/, () => call(START - DAY, { direction: 'Outbound', from_number: SHOP, to_number: `+1${PHONE}` })],
  ['an email from their other address', /^replied$/, () => mailIn(START - DAY, OLD)],
  ['a form with their other address', /^replied$/, () => form(START - DAY, { email: OLD, customer_email: OLD })],
  ['a form with their other phone', /^replied$/, () => form(START - DAY, { email: null, customer_email: null, phone: '(416) 555-0101', customer_phone: null })],
  ['an order under their other address', /^ordered$/, () => add('orders', { id: 'o', customer_email: OLD, created_at: iso(START - DAY) })],
  ['an order with their other phone', /^ordered$/, () => add('orders', { id: 'o', customer_email: 'x@example.com', customer_phone: '416.555.0101', created_at: iso(START - DAY) })],
  ['a booking under their other address', /^booked$/, () => add('bookings', { id: 'b', customer_email: OLD, created_at: iso(START - DAY) })],
  ['a booking with their other phone', /^booked$/, () => add('bookings', { id: 'b', customer_phone: '416 555 0101', created_at: iso(START - DAY) })],
  ['an unsubscribe of their other address', /^unsubscribed$/, () => add('email_suppressions', { email: OLD })],
  ['a last note to their other address, on a quote no longer read', /^had_last_note$/, () => sent({ id: 'gone', customer_email: OLD }, 'quote_day7', START - 50 * DAY)],
  ['three emails to their other address, on quotes no longer read', /^three_emails_sent$/, () => ['quote_text_noreply', 'quote_day3', 'cart_day3'].forEach((t, i) => sent({ id: 'gone', customer_email: OLD }, t, START - (50 - i) * DAY))],
  ['an email from Abram\'s mailbox to their other address', /^manual_followup$/, () => mailbox(START - DAY, { to_addresses: ['x@example.com', OLD] })],
  // The three below are on the phone or address of the newest quote, the ones above on the other one: no check may read only one.
  ['a text from the phone on the newest quote', /^(replied|in_conversation)$/, () => text(START - DAY, { ...theirs, from_number: `+1${PHONE2}` })],
  ['an unsubscribe of the address on the newest quote', /^unsubscribed$/, () => add('email_suppressions', { email: 'ann@example.com' })],
  ['an email from the address on the newest quote', /^replied$/, () => mailIn(START - DAY, 'ann@example.com')],
  ['an automatic email to their other address this morning', /^(recent_auto|not_due_yet)$/, () => sent({ id: 'gone', customer_email: OLD }, 'abandoned_checkout_recovery', START - HOUR)],
]) {
  test(`${what}: nothing on the newest quote, calculator or cart`, async () => {
    for (const kind of [{}, CART]) {
      world = fakeRest({}); n = 0; at(START);
      // The first two are too old to get an email of their own; the newest shares its address with one, its phone with the other.
      quote(START - 16 * DAY); quote(START - 15 * DAY, { customer_email: OLD, customer_phone: PHONE2 });
      const last = quote(START - 2 * DAY, { customer_phone: PHONE2, ...kind });
      assert.match(await planOf(last.id), /^(quote|cart)_day1$/, 'without it, day 1 goes out now');
      does();
      assert.match(await planOf(last.id), reason);
      assert.equal((await run()).mails.length, 0);
    }
  });
}

for (const source of ['contact_form', 'pdp_quote_request', 'measurement_alternate_time', 'quote-calculator-carpet-removal']) {
  test(`a ${source} row after the quote is a reply: no email A, nothing after it`, async () => {
    quote(START - 4 * DAY); text(START - 4 * DAY);
    form(START - 5 * DAY, { source });
    assert.equal(await planOf('q1'), 'quote_text_noreply', 'a form from before the quote is not');
    form(START - DAY, { source: 'abandoned_checkout', metadata: { followup_stage: 99 } });
    assert.equal(await planOf('q1'), 'quote_text_noreply', 'the checkout writes that row by itself: not a message');
    form(START - DAY, { source });
    assert.equal(await planOf('q1'), 'replied');
    assert.deepEqual(await hourly(START, 12), []);
  });
}

test('an email from Abram\'s own mailbox counts as a CRM email', async () => {
  const q = quote(START - 4 * DAY);
  mailbox(START - 5 * DAY); mailbox(START - DAY, { to_addresses: ['ann@example.org'] });
  assert.equal(await planOf(q.id), 'quote_day1', 'from before the quote, or to somebody else: not about it');
  mailbox(START - 3 * DAY, { to_addresses: ['x@example.com', 'ann@example.com'] });
  assert.equal(await planOf(q.id), 'manual_followup', 'phone on the quote, only an email: nothing automatic');
  assert.deepEqual(await hourly(START, 12), []);

  world = fakeRest({}); n = 0; at(START); // after email A
  sent(quote(START - 10 * DAY), 'quote_text_noreply', START - 5 * DAY); mailbox(START - DAY);
  assert.deepEqual(await hourly(START, 12), []);

  world = fakeRest({}); n = 0; at(START);
  quote(START - 2 * DAY, CART); mailbox(START - DAY);
  assert.deepEqual(await hourly(START, 12), []);

  world = fakeRest({}); n = 0; // no phone: the 'I emailed you' form, 2 business days later
  quote(START - 5 * DAY, { customer_phone: null }); mailbox(START - 4 * DAY); // Friday
  assert.deepEqual(templates(await hourly(START - 3 * DAY, 12)), ['quote_email_noreply']);
  assert.match(words(world.emails[0].htmlContent), /I emailed you on Friday about/);
});

test('a floor quote with no product name: no email A, and never the words \'stair renovation\'', async () => {
  for (const product_name of [null, '  ']) {
    world = fakeRest({}); n = 0; at(START);
    quote(START - 4 * DAY, { product_name }); text(START - 4 * DAY);
    const { mails, skipped } = await run();
    assert.deepEqual([mails.length, skipped], [0, [{ id: 'q1', reason: 'no_product' }]]);
    world.tables.comms_events = []; // not texted: day 1 says 'flooring'
    const [mail] = (await run()).mails;
    assert.equal(mail.subject, 'Your flooring quote — quick question');
    assert.doesNotMatch(mail.htmlContent, /stair/i);
  }
});

test('no service key: the run refuses, reads nothing and sends nothing', async () => {
  quote(START - 4 * DAY); text(START - 4 * DAY);
  let reads = 0; const real = world.fetch; world.fetch = (...a) => { reads += 1; return real(...a); };
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    for (const url of ['https://x.test/api/cron/lead-followup', 'https://x.test/api/cron/lead-followup?dry=1']) {
      const res = await GET(new Request(url, { headers: { authorization: 'Bearer cron' } }));
      const out = await res.json();
      assert.deepEqual([res.status, out.ok, out.would_send, reads, world.emails.length], [503, false, undefined, 0, 0]);
      assert.match(out.error, /SERVICE_ROLE_KEY/);
    }
  } finally { process.env.SUPABASE_SERVICE_ROLE_KEY = FAKE_ENV.SUPABASE_SERVICE_ROLE_KEY; }
  assert.equal((await run()).mails.length, 1);
});

test('a text about an OLDER quote does not lead to email A on the newer one: day 1 / 3 / 7', async () => {
  quote(START - 5 * DAY); text(START - 4 * DAY); quote(START - HOUR);
  assert.deepEqual(templates(await hourly(START, 12)), ['quote_day1', 'quote_day3', 'quote_day7']);
});

test('the unsubscribe list cannot be read: the whole run stops, nobody is emailed', async () => {
  quote(START - 26 * HOUR); quote(START - 26 * HOUR, { customer_email: 'cy@example.com', customer_phone: null, ...CART });
  world.fail = (table) => table === 'email_suppressions';
  const res = await GET(new Request('https://x.test/api/cron/lead-followup', { headers: { authorization: 'Bearer cron' } }));
  const out = await res.json();
  assert.deepEqual([res.status, out.ok, world.emails.length], [500, false, 0]);
  assert.match(out.error, /email_suppressions/);
});

test('one automatic email a day per person, whichever kind it was', async () => {
  const q = quote(START - 26 * HOUR);
  sent({ id: 'other', customer_email: 'ann@example.com' }, 'abandoned_checkout_recovery', START - 19 * HOUR);
  assert.equal(await planOf(q.id), 'recent_auto');
  at(START + 2 * HOUR);
  assert.equal(await planOf(q.id), 'quote_day1', '20 hours later');
});

test('a calculator and a cart quote under two addresses, one phone: one email in the run, on a dry run too', async () => {
  quote(START - 26 * HOUR, { customer_email: OLD }); const cart = quote(START - 25 * HOUR, CART);
  const { would_send, skipped } = await run(true);
  assert.deepEqual([would_send.map((w) => [w.leadId, w.template]), skipped], [[['q1', 'quote_day1']], [{ id: cart.id, reason: 'sent_this_run' }]]);
  assert.deepEqual((await run()).mails.map((m) => m.to[0].email), [OLD]);
});

// ── The history row goes in before the email: never the same email twice ──

const ONCE = { lead_follow_ups: (r) => (r.sent_by === 'auto' ? `${r.lead_id} ${r.template}` : null) }; // migrations/20261228_lead_follow_ups_auto_once.sql
const raw = async () => {
  const res = await GET(new Request('https://x.test/api/cron/lead-followup', { headers: { authorization: 'Bearer cron' } }));
  return { status: res.status, ...(await res.json()) };
};
const checkout = (age, stage) => add('contact_leads', { id: `l${n + 1}`, source: 'abandoned_checkout', customer_name: 'Ann Lee', customer_email: 'ann@example.com', customer_phone: '', created_at: iso(START - age), metadata: { followup_stage: stage, alerted: true, cart_value: 1000 } });
const DUE = {
  quote_text_noreply: () => { quote(START - 4 * DAY); text(START - 4 * DAY); },
  quote_day1: () => quote(START - 26 * HOUR),
  cart_day1: () => quote(START - 26 * HOUR, CART),
  abandoned_checkout_recovery: () => checkout(2 * HOUR, 0),
  abandoned_cart_followup: () => checkout(50 * HOUR, 1),
};

for (const [template, seed] of Object.entries(DUE)) {
  test(`${template}: two runs at the same moment send ONE email`, async () => {
    seed(); world.unique = ONCE;
    const both = await Promise.all([raw(), raw()]);
    assert.deepEqual([world.emails.length, templates(world.tables.lead_follow_ups.map((r) => [r.template]))], [1, [template]]);
    assert.match(both.flatMap((r) => r.errors).map((e) => e.error).join(), /^not sent, the database did not confirm its history row: duplicate key/, 'the other run says why it sent nothing');
  });

  test(`${template}: a history that cannot be written for 2 days sends nothing, then one`, async () => {
    seed(); world.fail = (table, method) => table === 'lead_follow_ups' && method === 'POST';
    for (let t = START; t < START + 2 * DAY; t += HOUR) {
      at(t); const out = await raw();
      if (!out.note) assert.match(out.errors[0].error, /did not confirm its history row/);
    }
    assert.equal(world.emails.length, 0);
    world.fail = null; at(START + 2 * DAY); await raw();
    assert.deepEqual([world.emails.length, world.tables.lead_follow_ups.length], [1, 1]);
  });

  test(`${template}: a send that fails leaves no row, and the email goes on the next run`, async () => {
    seed(); world.unique = ONCE; world.mailOk = false;
    const out = await raw();
    assert.deepEqual([out.status, out[template] || 0, out.errors.length, world.tables.lead_follow_ups], [200, 0, 1, []]);
    assert.match(out.errors[0].error, /^send failed/);
    world.mailOk = true; at(START + HOUR);
    assert.equal((await raw()).errors.length, 0);
    assert.deepEqual([world.emails.length, world.tables.lead_follow_ups.length], [1, 1]);
  });
}

test('the history row is there before the email leaves', async () => {
  DUE.quote_text_noreply();
  const real = world.fetch; let rows = null;
  world.fetch = (url, init) => { if (String(url).includes('brevo')) rows = structuredClone(world.tables.lead_follow_ups); return real(url, init); };
  await raw();
  assert.deepEqual(rows.map((r) => [r.lead_id, r.template, r.sent_by]), [['q1', 'quote_text_noreply', 'auto']]);
});

test('a failed send whose row cannot be taken back stops the run, which names the row; nobody gets it twice', async () => {
  for (const who of ['ann', 'bo']) quote(START - 26 * HOUR, { customer_email: `${who}@example.com`, customer_phone: null });
  checkout(2 * HOUR, 0).customer_email = 'cy@example.com';
  world.unique = ONCE; world.mailOk = false;
  let tries = 0; const real = world.fetch; world.fetch = (url, init) => { tries += String(url).includes('brevo'); return real(url, init); };
  world.fail = (table, method) => method === 'DELETE';
  const out = await raw();
  const [left, ...more] = world.tables.lead_follow_ups;
  assert.deepEqual([out.status, out.ok, tries, more], [500, false, 1, []]);
  assert.ok(out.error.includes(left.id) && out.error.includes('quote_day1') && out.error.includes('lead q1'), out.error);
  world.fail = null; world.mailOk = true; at(START + HOUR); await raw();
  assert.deepEqual(world.emails.map((m) => m.to[0].email), ['bo@example.com', 'cy@example.com'], 'the others go on the next run; ann\'s first email is missed, not doubled');
});

test('the same stop on the abandoned checkout emails', async () => {
  for (const who of ['ann', 'bo']) checkout(2 * HOUR, 0).customer_email = `${who}@example.com`;
  let tries = 0; const real = world.fetch; world.fetch = (url, init) => { tries += String(url).includes('brevo'); return real(url, init); };
  world.mailOk = false; world.fail = (table, method) => method === 'DELETE';
  const out = await raw();
  assert.deepEqual([out.status, tries, world.tables.lead_follow_ups.length], [500, 1, 1]);
  assert.match(out.error, /abandoned_checkout_recovery, lead l1/);
});

test('a failed send takes back its own row only: what this lead already got stays on file', async () => {
  const day1 = sent(quote(START - 4 * DAY), 'quote_day1', START - 3 * DAY);
  world.unique = ONCE; world.mailOk = false;
  assert.match((await raw()).errors[0].error, /^send failed/);
  assert.deepEqual(world.tables.lead_follow_ups, [day1]);
  world.mailOk = true; at(START + HOUR); await raw();
  assert.deepEqual(world.tables.lead_follow_ups.map((r) => r.template), ['quote_day1', 'quote_day3']);
  assert.equal(world.emails.length, 1);
});

test('a send that throws before it reaches the mail service is a failed send, not a sent one', async () => {
  const lead = checkout(2 * HOUR, 0); lead.metadata.cart_items = [null]; // the letter cannot be written
  const out = await raw();
  assert.deepEqual([out.status, out.abandoned_first, world.emails.length, world.tables.lead_follow_ups, lead.metadata.followup_stage], [200, 0, 0, [], 0]);
  assert.match(out.errors[0].error, /^send failed: Cannot read/);
  lead.metadata.cart_items = []; at(START + HOUR);
  assert.deepEqual([(await raw()).abandoned_first, world.emails.length, lead.metadata.followup_stage], [1, 1, 1]);
});

/** The next history row is saved, but its answer never comes back. */
const loseOneAnswer = () => {
  const real = world.fetch; let lost = false;
  world.fetch = async (url, init) => {
    const res = await real(url, init);
    if (lost || init?.method !== 'POST' || !String(url).includes('lead_follow_ups')) return res;
    lost = true; assert.equal(world.tables.lead_follow_ups.length, 1, 'saved');
    throw new TypeError('fetch failed');
  };
};

for (const [template, seed] of Object.entries(DUE)) {
  test(`${template}: the row is saved but the answer is lost: no row, no email, and the same email on the next run`, async () => {
    seed(); world.unique = ONCE; loseOneAnswer();
    const out = await raw();
    assert.deepEqual([out.status, out.errors.length, world.emails.length, world.tables.lead_follow_ups], [200, 1, 0, []]);
    assert.match(out.errors[0].error, /^not sent, the database did not confirm its history row: .*fetch failed/);
    at(START + HOUR); await raw();
    assert.deepEqual([world.emails.length, world.tables.lead_follow_ups.map((r) => r.template)], [1, [template]]);
  });
}

test('the same, and the row cannot be deleted either: said the same way, and the others still get theirs', async () => {
  for (const who of ['ann', 'bo']) quote(START - 26 * HOUR, { customer_email: `${who}@example.com`, customer_phone: null });
  loseOneAnswer(); world.fail = (table, method) => method === 'DELETE';
  const out = await raw();
  assert.deepEqual([out.status, out.errors.map((e) => e.id), world.emails.map((m) => m.to[0].email)], [200, ['q1'], ['bo@example.com']]);
  assert.match(out.errors[0].error, /did not confirm its history row: .*fetch failed/);
});

/** One run in which the mail service does not answer in time: never, or (`late`) it takes the email and says so after 20 seconds. */
const hangingRun = async (late) => {
  mock.timers.reset(); mock.timers.enable({ apis: ['Date', 'setTimeout'], now: START });
  const real = world.fetch; let tries = 0; let asked;
  const reached = new Promise((resolve) => { asked = resolve; });
  world.fetch = async (url, init) => {
    if (!String(url).includes('brevo')) return real(url, init);
    tries += 1; const answer = late ? await real(url, init) : null;
    return new Promise((resolve) => { if (late) setTimeout(() => resolve(answer), 20_000); asked(); });
  };
  let out = null; const going = raw().then((o) => { out = o; });
  await Promise.race([reached, going]);
  const settle = async () => { for (let i = 0; i < 20; i += 1) await new Promise((resolve) => { setImmediate(resolve); }); };
  mock.timers.tick(14_999); await settle();
  assert.equal(out, null, 'still waiting just before the limit');
  mock.timers.tick(1); await settle();
  assert.ok(out, 'the run ended at the limit');
  mock.timers.tick(10_000); await settle(); // the late answer comes in: nothing changes
  world.fetch = real;
  return { ...out, tries };
};

for (const [template, seed] of Object.entries(DUE)) {
  for (const [what, late, copies] of [['never answers', false, 0], ['takes the email and answers after the limit', true, 1]]) {
    test(`${template}: the mail service ${what}: row stays, run stopped, never sent again, the others go next hour`, async () => {
      for (const index of [ONCE, {}]) { // with the unique index and without it
        world = fakeRest({}); n = 0; at(START); seed(); world.unique = index;
        const first = (world.tables.quotes || world.tables.contact_leads)[0].id;
        const other = template === 'abandoned_cart_followup' ? checkout(49 * HOUR, 1) : checkout(HOUR, 0);
        other.customer_email = 'cy@example.com'; // due as well, and after the first one
        const out = await hangingRun(late);
        assert.deepEqual([out.status, out.ok, out[template] || 0, out.tries, out.errors], [500, false, 0, 1, []]);
        assert.match(out.error, /mail service did not answer within 15 seconds\. .*may or may not have gone and is not tried again\. Run stopped: nobody after it was tried/);
        assert.ok(out.error.includes(`(${template}, lead ${first})`), out.error);
        const row = structuredClone(world.tables.lead_follow_ups);
        assert.deepEqual(row.map((r) => [r.lead_id, r.template]), [[first, template]]);
        const to = (who) => world.emails.filter((m) => m.to[0].email === who).length;
        for (const h of [1, 2, 3, 4, 5, 23]) { // 23: the one-email-a-day rule no longer covers for it
          at(START + h * HOUR);
          assert.deepEqual((await raw()).errors, []);
          assert.deepEqual([to('ann@example.com'), to('cy@example.com')], [copies, 1], `${h} hours later`);
        }
        assert.deepEqual(world.tables.lead_follow_ups[0], row[0]);
      }
    });
  }
}
