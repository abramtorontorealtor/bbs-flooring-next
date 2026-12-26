// Checkout: which email + cart to save when a shopper has not ordered (POST /api/tracking/abandoned).
// Pure logic, no browser globals: components/CheckoutClient.jsx decides WHEN, this decides WHAT and
// makes sure the same email with the same cart is never sent twice from one browser.

const SENT_KEY = 'bbs_checkout_captured';
const SENT_MAX = 20;

/** Looks like a finished address: something@something.tld, no spaces. */
export function isCompleteEmail(value) {
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/.test(String(value || '').trim());
}

/** Same email + same goods = same key. Prices are left out: a trade price arriving late is not a new cart. */
export function captureKey(email, cartItems) {
  const lines = (cartItems || []).map((i) => [
    i.product_id || i.product_name || '', i.sku || '', i.variant_label || '',
    i.boxes_required || 0, i.quantity || i.transition_quantity || 0,
  ].join('~')).sort().join('|');
  // Hashed (FNV-1a, 32 bit): the key is kept in the browser and must not hold the address itself.
  let h = 0x811c9dc5;
  for (const ch of `${String(email || '').trim().toLowerCase()}|${lines}`) {
    h = Math.imul(h ^ ch.codePointAt(0), 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** The body /api/tracking/abandoned reads, or null while there is no complete email or no cart. */
export function buildCapture({ form, cartItems, pageUrl }) {
  const email = String(form?.customer_email || '').trim();
  if (!isCompleteEmail(email) || !cartItems?.length) return null;
  return {
    customerName: form.customer_name || '',
    customerEmail: email,
    customerPhone: form.customer_phone || '',
    cartItems: cartItems.map((item) => ({
      product_name: item.product_name,
      boxes_required: item.boxes_required,
      actual_sqft: item.actual_sqft,
      line_total: item.line_total,
    })),
    cartValue: cartItems.reduce((sum, item) => sum + (item.line_total || 0), 0),
    pageUrl,
  };
}

/**
 * Holds the latest capture until flush(). `send(payload)` returns true once the browser has taken the
 * request; only then is the key remembered. `storage` (localStorage) may be missing or refuse writes.
 */
export function createCaptureQueue({ send, storage = null }) {
  const memory = new Set();
  let pending = null;

  const stored = () => {
    try {
      const list = JSON.parse(storage?.getItem(SENT_KEY) || '[]');
      return Array.isArray(list) ? list : [];
    } catch { return []; }
  };
  const wasSent = (key) => memory.has(key) || stored().includes(key);
  const remember = (key) => {
    memory.add(key);
    try { storage?.setItem(SENT_KEY, JSON.stringify([...stored().filter((k) => k !== key), key].slice(-SENT_MAX))); } catch { /* private mode */ }
  };

  return {
    /** Replace what is waiting. null (no complete email, no cart) empties it. */
    queue(payload, key) { pending = payload ? { payload, key } : null; },
    clear() { pending = null; },
    /** Send what is waiting, once. Returns true when a request went out. */
    flush() {
      if (!pending) return false;
      const { payload, key } = pending;
      if (wasSent(key)) { pending = null; return false; }
      if (!send(payload)) return false; // not taken by the browser: keep it for the next try
      remember(key);
      pending = null;
      return true;
    },
  };
}
