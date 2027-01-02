// Customer Timeline, the whole route: how a step in the quote calculator reads (Jan 2 2027). It used to read
// 'Visited /quote-calculator'. The database and the admin check are stand-ins. No network. Run: npm test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register, registerHooks } from 'node:module';
import { fakeRest, FAKE_ENV } from './fixtures/fake-rest.mjs';

Object.assign(process.env, FAKE_ENV);
register('./fixtures/jsx-hooks.mjs', import.meta.url);
const js = (code) => ({ url: `data:text/javascript,${encodeURIComponent(code)}`, shortCircuit: true });
registerHooks({ resolve: (spec, ctx, next) => (spec === '@/lib/api-auth' ? js('export const requireAdmin = async () => ({ error: null });') : next(spec, ctx)) });
const { GET } = await import('@/app/api/admin/customer-timeline/route.js');

test('a calculator step says which calculator and which step; the page view and the counts stay as they were', async () => {
  const row = (n, over) => ({ id: `e${n}`, visitor_id: 'v1', path: '/quote-calculator', meta: null, created_at: `2027-01-02T10:0${n}:00Z`, ...over });
  const world = fakeRest({
    visitor_identities: [{ visitor_id: 'v1', email: 'jane@example.com', created_at: '2027-01-02T09:00:00Z' }],
    site_events: [
      row(1, { event_type: 'page_view' }),
      row(2, { event_type: 'calculator_step', meta: { calc: 'flooring', step: 'room' } }),
      row(3, { event_type: 'calculator_step', meta: {} }),
      row(4, { event_type: 'calculator_step' }),
      row(5, { event_type: 'photo_open', path: '/stairs' }),
    ],
  });
  globalThis.fetch = async (input, init) => (new URL(input).pathname.endsWith('/emails') ? Response.json([]) : world.fetch(input, init)); // the array filter on emails is not in fake-rest
  const res = await GET(new Request('https://bbs.test/api/admin/customer-timeline?email=jane@example.com'));
  const { events, summary } = await res.json();
  assert.equal(res.status, 200);
  const title = (id) => events.find((e) => e.at === `2027-01-02T10:0${id}:00Z`).title;
  assert.equal(title(1), 'Visited /quote-calculator');
  assert.equal(title(2), 'Calculator step: flooring room');
  for (const n of [3, 4]) assert.equal(title(n), 'Calculator step:'); // no 'undefined'
  assert.equal(title(5), 'Opened a job photo on /stairs'); // it read 'Visited /stairs': a tap is not a visit
  assert.equal(summary.page_views, 1);
  assert.equal(world.writes, 0);
});
