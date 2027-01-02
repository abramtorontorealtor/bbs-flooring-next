/**
 * The rules behind every photo swipe on the site (components/SwipePhotos.jsx, components/PhotoViewer.jsx).
 * No DOM in here except backCloses, which takes the window it works on.
 */

/** Any whole number to a photo number 0..count-1: past the last photo comes the first. */
export const wrap = (i, count) => (count > 0 ? ((i % count) + count) % count : 0);

/** Shortest way from one photo to another when the set wraps round: +1 = next, -1 = previous. */
export function shortestStep(from, to, count) {
  const ahead = wrap(to - from, count);
  return ahead > count / 2 ? ahead - count : ahead;
}

/** Which way the finger is going: 'x', 'y', or null while it has hardly moved. */
export function dragAxis(dx, dy, slop = 8) {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < slop) return null;
  return Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
}

/**
 * Finger speed in px per ms over its last 100 ms of moving. samples: [{ x, y, t }] oldest first.
 * A finger that stopped before it lifted has no speed left.
 */
export function speed(samples, liftedAt) {
  const last = samples[samples.length - 1];
  if (liftedAt - last.t > 80) return { vx: 0, vy: 0 };
  const first = samples.find((s) => last.t - s.t <= 100);
  const ms = last.t - first.t;
  return ms > 0 ? { vx: (last.x - first.x) / ms, vy: (last.y - first.y) / ms } : { vx: 0, vy: 0 };
}

const FLICK = 0.2; // px per ms: an easy thumb flick is 75 px in a quarter of a second
const PULL = 0.3; // closing asks for a clearer move than turning a photo

/** Finger lifted after a sideways drag: 1 = next photo, -1 = previous, 0 = stay. */
export function swipeStep({ dx, vx, width, count }) {
  if (count < 2 || !dx) return 0;
  const way = dx < 0 ? 1 : -1;
  if (Math.abs(vx) >= FLICK) return Math.sign(vx) === Math.sign(dx) ? way : 0; // flicked back = changed his mind
  return Math.abs(dx) >= width * 0.25 ? way : 0;
}

/** Finger lifted after pulling the photo down: is it far or fast enough to close? */
export function pullsClosed({ dy, vy }) {
  if (dy <= 0) return false;
  return vy >= PULL ? dy >= 24 : vy > -PULL && dy >= 110;
}

/** The slides to keep on the page: this one, the one it came from (sliding out), and the neighbours. */
export function slidesAround({ pos, from }, count, neighbours = true) {
  const near = neighbours && count > 1 ? [pos - 1, pos, pos + 1] : [pos];
  return [...new Set([...near, from])].sort((a, b) => a - b);
}

/** Is a tap on the picture itself, or on the empty bands object-fit leaves around it? */
export function onPicture({ x, y, box, natural, enlarge }) {
  if (!natural.width || !natural.height) return true;
  let scale = Math.min(box.width / natural.width, box.height / natural.height);
  if (!enlarge) scale = Math.min(scale, 1);
  return Math.abs(x - (box.left + box.width / 2)) <= (natural.width * scale) / 2
    && Math.abs(y - (box.top + box.height / 2)) <= (natural.height * scale) / 2;
}

/** Leave the browser's own two-finger zoom: a page left zoomed in after the viewer closes is lost space. */
export function zoomOut(win) {
  const meta = win.document.querySelector('meta[name="viewport"]');
  if (!meta || !(win.visualViewport?.scale > 1.05)) return;
  const usual = meta.content;
  meta.content = `${usual}, maximum-scale=1`; // the browser zooms out to fit, then zooming is allowed again
  win.setTimeout(() => { meta.content = usual; }, 300);
}

let opened = 0;

/**
 * The phone's Back closes the viewer and stays on the page: opening adds one history entry (same
 * address), closing any other way takes it off again. An entry left over from a reload is reused.
 * The page stays where it was when the viewer opened (see stay).
 */
export function backCloses(win, onClose) {
  const { scrollY, location: { href } } = win;
  const mine = () => win.history.state?.photoViewer;
  const key = mine() || `${Date.now()}-${++opened}`;
  if (!mine()) {
    // A close may still owe this entry its 'auto' (stay, below): a viewer opened before that timer would copy 'manual' for good.
    win.history.scrollRestoration = 'auto'; // set nowhere else on the site
    win.history.pushState({ photoViewer: key }, ''); // Next copies its own router state into the entry
  }
  let open = true;
  const stop = () => { open = false; win.removeEventListener('popstate', onPop); };
  // On an address that ends in #something the step back makes the browser scroll there. Chromium does it
  // after popstate and asks scrollRestoration first; Safari has already started, a scroll of our own ends it.
  const stay = () => {
    if (win.location.href !== href) return; // Back went further than this page
    const usual = win.history.scrollRestoration;
    win.history.scrollRestoration = 'manual';
    win.scrollTo({ top: scrollY, behavior: 'instant' });
    win.setTimeout(() => { win.history.scrollRestoration = usual; }, 0);
  };
  function onPop() {
    if (mine() === key) return;
    stop();
    stay();
    onClose();
  }
  win.addEventListener('popstate', onPop);
  return {
    stop,
    close() {
      if (!open) return;
      stop();
      onClose();
      if (mine() !== key) return;
      win.addEventListener('popstate', stay, { once: true });
      win.history.back();
    },
  };
}

/**
 * Closed with a key, the viewer gives the focus back to the button that opened it. Closed with a finger or
 * a mouse it does not: some tiles would be left with a focus ring. Make it before the viewer takes the focus.
 */
export function focusBack(win, opener) {
  let keys = opener.matches(':focus-visible'); // was a key the last thing used?
  const pressed = () => { keys = true; };
  const touched = () => { keys = false; };
  win.addEventListener('keydown', pressed, true);
  win.addEventListener('pointerdown', touched, true);
  return {
    stop() {
      win.removeEventListener('keydown', pressed, true);
      win.removeEventListener('pointerdown', touched, true);
    },
    give() {
      if (keys && opener.isConnected) opener.focus({ preventScroll: true });
    },
  };
}
