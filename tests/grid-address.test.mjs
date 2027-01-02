// The grids and the page address, from the real ProductsClient and CategoryFilterGrid: an address the
// site wrote is read back to the same ticks (a value may have commas of its own); an arrival writes the
// address once at most, never through the router (that reloaded /products); a campaign in the address is
// never touched; and the address is the screen whenever the shopper leaves. No browser, a clock of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

const stub = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
register('./fixtures/jsx-hooks.mjs', import.meta.url);
register(stub(`const STUBS = ${JSON.stringify({
  'next/navigation': stub('export const useSearchParams = () => globalThis.__page.params; export const usePathname = () => globalThis.__page.path; export const useRouter = () => globalThis.__page.router;'),
  '@tanstack/react-query': stub('const none = []; export const useQuery = ({ initialData }) => ({ data: initialData || globalThis.__page.fetched || (globalThis.__page.loading ? undefined : none), isLoading: false });'),
  '@/lib/trade/use-trade-prices': stub('const trade = { card: () => null }; export const useTradePrices = () => trade;'),
  '@/components/analytics': stub('export const Analytics = { trackViewItemList: (list) => globalThis.__page.lists.push(list.length) };'),
  '@/lib/base44-compat': stub('export const entities = {};'),
})}; export const resolve = (s, ctx, next) => (STUBS[s] && /\\/(ProductsClient|CategoryFilterGrid)\\.jsx$/.test(ctx.parentURL || '') ? { url: STUBS[s], shortCircuit: true } : next(s, ctx));`));
const { mount } = await import('./fixtures/drive-form.mjs');
const ProductsClient = (await import('@/components/ProductsClient')).default;
const CategoryFilterGrid = (await import('@/components/CategoryFilterGrid')).default;
const { PRODUCTS_PARAMS, CATEGORY_PARAMS } = await import('@/lib/grid-address');

const roads = new EventTarget(); // what the browser tells the page: a click, Back, a hidden tab
globalThis.addEventListener = roads.addEventListener.bind(roads);
const tell = (type, more = {}) => roads.dispatchEvent(Object.assign(new Event(type), more));
const tapOn = (link) => { const e = new Event('click'); Object.defineProperty(e, 'target', { value: { closest: (s) => (link && s === 'a[href]' ? {} : null) } }); roads.dispatchEvent(e); };

const BONA = 'BONA UV Lacquer, Ultra-Matte, Wire-Brushed';
const EIR = 'Embossed (EIR), Medium Gloss';
let n = 0;
const floor = (more) => ({ id: `p${(n += 1)}`, name: `Floor ${n}`, slug: `floor-${n}`, image_url: 'x', category: 'engineered_hardwood', brand: 'Vidar', collection: `C${n}`, price_per_sqft: 8.49, ...more });
const FLOORS = [
  floor({ finish: BONA, colour: 'Ash' }), floor({ finish: BONA, colour: 'Ash, Light' }), floor({ finish: 'Wire Brushed', is_on_sale: true }),
  floor({ finish: 'Smooth', category: 'vinyl', price_per_sqft: 4.19, is_waterproof: true, is_on_sale: true, wear_layer: '20mil', brand: 'Acme, Inc.' }),
  floor({ finish: EIR, category: 'laminate', price_per_sqft: 2.99 }),
];

let clock = Date.now();
const timed = new WeakSet();

