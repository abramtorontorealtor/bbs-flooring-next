// A blog picture address that is empty or known dead never reaches a visitor (lib/blog-image.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { BLOG_FALLBACK_IMAGE, blogImageUrl, dropDeadImages } from '../lib/blog-image.js';

const DEAD = 'https://cdn.bbsflooring.ca/images/blog-hero-placeholder.jpg';
const LIVE = 'https://cdn.bbsflooring.ca/blog-images/oak.png';

test('empty and known dead addresses give null, a real one is kept', () => {
  for (const u of [null, undefined, '', '  ', DEAD, `${DEAD}?v=2`]) assert.equal(blogImageUrl(u), null);
  assert.equal(blogImageUrl(LIVE), LIVE);
});

test('the fallback picture is a file in the repo', () => {
  assert.ok(existsSync(new URL(`../public${BLOG_FALLBACK_IMAGE}`, import.meta.url)));
});

test('dead pictures leave the article text, live ones and the words stay', () => {
  const html = `<p>One</p><img src='${DEAD}' alt='x'/><h2>Two</h2><img src="${LIVE}" alt="y"><figure><img src="${DEAD}"><figcaption>c</figcaption></figure><p>Three</p>`;
  assert.equal(dropDeadImages(html), `<p>One</p><h2>Two</h2><img src="${LIVE}" alt="y"><p>Three</p>`);
  assert.equal(dropDeadImages('<p>a</p><p> </p>'), '<p>a</p><p> </p>');
  assert.equal(dropDeadImages(null), '');
});
