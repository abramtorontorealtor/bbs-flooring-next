// The header and the phone drawer, from the real components without a browser: every link, the phone
// number, and the words of the hours line at fixed Toronto times. Run: npm test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { headerHours } from '../lib/today-hours.js';
import { isShowroomOpen } from '../lib/business-hours.js';

register('./fixtures/jsx-hooks.mjs', import.meta.url);
const { mount } = await import('./fixtures/drive-form.mjs');
const { default: Header } = await import('@/components/Header');
const { default: MobileMenu } = await import('@/components/MobileMenu');
const { default: TodayHours } = await import('@/components/TodayHours');
const lists = await import('@/components/header-nav');

const words = (node) => (Array.isArray(node) ? node.map(words).join('') : typeof node === 'string' ? node : words(node?.props?.children ?? ''));
const has = (cls) => (p) => p.className?.split(' ').includes(cls);
const hrefs = (page) => { const out = []; page.has((p) => { if (p.href) out.push(p.href); return false; }); return out; };

/** The header at `iso`, with the drawer opened from its own menu button. */
function headerAt(t, iso, user = null) {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: new Date(iso) });
  t.after(() => { globalThis.__testUser = null; });
  globalThis.__testUser = user;
  const bar = mount(Header);
  bar.find((p) => p['aria-label'] === 'Open menu').onClick();
  const props = bar.find((p) => p.onOpenChange);
  return { bar, props, drawer: mount(MobileMenu, { props }) };
}

const PAGES = ['/', '/products', '/floor-finder', '/vinyl', '/laminate', '/engineered-hardwood', '/solid-hardwood', '/waterproof-flooring',
  '/white-oak-flooring', '/walnut-flooring', '/bbs-reserve', '/flooring-accessories', '/quote-calculator', '/planner', '/installation',
  '/stairs', '/hardwood-refinishing', '/carpet-removal', '/contractor-flooring', '/contractor-flooring', '/clearance', '/gallery',
  '/financing', '/blog', '/contact', '/free-measurement'];

test('every link of the header and the drawer is there, and both dial the business number', (t) => {
  const { bar, drawer } = headerAt(t, '2027-01-12T11:00:00-05:00');
  const header = [...PAGES, '/cart', 'tel:+16474281111', 'https://maps.google.com/maps?cid=4100694053905525090'];
  const menu = [...PAGES, '/about', 'tel:6474281111'];
  assert.equal(header.length, 29);
  assert.equal(menu.length, 28);
  assert.deepEqual(hrefs(bar).sort(), header.sort());
  assert.deepEqual(hrefs(drawer).sort(), menu.sort());
  assert.match(words(bar.find((p) => p.href?.startsWith('tel:')).children), /647-428-1111/);
  assert.match(words(drawer.find((p) => p.href?.startsWith('tel:')).children), /\(647\) 428-1111/);
});

// The order a phone shopper reads, top to bottom. The calculator is the second row, outside every closed group.
test('the drawer, top to bottom: the calculator right under the measurement, the showroom after the floors', (t) => {
  const { drawer } = headerAt(t, '2027-01-12T17:05:00-05:00');
  assert.deepEqual(hrefs(drawer), ['/free-measurement', '/quote-calculator', 'tel:6474281111', '/floor-finder',
    '/products', '/vinyl', '/laminate', '/engineered-hardwood', '/solid-hardwood', '/waterproof-flooring', '/clearance', '/contact',
    '/white-oak-flooring', '/walnut-flooring', '/bbs-reserve', '/flooring-accessories',
    '/planner', '/installation', '/stairs', '/hardwood-refinishing', '/carpet-removal', '/contractor-flooring',
    '/contractor-flooring', '/gallery', '/financing', '/blog', '/about', '/']);
  assert.equal(words(drawer.find((p) => p.href === '/quote-calculator').children), 'Quote Calculator');
  const groups = [];
  drawer.has((p) => { if (p.label) groups.push([p.label, [p.children].flat().map((c) => c.props.href)]); return false; });
  assert.deepEqual(groups.map(([label]) => label), ['More flooring & supplies', 'Services & planning']);
  assert.ok(groups.every(([, paths]) => !paths.includes('/quote-calculator')), 'not inside a closed group');
  // The desktop menu keeps it first under Services.
  assert.equal(lists.desktopNav.find((i) => i.name === 'Services').submenu[0].path, '/quote-calculator');
});

test('each shared list names a page once', () => {
  for (const [name, list] of Object.entries(lists)) {
    if (!Array.isArray(list)) continue;
    for (const items of [list, ...list.map((i) => i.submenu || [])]) {
      const paths = items.map((i) => i.path).filter(Boolean);
      assert.equal(new Set(paths).size, paths.length, name);
    }
  }
});

