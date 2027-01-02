// The first screen of a blog post: the short answer, then ONE link to the floor it is about, moved up from the
// foot of the page (never copied), and the 15 posts that get none. The real page runs, the database is a stand-in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register, registerHooks } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { fakeRest, FAKE_ENV } from './fixtures/fake-rest.mjs';
import { mount } from './fixtures/drive-form.mjs';

Object.assign(process.env, FAKE_ENV);
register('./fixtures/jsx-hooks.mjs', import.meta.url);
const noSchema = { url: 'data:text/javascript,export const JsonLd = () => null;', shortCircuit: true }; // JSX in a .js file: not loadable here, not read here
registerHooks({ resolve: (spec, ctx, next) => (spec === '@/lib/schemas' ? noSchema : next(spec, ctx)) });
const { default: BlogPostPage } = await import('@/app/blog/[slug]/page.jsx');
const { default: BlogPostClient } = await import('@/components/BlogPostClient.jsx');
const { default: DeepPageCapture } = await import('@/components/DeepPageCapture.jsx');

const VINYL = ['/vinyl', 'Shop LVP & Vinyl Plank Flooring'];
const ENGINEERED = ['/engineered-hardwood', 'Browse All Engineered Hardwood Flooring'];
const GENERIC = ['/products', 'Shop our in-stock flooring options'];
const COST = ['/flooring-cost-toronto-2026', 'Flooring Cost Guide — Toronto & GTA Prices (2026)'];
const SALE = ['/clearance', 'Flooring Sale & Clearance — Hardwood, Vinyl & Laminate up to 30% Off'];
const MARKHAM = ['/flooring-in/markham', 'Flooring in Markham — Local Showroom & Prices'];

const slugOf = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const words = (html) => html.replace(/<[^>]+>/g, '').replaceAll('&amp;', '&').replace(/\s+/g, ' ').trim();
const links = (html) => [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [m[1], words(m[2])]);

/** The server's HTML for one post, cut where a reader sees the parts. */
async function draw(post) {
  const row = { id: 'p1', status: 'published', slug: slugOf(post.title), excerpt: 'An answer.', content: '<h2>One</h2><p>Body words.</p>', category: 'flooring_tips', read_time: 7, published_at: '2026-12-01T15:00:00Z', ...post };
  globalThis.fetch = fakeRest({ blog_posts: [row] }).fetch;
  const html = renderToStaticMarkup(await BlogPostPage({ params: Promise.resolve({ slug: row.slug }) }));
  const body = html.indexOf('class="blog-body"');
  const nav = html.match(/<nav aria-label="Related local flooring pages"[\s\S]*?<\/nav>/)?.[0] || '';
  const title = html.match(/<h1[\s\S]*?<\/h1>/)[0];
  const top = html.slice(html.indexOf(title) + title.length, body); // after the title, before the article
  return { html, top, title, body, list: links(nav), end: html.slice(html.indexOf('aria-label="Talk to BBS Flooring"')), nav };
}
const count = (html, pair) => links(html).filter((l) => l[0] === pair[0] && l[1] === pair[1]).length;

test('a vinyl post: the shop link sits after the short answer, once, with today\'s words', async () => {
  const { html, top } = await draw({ title: 'How to Clean Vinyl Plank' });
  assert.deepEqual(links(top), [VINYL]);
  assert.equal(count(html, VINYL), 1);
  const aside = top.match(/<aside[\s\S]*?<\/aside>/)[0];
  assert.match(aside, /The Short Answer[\s\S]*An answer\./);
  assert.doesNotMatch(aside, /<a\b/); // an AI answer quotes this block: the link's words are not in it
  assert.ok(top.indexOf('href="/vinyl"') > top.indexOf('</aside>'));
});

test('the bottom list no longer holds that link: same links, one place', async () => {
  const { html, list } = await draw({ title: 'Vinyl Plank Cost', neighbourhood: 'Unionville' });
  assert.deepEqual(list, [MARKHAM, COST, SALE]); // it was [MARKHAM, VINYL, COST, SALE]
  for (const pair of [MARKHAM, VINYL, COST, SALE]) assert.equal(count(html, pair), 1);
});

