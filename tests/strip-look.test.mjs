// The colour strip under a grid card (Jan 2 2027). Run: npm test.
// A phone had two small links to one place in the strip's header; now it is one wide link.
// 'Sold out' was 42.28 px of squeezed type on a 42 px tile; now it is two words on two lines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { groupByCollection } from '../lib/collection-groups.js';

register('./fixtures/jsx-hooks.mjs', import.meta.url);
const React = (await import('react')).default;
const { renderToStaticMarkup } = await import('react-dom/server');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const load = async (path) => (await import(path)).default;
const CollectionCard = await load('@/components/CollectionCard');
const CollectionCardStatic = await load('@/components/CollectionCardStatic');

const colour = (id, price, over = {}) => ({
  id, slug: id, name: `Colour ${id}`, colour: id, sku: id, brand: 'Woden', collection: 'Elite', category: 'engineered_hardwood', image_url: `/${id}.jpg`,
  price_per_sqft: price, sale_price_per_sqft: null, starting_price: null, has_variants: false, variant_count: 0,
  is_on_sale: false, is_clearance: false, hide_price: false, in_stock: true, ...over,
});
const out = { in_stock: false };
const thick = { wear_layer: '3mm' };
const h = React.createElement;
function strip(Card, ...colours) {
  globalThis.__testUser = null;
  const html = renderToStaticMarkup(h(QueryClientProvider, { client: new QueryClient() }, h(Card, { group: groupByCollection(colours)[0], index: 0 })));
  const at = html.indexOf('<div class="rounded-b-card');
  assert.ok(at > 0, 'the card has a strip');
  return html.slice(at);
}
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const tokens = (tag) => (/^<[^>]*?\bclass="([^"]*)"/.exec(tag)?.[1] || '').split(/\s+/);
const links = (html) => [...html.matchAll(/<a\b.*?<\/a>/gs)].map((m) => ({ html: m[0], at: m.index, cls: tokens(m[0]), href: /href="([^"]*)"/.exec(m[0])[1], text: text(m[0]) }));
// Header and 'See all' links a phone draws: to the siblings heading, no bare `hidden`, not the +N tile.
const phoneLinks = (html) => links(html).filter((l) => l.href.endsWith('#collection-siblings-heading') && !l.cls.includes('hidden') && !/aria-label="See all/.test(l.html));
const swatch = (html, slug) => links(html).find((l) => l.href === `/products/${slug}`).html;
const NUMBER = [colour('a', 2.09), colour('b', 2.09, { sale_price_per_sqft: 1.49 }), colour('c', 2.09, { ...out, sale_price_per_sqft: 1.19 })];

test('phone header: one wide link holds the count and See all', () => {
  const html = strip(CollectionCard, colour('a', 4), colour('b', 4), colour('c', 4));
  const found = phoneLinks(html);
  assert.equal(found.length, 1);
  assert.equal(found[0].text, '3 colours See all →');
  assert.equal(found[0].href, '/products/a#collection-siblings-heading');
  for (const c of ['w-full', 'min-h-tap', 'sm:hidden']) assert.ok(found[0].cls.includes(c), c);
  assert.doesNotMatch(found[0].html, /aria-label/);
});

test('phone header with a discount number: See all N in the link, the number under it, nothing after the swatches', () => {
  const html = strip(CollectionCard, ...NUMBER);
  const found = phoneLinks(html);
  assert.equal(found.length, 1);
  assert.equal(found[0].text, '3 colours See all 3 →');
  assert.equal(html.match(/Up to -/g).length, 1);
  assert.match(text(html), /Up to -29%/);
  assert.ok(html.indexOf('Up to -') > found[0].at + found[0].html.length);
  const row = html.indexOf('data-swatch-row');
  assert.ok(html.indexOf('Up to -') < row);
  assert.deepEqual(links(html).filter((l) => l.at > row && l.cls.includes('sm:hidden') && /See all/.test(l.text)), []);
});

test('sold-out swatch: two words on a solid band under the wood, same spoken name', () => {
  const html = strip(CollectionCard, colour('a', 4), colour('b', 4), colour('gone', 4, out));
  const sold = swatch(html, 'gone');
  assert.doesNotMatch(sold, /tracking-\[-0\.07em\]|bg-ink\/80|bottom-4|whitespace-nowrap|h-tap|\babsolute\b/);
  const band = /<span class="([^"]*\bbg-ink\b[^"]*)"><span class="block">Sold<\/span><span class="block">out<\/span><\/span>/.exec(sold);
  assert.ok(band, 'Sold and out are two elements of one band');
  assert.match(sold, /aria-label="Colour gone, Sold out"/);
  assert.match(sold, /title="Colour gone, Sold out"/);
  assert.match(sold, /\[&amp;_img\]:opacity-50|\[&_img\]:opacity-50/);
  assert.match(html, /data-swatch-row="true" class="[^"]*\bitems-start\b/);
  const live = swatch(html, 'a');
  assert.doesNotMatch(live, /opacity-50|bg-ink|leading-\[1\.1667\]|flex-col [^"]*overflow-hidden|Sold/);
  assert.match(live, /relative block h-tap w-tap/);
  // Nothing sold, one price: the row stays as it was.
  assert.match(strip(CollectionCard, colour('a', 4), colour('b', 4)), /data-swatch-row="true" class="[^"]*\bitems-center\b/);
});

test('sold-out 3mm+ colour: the veneer bar stands in the flow, between the wood and the band', () => {
  const html = strip(CollectionCard, colour('a', 4), colour('b', 4, thick), colour('gone', 4, { ...out, ...thick }));
  const sold = swatch(html, 'gone');
  assert.match(sold, /aria-label="Colour gone, 3mm\+ veneer, Sold out"/);
  const bar = /<span data-swatch-veneer="true" class="([^"]*)"/.exec(sold);
  assert.ok(bar, 'the bar is there');
  assert.doesNotMatch(bar[1], /absolute|bottom-/);
  assert.ok(sold.indexOf('<img') < bar.index && bar.index < sold.indexOf('>Sold<'));
  // In stock: on the tile's bottom edge, as before.
  assert.match(swatch(html, 'b'), /<span data-swatch-veneer="true" class="absolute inset-x-0 bottom-0 /);
});

test('server card and live card print the same new strip', () => {
  for (const list of [NUMBER, [colour('a', 4), colour('b', 4.5, thick), colour('gone', 4, { ...out, ...thick })]]) {
    const live = strip(CollectionCard, ...list);
    assert.equal(phoneLinks(live).length, 1);
    assert.match(live, /<span class="block">Sold<\/span>/);
    assert.equal(strip(CollectionCardStatic, ...list), live);
  }
});