/** Opens a grid on an address: what it drew, every address write, every router call, every view_item_list. `tab` = the tab's storage, from an earlier visit. */
function arrive(t, path, query = '', { saved, products = FLOORS, loading = false, tab } = {}) {
  if (!timed.has(t)) { timed.add(t); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: (clock += 3600000) }); }
  const wait = (ms) => { for (let left = ms; left > 0; left -= 20) t.mock.timers.tick(Math.min(20, left)); }; // in steps: a timer sees its own moment, not the end of the wait
  wait(5000);
  const page = { path, params: null, lists: [], routed: [], writes: [], quiet: 0, router: null, loading };
  const at = (q) => { page.params = new URLSearchParams(q); globalThis.location = { pathname: path, search: q ? `?${q}` : '', href: `https://bbsflooring.ca${path}${q ? `?${q}` : ''}`, protocol: 'https:' }; };
  page.router = { push: (u) => page.routed.push(['push', u]), replace: (u) => page.routed.push(['replace', u]) };
  at(query);
  const isProducts = path === '/products';
  const store = tab || new Map(saved ? [[isProducts ? 'products_filters_v2' : 'test_filters_v2', JSON.stringify(saved)]] : []);
  globalThis.__page = page;
  globalThis.sessionStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  globalThis.window = globalThis;
  globalThis.scrollTo = () => {};
  // as Next patches it: a write with Next's own state in it is not told to Next (useSearchParams stays)
  globalThis.history = { state: { __NA: true }, replaceState: (state, _t, url) => { page.writes.push(url); const before = page.params; at(url.split('?')[1] || ''); if (state?.__NA) { page.quiet += 1; page.params = before; } else { assert.equal(state, null); if (page.slow) { page.late = page.params; page.params = before; } else grid.renderAgain?.(); } } };
  t.after(() => { delete globalThis.window; delete globalThis.__page; });
  let grid = {};
  const made = mount(isProducts ? ProductsClient : CategoryFilterGrid, { props: { initialProducts: products, categoryFilter: () => true, sessionKey: 'test', queryKey: 'test' } });
  made.find(() => true);
  grid = made; // from here on a write is followed by a render, as Next does
  grid.renderAgain();
  const text = (el) => [el.children].flat(Infinity).filter((c) => typeof c === 'string').join('');
  return {
    page, grid, store, at, wait,
    here: () => location.pathname + location.search,
    press: (match) => { grid.find((p) => p.onClick && match(p)).onClick(); grid.renderAgain(); wait(400); },
    slide: (top) => { grid.find((p) => p.onValueChange && p.step === 0.5).onValueChange([0, top]); grid.renderAgain(); },
    type: (search) => { const bar = grid.find((p) => p.onFilterChange); bar.onFilterChange({ ...bar.filters, search }); grid.renderAgain(); },
    typed: () => grid.find((p) => p.onFilterChange).filters.search,
    ticked: (title) => { const s = grid.find((p) => p.title === title); return s.children.props.selected; },
    tick: (title, value) => { const s = grid.find((p) => p.title === title).children.props; s.onChange([...s.selected, value]); grid.renderAgain(); wait(400); },
    untick: (title, value) => { const s = grid.find((p) => p.title === title).children.props; s.onChange(s.selected.filter((v) => v !== value)); grid.renderAgain(); wait(400); },
    pills: () => { const out = []; grid.has((p) => { if (p.onClick && /text-link pl-2/.test(p.className || '')) out.push(text(p)); return false; }); return out; },
    shown: () => grid.find((p) => 'resultCount' in p).resultCount,
  };
}
const q = (o) => new URLSearchParams(o).toString();
const isPill = (p) => /text-link pl-2/.test(p.className || '');
const isClearAll = (p) => p.children === 'Clear all';

// ── Reading the address ──
for (const path of ['/products', '/vidar-flooring']) {
  test(`${path}: reload, cold arrival or Back on a comma finish shows its floors, one pill, one box, no address write`, (t) => {
    const g = arrive(t, path);
    g.tick('Finish', BONA);
    assert.deepEqual([g.shown(), g.pills(), g.ticked('Finish')], [2, [BONA], [BONA]]);
    assert.deepEqual(g.page.writes, [`${path}?finish=BONA+UV+Lacquer%2C+Ultra-Matte%2C+Wire-Brushed`]);
    const again = arrive(t, path, g.page.writes[0].split('?')[1]);
    assert.deepEqual([again.shown(), again.pills(), again.ticked('Finish'), again.page.writes], [2, [BONA], [BONA], []]);
    const two = arrive(t, path, q({ finish: `Smooth,${BONA}` }));
    assert.deepEqual([two.shown(), two.pills(), two.page.writes], [3, ['Smooth', BONA], []]);
  });

  test(`${path}: a finish nobody has still shows no floors and its own pills`, (t) => {
    const g = arrive(t, path, q({ finish: 'Foo, Bar' }));
    assert.deepEqual([g.shown(), g.pills(), g.page.writes], [0, ['Foo', ' Bar'], []]);
  });

  test(`${path}: when the floors come after the page, the choices are read again against them`, (t) => {
    const g = arrive(t, path, q({ finish: BONA }), { products: [], loading: true });
    assert.deepEqual(g.pills(), ['BONA UV Lacquer', ' Ultra-Matte', ' Wire-Brushed']);
    g.page.fetched = FLOORS;
    g.grid.renderAgain(); g.grid.renderAgain();
    assert.deepEqual([g.pills(), g.ticked('Finish'), g.page.writes], [[BONA], [BONA], []]);
  });
}

