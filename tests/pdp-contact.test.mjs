// Phone / text / WhatsApp taps on a product page (lib/pdp-contact.js) and the cta_click dedupe key
// (lib/track.js). Fake browser, no network: every beacon is caught in `sent`.
import test from 'node:test';
import assert from 'node:assert/strict';

const sent = [];
const define = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
define('window', globalThis);
define('location', { pathname: '/products/oak-1', search: '', protocol: 'https:' });
define('document', { cookie: '', referrer: '' });
define('sessionStorage', { getItem: () => null, setItem() {} });
define('navigator', { sendBeacon: (url, blob) => { sent.push(blob); return true; } });

const { setPdpProduct, pdpProductFields, trackPdpTap } = await import('../lib/pdp-contact.js');
const { track } = await import('../lib/track.js');
const { ctaClickEvent } = await import('../lib/customerTimelineEvents.js');

const FLOOR = { product_id: 'p1', product_slug: 'oak-1', product_name: 'Oak 6 1/2"' };
async function rows(path, fn) {
  sent.length = 0;
  location.pathname = path; // a fresh path per test: the dedupe window is keyed by path
  fn();
  return Promise.all(sent.map(async (b) => JSON.parse(await b.text())));
}

test('no product page open: no row, and nothing to add to other events', async () => {
  setPdpProduct(null);
  assert.deepEqual(await rows('/vinyl', () => trackPdpTap('call', 'header_mobile')), []);
  assert.deepEqual(pdpProductFields(), {});
});

test('one tap is one cta_click row with the floor, the channel and the placement', async () => {
  setPdpProduct(FLOOR);
  const out = await rows('/products/a', () => trackPdpTap('call', 'sticky_bar'));
  assert.equal(out.length, 1);
  assert.equal(out[0].event_type, 'cta_click');
  assert.deepEqual(out[0].meta, { cta: 'pdp_call', placement: 'sticky_bar' });
  assert.equal(out[0].product_id, 'p1');
  assert.equal(out[0].product_slug, 'oak-1');
  assert.equal(out[0].product_name, 'Oak 6 1/2"');
});

test('inside 5 seconds: a double tap is one row; another channel or place is its own row', async () => {
  setPdpProduct(FLOOR);
  const out = await rows('/products/b', () => {
    trackPdpTap('call', 'sticky_bar');
    trackPdpTap('call', 'sticky_bar');
    trackPdpTap('text', 'sticky_bar');
    trackPdpTap('call', 'quote_box');
    track('cta_click', { ...FLOOR, meta: { cta: 'pdp_install_quote' } });
  });
  assert.deepEqual(out.map((r) => [r.meta.cta, r.meta.placement]), [
    ['pdp_call', 'sticky_bar'], ['pdp_text', 'sticky_bar'], ['pdp_call', 'quote_box'], ['pdp_install_quote', undefined],
  ]);
});

test('other events keep their dedupe key (product slug first)', async () => {
  const out = await rows('/products/c', () => {
    track('add_to_cart', { ...FLOOR, meta: { a: 1 } });
    track('add_to_cart', { ...FLOOR, meta: { a: 2 } });
    track('checkout_step', { meta: { step: 'pay', choice: 'card' } });
    track('checkout_step', { meta: { step: 'pay', choice: 'etransfer' } });
  });
  assert.equal(out.length, 3);
});

test('a card for another floor names that floor', async () => {
  setPdpProduct(FLOOR);
  const [r] = await rows('/products/d', () => trackPdpTap('whatsapp', 'product_card', { id: 'p2', slug: 'maple', name: 'Maple' }));
  assert.equal(r.product_id, 'p2');
  assert.equal(r.product_slug, 'maple');
  assert.equal(r.path, '/products/d');
});

test('a broken browser never throws out of the tap', () => {
  setPdpProduct(FLOOR);
  const nav = navigator.sendBeacon;
  navigator.sendBeacon = () => { throw new Error('blocked'); };
  assert.doesNotThrow(() => trackPdpTap('call', 'footer'));
  navigator.sendBeacon = nav;
});

test('timeline: new names read as words, every other cta prints as before', () => {
  assert.deepEqual(ctaClickEvent({ product_name: 'Oak', meta: { cta: 'pdp_whatsapp', placement: 'quote_box' } }),
    { title: 'Tapped WhatsApp — Oak', detail: 'Product page, quote box' });
  assert.equal(ctaClickEvent({ meta: { cta: 'pdp_call' } }).title, 'Tapped Call');
  assert.deepEqual(ctaClickEvent({ meta: { cta: 'notice_call' } }), { title: 'Tapped notice_call', detail: null });
  assert.deepEqual(ctaClickEvent({ meta: null }), { title: 'Tapped CTA', detail: null });
});
