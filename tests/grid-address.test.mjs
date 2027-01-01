// The grids and the page address, from the real ProductsClient and CategoryFilterGrid: an address the
// site wrote is read back to the same ticks (a value may have commas of its own), and an arrival
// writes the address once at most, never through the router (that reloaded /products). No browser.
import test from 'node:test';
import assert from 'node:assert/strict';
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

const BONA = 'BONA UV Lacquer, Ultra-Matte, Wire-Brushed';
const EIR = 'Embossed (EIR), Medium Gloss';
let n = 0;
const floor = (more) => ({ id: `p${(n += 1)}`, name: `Floor ${n}`, slug: `floor-${n}`, image_url: 'x', category: 'engineered_hardwood', brand: 'Vidar', collection: `C${n}`, price_per_sqft: 8.49, ...more });
const FLOORS = [
  floor({ finish: BONA, colour: 'Ash' }), floor({ finish: BONA, colour: 'Ash, Light' }), floor({ finish: 'Wire Brushed', is_on_sale: true }),
  floor({ finish: 'Smooth', category: 'vinyl', price_per_sqft: 4.19, is_waterproof: true, is_on_sale: true, wear_layer: '20mil', brand: 'Acme, Inc.' }),
  floor({ finish: EIR, category: 'laminate', price_per_sqft: 2.99 }),
];

/** Opens a grid on an address: what it drew, every address write, every router call, every view_item_list. */
function arrive(t, path, query = '', { saved, products = FLOORS, loading = false } = {}) {
  const page = { path, params: null, lists: [], routed: [], writes: [], router: null, loading };
  const at = (q) => { page.params = new URLSearchParams(q); globalThis.location = { pathname: path, search: q ? `?${q}` : '', href: `https://bbsflooring.ca${path}${q ? `?${q}` : ''}`, protocol: 'https:' }; };
  page.router = { push: (u) => page.routed.push(['push', u]), replace: (u) => page.routed.push(['replace', u]) };
  at(query);
  const isProducts = path === '/products';
  const store = new Map(saved ? [[isProducts ? 'products_filters_v2' : 'test_filters_v2', JSON.stringify(saved)]] : []);
  globalThis.__page = page;
  globalThis.sessionStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  globalThis.window = globalThis;
  globalThis.scrollTo = () => {};
  globalThis.history = { state: { __NA: true }, replaceState: (state, _t, url) => { assert.equal(state, null); page.writes.push(url); at(url.split('?')[1] || ''); grid.renderAgain?.(); } };
  t.after(() => { delete globalThis.window; delete globalThis.__page; });
  let grid = {};
  const made = mount(isProducts ? ProductsClient : CategoryFilterGrid, { props: { initialProducts: products, categoryFilter: () => true, sessionKey: 'test', queryKey: 'test' } });
  made.find(() => true);
  grid = made; // from here on a write is followed by a render, as Next does
  grid.renderAgain();
  const text = (el) => [el.children].flat(Infinity).filter((c) => typeof c === 'string').join('');
  return {
    page, grid, store,
    ticked: (title) => { const s = grid.find((p) => p.title === title); return s.children.props.selected; },
    tick: (title, value) => { const s = grid.find((p) => p.title === title).children.props; s.onChange([...s.selected, value]); grid.renderAgain(); },
    pills: () => { const out = []; grid.has((p) => { if (p.onClick && /text-link pl-2/.test(p.className || '')) out.push(text(p)); return false; }); return out; },
    shown: () => grid.find((p) => 'resultCount' in p).resultCount,
  };
}
const q = (o) => new URLSearchParams(o).toString();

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
    ['category=vinyl&waterproof=true&sort=recommended', '/products?category=vinyl&waterproof=true'], ['utm_source=google&sale=true', '/products?sale=true'],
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
    g.grid.find((p) => p.onClick && /text-link pl-2/.test(p.className || '')).onClick(); g.grid.renderAgain(); // the 'On Sale' pill
    g.grid.find((p) => p.onClick && p.children === 'Clear all').onClick(); g.grid.renderAgain();
    assert.deepEqual(g.page.writes, [`${path}?sale=true&finish=Smooth%2CWire+Brushed`, `${path}?finish=Smooth%2CWire+Brushed`, path]);
    assert.deepEqual([g.page.routed, g.pills(), g.shown()], [[], [], FLOORS.length]);
  });
}

test('/products: a search is taken off with one write, the rest of the address stays', (t) => {
  const g = arrive(t, '/products', 'search=floor&sale=true');
  g.grid.find((p) => p.onClick && /text-link pl-2/.test(p.className || '')).onClick(); g.grid.renderAgain();
  assert.deepEqual([g.page.writes, g.page.routed, g.pills()], [['/products?sale=true'], [], ['On Sale']]);
});

test('a price slider played with for long never writes more than 40 addresses in 30 seconds, and the last one still lands', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() + 3600000 });
  const g = arrive(t, '/products', '', { products: [...FLOORS, floor({ price_per_sqft: 60 })] });
  const slide = (top) => { g.grid.find((p) => p.onValueChange && p.step === 0.5).onValueChange([0, top]); g.grid.renderAgain(); };
  for (let i = 1; i <= 55; i += 1) { slide(i); t.mock.timers.tick(100); }
  assert.equal(g.page.writes.length, 40);
  t.mock.timers.tick(30000);
  assert.deepEqual([g.page.writes.length, g.page.writes.at(-1)], [41, '/products?priceMax=55']);
});

test('the campaign of the visit is kept before a write takes it off the address', (t) => {
  const g = arrive(t, '/products', 'utm_source=google&sale=true');
  assert.equal(globalThis.location.search, '?sale=true');
  assert.equal(g.store.get('bbs_utm'), '{"utm_source":"google"}');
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
