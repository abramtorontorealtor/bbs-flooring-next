// The grid toolbar on a phone (Jan 2 2027). Run: npm test.
// A phone had '65 · 550 colours', an unnamed Filters icon and five sort chips running off the edge. Now row 1 is
// search + a named Filters button, row 2 one Sort control + the count in words. From sm up nothing changed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register('./fixtures/jsx-hooks.mjs', import.meta.url);
const React = (await import('react')).default;
const { renderToStaticMarkup } = await import('react-dom/server');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const { mount } = await import('./fixtures/drive-form.mjs');
const { default: ProductToolbar } = await import('@/components/ProductToolbar');
const { default: ClearanceClient } = await import('@/components/ClearanceClient');

const h = React.createElement;
const none = () => {};
const toolbar = (collectionCount, resultCount, over = {}) => renderToStaticMarkup(h(ProductToolbar, {
  filters: { search: '', sortBy: 'recommended' }, onFilterChange: none, onSortChange: none, onViewModeChange: none,
  collectionCount, resultCount, ...over,
}));
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const count = (html, piece) => html.split(piece).length - 1;
const CHIPS = ['Recommended', 'Price ↑', 'Price ↓', 'Newest', 'A-Z'];

// The phone row and the chips row are the toolbar's last two blocks: each is found by the class that shows or hides it.
function rows(html) {
  const phone = /<div class="[^"]*\bsm:hidden\b[^"]*">(?=<button[^>]*aria-label="Sort")/.exec(html);
  assert.ok(phone, 'a block for phones only holds the Sort control');
  const chips = /<div class="hidden [^"]*\bsm:flex\b[^"]*">(?=<span[^>]*>Sort:)/.exec(html);
  assert.ok(chips, 'the chips are in a block hidden below sm');
  assert.ok(phone.index < chips.index);
  return { above: html.slice(0, phone.index), phone: html.slice(phone.index, chips.index), chips: html.slice(chips.index) };
}
const lines = (html) => [...rows(html).phone.matchAll(/<span class="block">(.*?)<\/span>/g)].map((m) => m[1]);
// The counts of row 1: the desktop one (from md) and the short one (sm to md).
const wide = (html) => text(/<span class="hidden md:block[^"]*">.*?<\/span>/.exec(html)[0]);
const middle = (html) => /<span class="([^"]*\bmd:hidden\b[^"]*)">(.*?)<\/span>/.exec(html);

test('a phone reads the count in words; search, Filters and its sheet are there once', () => {
  const html = toolbar(65, 550);
  assert.deepEqual(lines(html), ['65 collections', '550 colours']);
  assert.equal(count(html, '<input'), 1);
  assert.equal(count(html, 'aria-label="Filters"'), 1);
  assert.equal(count(html, 'aria-haspopup="dialog"'), 1);
  const filters = /<button[^>]*aria-label="Filters".*?<\/button>/s.exec(html)[0];
  assert.equal(text(filters), 'Filters');
  assert.match(filters, /<span>Filters<\/span>/); // no class that hides the word
  assert.match(filters, /\bw-24\b/);
});

test('one Sort control for a phone, its chosen label in the server HTML; the five chips stay from sm up', () => {
  for (const [sortBy, label] of [['recommended', 'Recommended'], ['price_low', 'Price ↑'], ['not-a-sort', 'Recommended']]) {
    const html = toolbar(65, 550, { filters: { search: '', sortBy } });
    const { phone, chips } = rows(html);
    assert.equal(count(html, 'aria-label="Sort"'), 1);
    const trigger = /<button[^>]*aria-label="Sort".*?<\/button>/s.exec(phone)[0];
    assert.match(trigger, /role="combobox"/);
    assert.equal(text(trigger), `Sort: ${label}`);
    assert.deepEqual([...chips.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => m[1]), CHIPS);
    assert.equal(count(phone, '<button'), 1);
  }
});

test('the words: one, none, a list without groups; the counts from sm up are as they were', () => {
  for (const [collections, results, phone, desktop, short] of [
    [65, 550, ['65 collections', '550 colours'], '65 collections · 550 colours', '65 · 550 colours'],
    [1, 18, ['1 collection', '18 colours'], '1 collections · 18 colours', '1 · 18 colours'],
    [0, 1, ['1 result'], '1 products', '1'],
    [1, 1, ['1 result'], '1 products', '1'],
    [0, 0, ['0 results'], '0 products', '0'],
    [0, 7, ['7 products'], '7 products', '7'],
  ]) {
    const html = toolbar(collections, results);
    assert.deepEqual(lines(html), phone);
    assert.equal(wide(html), desktop);
    const [, cls, words] = middle(html);
    assert.equal(words, short);
    assert.match(cls, /(^| )hidden .*\bsm:block\b/); // not on a phone: row 2 has it
  }
});

const floor = (i, collection, over = {}) => ({
  id: `p${i}`, slug: `oak-${i}`, name: `Oak ${i}`, sku: `OAK-${i}`, brand: 'Northernest', category: 'vinyl', image_url: '/oak.jpg',
  price_per_sqft: 3.99, sale_price_per_sqft: 2.99, starting_price: null, has_variants: false, variant_count: 0, is_on_sale: true,
  is_clearance: true, hide_price: false, in_stock: true, collection, is_variant: false, ...over,
});
const FLOORS = [floor(1, 'A'), floor(2, 'A'), floor(3, 'A'), floor(4, 'B'), floor(5, 'B')];

test("/clearance: 'on clearance' in the phone count, the desktop toolbar as it was, the sentence under it not on a phone", () => {
  globalThis.__testUser = null;
  const html = renderToStaticMarkup(h(QueryClientProvider, { client: new QueryClient() }, h(ClearanceClient, { initialProducts: FLOORS })));
  assert.deepEqual(lines(html), ['2 collections', '5 colours on clearance']);
  assert.equal(wide(html), '5 products');
  assert.equal(middle(html)[2], '5');
  const sentence = [...html.matchAll(/<p class="([^"]*)">([^<]*)<\/p>/g)].filter((m) => /colours? on clearance$/.test(m[2]));
  assert.deepEqual(sentence.map((m) => m[2]), ['2 collections · 5 colours on clearance']);
  assert.match(sentence[0][1], /\bmax-sm:hidden\b/);
});

test("/clearance with a category on: the bubble has its number and 'Clear category filter' shows at every width", () => {
  const page = mount(ClearanceClient, { props: { initialProducts: FLOORS } });
  const bar = () => page.find((p) => p.onFilterSheetOpenChange);
  assert.equal(bar().activeFilterCount, 0);
  bar().onFilterChange({ ...bar().filters, category: 'Vinyl' });
  assert.equal(bar().activeFilterCount, 1);
  const clear = page.find((p, el) => el.type === 'button' && [p.children].flat().includes('Clear category filter'));
  assert.doesNotMatch(clear.className, /hidden/);
  clear.onClick();
  assert.equal(bar().activeFilterCount, 0);
});