test('no excerpt: the link follows the byline row and no answer box is drawn', async () => {
  for (const excerpt of [null, '']) {
    const { top } = await draw({ title: 'Hardwood vs. Engineered Hardwood', excerpt });
    assert.doesNotMatch(top, /<aside|The Short Answer/);
    assert.deepEqual(links(top), [ENGINEERED]);
    assert.ok(top.indexOf('href="/engineered-hardwood"') > top.indexOf('Share</button>'));
  }
});

test('generic post: /products is drawn at the top and the end block, asked to, leaves its own out', async () => {
  const { html, top, list, end } = await draw({ title: 'How Much Flooring Do I Need?' });
  assert.deepEqual(links(top), [GENERIC]);
  assert.equal(count(html, GENERIC), 1);
  assert.equal(count(end, GENERIC), 0);
  assert.match(end, /border-t border-amber-200 pt-5"><p[^>]*>[^<]*★ on Google/); // the rule and the proof line stay
  assert.deepEqual(list, [COST, SALE]); // nothing was taken out of the list
  // No other page asks: with the prop left out (or false) the end block is what it was, link and arrow included.
  for (const productType of ['vinyl', 'hardwood', 'solid-hardwood', 'laminate', 'stair', null, undefined]) {
    const block = (props) => renderToStaticMarkup(React.createElement(DeepPageCapture, { productType, className: 'x', ...props }));
    const [link] = block().match(/<a class="group[\s\S]*?<\/a>/);
    assert.match(link, /Shop our [\s\S]*in-stock [\s\S]*<svg/);
    assert.equal(block({ withoutBrowseLink: false }), block());
    assert.equal(block({ withoutBrowseLink: true }), block().replace(link, '')); // the link goes, nothing else
  }
});

// The 15, as the page sorts them. For the four whose floor is a guess, a body where another floor is named more.
const GUARDED = [
  // a stair post that the page would send to a floor grid
  ['Carpet to Hardwood Stairs Markham and Toronto: 2026 Costs', '/engineered-hardwood'],
  ['Carpet to Hardwood Stairs Cost Guide (GTA 2026)', '/engineered-hardwood'],
  ['Hardwood Stair Refinishing Cost & Timeline: Day-by-Day', '/engineered-hardwood'],
  ['How to Refinish Hardwood Stairs: Cost, Process & What to Expect', '/engineered-hardwood'],
  // a service post ("pet" sits inside "carpet")
  ['Hardwood Floor Refinishing Cost in Toronto (2026 Rates)', '/engineered-hardwood'],
  ['Hardwood Floor Refinishing vs Replacing: Which Is Worth It?', '/engineered-hardwood'],
  ['Carpet Removal in Markham: Costs, Process & What Comes Next', '/vinyl'],
  ['Carpet Removal Cost & Process in the GTA (2026 Guide)', '/vinyl'],
  // no floor in the title, and the article names another one more often
  ['Condo Flooring Cost Toronto: 2026 Price Breakdown', '/vinyl', '<p>Vinyl, engineered, engineered, laminate.</p>'],
  ['Do You Need a Moisture Barrier for Flooring on Concrete?', '/vinyl', '<p>Solid hardwood, solid oak, vinyl.</p>'],
  ['Best Flooring for High Traffic Areas: Ranked by Durability', '/engineered-hardwood', '<p>LVP, SPC, vinyl, engineered.</p>'],
  ['Best Flooring for Allergies and Asthma: What Actually Helps', '/engineered-hardwood', '<p>Vinyl, engineered, solid maple, vinyl, LVT.</p>'],
  // two floors in the title
  ['Engineered Hardwood vs Laminate: Which Floor Is Worth It?', '/engineered-hardwood'],
  ['Vinyl Plank vs Engineered Hardwood: Which Should You Buy?', '/engineered-hardwood'],
  ['Laminate vs Vinyl Plank Flooring: The Honest Comparison (2026)', '/vinyl'],
];
test('the 15 guarded titles get no top link, and keep it in the list', async () => {
  assert.equal(GUARDED.length, 15);
  for (const [title, href, content = '<p>Body.</p>'] of GUARDED) {
    const { top, list, end } = await draw({ title, content });
    assert.deepEqual(links(top), [], title);
    assert.match(top, /<aside/, title);
    assert.equal(list.filter((l) => l[0] === href).length, 1, title);
    assert.match(end, /Shop our [^<]*in-stock/, title); // the end block keeps its own link too
  }
});

test('a plain title keeps its link, and a guessed one does when the article agrees', async () => {
  const keeps = [
    ['Waterproof Vinyl for Kitchens', ...VINYL],
    ['Why Laminate Works', '/laminate', 'Browse All Laminate Flooring'],
    ['Solid Hardwood in Whitby', '/solid-hardwood', 'Browse All Solid Hardwood Flooring'],
    ['Engineered Hardwood in Ajax', ...ENGINEERED],
    ['DIY Stair Refinishing vs Professional', '/stairs', 'Browse All Stairs Flooring'],
    ['Best Flooring for Dogs and Pets', ...VINYL, '<p>Vinyl, LVP, laminate. Solid hardwood scratches.</p>'],
    ['Most Durable Flooring', ...ENGINEERED, '<p>Engineered, solid oak, laminate.</p>'],
    // words inside tags and scripts are not the article
    ['Basement Flooring', ...VINYL, '<p class="laminate laminate">Vinyl.</p><script type="application/ld+json">{"a":"laminate laminate"}</script>'],
  ];
  for (const [title, href, label, content = '<p>Body.</p>'] of keeps) assert.deepEqual(links((await draw({ title, content })).top), [[href, label]], title);
  // a tie is not agreement, in either direction
  for (const content of ['<p>Vinyl and laminate.</p>', '<p>No floor named.</p>']) assert.deepEqual(links((await draw({ title: 'Basement Flooring', content })).top), [], content);
});

test('the title is the page heading part, word for word, and a short hyphenated word stays whole', async () => {
  for (const [title, whole] of [['Vinyl Plank Care', []], ['Premium 72-Hour Waterproof Laminate', ['72-Hour']], ['VOCs, Off-Gassing & Vinyl (Dry-Back)', ['Off-Gassing', 'Dry-Back']], ['Builder-Grade Laminate', []]]) {
    const { html, title: h1 } = await draw({ title });
    assert.equal(html.match(/<h1/g).length, 1);
    assert.ok(['font-display', 'text-title'].every((c) => h1.match(/class="([^"]*)"/)[1].split(' ').includes(c)));
    assert.equal(words(h1), title);
    assert.deepEqual([...h1.matchAll(/<span class="inline-block whitespace-nowrap" style="font:inherit;letter-spacing:inherit">([^<]*)<\/span>/g)].map((m) => m[1]), whole);
  }
});

test('the hero keeps its alt, src, sizes and priority, and its place: title, picture, answer, article', async () => {
  const code = readFileSync(new URL('../components/BlogPostClient.jsx', import.meta.url), 'utf8');
  const [hero] = code.match(/<BlogImage\s+src=\{post\.[\s\S]*?\/>/);
  for (const prop of ['src={post.featured_image}', 'alt={post.image_alt_text || post.title}', 'sizes="(max-width: 768px) 100vw, 768px"', 'priority']) assert.ok(hero.split('\n').some((l) => l.trim() === prop), prop);
  const { html } = await draw({ title: 'Vinyl Care', featured_image: 'https://cdn.bbsflooring.ca/a.webp', image_alt_text: 'A hall' });
  const at = ['<h1', '<img src="https://cdn.bbsflooring.ca/a.webp" alt="A hall"', 'The Short Answer', 'class="blog-body"'].map((s) => html.indexOf(s));
  assert.ok(at[0] > 0 && at.every((n, i) => !i || n > at[i - 1]), at.join());
});

test('one press on the top link is one count, blog_top_shop', async (t) => {
  const sent = [];
  const set = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  set('location', { pathname: '/blog/x', search: '', protocol: 'https:' });
  set('document', { cookie: '', referrer: '' });
  set('sessionStorage', { getItem: () => null, setItem() {} });
  set('navigator', { sendBeacon: (_url, blob) => sent.push(blob) > 0 });
  const page = mount(BlogPostClient, { props: { slug: 'x', initialPost: { title: 'Vinyl Care', content: '' }, topLink: { href: VINYL[0], label: VINYL[1] } } });
  const link = page.find((p) => p.href === '/vinyl' && p.onClick);
  set('window', globalThis);
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  link.onClick();
  const rows = await Promise.all(sent.map(async (b) => JSON.parse(await b.text())));
  assert.deepEqual(rows.map((r) => [r.event_type, r.meta]), [['cta_click', { cta: 'blog_top_shop' }]]);
});