// [Toronto time, long form (= the drawer card), short form (tablets), open?]
const LINES = [
  ['2027-01-12T11:00:00-05:00', 'Open now · Tuesday 10am to 5pm', 'Open now · until 5pm', true],
  ['2027-01-12T17:05:00-05:00', 'Closed now · Opens again 10am tomorrow', 'Closed · opens 10am tomorrow'],
  ['2027-01-17T11:00:00-05:00', 'Closed today · Opens again 10am Monday', 'Closed · opens 10am Monday'],
  ['2026-12-31T11:00:00-05:00', 'Closed today · Opens again 10am Monday', 'Closed · opens 10am Monday'],
  ['2027-01-01T11:00:00-05:00', 'Closed today · Opens again 10am Monday', 'Closed · opens 10am Monday'],
  ['2027-01-02T11:00:00-05:00', 'Closed today · Opens again 10am Monday', 'Closed · opens 10am Monday'],
  ['2027-01-04T11:00:00-05:00', 'Open now · Monday 10am to 5pm', 'Open now · until 5pm', true], // by appointment
  ['2027-01-06T11:00:00-05:00', 'Open now · Wednesday 10am to 5pm', 'Open now · until 5pm', true], // by appointment
  ['2027-01-12T09:59:00-05:00', 'Closed now · Opens again 10am today', 'Closed · opens 10am today'],
  ['2027-01-12T10:00:00-05:00', 'Open now · Tuesday 10am to 5pm', 'Open now · until 5pm', true],
  ['2027-01-12T16:59:00-05:00', 'Open now · Tuesday 10am to 5pm', 'Open now · until 5pm', true],
  ['2027-01-12T17:00:00-05:00', 'Closed now · Opens again 10am tomorrow', 'Closed · opens 10am tomorrow'],
  ['2027-01-12T17:01:00-05:00', 'Closed now · Opens again 10am tomorrow', 'Closed · opens 10am tomorrow'],
  ['2027-01-03T11:00:00-05:00', 'Closed today · Opens again 10am Monday', 'Closed · opens 10am Monday'],
  ['2027-01-04T09:59:00-05:00', 'Closed now · Opens again 10am today', 'Closed · opens 10am today'],
  ['2027-01-08T17:05:00-05:00', 'Closed now · Opens again 10am tomorrow', 'Closed · opens 10am tomorrow'],
  ['2027-01-09T17:30:00-05:00', 'Closed now · Opens again 10am Monday', 'Closed · opens 10am Monday'],
  ['2026-12-23T17:05:00-05:00', 'Closed now · Opens again 10am Monday, Jan 4', 'Closed · opens 10am Monday, Jan 4'],
  ['2027-07-06T10:00:00-04:00', 'Open now · Tuesday 10am to 5pm', 'Open now · until 5pm', true],
  ['2027-07-06T09:30:00-04:00', 'Closed now · Opens again 10am today', 'Closed · opens 10am today'],
];
for (const [iso, long, short, open = false] of LINES) {
  test(`hours in the header at ${iso}`, (t) => {
    const { bar, drawer } = headerAt(t, iso);
    assert.equal(words(bar.find(has('min-[860px]:hidden')).children), `: ${short}`);
    const wide = bar.find(has('min-[860px]:inline'));
    assert.ok(has('hidden')(wide), 'one form at a time');
    assert.equal(words(wide.children), `: ${long}`);
    assert.equal(bar.has(has('bg-good')), open, 'the green dot');

    const card = drawer.find((p) => p.href === '/contact');
    const [state, line] = long.split(' · ');
    assert.ok(words(card.children).endsWith(`Markham${state}${line}`), words(card.children));
    assert.equal(drawer.has(has('text-good')), open);
    for (const said of [bar.text(), drawer.text()]) assert.doesNotMatch(said, /appointment|text first/i);
  });
}

// Abram, Dec 11 + Dec 18 2026 (top of lib/business-hours.js): by-appointment days "still count as
// open: Google hours and the header line do not change". The contact page says it, the header does not.
test('a by-appointment day: the contact page names it, the header reads as any open day', (t) => {
  const { bar, props } = headerAt(t, '2027-01-04T11:00:00-05:00');
  assert.deepEqual(props.hours, headerHours());
  assert.match(bar.text(), /Open now · Monday 10am to 5pm/);
  assert.equal(mount(TodayHours).text(), 'By appointment today Monday 10am to 5pm, call or text first');
  t.mock.timers.setTime(Date.parse('2027-01-03T11:00:00-05:00'));
  assert.equal(mount(TodayHours).text(), 'Closed today Opens again 10am Monday, by appointment');
});

test('every half hour from Dec 20 to Jan 11: open exactly when the hours say so, never by appointment', () => {
  for (let ms = Date.parse('2026-12-20T00:00:00-05:00'); ms < Date.parse('2027-01-11T00:00:00-05:00'); ms += 1800_000) {
    const at = new Date(ms), { state, line, short } = headerHours(at);
    assert.equal(state === 'Open now', isShowroomOpen(at), at.toISOString());
    assert.equal(short.startsWith('Open now'), isShowroomOpen(at), at.toISOString());
    assert.doesNotMatch(`${state} ${line} ${short}`, /appointment|text first/i);
  }
});

test('the drawer: red Sign Out, focus back on the menu button, no slide with reduced motion', (t) => {
  const { props } = headerAt(t, '2027-01-12T11:00:00-05:00', { email: 't@example.com', role: 'trade' });
  let focused = 0, prevented = 0;
  props.menuButton.current = { focus: () => { focused += 1; } };
  const drawer = mount(MobileMenu, { props });
  assert.ok(has('text-red-600')(drawer.find((p) => p.children === 'Sign Out')));
  const panel = drawer.find((p) => p.onCloseAutoFocus);
  panel.onCloseAutoFocus({ preventDefault: () => { prevented += 1; } });
  assert.deepEqual([focused, prevented], [1, 1]);
  assert.ok(has('motion-reduce:!animate-none')(panel));
});
