import { rememberCampaign } from '@/lib/track';

/**
 * Writes a grid's filters into the address bar. Not router.replace(): that asks the server for the
 * page again, and two of those on top of each other (a filter on arrival, two quick ticks) made Next
 * give up and load the whole page anew, up to 7 times. Next follows replaceState by itself:
 * useSearchParams and the Back button stay right, nothing is fetched and the page does not jump.
 */
export function writeAddress(pathname, search) {
  rememberCampaign(); // this write can take a utm off the address before the visit is logged
  window.history.replaceState(null, '', search ? `${pathname}?${search}` : pathname);
}
