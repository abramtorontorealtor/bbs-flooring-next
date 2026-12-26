// Checkout: which email + cart to save when a shopper has not ordered (POST /api/tracking/abandoned).
// Pure logic, no browser globals: components/CheckoutClient.jsx decides WHEN, this decides WHAT and
// makes sure the same data is never sent twice from one browser. The route uses isCompleteEmail too.

const SAVED = 'bbs_checkout_captured'; // localStorage: save keys already sent
const LEFT = 'bbs_checkout_left';      // localStorage: email + cart pairs already reported as a leave
const SENT_MAX = 20;
export const PAGE_MAX = 10;            // requests from one page life, whatever happens
const PAGE = { sent: 0 };

/** Looks like a finished address: something@something.tld, no spaces. */
export function isCompleteEmail(value) {
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/.test(String(value || '').trim());
}

// FNV-1a, 32 bit: the keys are kept in the browser and must not hold the address or phone itself.
function hash(text) {
  let h = 0x811c9dc5;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 0x01000193) >>> 0;
  return h.toString(36);
}

/** Same email + same goods = same key. Prices are left out: a trade price arriving late is not a new cart. */
export function captureKey(email, cartItems) {
  const lines = (cartItems || []).map((i) => [
    i.product_id || i.product_name || '', i.sku || '', i.variant_label || '',
    i.boxes_required || 0, i.quantity || i.transition_quantity || 0,
  ].join('~')).sort().join('|');
  return hash(`${String(email || '').trim().toLowerCase()}|${lines}`);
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
      quantity: item.quantity || item.transition_quantity,
      line_total: item.line_total,
    })),
    cartValue: cartItems.reduce((sum, item) => sum + (item.line_total || 0), 0),
    pageUrl,
  };
}

/** The save key: email + goods + name + phone digits. A new name or phone is a new save; the same data never is. */
export function saveKey(payload, cartItems) {
  const contact = `${String(payload?.customerName || '').trim()}|${String(payload?.customerPhone || '').replace(/\D/g, '')}`;
  return `${captureKey(payload?.customerEmail, cartItems)}.${hash(contact)}`;
}

/**
 * Holds the latest capture and sends it with a `stage`:
 *   save() -> 'save' (quiet): the row in the CRM gets the newest name, phone and cart. Once per save key.
 *   left() -> 'left' (they really left): the owner is alerted. Once per email + cart, also when the
 *             same data already went out as a save: the two have separate memories.
 * `send(payload)` returns true once the browser has taken the request; only then is it remembered.
 * `storage` (localStorage) may be missing or refuse writes. `page` counts requests for the whole page
 * life, so coming back to /checkout without a reload does not start a new count.
 */
export function createCaptureQueue({ send, storage = null, page = PAGE }) {
  const memory = new Set();
  let pending = null;

  const stored = (name) => {
    try {
      const list = JSON.parse(storage?.getItem(name) || '[]');
      return Array.isArray(list) ? list : [];
    } catch { return []; }
  };
  const wasSent = (name, key) => memory.has(`${name}:${key}`) || stored(name).includes(key);
  const remember = (name, key) => {
    memory.add(`${name}:${key}`);
    try { storage?.setItem(name, JSON.stringify([...stored(name).filter((k) => k !== key), key].slice(-SENT_MAX))); } catch { /* private mode */ }
  };
  const sendAs = (stage, limit) => {
    if (page.sent >= limit) return false;
    if (!send({ ...pending.payload, stage })) return false; // not taken by the browser: the next try sends it
    page.sent += 1;
    return true;
  };

  return {
    /** Replace what is held. null (no complete email, no cart) empties it. */
    queue(payload, cartItems) {
      pending = payload ? { payload, leftKey: captureKey(payload.customerEmail, cartItems), saveKey: saveKey(payload, cartItems) } : null;
    },
    clear() { pending = null; },
    /** Both return true when a request went out. */
    save() {
      if (!pending || wasSent(SAVED, pending.saveKey)) return false;
      if (!sendAs('save', PAGE_MAX - 1)) return false; // the last request is kept for a leave
      remember(SAVED, pending.saveKey);
      return true;
    },
    left() {
      if (!pending || wasSent(LEFT, pending.leftKey)) return false;
      if (!sendAs('left', PAGE_MAX)) return false;
      remember(LEFT, pending.leftKey);
      remember(SAVED, pending.saveKey); // it carried the same data
      return true;
    },
  };
}
