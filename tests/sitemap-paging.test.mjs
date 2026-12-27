// The sitemap must list every product and PDF, not only the first 1,000 rows Supabase returns.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// The supplies section needs a Next build (next/cache, JSON import); it is not under test here.
registerHooks({
  resolve: (spec, ctx, next) => (spec === '@/lib/suppliesCatalog'
    ? { url: "data:text/javascript,export const getSuppliesCatalog = async () => ({ source: 'static' });", shortCircuit: true }
    : next(spec, ctx)),
});

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://db.test';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
const { default: sitemap } = await import('@/app/sitemap.js');

const PRODUCTS = Array.from({ length: 1402 }, (_, i) => ({
  slug: `floor-${i}`, updated_at: '2026-12-26T07:30:08Z', image_url: null, additional_images: null,
}));
const DOCS = Array.from({ length: 1173 }, (_, i) => ({ hosted_path: `b/${i % 974}.pdf`, verified_at: '2026-09-14' }));

// Fake Supabase with the real 1,000-row cap. fails(table, from, nthTry) = true answers 500.
function fakeDb(fails = () => false) {
  const tries = {};
  globalThis.fetch = async (input) => {
    const url = new URL(String(input?.url || input));
    const table = url.pathname.split('/').pop();
    const from = Number(url.searchParams.get('offset') || 0);
    const limit = Math.min(Number(url.searchParams.get('limit') || 1000), 1000);
    const key = `${table}:${from}`;
    tries[key] = (tries[key] || 0) + 1;
    if (fails(table, from, tries[key])) {
      return new Response(JSON.stringify({ message: 'boom' }), { status: 500 });
    }
    const rows = { products: PRODUCTS, product_documents: DOCS }[table] || [];
    if (table === 'products' || table === 'product_documents') {
      assert.equal(url.searchParams.get('order'), 'id.asc');
    }
    return new Response(JSON.stringify(rows.slice(from, from + limit)), {
      status: 200, headers: { 'content-type': 'application/json' },
    });
  };
}
const count = (entries, part) => new Set(entries.map((e) => e.url).filter((u) => u.includes(part))).size;

test('lists every product and every unique PDF past 1,000 rows, with no repeats', async () => {
  fakeDb();
  const entries = await sitemap();
  assert.equal(count(entries, '/products/'), 1402);
  assert.equal(count(entries, '/docs/'), 974);
  assert.equal(new Set(entries.map((e) => e.url)).size, entries.length);
});

test('a later page that fails once is read again', async () => {
  fakeDb((table, from, n) => from === 1000 && n === 1);
  const entries = await sitemap();
  assert.equal(count(entries, '/products/'), 1402);
  assert.equal(count(entries, '/docs/'), 974);
});

test('a later page that keeps failing throws instead of answering a short list', async () => {
  for (const broken of ['products', 'product_documents']) {
    fakeDb((table, from) => table === broken && from === 1000);
    await assert.rejects(sitemap(), /stopped after 1000 rows/);
  }
});

test('total failure of the products read leaves that section out, the rest stays', async () => {
  fakeDb((table) => table === 'products');
  const entries = await sitemap();
  assert.equal(count(entries, '/products/'), 0);
  assert.equal(count(entries, '/docs/'), 974);
  assert.ok(count(entries, '/vinyl') > 0);
});