// ── Writing the address ──
const SAVED = { category: 'all', search: '', priceRange: [0, 50], isOnSale: true, isWaterproof: false, isNewArrival: false, isClearance: false, brands: [], species: [], widths: [], thicknesses: [], finishes: [], grades: [], wearLayers: [], acRatings: [], sortBy: 'recommended' };

test('/products: an arrival writes the address once at most, never through the router, and sends one view_item_list', (t) => {
  const cases = [
    ['priceMax=60&sale=true', '/products?sale=true'], ['waterproof=true&category=vinyl', '/products?category=vinyl&waterproof=true'],
    ['category=vinyl&waterproof=true&sort=recommended', '/products?category=vinyl&waterproof=true'],
    ['', null], ['sale=true', null], ['category=vinyl', null], ['priceMax=5', null], ['finish=Smooth', null],
    // an address that asks for nothing stays as it came
    ['utm_source=google&utm_medium=organic', null], ['sort=recommended', null], ['priceMax=60', null],
  ];
  for (const [from, to] of cases) {
    const { page } = arrive(t, '/products', from);
    assert.deepEqual([page.writes, page.routed, page.lists.length], [to ? [to] : [], [], 1], from || 'plain');
  }
  const saved = arrive(t, '/products', '', { saved: SAVED }).page;
  assert.deepEqual([saved.writes, saved.routed, saved.lists], [['/products?sale=true'], [], [2]]);
});

test('a brand or category page: the same, one write at most and no router', (t) => {
  for (const [from, to] of [['waterproof=true&sale=true', '/vinyl?sale=true&waterproof=true'], ['', null], ['utm_source=google', null], ['sale=true', null]]) {
    const { page } = arrive(t, '/vinyl', from);
    assert.deepEqual([page.writes, page.routed, page.lists.length], [to ? [to] : [], [], 1], from || 'plain');
  }
});

for (const path of ['/products', '/vinyl']) {
  test(`${path}: every tick and every clear is one address write, none through the router`, (t) => {
    const g = arrive(t, path, 'sale=true&finish=Smooth');
    g.tick('Finish', 'Wire Brushed');
    g.press(isPill); // the 'On Sale' pill
    g.press(isClearAll);
    assert.deepEqual(g.page.writes, [`${path}?sale=true&finish=Smooth%2CWire+Brushed`, `${path}?finish=Smooth%2CWire+Brushed`, path]);
    assert.deepEqual([g.page.routed, g.pills(), g.shown()], [[], [], FLOORS.length]);
  });
}

test('/products: a search is taken off with one write, the rest of the address stays', (t) => {
  const g = arrive(t, '/products', 'search=floor&sale=true');
  g.press(isPill);
  assert.deepEqual([g.page.writes, g.page.routed, g.pills()], [['/products?sale=true'], [], ['On Sale']]);
});

test('the written address ticks two brands with a bare comma between them, on both grids', (t) => {
  for (const path of ['/products', '/vinyl']) {
    const g = arrive(t, path);
    g.tick('Brand', 'Vidar'); g.tick('Brand', 'Acme, Inc.');
    assert.equal(g.page.writes.at(-1), `${path}?brand=Vidar%2CAcme%2C+Inc.`);
    assert.deepEqual(arrive(t, path, g.page.writes.at(-1).split('?')[1]).ticked('Brand'), ['Vidar', 'Acme, Inc.']);
  }
});

// ── A campaign in the address (Jan 1 2027: the grid took it off before Google had read it) ──
const ADS = 'utm_source=google&utm_medium=cpc&utm_campaign=test';

