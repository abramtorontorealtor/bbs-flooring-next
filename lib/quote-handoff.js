// A finished quote on its way from the calculator to /quote-booking, in the same tab.
//
// The address used to carry the whole quote as JSON, with the customer's name, email and phone, where
// page-view tracking reads it (until Dec 27 2026). Now the quote waits in sessionStorage under a random
// ref; the address holds the ref and what the planner link already shows: floor, sq ft, estimate.

const KEY = 'bbs_booking_quote';

function stash(handoff) {
  const ref = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ ...handoff, ref }));
    return ref;
  } catch {
    return null; // storage blocked: the booking page still opens, with nothing filled in
  }
}

/**
 * Address of the booking page for this quote.
 * @param handoff { quote, quoteId, estimate }: the quote as /api/quotes/send takes it, the id of its
 *   saved row (null = none yet), the total shown on screen
 */
export function quoteBookingHref(path, handoff) {
  const params = new URLSearchParams();
  if (handoff.quote.product_name) params.set('product', handoff.quote.product_name);
  if (handoff.quote.square_footage) params.set('sqft', String(handoff.quote.square_footage));
  if (handoff.estimate) params.set('estimate', Number(handoff.estimate).toFixed(2));
  const ref = stash(handoff);
  if (ref) params.set('quote_ref', ref);
  return `${path}?${params}`;
}

const EMPTY = { quote: {}, quoteId: null, estimate: null };

/** What the booking page starts from: the stashed quote this address names, an old ?quote=<JSON>, or nothing. */
export function readQuoteHandoff(searchParams) {
  const old = searchParams.get('quote');
  if (old) {
    try {
      const quote = JSON.parse(decodeURIComponent(old));
      if (quote && typeof quote === 'object') return { ...EMPTY, quote, estimate: quote.total };
    } catch { /* not ours */ }
    return EMPTY;
  }
  const ref = searchParams.get('quote_ref');
  if (!ref || typeof window === 'undefined') return EMPTY;
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(KEY));
    if (saved?.ref === ref && saved.quote) return { ...EMPTY, ...saved };
  } catch { /* storage blocked or not ours */ }
  return EMPTY;
}

/** Take an old ?quote=<JSON> out of the address bar and the history entry; a reload still finds the quote. */
export function cleanQuoteAddress(handoff) {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('quote')) return;
  url.searchParams.delete('quote');
  const ref = handoff.quote.total ? stash(handoff) : null;
  if (ref) url.searchParams.set('quote_ref', ref);
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
}
