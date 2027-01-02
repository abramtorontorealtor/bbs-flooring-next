// Photo swipes: which photo comes next, when a finger lift counts, and every way the viewer closes
// (lib/photo-swipe.js, components/SwipePhotos.jsx, components/PhotoGrid.jsx).
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { backCloses, dragAxis, focusBack, onPicture, pullsClosed, shortestStep, slidesAround, speed, swipeStep, wrap, zoomOut } from '../lib/photo-swipe.js';
import { commercialImages, flooringImages, stairsImages } from '../data/galleryImages.js';

register('./fixtures/jsx-hooks.mjs', import.meta.url);
const { default: SwipePhotos } = await import('../components/SwipePhotos.jsx');
const { default: ServiceGallery } = await import('../components/service/ServiceGallery.jsx');

test('after the last photo comes the first, before the first comes the last', () => {
  assert.deepEqual([wrap(47, 47), wrap(-1, 47), wrap(-48, 47), wrap(12, 47), wrap(3, 0)], [0, 46, 46, 12, 0]);
});

test('shortest way round the set', () => {
  assert.deepEqual([shortestStep(0, 1, 47), shortestStep(46, 0, 47), shortestStep(0, 46, 47), shortestStep(2, 8, 47)], [1, 1, -1, 6]);
});

test('sideways or up / down: nothing until the finger has really moved', () => {
  assert.deepEqual([dragAxis(5, 3), dragAxis(-12, 4), dragAxis(6, -20)], [null, 'x', 'y']);
});

test('finger lifted: a quarter of the width or a short flick changes the photo, a nudge does not', () => {
  const at = (dx, vx, count = 47) => swipeStep({ dx, vx, width: 390, count });
  assert.equal(at(-120, 0), 1, 'dragged left = next');
  assert.equal(at(120, 0), -1, 'dragged right = previous');
  assert.equal(at(-40, -0.8), 1, 'short flick');
  assert.equal(at(-60, -0.1), 0, 'slow nudge');
  assert.equal(at(-200, 0.6), 0, 'pulled far, then flicked back');
  assert.equal(at(-200, -1, 1), 0, 'a set of one never moves');
  assert.equal(at(0, 0), 0);
});

test('speed: the last 100 ms count, and a finger that rested before lifting has none', () => {
  const path = [{ x: 300, y: 0, t: 0 }, { x: 290, y: 0, t: 400 }, { x: 250, y: 0, t: 450 }];
  assert.equal(speed(path, 455).vx, -0.8);
  assert.equal(speed(path, 700).vx, 0);
  assert.equal(speed([{ x: 1, y: 1, t: 5 }], 6).vx, 0);
});

test('an easy thumb flick counts (as measured on a phone screen: 75 px in 182 ms, lifted 31 ms later)', () => {
  const path = [[300, 11122], [285, 11126], [270, 11167], [255, 11202], [240, 11251], [225, 11304]].map(([x, t]) => ({ x, y: 420, t }));
  assert.equal(swipeStep({ dx: -75, vx: speed(path, 11335).vx, width: 390, count: 6 }), 1);
});

test('pulling down closes, a small pull or a pull up does not', () => {
  const at = (dy, vy) => pullsClosed({ dy, vy });
  assert.deepEqual([at(130, 0), at(40, 0.7), at(60, 0), at(-300, -1), at(150, -0.6)], [true, true, false, false, false]);
});

test('a tap on the picture is not a tap beside it', () => {
  const box = { left: 0, top: 64, width: 390, height: 764 }; // 1576 x 2100 photo: 520 px high, bands above and below
  const tap = (x, y, natural = { width: 1576, height: 2100 }, enlarge = false) => onPicture({ x, y, box, natural, enlarge });
  assert.deepEqual([tap(195, 446), tap(195, 100), tap(195, 800)], [true, false, false]);
  const small = { width: 100, height: 100 };
  assert.deepEqual([tap(20, 446, small), tap(20, 446, small, true)], [false, true], 'a small photo is only blown up when asked');
  assert.equal(tap(1, 70, { width: 0, height: 0 }), true, 'not loaded yet: never close by mistake');
});

test('only the open photo, the one sliding out and the neighbours are on the page', () => {
  assert.deepEqual(slidesAround({ pos: 6, from: 6 }, 47), [5, 6, 7]);
  assert.deepEqual(slidesAround({ pos: 7, from: 5 }, 47), [5, 6, 7, 8]);
  assert.deepEqual(slidesAround({ pos: 0, from: 0 }, 47, false), [0]);
  assert.deepEqual(slidesAround({ pos: 0, from: 0 }, 1), [0]);
});

