// The 'tap me' cue on every job photo tile (components/PhotoTileCue.jsx), and the buttons of /gallery.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stairsImages } from '../data/galleryImages.js';

register('./fixtures/jsx-hooks.mjs', import.meta.url);
const { default: ServiceGallery } = await import('../components/service/ServiceGallery.jsx');
const { default: GalleryInteractive } = await import('../components/GalleryInteractive.jsx');
const { default: GalleryPage } = await import('../app/gallery/page.jsx');

const html = (component, props) => renderToStaticMarkup(React.createElement(component, props));
const buttons = (markup) => markup.match(/<button\b.*?<\/button>/gs) || [];
const CUE = /^<button\b[^>]*><img\b[^>]*><span aria-hidden="true"[^>]*><svg\b.*?<\/svg><\/span><\/button>$/s; // photo, then the cue, nothing else

test('service grid: one cue on every photo, after it and silent, and one corner size', () => {
  const tiles = buttons(html(ServiceGallery, { title: 'Work', images: stairsImages.slice(0, 6) }));
  assert.equal(tiles.length, 6);
  for (const tile of tiles) {
    assert.match(tile, CUE);
    assert.match(tile, /^<button[^>]* class="[^"]*\brounded-photo\b/);
    assert.doesNotMatch(tile, /rounded-(xl|lg)/, 'the compiled CSS lets it win over rounded-photo');
  }
});

test('the five tile grids: the photo grows only where a mouse hovers, so a tap leaves no zoom behind', () => {
  for (const file of ['service/ServiceGallery', 'InstallationClient', 'ContractorFlooringClient', 'StairsClient', 'GalleryInteractive']) {
    const source = readFileSync(new URL(`../components/${file}.jsx`, import.meta.url), 'utf8');
    const grid = source.match(/<PhotoGrid\b.*?\/>/s)?.[0] || source.match(/images\.map\(\(img, idx\).*?<\/button>/s)?.[0];
    assert.ok(grid, `${file}: no grid found`);
    assert.match(grid, /motion-safe:\[@media\(hover:hover\)_and_\(pointer:fine\)\]:group-hover:scale-105/, file);
    assert.match(grid, /motion-safe:transition-transform motion-safe:duration-300/, `${file}: a plain duration-300 loses to the 150 ms motion-safe:transition-transform brings along`);
    assert.doesNotMatch(grid, /[\s"'`](group-)?hover:/, `${file}: a bare hover rule`);
    assert.doesNotMatch(grid, /rounded-(xl|lg)/, file);
  }
});

test('/gallery: every photo is a button with the cue, and the filters say which one is on', () => {
  const all = buttons(html(GalleryInteractive));
  const tiles = all.filter((b) => /^<button type="button" aria-haspopup="dialog"/.test(b));
  assert.equal(tiles.length, 47);
  tiles.forEach((tile) => assert.match(tile, CUE));
  const pills = all.filter((b) => b.includes('aria-pressed='));
  assert.deepEqual(pills.map((b) => [b.match(/type="(\w+)"/)?.[1], b.match(/aria-pressed="(\w+)"/)[1]]), [['button', 'true'], ['button', 'false'], ['button', 'false']]);
  assert.equal(all.length, 50);
});

test('/gallery: the photos shown while the page loads have the corners of the tiles that replace them', () => {
  const standIn = readFileSync(new URL('../app/gallery/page.jsx', import.meta.url), 'utf8').match(/fallback=\{\s*<div.*?<\/div>\s*\}>/s)[0];
  assert.match(standIn, /rounded-photo/);
  assert.doesNotMatch(standIn, /rounded-(xl|lg)/);
});

test('/gallery: no button inside a link, the two links at the foot go where they went', () => {
  const page = html(GalleryPage);
  assert.doesNotMatch(page, /<a\b[^>]*>(?:(?!<\/a>).)*<button/s);
  assert.deepEqual([...page.matchAll(/<a [^>]*href="([^"]+)"[^>]*>(Book Free Measurement|Contact Us)<\/a>/g)].map((m) => [m[1], m[2]]),
    [['/free-measurement', 'Book Free Measurement'], ['/contact', 'Contact Us']]);
});

test('the cue fades for motion-safe only: with reduce motion on it shows at once', () => {
  const cue = readFileSync(new URL('../components/PhotoTileCue.jsx', import.meta.url), 'utf8');
  assert.match(cue, /motion-safe:transition-opacity motion-safe:duration-150/);
  assert.doesNotMatch(cue, /(?<!motion-safe:)duration-\d/, 'a bare duration fades every property, reduce motion included');
});
