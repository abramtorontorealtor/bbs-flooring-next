import { rememberCampaign } from '@/lib/track';

// Safari throws after 100 address changes in 30 seconds, and Next adds one of its own to each of
// ours. Past 40 (a shopper playing with the price slider) the address waits for the window to pass.
const LIMIT = 40;
const WINDOW_MS = 30000;
let recent = [];

/**
 * Writes a grid's filters into the address bar. Not router.replace(): that asks the server for the
 * page again, and two of those on top of each other (a filter on arrival, two quick ticks) made Next
 * give up and load the whole page anew, up to 7 times. Next follows replaceState by itself:
 * useSearchParams and the Back button stay right, nothing is fetched and the page does not jump.
 * Returns what takes back a write that still waits: an effect hands it to React as its clean-up.
 */
export function writeAddress(pathname, search) {
  const now = Date.now();
  recent = recent.filter((at) => now - at < WINDOW_MS);
  if (recent.length >= LIMIT) {
    const timer = setTimeout(() => writeAddress(pathname, search), recent[0] + WINDOW_MS - now);
    return () => clearTimeout(timer);
  }
  recent.push(now);
  rememberCampaign(); // this write can take a utm off the address before the visit is logged
  window.history.replaceState(null, '', search ? `${pathname}?${search}` : pathname);
  return undefined;
}