test('the grid owns the names it reads and no other', () => {
  for (const [file, owned] of [['ProductsClient', PRODUCTS_PARAMS], ['CategoryFilterGrid', CATEGORY_PARAMS]]) {
    const code = readFileSync(new URL(`../components/${file}.jsx`, import.meta.url), 'utf8');
    const names = (re) => [...new Set([...code.matchAll(re)].map((m) => m[1]))].sort();
    assert.deepEqual(names(/(?:\bp|asked\.get)\('(\w+)'\)/g), [...owned].sort(), `${file} reads`);
    assert.deepEqual(names(/params\.set\('(\w+)'/g).filter((n) => !(file === 'CategoryFilterGrid' && n === 'category')), [...owned].sort(), `${file} writes`);
  }
});

test('a campaign link arrives untouched: nothing is written when every filter in it is already right', (t) => {
  for (const [path, query, floors] of [
    ['/products', `${ADS}&category=vinyl&waterproof=true`, 1], ['/products', `waterproof=true&${ADS}&category=vinyl`, 1],
    ['/vinyl', 'gclid=TESTCLICK123&finish=Smooth', 1], ['/products', 'utm_source=facebook&utm_medium=social&fbclid=TESTFB&sale=true', 2],
    ['/engineered-hardwood', `finish=${encodeURIComponent(BONA)}&utm_campaign=x`, 2], ['/products', 'finish=SMOOTH&gbraid=1', 1],
    ['/products', ADS, 5], ['/vinyl', '_gl=1*ab*cd&wbraid=x', 5], ['/products', 'utm_source=a&sort=recommended', 5],
  ]) {
    const g = arrive(t, path, query); g.wait(1000);
    assert.deepEqual([g.page.writes, g.here(), g.shown(), g.page.lists.length], [[], `${path}?${query}`, floors, 1], path + query);
  }
});

test('whatever the grid does not own stays in its place, character for character, through every later write', (t) => {
  for (const path of ['/products', '/vinyl']) {
    const g = arrive(t, path, 'utm_term=wide%20plank&sale=true&_gl=1*a.b*~c&msclkid=A%2fb&x[]=1&x[]=2');
    g.tick('Finish', 'Smooth');
    assert.equal(g.here(), `${path}?utm_term=wide%20plank&sale=true&_gl=1*a.b*~c&msclkid=A%2fb&x[]=1&x[]=2&finish=Smooth`);
    g.press(isPill); // On Sale off
    assert.equal(g.here(), `${path}?utm_term=wide%20plank&finish=Smooth&_gl=1*a.b*~c&msclkid=A%2fb&x[]=1&x[]=2`);
    g.tick('Finish', 'Wire Brushed'); g.press(isClearAll);
    assert.equal(g.here(), `${path}?utm_term=wide%20plank&_gl=1*a.b*~c&msclkid=A%2fb&x[]=1&x[]=2`);
  }
  const over = arrive(t, '/products', 'fbclid=F&priceMax=60&utm_source=fb&sale=true');
  assert.deepEqual(over.page.writes, ['/products?fbclid=F&sale=true&utm_source=fb'], 'a price over the ceiling goes, the campaign stays');
  assert.deepEqual(arrive(t, '/products', ADS, { saved: SAVED }).page.writes, [`/products?${ADS}&sale=true`], 'a choice kept in the tab');
  assert.deepEqual(arrive(t, '/products', 'colour=Ash&sale=true').page.writes, [], 'a name only the other grid reads');
});

// ── The address is the screen ──
const DEAR = [...FLOORS, floor({ price_per_sqft: 50 })];

/** Every address change Safari would count (ours and the one Next adds), at most in any 10 seconds. */
function mostIn10s(times) { return Math.max(...times.map((from) => times.filter((at) => at >= from && at < from + 10000).length)) * 2; }

test('a slider dragged without a pause: the address is never 400 ms behind and Safari counts under 100 changes in 10 seconds', (t) => {
  const g = arrive(t, '/products', '', { products: DEAR });
  const shownAt = new Map(); const times = []; let seen = 0;
  for (let i = 0; i < 400; i += 1) { // 12 seconds, a step every 30 ms
    const top = 1 + (i % 48);
    g.slide(top); shownAt.set(i, `/products?priceMax=${top}`);
    while (seen < g.page.writes.length) { times.push(Date.now()); seen += 1; }
    const behind = [...Array(14).keys()].findIndex((k) => i < k || shownAt.get(i - k) === g.here());
    assert.ok(i < 14 || behind >= 0, `step ${i}: the address is older than 400 ms`);
    g.wait(30);
  }
  assert.ok(mostIn10s(times) <= 70, `${mostIn10s(times)} changes in 10 seconds`);
  g.wait(300);
  assert.equal(g.here(), shownAt.get(399));
});

test('on a Safari that counts over 30 seconds (16 and older) the writes are further apart, and nothing is lost on leaving', async (t) => {
  const old = await gridAddressIn('safari 16, a long drag', { union: false, navigator: { vendor: 'Apple Computer, Inc.' } });
  const g = arrive(t, '/products'); const times = [];
  for (let i = 0; i < 1800; i += 1) { const n = g.page.writes.length; old.syncAddress('/products', PRODUCTS_PARAMS, `priceMax=${i}`, { products: FLOORS }); g.wait(20); if (g.page.writes.length > n) times.push(Date.now()); }
  const most = Math.max(...times.map((from) => times.filter((at) => at >= from && at < from + 30000).length)) * 2;
  assert.ok(most > 60 && most < 90, `${most} changes in 30 seconds`);
  tapOn(true);
  assert.equal(g.here(), '/products?priceMax=1799');
});

/** lib/grid-address.js as another browser loads it: has it Safari 17's Set.union, and what does it say its maker is? */
async function gridAddressIn(browser, { union, navigator }) {
  const was = { union: Object.getOwnPropertyDescriptor(Set.prototype, 'union'), navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator') };
  const put = (on, key, value) => (value ? Object.defineProperty(on, key, { ...value, configurable: true }) : delete on[key]);
  put(Set.prototype, 'union', union ? { value: () => {} } : null);
  put(globalThis, 'navigator', { value: navigator });
  try { return await import(new URL(`../lib/grid-address.js?${encodeURIComponent(browser)}`, import.meta.url).href); } finally { put(Set.prototype, 'union', was.union); put(globalThis, 'navigator', was.navigator); }
}

for (const [browser, pace, is] of [
  ['Safari 17 and newer', 300, { union: true, navigator: { vendor: 'Apple Computer, Inc.' } }],
  ['Safari 16 and older, and every other browser on such an iPhone', 700, { union: false, navigator: { vendor: 'Apple Computer, Inc.' } }],
  ['a Chrome, Edge or Android browser from before Set.union', 300, { union: false, navigator: { vendor: 'Google Inc.' } }],
  ['a Firefox from before Set.union', 300, { union: false, navigator: { vendor: '' } }],
  ['a browser that does not say who made it (cannot tell)', 700, { union: false, navigator: {} }],
  ['a browser that says nothing at all (cannot tell)', 700, { union: false, navigator: undefined }],
  ['a browser that answers with nothing (cannot tell)', 700, { union: false, navigator: { vendor: null } }],
  ['a browser that does not say who made it, but has Set.union', 300, { union: true, navigator: {} }],
]) {
  test(`the pace in ${browser}: one address write in ${pace} ms`, async (t) => {
    const { syncAddress } = await gridAddressIn(browser, is);
    const g = arrive(t, '/products');
    for (const top of [1, 2]) syncAddress('/products', PRODUCTS_PARAMS, `priceMax=${top}`, { products: FLOORS });
    g.wait(pace - 20);
    assert.deepEqual(g.page.writes, ['/products?priceMax=1']);
    g.wait(20);
    assert.deepEqual(g.page.writes, ['/products?priceMax=1', '/products?priceMax=2']);
  });
}

for (const [road, leave] of [['a floor is tapped', () => tapOn(true)], ['Enter in the search box', () => tell('keydown', { key: 'Enter' })], ['the tab is hidden', () => tell('visibilitychange')], ['the page is closed or reloaded', () => tell('pagehide')]]) {
  test(`what still waits is written first when ${road}`, (t) => {
    const g = arrive(t, '/products', ADS, { products: DEAR });
    g.slide(20); g.slide(30); g.slide(40);
    assert.equal(g.here(), `/products?${ADS}&priceMax=20`);
    leave();
    assert.equal(g.here(), `/products?${ADS}&priceMax=40`);
    const n = g.page.writes.length; g.wait(2000);
    assert.equal(g.page.writes.length, n, 'and once only');
  });
}

test('only a link counts as leaving: quick taps on boxes do not get round the pace', (t) => {
  const g = arrive(t, '/products', '', { products: DEAR });
  for (let i = 0; i < 60; i += 1) { g.slide(10 + i / 2); tapOn(false); tell('keydown', { key: 'ArrowRight' }); }
  assert.equal(g.page.writes.length, 1);
});

test('a write after a tap on a link is not told to Next, which would call the next page off; once the shopper touches the page again it is', (t) => {
  const g = arrive(t, '/products', '', { products: DEAR });
  tapOn(true); g.slide(20);
  assert.deepEqual([g.here(), g.page.quiet], ['/products?priceMax=20', 1]);
  g.wait(3000); g.slide(25);
  assert.deepEqual([g.here(), g.page.quiet], ['/products?priceMax=25', 2], 'however slow the phone is');
  g.wait(400); tell('pointerdown'); g.slide(30);
  assert.deepEqual([g.here(), g.page.quiet], ['/products?priceMax=30', 2]);
  tapOn(true); g.at(''); tell('popstate');
  assert.deepEqual(arrive(t, '/products', 'priceMax=30', { products: DEAR }).page.quiet, 0);
  g.at('priceMax=30'); tapOn(true); g.at('x=1'); tell('popstate');
  assert.equal(arrive(t, '/products', 'priceMax=60&waterproof=true').page.quiet, 0, 'back on the page a link was tapped on');
  assert.deepEqual([arrive(t, '/vinyl', 'waterproof=true&sale=true').page].map((p) => [p.writes, p.quiet]), [[['/vinyl?sale=true&waterproof=true'], 0]], 'the next page writes as always');
});

for (const path of ['/products', '/vinyl']) {
  const change = (g, value) => { const s = g.grid.find((p) => p.title === 'Finish').children.props; s.onChange(value); g.grid.renderAgain(); };

  test(`${path}: a write replaced by a newer one never lands`, (t) => {
    const g = arrive(t, path);
    change(g, ['Smooth']); change(g, ['Smooth', BONA]); change(g, ['Wire Brushed']); g.wait(2000);
    assert.deepEqual(g.page.writes, [`${path}?finish=Smooth`, `${path}?finish=Wire+Brushed`]);
    change(g, ['Smooth']); change(g, []); change(g, ['Smooth']); g.wait(2000); // there and back inside the gap
    assert.deepEqual(g.page.writes.slice(2), [`${path}?finish=Smooth`]);
  });

  test(`${path}: Back or a reload faster than the last write: the shopper returns to the floors he left, and the address says them`, (t) => {
    for (const away of [(g) => { g.at('elsewhere=1'); tell('popstate'); }, (g) => { g.at('elsewhere=1'); g.wait(400); }, (g) => { const { replaceState } = history; history.replaceState = () => {}; tell('pagehide'); history.replaceState = replaceState; }]) {
      const g = arrive(t, path, ADS);
      change(g, ['Smooth', BONA]); change(g, [BONA]); // the second one waits
      const stale = location.search.slice(1); away(g);
      const back = arrive(t, path, stale, { tab: g.store });
      assert.deepEqual([back.ticked('Finish'), back.here(), back.page.lists.length], [[BONA], `${path}?${ADS}&finish=BONA+UV+Lacquer%2C+Ultra-Matte%2C+Wire-Brushed`, 1]);
      const again = arrive(t, path, stale, { tab: new Map([...g.store].filter(([k]) => k === 'bbs_grid_left')) });
      assert.deepEqual([again.ticked('Finish'), again.page.writes], [['Smooth', BONA], []], 'the note is used once');
    }
  });

  test(`${path}: left with everything taken off, the shopper does not return to an old filter`, (t) => {
    const g = arrive(t, path);
    change(g, ['Smooth']); change(g, []);
    assert.equal(g.here(), `${path}?finish=Smooth`);
    g.at('elsewhere=1'); tell('popstate');
    const back = arrive(t, path, 'finish=Smooth', { tab: g.store });
    assert.deepEqual([back.pills(), back.shown(), back.page.writes], [[], FLOORS.length, [path]]);
  });
}

test('a write that lands while a reload is already under way is not lost; one from before it changes nothing', async (t) => {
  const g = arrive(t, '/products', '', { products: DEAR });
  g.slide(20); g.slide(30);
  const stale = g.here(); const asked = Date.now() + 1; // the browser asks the server for this address now
  g.wait(1000);
  assert.equal(g.here(), '/products?priceMax=30');
  g.at(stale.split('?')[1]);
  const next = await import(new URL('../lib/grid-address.js?reloaded', import.meta.url).href); // the page that comes back
  const real = globalThis.performance;
  const reads = (since) => { globalThis.performance = { now: () => Date.now() - since }; try { return next.readAddress(g.page.params).get('priceMax'); } finally { globalThis.performance = real; } };
  assert.deepEqual([reads(asked), reads(asked + 500), reads(asked + 9000)], ['30', '30', '20']);
});

test('two writes that land while a reload is under way: the page that comes back shows the last one', async (t) => {
  const g = arrive(t, '/products', '', { products: DEAR });
  g.slide(20); g.wait(5000);
  const stale = g.here(); const asked = Date.now(); // a slow answer: the shopper still has the old page in his hands
  g.slide(30); g.wait(400); g.slide(40); g.slide(45); g.wait(600);
  assert.equal(g.here(), '/products?priceMax=45');
  g.at(stale.split('?')[1]);
  const next = await import(new URL('../lib/grid-address.js?reloaded twice', import.meta.url).href);
  const real = globalThis.performance; globalThis.performance = { now: () => Date.now() - asked };
  const asks = () => next.readAddress(g.page.params).get('priceMax');
  try { assert.equal(asks(), '45'); g.at('priceMax=45'); assert.equal(asks(), '45'); g.at('priceMax=12'); assert.equal(asks(), '12', 'an address nobody left behind is read as it is'); } finally { globalThis.performance = real; }
});

test('/products: letters typed faster than the address follows are not taken back; a search from the header still counts', (t) => {
  const g = arrive(t, '/products');
  for (const text of ['f', 'fl', 'flo', 'floor 1']) { g.type(text); g.wait(60); assert.equal(g.typed(), text); }
  g.wait(400);
  assert.deepEqual([g.typed(), g.here()], ['floor 1', '/products?search=floor+1']);
  g.wait(1000);
  g.page.slow = true; // Next hands on a new address a moment later, when the shopper is two letters further
  g.type('a'); g.type('ab'); g.type('abc'); g.page.params = g.page.late; g.grid.renderAgain();
  assert.equal(g.typed(), 'abc');
  g.page.slow = false; g.wait(400);
  assert.equal(g.here(), '/products?search=abc');
  for (const text of ['floor 2', 'floor 1']) { g.at(q({ search: text })); g.grid.renderAgain(); assert.equal(g.typed(), text); }
});

test("/products: 'Clear all' from a cheaper tab leaves no price behind: every floor, no pill, a bare address", (t) => {
  for (const [from, to] of [['category=vinyl&sale=true&waterproof=true', '/products'], [`category=vinyl&${ADS}&sale=true&priceMin=2`, `/products?${ADS}`]]) {
    const g = arrive(t, '/products', from);
    g.press(isClearAll);
    assert.deepEqual([g.here(), g.shown(), g.pills()], [to, FLOORS.length, []]);
    const again = arrive(t, '/products', to.split('?')[1], { tab: g.store });
    assert.deepEqual([again.shown(), again.pills(), again.page.writes], [FLOORS.length, [], []]);
  }
});

// ── Tabs: a price limit the shopper did not set never survives a tab change ──
const tab = (g, name) => g.press((p) => p.onClick && [p.children].flat(Infinity).includes(name) && /shrink-0/.test(p.className || ''));
const sideTab = (g, name) => g.press((p) => /w-full text-left/.test(p.className || '') && p.children?.[0]?.props?.children === name);
const top = (g) => g.grid.find((p) => p.onValueChange && p.step === 0.5);

for (const [what, go] of [['the tab row', tab], ['the filter panel', sideTab]]) {
  test(`/products, ${what}: from a cheaper tab to 'All Flooring' with no price set: every floor, no price pill, a bare address, the campaign stays`, (t) => {
    for (const [query, bare] of [['', '/products'], [ADS, `/products?${ADS}`]]) {
      const g = arrive(t, '/products', query);
      go(g, 'Vinyl / LVP');
      assert.deepEqual([g.here(), g.shown(), g.pills()], [`${bare}${query ? '&' : '?'}category=vinyl`, 1, ['Vinyl / LVP']]);
      go(g, 'All Flooring');
      assert.deepEqual([g.here(), g.shown(), g.pills(), top(g).value], [bare, FLOORS.length, [], [0, 9]]);
      go(g, 'Laminate'); go(g, 'Engineered Hardwood');
      assert.deepEqual([g.shown(), g.pills(), top(g).value], [3, ['Engineered Hardwood'], [0, 9]], 'tab to dearer tab');
    }
    const g = arrive(t, '/products', 'category=vinyl&priceMax=5');
    go(g, 'All Flooring');
    assert.deepEqual([g.here(), g.shown()], ['/products', FLOORS.length], 'a limit at the top of the tab is no limit');
  });
}

test("/products: the tab's own pill taken off is the same as a tap on 'All Flooring'", (t) => {
  const g = arrive(t, '/products', 'category=vinyl');
  g.press(isPill);
  assert.deepEqual([g.here(), g.shown(), g.pills()], ['/products', FLOORS.length, []]);
});

test('/products: a price the shopper set under the top goes with him to any tab, and so does a lowest price', (t) => {
  const g = arrive(t, '/products', 'category=vinyl');
  g.slide(4.5); g.wait(400); tab(g, 'All Flooring');
  assert.deepEqual([g.here(), g.shown(), g.pills()], ['/products?priceMax=4.5', 2, ['C$0–C$4.5 /sq ft']]);
  const low = arrive(t, '/products', 'category=vinyl&priceMin=4');
  tab(low, 'All Flooring');
  assert.deepEqual([low.here(), low.shown(), top(low).value], ['/products?priceMin=4', 4, [4, 9]]);
  // over the next tab's ceiling it becomes that tab's top, as before; from there it is no limit any more
  const over = arrive(t, '/products', 'priceMax=7');
  tab(over, 'Vinyl / LVP');
  assert.deepEqual([over.here(), over.pills(), top(over).value], ['/products?category=vinyl', ['Vinyl / LVP'], [0, 5]]);
  tab(over, 'All Flooring');
  assert.deepEqual([over.here(), over.shown()], ['/products', FLOORS.length]);
});

test('/products: the number on an AC box is the number of floors its tick returns', (t) => {
  const rows = [floor({ category: 'laminate', ac_rating: 'AC5' }), floor({ category: 'vinyl', ac_rating: 'AC5' }), floor({ category: 'laminate', ac_rating: 'AC4' })];
  const g = arrive(t, '/products', '', { products: rows });
  const box = g.grid.find((p) => p.title === 'AC Rating').children.props.options.find((o) => o.value === 'AC5');
  g.tick('AC Rating', 'AC5');
  assert.deepEqual([box.count, g.shown()], [2, 2]);
});

test('an address with another spelling ticks the one box, shows one pill and is left as typed', (t) => {
  const rows = [floor({ category: 'vinyl', thickness: '8.0mm', wear_layer: '0.5mm' }), floor({ category: 'vinyl', thickness: '8mm (6+2mm IXPE underpad)', wear_layer: '20mil' }), floor({ category: 'vinyl', thickness: '6mm' })];
  for (const path of ['/products', '/vinyl']) {
    for (const from of ['thickness=8.0MM', 'thickness=8.0mm%20', 'thickness=8mm+(6%2B2mm+IXPE+underpad),8.0mm']) {
      const g = arrive(t, path, from, { products: rows });
      assert.deepEqual([g.shown(), g.pills(), g.ticked('Thickness'), g.page.writes], [2, ['8mm'], ['8mm'], []], path + from);
    }
  }
  const g = arrive(t, '/products', 'wearLayer=0.5mm', { products: rows });
  assert.deepEqual([g.shown(), g.pills(), g.page.writes], [2, ['20mil Wear Layer'], []]);
});
