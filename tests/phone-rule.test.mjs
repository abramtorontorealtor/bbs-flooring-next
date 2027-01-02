// The phone number check shared by the forms (lib/validations.js), and the six forms that ask for one.
// Until Dec 30 2026 the check refused (647) 527-6077, the shape of the field's own hint. Run: npm test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { validatePhone } from '../lib/validations.js';

const TABLE = [
  // what people type
  ['(647) 527-6077', true], ['(647)527-6077', true], ['(647) 527 6077', true], ['647-527-6077', true], ['647 527 6077', true],
  ['647.527.6077', true], ['6475276077', true], ['647-5276077', true], [' 647 527 6077 ', true], ['647 - 527 - 6077', true],
  ['647 527 6077', true], // the space some phones paste
  // with the country code
  ['+1 647 527 6077', true], ['1-647-527-6077', true], ['16475276077', true], ['+16475276077', true], ['1 (647) 527-6077', true],
  ['  +1 (647) 527-6077', true], ['+6475276077', true],
  // 1st and 4th digit: 2 to 9
  ['(200) 200-0000', true], ['999-999-9999', true], ['0000000000', false], ['1234567890', false], ['047-527-6077', false], ['147-527-6077', false],
  ['647-027-6077', false], ['647-127-6077', false], ['1-047-527-6077', false], ['1-647-127-6077', false], ['11111111111', false],
  ['(647) 000-0000', false], // the hint itself, sent back as it stands
  // how many digits
  ['647-527-607', false], ['647-527-60777', false], ['527-6077', false], ['26475276077', false], ['+44 20 7946 0958', false], ['164752760771', false],
  // anything but digits, spaces, ( ) - . and one leading +
  ['647-527-6077 x12', false], ['647-527-6077x', false], ['647/527/6077', false], ['tel:6475276077', false], ['647-527-6O77', false],
  ['647,527,6077', false], ['647_527_6077', false], ['a@b.ca', false],
  ['647+527+6077', false], ['(+1) 647 527 6077', false], ['1+6475276077', false], ['++16475276077', false], ['6475276077+', false],
  // nothing there, or not text
  ['', false], ['   ', false], ['+', false], ['()-', false], [null, false], [undefined, false], [6475276077, false], [{}, false],
  [['6475276077'], false], [true, false],
];

for (const [input, want] of TABLE) {
  test(`phone ${JSON.stringify(input) ?? 'undefined'} is ${want ? 'accepted' : 'refused'}`, () => assert.equal(validatePhone(input), want));
}

// ── the six forms: the real component, its real submit handler, no browser, no network ──────────
register('./fixtures/jsx-hooks.mjs', import.meta.url);
const { mount } = await import('./fixtures/drive-form.mjs');
const { QueryClient, QueryClientContext } = await import('@tanstack/react-query');
globalThis.IntersectionObserver = class { observe() {} unobserve() {} };
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
const posts = [];
globalThis.fetch = async (url, init) => { posts.push({ url, body: JSON.parse(init.body) }); return Response.json({ success: false }, { status: 500 }); };
const load = async (name) => (await import(`@/components/${name}`)).default;
const button = (words) => (p) => p.onClick && [p.children].flat(Infinity).some((c) => typeof c === 'string' && c.includes(words));

const booking = (name, ready = () => {}) => async (phone) => {
  const form = mount(await load(name));
  form.type('booking-postal', 'L3P3B2');
  ready(form);
  form.find(button('Check Availability')).onClick();
  form.type('booking-name', 'Jane Smith');
  form.type('booking-phone', phone);
  form.type('booking-email', 'jane@example.com');
  form.type('booking-address', '123 Main St');
  form.find((p) => p.onDateChange).onDateChange('2027-01-12');
  form.find((p) => p.onTimeChange).onTimeChange('1:30 PM');
  await form.submit();
};
const FORMS = {
  FreeMeasurementClient: { url: '/api/booking/confirm', sent: (b) => b.booking.customer_phone,
    send: booking('FreeMeasurementClient', (form) => form.find((p) => 'aria-pressed' in p).onClick()) },
  QuoteBookingClient: { url: '/api/booking/confirm', sent: (b) => b.booking.customer_phone, send: booking('QuoteBookingClient') },
  ContactClient: { url: '/api/contact', sent: (b) => b.phone, send: async (phone) => {
    const form = mount(await load('ContactClient'));
    form.type('name', 'Jane Smith'); form.type('email', 'jane@example.com'); form.type('phone', phone);
    await form.submit();
  } },
  ContractorRegistrationForm: { url: '/api/contractor/register', sent: (b) => b.phone, send: async (phone) => {
    const form = mount(await load('ContractorRegistrationForm'));
    form.type('Your full name', 'Jane Smith'); form.type('(647) 000-0000', phone); form.type('you@company.com', 'jane@example.com');
    await form.submit();
  } },
  QuoteCalculatorClient: { url: '/api/quotes/send', sent: (b) => b.quote.customer_phone, send: async (phone) => {
    globalThis.__testSearch = 'product_id=p1&sqft=400';
    const client = new QueryClient();
    client.setQueryData(['calculator-products'], [{ id: 'p1', slug: 'oak', name: 'Oak Natural', category: 'vinyl', price_per_sqft: 3.99, variants_json: [] }]);
    try {
      const form = mount(await load('QuoteCalculatorClient'), { contexts: new Map([[QueryClientContext, client]]) });
      for (const words of ['Continue to Add-Ons', 'Get My Free Quote']) form.find(button(words)).onClick();
      form.type('Your Name *', 'Jane Smith'); form.type('Phone Number *', phone); form.type('Email Address *', 'jane@example.com');
      await form.find(button('Unlock My Quote')).onClick();
    } finally { globalThis.__testSearch = ''; client.clear(); }
  } },
  StairCalculatorWidget: { url: '/api/quotes/send', sent: (b) => b.quote.customer_phone, send: async (phone) => {
    const form = mount(await load('StairCalculatorWidget'));
    form.type('Your name *', 'Jane Smith'); form.type('Phone number *', phone); form.type('Email address *', 'jane@example.com');
    await form.find(button('Unlock My Stair Quote')).onClick();
  } },
};

// Loaded before the stand-in window exists, so the database client is never set up for a browser.
await Promise.all(Object.keys(FORMS).map(load));
for (const [name, { url, sent, send }] of Object.entries(FORMS)) {
  test(`${name}: (647) 527-6077 goes through, saved exactly as typed; seven digits do not`, async (t) => {
    t.mock.method(console, 'error', () => {}); // the stand-in server says no, and two forms print that
    globalThis.window = { location: { href: 'https://bbsflooring.ca/', pathname: '/' }, localStorage, scrollTo() {} };
    t.after(() => { delete globalThis.window; });
    await send('(647) 527-6077');
    assert.deepEqual(posts.splice(0).map((p) => [p.url, sent(p.body)]), [[url, '(647) 527-6077']]);
    await send('527-6077');
    assert.deepEqual(posts.splice(0), []);
  });
}
