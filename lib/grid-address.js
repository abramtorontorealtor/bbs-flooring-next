import { cleanSearch } from '@/lib/filter-values';

/**
 * The address bar of the product grids: what a grid may change in it, and when it is written.
 *
 * Not router.replace(): that asks the server for the page again, and two of those on top of each
 * other (a filter on arrival, two quick ticks) made Next load the whole page anew, up to 7 times.
 * Next follows history.replaceState by itself: useSearchParams and Back stay right, nothing is fetched.
 */

// The parameters each grid reads, and so the only ones it may write, move or remove. Everything else
// in an address (utm_*, gclid, fbclid, a name we never heard of) belongs to whoever put it there.
const SHARED = ['search', 'brand', 'species', 'sale', 'waterproof', 'new', 'clearance', 'width', 'thickness', 'finish', 'grade', 'wearLayer', 'acRating', 'sort', 'priceMin', 'priceMax'];
export const PRODUCTS_PARAMS = ['category', ...SHARED];
export const CATEGORY_PARAMS = ['collection', 'colour', 'click', 'cat', ...SHARED];

// Safari throws after 100 address changes in 10 seconds (WebKit, History.cpp), and Next adds one of
// its own to each of ours: one write in 300 ms is at most 68. Safari 16 and older count over 30
// seconds, so there one write in 700 ms.
const GAP_MS = maybeSafari16() ? 700 : 300;
const LEFT_KEY = 'bbs_grid_left'; // an address that was left before its last write landed
const WROTE_KEY = 'bbs_grid_wrote'; // our latest writes, for a reload that had already started by then
const OPENED = Date.now();

/**
 * Set.union came with Safari 17, as the 10 seconds did: a browser that has it is not a Safari 16. One
 * without it is asked who made it: Apple for every browser on an iPhone, Google for Chrome and Edge,
 * nobody ('') for Firefox (fixed in the HTML standard). No answer at all: it could be one, so yes.
 */
function maybeSafari16() {
  if (typeof Set.prototype.union === 'function') return false;
  const maker = globalThis.navigator?.vendor;
  return typeof maker !== 'string' || maker.startsWith('Apple');
}

let waiting = null; // a write inside the gap: { at: the address it is for, to, timer }
let lastWrite = 0;
let written = null;
let trail = []; // our latest writes: { at: the address that was replaced, time }
let leaving = null; // the address a link was tapped on, until the shopper touches the page again
let listening = false;

const here = () => window.location.pathname + window.location.search;

const note = (key, value) => sessionStorage.setItem(key, JSON.stringify(value));
const noted = (key) => { try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; } };

/**
 * The note that says this address is behind what the shopper last saw on it. A reload asks the
 * server for the address of that moment and the old page lives on until the answer is there: what
 * it still writes, once or more, is lost. So: this address was replaced by the page before this one,
 * after this one was asked for (give or take 2 seconds: a busy browser starts that clock late; not
 * performance.timeOrigin, which can be far off on a machine that slept).
 */
function lateNote() {
  const left = noted(LEFT_KEY);
  if (left?.at === here()) return left;
  const wrote = noted(WROTE_KEY);
  if (!wrote?.trail || wrote.to === here() || wrote.time >= OPENED) return null;
  const asked = Date.now() - performance.now();
  return wrote.trail.some((w) => w.at === here() && w.time > asked - 2000) ? wrote : null;
}

function put(url) {
  lastWrite = Date.now();
  // A link was tapped and the next page is on its way: told of a new address now, Next would call
  // that off. With its own state handed back Next takes no notice; the address is right all the same.
  const quiet = leaving === here();
  if (noted(LEFT_KEY)?.at === url) sessionStorage.removeItem(LEFT_KEY);
  trail = [...trail, { at: here(), time: lastWrite }].slice(-30);
  note(WROTE_KEY, { trail, to: url, time: lastWrite });
  window.history.replaceState(quiet ? window.history.state : null, '', url);
  written = url;
  if (quiet) leaving = url;
}

/** Writes what still waits. Left already (Back was faster)? Then a note for when the shopper returns. */
function land() {
  if (!waiting) return;
  const { at, to, timer } = waiting;
  waiting = null;
  clearTimeout(timer);
  if (here() === at) put(to);
  else note(LEFT_KEY, { at, to });
}

/** Every road off the page: a link, Enter in the search box, Back / Forward, another tab, a reload, closing. */
function listen() {
  if (listening) return;
  listening = true;
  const tap = (e) => {
    if (!e.target?.closest?.('a[href]')) return;
    leaving = here();
    land();
  };
  window.addEventListener('click', tap, true);
  window.addEventListener('pointerdown', () => { leaving = null; }, true);
  window.addEventListener('keydown', (e) => { leaving = null; if (e.key === 'Enter') land(); }, true);
  window.addEventListener('popstate', () => { land(); leaving = null; }, true);
  window.addEventListener('visibilitychange', land, true);
  window.addEventListener('pagehide', () => {
    if (!waiting) return;
    note(LEFT_KEY, { at: waiting.at, to: waiting.to }); // the browser need not take a write this late
    leaving = here();
    land();
  });
}

/** What the address asks for, for a grid that opens on it. */
export function readAddress(searchParams) {
  const late = typeof window === 'undefined' ? null : lateNote();
  return late ? new URLSearchParams(late.to.split('?')[1]) : searchParams;
}

/** Did the address change by anything but our own write (a link, Back)? */
export function changedElsewhere() {
  if (here() === written) return false;
  written = null;
  return true;
}

/**
 * Puts a grid's filters in the address. `owned` = the grid's parameters, `wanted` = its filters as a
 * query string, `untouched` = the shopper has changed nothing since he arrived.
 * Parameters of others keep their place and every character; ours take the places ours had, then the end.
 */
export function syncAddress(pathname, owned, wanted, { products, untouched }) {
  listen();
  if (waiting && waiting.at === here()) { clearTimeout(waiting.timer); waiting = null; } else land();
  if (window.location.pathname !== pathname) return; // Back was pressed: this is the next page's address already

  const isLate = Boolean(lateNote());
  const left = noted(LEFT_KEY);
  if (left && [left.at, left.to].includes(here())) sessionStorage.removeItem(LEFT_KEY);
  // An address that asks for nothing ('?sort=recommended') stays as it came.
  if (!wanted && untouched && !isLate) return;

  const isOurs = (part) => owned.includes([...new URLSearchParams(part).keys()][0]);
  const parts = window.location.search.slice(1).split('&').filter(Boolean);
  const next = wanted ? wanted.split('&') : [];
  const asked = cleanSearch(new URLSearchParams(window.location.search), products).split('&').filter(Boolean);
  const same = parts.every(isOurs)
    ? asked.join('&') === wanted
    : asked.filter(isOurs).sort().join('&') === [...next].sort().join('&');
  if (same) return;

  const query = [...parts.flatMap((part) => (isOurs(part) ? next.splice(0, 1) : [part])), ...next].join('&');
  const to = query ? `${pathname}?${query}` : pathname;
  const wait = lastWrite + GAP_MS - Date.now();
  if (wait > 0) waiting = { at: here(), to, timer: setTimeout(land, wait) };
  else put(to);
}