test('each gallery tab swipes inside its own photos, in the order of the grid', () => {
  for (const [photos, size] of [[stairsImages, 47], [flooringImages, 11], [commercialImages, 14]]) {
    assert.equal(photos.length, size);
    const html = (index) => renderToStaticMarkup(React.createElement(SwipePhotos, {
      count: photos.length, index, onIndexChange() {}, renderPhoto: (i, active) => React.createElement('i', { title: photos[i].url, className: active ? 'on' : undefined }),
    }));
    const urls = (index) => [...html(index).matchAll(/title="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(urls(1), photos.slice(0, 3).map((p) => p.url));
    assert.deepEqual(urls(size - 1), [photos[size - 2], photos[size - 1], photos[0]].map((p) => p.url));
    assert.match(html(1), new RegExp(`title="${photos[1].url.replace(/[.]/g, '\\.')}" class="on"`));
  }
});

test('service page grid: every photo is a button that opens it, same order and alt texts, never a form submit', () => {
  const html = renderToStaticMarkup(React.createElement(ServiceGallery, { title: 'Work', images: [stairsImages[2], { url: '/b.webp' }, commercialImages[1]] }));
  assert.deepEqual([...html.matchAll(/<button type="button"[^>]*><img src="([^"]+)" alt="([^"]+)"/g)].map((m) => [m[1], m[2]]), [
    [stairsImages[2].url, stairsImages[2].alt_text], ['/b.webp', 'BBS Flooring project 2'], [commercialImages[1].url, commercialImages[1].alt],
  ]);
  assert.equal(html.match(/<img/g).length, 3);
});

// A browser tab: history with states, Back, popstate. On an address ending in #colours (534 px down) Back
// scrolls there, as measured: Chromium after popstate unless told 'manual', Safari before it, whatever it is told.
function tab({ url = 'https://x.test/floor', engine = 'chromium' } = {}) {
  const stack = [{ state: { __NA: true }, url, scrollRestoration: 'auto' }];
  const heard = new Map();
  const later = [];
  let at = 0;
  const toHash = () => { if (stack[at].url.includes('#')) win.scrollY = 534; };
  const win = {
    scrollY: 0,
    scrollTo({ top, behavior }) { assert.equal(behavior, 'instant', 'the site scrolls smoothly unless told'); win.scrollY = top; },
    location: { get href() { return stack[at].url; } },
    setTimeout: (fn) => later.push(fn),
    history: {
      get state() { return stack[at].state; },
      get scrollRestoration() { return stack[at].scrollRestoration; },
      set scrollRestoration(how) { stack[at].scrollRestoration = how; },
      pushState(s, _, to) { stack.splice(at + 1); stack.push({ ...stack[at], state: s, url: to || stack[at].url }); at += 1; },
      back(steps = 1) {
        win.backs += 1; at -= steps;
        if (engine === 'safari') toHash();
        [...heard].forEach(([fn, once]) => { if (once) heard.delete(fn); fn(); });
        if (engine === 'chromium' && stack[at].scrollRestoration === 'auto') toHash();
        later.splice(0).forEach((fn) => fn());
      },
    },
    addEventListener: (_, fn, { once } = {}) => heard.set(fn, once),
    removeEventListener: (_, fn) => heard.delete(fn),
    backs: 0, heard, stack, get depth() { return at; },
  };
  return win;
}

test("the phone's Back closes the photo and stays on the page", () => {
  const win = tab(); let closed = 0;
  backCloses(win, () => { closed += 1; });
  assert.equal(win.depth, 1);
  win.history.back();
  assert.deepEqual([closed, win.depth, win.heard.size], [1, 0, 0]);
});

test('X, tap outside, Esc and swipe down take the extra history step off again, once', () => {
  const win = tab(); let closed = 0;
  const viewer = backCloses(win, () => { closed += 1; });
  viewer.close(); viewer.close();
  assert.deepEqual([closed, win.depth, win.backs], [1, 0, 1]);
});

for (const engine of ['chromium', 'safari']) {
  for (const way of ['X', 'Back']) {
    test(`${engine}, ${way}: on an address ending in #colours the page stays where the viewer opened`, () => {
      const url = 'https://x.test/floor#colours';
      const win = tab({ url, engine }); win.scrollY = 150;
      for (let visit = 0; visit < 2; visit += 1) {
        const viewer = backCloses(win, () => {});
        if (way === 'X') viewer.close(); else win.history.back();
        assert.deepEqual([win.scrollY, win.location.href, win.depth, win.heard.size], [150, url, 0, 0]);
      }
      assert.equal(win.stack.every((entry) => entry.scrollRestoration === 'auto'), true, 'the browser restores scrolling as usual again');
    });
  }
}

for (const way of ['X', 'Back']) {
  test(`${way}, then the photo tapped again before the close has put the browser's setting back: still 'auto' on every entry`, () => {
    const win = tab({ url: 'https://x.test/floor#colours' }); win.scrollY = 150;
    const first = backCloses(win, () => {});
    let second;
    win.setTimeout(() => { second = backCloses(win, () => {}); }); // runs after the close's popstate, before its own timer
    if (way === 'X') first.close(); else win.history.back();
    assert.deepEqual([win.depth, win.stack.map((entry) => entry.scrollRestoration)], [1, ['auto', 'auto']]);
    second.close();
    const third = backCloses(win, () => {}); third.close();
    assert.deepEqual([win.scrollY, win.depth, win.heard.size], [150, 0, 0]);
    assert.equal(win.stack.every((entry) => entry.scrollRestoration === 'auto'), true);
  });
}

test('Back past this page leaves the page before it to the browser', () => {
  const win = tab({ url: 'https://x.test/grid#row' }); let closed = 0;
  win.history.pushState({ __NA: true }, '', 'https://x.test/floor'); win.scrollY = 150;
  backCloses(win, () => { closed += 1; });
  win.history.back(2);
  assert.deepEqual([closed, win.scrollY, win.stack[0].scrollRestoration], [1, 534, 'auto']);
});

test('a link followed from the viewer is not undone', () => {
  const win = tab(); let closed = 0;
  const viewer = backCloses(win, () => { closed += 1; });
  win.history.pushState({ __NA: true });
  viewer.stop();
  assert.deepEqual([closed, win.depth, win.backs, win.heard.size], [0, 2, 0, 0]);
});

test('a step left over from a reload is used again, not doubled', () => {
  const win = tab(); win.history.pushState({ photoViewer: 'old' });
  const viewer = backCloses(win, () => {});
  assert.equal(win.depth, 1);
  viewer.close();
  assert.equal(win.depth, 0);
});

test('closed with a key the focus goes back to the button that opened the viewer, with a finger or a mouse it does not', () => {
  const after = ({ openedBy, then = [], gone = false }) => {
    const heard = {}; const calls = [];
    const win = { addEventListener: (type, fn) => { heard[type] = fn; }, removeEventListener: (type) => { delete heard[type]; } };
    const tile = { isConnected: true, matches: (css) => css === ':focus-visible' && openedBy === 'key', focus: (how) => calls.push(how) };
    const focus = focusBack(win, tile);
    then.forEach((type) => heard[type]());
    tile.isConnected = !gone;
    focus.stop();
    assert.deepEqual(heard, {});
    focus.give();
    return calls;
  };
  const back = [{ preventScroll: true }];
  assert.deepEqual(after({ openedBy: 'key', then: ['keydown'] }), back, 'Enter, then Esc');
  assert.deepEqual(after({ openedBy: 'finger', then: ['pointerdown', 'keydown'] }), back, 'tapped open, closed with Esc');
  assert.deepEqual(after({ openedBy: 'finger', then: ['pointerdown'] }), [], 'tapped open, X tapped');
  assert.deepEqual(after({ openedBy: 'key', then: ['keydown', 'pointerdown'] }), [], 'Enter, then X clicked');
  assert.deepEqual(after({ openedBy: 'key', gone: true }), [], 'the button is no longer on the page');
});

test('closing while zoomed in brings the page back to its size, then lets the shopper zoom again', () => {
  const meta = { content: 'width=device-width, initial-scale=1' }; let later;
  const win = (scale) => ({ visualViewport: { scale }, document: { querySelector: () => meta }, setTimeout: (fn) => { later = fn; } });
  zoomOut(win(1));
  assert.equal(later, undefined);
  zoomOut(win(3));
  assert.match(meta.content, /maximum-scale=1$/);
  later();
  assert.equal(meta.content, 'width=device-width, initial-scale=1');
});
