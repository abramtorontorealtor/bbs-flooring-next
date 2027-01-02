// /clearance as the server sends it (Jan 2 2027): heading and floors inside <main>, ahead of the footer, in the
// order of the file. Inside a Suspense boundary React held the page's content back to the end of the HTML and a
// script put it in place, so the footer was painted at the top and then pushed away (layout shift 0.86).
import test from 'node:test';
import assert from 'node:assert/strict';
import { register, registerHooks } from 'node:module';
import { Writable } from 'node:stream';

register('./fixtures/jsx-hooks.mjs', import.meta.url);
const js = (code) => ({ url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true });
const SWAP = {
  '@/lib/products-server': js('export const getClearanceProducts = async () => globalThis.__clearance;'),
  '@/lib/schemas': js('const none = () => null; export { none as JsonLd, none as brandAggregateOfferSchema, none as faqSchema, none as breadcrumbSchema };'), // JSX in a .js file: the hooks compile .jsx only
};
registerHooks({ resolve: (spec, ctx, next) => SWAP[spec] || next(spec, ctx) });
const React = (await import('react')).default;
const { renderToPipeableStream } = await import('react-dom/server');
const { default: ClearancePage } = await import('@/app/clearance/page.jsx');

const floors = Array.from({ length: 60 }, (_, i) => ({
  id: `p${i}`, slug: `oak-${i}`, name: `Oak Number ${i}`, sku: `OAK-${i}`, brand: 'Northernest', category: 'vinyl', image_url: '/oak.jpg',
  price_per_sqft: 3.99, sale_price_per_sqft: 2.99, starting_price: null, has_variants: false, variant_count: 0, is_on_sale: true,
  is_clearance: true, hide_price: false, in_stock: true, collection: null, is_variant: false,
}));
const html = (element) => new Promise((resolve, reject) => {
  let out = '';
  const sink = new Writable({ write(chunk, _enc, done) { out += chunk; done(); }, final(done) { resolve(out); done(); } });
  const stream = renderToPipeableStream(element, { onShellReady: () => stream.pipe(sink), onError: reject });
});

test('the heading and the floors are inside <main>, before the footer', async () => {
  globalThis.__clearance = floors;
  const h = React.createElement;
  const page = await html(h('div', null, h('main', null, await ClearancePage()), h('footer', null, 'Footer')));
  const at = (piece) => { const i = page.indexOf(piece); assert.ok(i >= 0, `${piece} is in the page`); return i; };
  assert.ok(at('<h1') < at('</main>'), 'the heading comes before the end of <main>');
  assert.ok(at('/products/oak-') < at('<footer'), 'a floor comes before the footer');
  // What is drawn under the floors comes after them in the file: painted early, it would be pushed away.
  assert.ok(page.lastIndexOf('/products/oak-') < at('What Is BBS Clearance Flooring?'), 'the info box comes after the floors');
  assert.equal(page.includes('<template'), false, 'nothing is held back to be put in place by script');
});
