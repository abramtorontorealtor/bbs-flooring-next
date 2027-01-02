// Server only (node:crypto): the key an order link carries, and when a link without one still opens.
// Order numbers run in a row (BBS-10110, BBS-10111 ...), so a number alone must not open a pay page or
// say anything about an order (Jan 2 2027). The key is made from orders.id and a server secret: nothing
// is stored, and the id itself is never in a link (POST /api/stripe/checkout takes a bare id).
// Changing the secret ends every link already sent.
import { createHmac, timingSafeEqual } from 'node:crypto';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Links sent before the keys went live have none. Orders made before this moment may still open bare. */
export const BARE_LINK_CUTOFF = '2027-01-05T00:00:00Z';
const BARE_RESUME_MS = 30 * DAY_MS; // the recovery email
const BARE_LOOKUP_MS = 2 * DAY_MS;  // the way back from Stripe

/** The key of one order: 32 characters, safe in an address. Needs the row's own `id`. */
export function orderKey(order) {
  const secret = process.env.ORDER_LINK_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error('order link: no secret is set');
  if (!order?.id) throw new Error('order link: the order has no id');
  return createHmac('sha256', secret).update(`order-link-v1:${order.id}`).digest('base64url').slice(0, 32);
}

/** Is `k` this order's key? Constant time. */
export function keyMatches(order, k) {
  if (!order?.id || typeof k !== 'string') return false;
  const want = Buffer.from(orderKey(order));
  const got = Buffer.from(k);
  return got.length === want.length && timingSafeEqual(got, want);
}

function bareOpens(order, maxAgeMs, now) {
  const made = Date.parse(order?.created_at); // NaN compares false: an order with no date stays shut
  return made < Date.parse(BARE_LINK_CUTOFF) && now - made < maxAgeMs;
}

/** May this order be resumed by someone without its key? */
export const bareResumeOpens = (order, now = Date.now()) => bareOpens(order, BARE_RESUME_MS, now);
/** May this order be looked up by someone without its key? */
export const bareLookupOpens = (order, now = Date.now()) => bareOpens(order, BARE_LOOKUP_MS, now);
