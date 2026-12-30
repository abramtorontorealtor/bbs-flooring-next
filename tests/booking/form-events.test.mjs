// What the two booking forms log about how far a visitor gets (lib/booking/form-events.js), from the
// real component and its real submit handler to the row /api/track saves. No browser, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: 'https://db.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service' });
register('../fixtures/jsx-hooks.mjs', import.meta.url);
// Only the form logger gets a track() the tests can swap; everything else keeps the site's own.
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, ctx, next) => (s === '@/lib/track' && ctx.parentURL?.endsWith('/form-events.js')
  ? { url: 'data:text/javascript,export const track = (...args) => globalThis.__track(...args);', shortCircuit: true } : next(s, ctx));`)}`);
const { mount } = await import('../fixtures/drive-form.mjs');
const { track: siteTrack } = await import('../../lib/track.js');
const { POST } = await import('../../app/api/track/route.js');
const FORMS = {
  '/free-measurement': (await import('@/components/FreeMeasurementClient')).default,
  '/quote-booking': (await import('@/components/QuoteBookingClient')).default,
};

const DATE = '2027-01-12';
const GOOD = { 'booking-name': 'Jane Smith', 'booking-phone': '(647) 527-6077', 'booking-email': 'jane@example.com', 'booking-address': '123 Main St' };
const saved = () => Response.json({ success: true, bookingId: 'b1', booking: { preferred_date: DATE, preferred_time: '1:30 PM' } });
const taken = () => Response.json({ code: 'slot_unavailable', error: 'That time was just taken.', availability: { date: DATE, status: 'ok', slots: [] } }, { status: 409 });
const labels = (p) => [p.children].flat(Infinity).filter((c) => typeof c === 'string').join(' ');

globalThis.IntersectionObserver = class { observe() {} unobserve() {} };
globalThis.localStorage = globalThis.sessionStorage = { getItem: () => null, setItem: () => {} };

/** Everything the browser would give the form, gone again when the test ends (the database client must not see it). */
function browser(t, path, { answer = saved, track } = {}) {
  const posts = [];
  globalThis.location = { pathname: path, href: `https://bbsflooring.ca${path}`, search: '', protocol: 'https:' };
  globalThis.window = globalThis;
  globalThis.document = { cookie: '', referrer: '' };
  globalThis.scrollTo = () => {};
  globalThis.fetch = async (url, init) => { posts.push({ url, body: JSON.parse(init.body) }); return answer(); };
  globalThis.__track = track;
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  return posts;
}
const recorder = () => {
  const log = [];
  return { log, track: (event, data = {}) => {
    assert.deepEqual(Object.keys(data), data.meta ? ['meta'] : []);
    assert.deepEqual(Object.keys(data.meta || {}), data.meta ? ['code'] : []);
    log.push(data.meta ? `${event}:${data.meta.code}` : event);
  } };
};
function toStep2(form, path) {
  form.type('booking-postal', 'L3P3B2');
  if (path === '/free-measurement') form.find((p) => 'aria-pressed' in p).onClick();
  form.find((p) => p.onClick && labels(p).includes('Check Availability')).onClick();
}
function fill(form, { date = DATE, time = '1:30 PM', ...over } = {}) {
  for (const [id, value] of Object.entries({ ...GOOD, ...over })) form.type(id, value);
  if (date) form.find((p) => p.onDateChange).onDateChange(date);
  if (time) form.find((p) => p.onTimeChange).onTimeChange(time);
}

const REFUSED = [
  ['name_missing', { 'booking-name': '' }, 'Full name is required'],
  ['phone_missing', { 'booking-phone': '' }, 'Phone number is required'],
  ['phone_invalid', { 'booking-phone': '527-6077' }, 'Please enter a valid phone number'],
  ['email_invalid', { 'booking-email': 'jane@example' }, 'Please enter a valid email address'],
  ['email_invalid', { 'booking-email': '' }, 'Email is required'],
  ['address_missing', { 'booking-address': '' }, 'Street address is required'],
  ['date_missing', { date: null }, 'Please select a preferred date'],
  ['time_missing', { time: null }, 'Please select a preferred time'],
];
const ANSWERS = [
  ['http_409', taken, 'That time was just taken.'],
  ['http_429', () => Response.json({ error: 'Too many requests.' }, { status: 429 }), 'Too many requests.'],
  ['http_500', () => new Response('oops', { status: 500 }), 'Something went wrong. Please try again or call (647) 428-1111.'],
  ['network', () => { throw new TypeError('Failed to fetch'); }, "We couldn't send your request. Please try again or call (647) 428-1111."],
];

