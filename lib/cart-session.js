// ── Cart rows name their cart ────────────────────────────────────────────────────────────
// Every browser call on cart_items carries the cart it is for in an `x-cart-session` header
// (the id this browser keeps in localStorage `bbs_session_id`). The database rule that goes
// with it lets the public key read or change only the rows of that one cart, so nobody can
// list, edit or empty every cart with the key the site ships to the browser. The header is
// sent before the rule is switched on: a tab still running older code sends none, and under
// the rule its cart would read empty.
export const CART_TABLE = 'cart_items';
export const CART_SESSION_HEADER = 'x-cart-session';
const CART_SESSION_RE = /^[A-Za-z0-9_.-]{1,128}$/;

export function cartSessionFor(explicit) {
  let sid = typeof explicit === 'string' && explicit ? explicit : null;
  if (!sid) {
    try { sid = typeof window !== 'undefined' ? window.localStorage.getItem('bbs_session_id') : null; } catch { sid = null; }
  }
  return sid && CART_SESSION_RE.test(sid) ? sid : null;
}

/** Adds the cart header to a built query on cart_items; any other table passes through. */
export function withCartSession(query, tableName, explicitSession) {
  if (tableName !== CART_TABLE || !query || typeof query.setHeader !== 'function') return query;
  const sid = cartSessionFor(explicitSession);
  return sid ? query.setHeader(CART_SESSION_HEADER, sid) : query;
}
