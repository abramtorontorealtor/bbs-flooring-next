// The shape of an order link, and taking its key out of the address bar. Client-safe: no crypto here.
// The key itself is made on the server (lib/order-link.js).

const SAVED = 'bbs_order_link'; // sessionStorage, this tab only: { n: order number, k: its key }

const tail = (k) => (k ? `&k=${encodeURIComponent(k)}` : '');
/** Opens 'Complete Your Order' on the checkout page. */
export const resumePath = (orderNumber, k) => `/checkout?resume_order=${encodeURIComponent(orderNumber)}${tail(k)}`;
/** Where Stripe sends the browser after a payment. */
export const paidPath = (orderNumber, k) => `/checkout?payment_success=true&order_number=${encodeURIComponent(orderNumber)}${tail(k)}`;
/** What the page asks the server after a payment. */
export const lookupPath = (orderNumber, k) => `/api/orders/lookup?order_number=${encodeURIComponent(orderNumber)}${tail(k)}`;

/** The same address without `k`. Every other parameter stays as it was written, in its place. */
export function withoutOrderKey(href) {
  const [, path, query, hash] = String(href).match(/^([^?#]*)(?:\?([^#]*))?(#.*)?$/s);
  if (query === undefined) return String(href);
  const kept = query.split('&').filter((part) => part.split('=')[0] !== 'k').join('&');
  return path + (kept ? `?${kept}` : '') + (hash || '');
}

/**
 * The key in this page's address, which is then taken out of the address. A reload, or Back from
 * Stripe, opens the address without it, so the tab keeps it for the same order number.
 * `keep` leaves the address as it is: the 'Complete Your Order' screen keeps its key, so the link still
 * works when the shopper copies it, sends it to the person who pays, or taps 'Open in Safari' from a mail app.
 */
export function takeOrderKey(orderNumber, keep = false) {
  const k = new URLSearchParams(window.location.search).get('k');
  if (!k) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SAVED) || 'null');
      return saved?.n === orderNumber ? saved.k : null;
    } catch { return null; }
  }
  try { sessionStorage.setItem(SAVED, JSON.stringify({ n: orderNumber, k })); } catch { /* private mode */ }
  if (keep) return k;
  try {
    const clean = withoutOrderKey(window.location.pathname + window.location.search + window.location.hash);
    const before = window.history.state;
    // null: Next follows the new address and adds its own state (see lib/grid-address.js).
    window.history.replaceState(null, '', clean);
    // Next was not listening yet, so its state is gone: put it back, or Back would stop working.
    if (before && !window.history.state) window.history.replaceState(before, '', clean);
  } catch { /* the address keeps the key; the order still opens */ }
  return k;
}