for (const [path, Form] of Object.entries(FORMS)) {
  for (const [code, spoil, words] of REFUSED) {
    test(`${path}: ${code} ("${words}") is logged once and nothing is sent`, async (t) => {
      const { log, track } = recorder();
      const posts = browser(t, path, { track });
      const form = mount(Form);
      toStep2(form, path);
      fill(form, spoil);
      await form.submit();
      form.renderAgain();
      assert.deepEqual(log, ['booking_step2', ...(spoil.time === null ? [] : ['booking_time_picked']), `booking_error:${code}`]);
      assert.ok(form.text().includes(words));
      assert.deepEqual(posts, []);
    });
  }

  for (const [code, answer, words] of ANSWERS) {
    test(`${path}: ${code} from the server is logged once, after booking_submit`, async (t) => {
      const { log, track } = recorder();
      const posts = browser(t, path, { track, answer });
      const form = mount(Form);
      toStep2(form, path);
      fill(form);
      await form.submit();
      form.renderAgain();
      assert.deepEqual(log, ['booking_step2', 'booking_time_picked', 'booking_submit', `booking_error:${code}`]);
      assert.ok(form.text().includes(words));
      assert.equal(posts.length, 1);
    });
  }

  test(`${path}: a saved booking is four events, whatever is redrawn or picked again`, async (t) => {
    const { log, track } = recorder();
    const posts = browser(t, path, { track });
    const form = mount(Form);
    form.renderAgain();
    assert.deepEqual(log, []);
    toStep2(form, path);
    fill(form);
    const picker = () => form.find((p) => p.onTimeChange);
    for (const time of ['', '11:00 AM', '1:30 PM']) picker().onTimeChange(time); // the picker clears a time with ''
    form.renderAgain();
    await form.submit();
    form.renderAgain();
    assert.deepEqual(log, ['booking_step2', 'booking_time_picked', 'booking_submit', 'booking_saved']);
    assert.equal(posts[0].body.booking.preferred_time, '1:30 PM');
  });

  for (const [what, track] of [['throws', () => { throw new Error('logger down'); }], ['never answers', () => new Promise(() => {})]]) {
    test(`${path}: a logger that ${what} does not stop the booking`, async (t) => {
      const posts = browser(t, path, { track });
      const form = mount(Form);
      toStep2(form, path);
      fill(form, { 'booking-phone': '527-6077' });
      await form.submit();
      assert.ok(form.text().includes('Please enter a valid phone number'));
      form.type('booking-phone', GOOD['booking-phone']);
      await form.submit();
      assert.equal(posts.length, 1);
      assert.equal(posts[0].body.booking.customer_phone, '(647) 527-6077');
      assert.ok(!form.has((p) => p.onSubmit), 'the thank-you screen is up');
    });
  }

  test(`${path}: the rows /api/track saves, with nothing the visitor typed`, async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-30T15:00:00Z') });
    const beacons = [];
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { sendBeacon: (url, blob) => beacons.push(blob) > 0 } });
    const answers = [taken, saved];
    browser(t, path, { track: siteTrack, answer: () => answers.shift()() });
    const form = mount(Form);
    toStep2(form, path);
    fill(form, { 'booking-phone': '527-6077', 'booking-email': 'jane@example' });
    await form.submit();
    form.type('booking-phone', GOOD['booking-phone']);
    await form.submit(); // a second, different refusal in the same moment is a second row
    form.type('booking-email', GOOD['booking-email']);
    await form.submit();
    t.mock.timers.tick(6000); // the logger drops the same event twice within 5 seconds
    form.find((p) => p.onTimeChange).onTimeChange('1:30 PM');
    await form.submit();
    delete globalThis.window; delete globalThis.document;

    const rows = [];
    globalThis.fetch = async (input, init = {}) => {
      assert.match(String(input.url || input), /^https:\/\/db\.test\/rest\/v1\/site_events/);
      rows.push(JSON.parse(init.body));
      return new Response(null, { status: 201 });
    };
    const send = async (agent) => {
      for (const blob of beacons) await POST(new Request('https://bbsflooring.ca/api/track', { method: 'POST', body: await blob.text(), headers: { 'user-agent': agent } }));
    };
    await send('Mozilla/5.0 (compatible; BBSAuditBot/1.0)');
    assert.deepEqual(rows, [], 'bots are still dropped');
    await send('Mozilla/5.0 (iPhone)');
    assert.deepEqual(rows.map((r) => (r.meta ? `${r.event_type}:${r.meta.code}` : r.event_type)), [
      'booking_step2', 'booking_time_picked', 'booking_error:phone_invalid', 'booking_error:email_invalid',
      'booking_submit', 'booking_error:http_409', 'booking_submit', 'booking_saved',
    ]);
    assert.ok(rows.every((r) => r.path === path));
    assert.doesNotMatch(JSON.stringify(rows), /jane|smith|527|6077|main st|L3P/i);
  });
}
