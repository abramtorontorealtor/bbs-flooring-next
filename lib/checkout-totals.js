// Delivery choices, fees, HST and the freight rule for the cart AND the checkout screen.
// Display only: what an order is billed is worked out again on the server
// (app/api/orders/create/route.js, which keeps its own copy of the rate and the fees;
// tests/checkout-totals.test.mjs fails if the two ever differ).
// The subtotal is always handed in. Line prices (trade, quoted, promo) are never worked out here.

export const HST_RATE = 0.13; // Ontario

/** Same order and wording on both pages. `value` is what the order stores. */
export const DELIVERY_OPTIONS = [
  { value: 'delivery', testId: 'garage', label: 'Delivery to GTA', note: 'Flat rate, to your garage', fee: 140 },
  { value: 'inside', testId: 'inside', label: 'Inside House Delivery', note: 'Delivery inside your home', fee: 200 },
  { value: 'pickup', testId: 'pickup', label: 'Warehouse Pickup', note: null, fee: 0 },
];
const FEES = Object.fromEntries(DELIVERY_OPTIONS.map((o) => [o.value, o.fee]));

export const isDeliveryChoice = (value) => Object.hasOwn(FEES, value ?? '');
export const feeLabel = (value) => (FEES[value] > 0 ? `$${FEES[value]}` : 'Free');

export const FREIGHT_ZONE_NAME = 'outside our standard GTA delivery zone';
export const FREIGHT_LABEL = 'Long Distance Freight (Quote Required)';

/**
 * Postal codes starting with M or L are in the delivery zone; anything else is a freight quote.
 * Hands back the empty value itself while there is no postal code: checkout sends this to the order route.
 */
export function isOutOfZone(postalCode) {
  return postalCode && !['M', 'L'].includes(postalCode.toUpperCase()[0]);
}

/** Goods + delivery + HST on both, before any card fee. No choice yet, or out of zone: no delivery fee. */
export function deliveredTotals({ subtotal, delivery = '', postalCode = '' }) {
  const deliveryFee = isOutOfZone(postalCode) ? 0 : (isDeliveryChoice(delivery) ? FEES[delivery] : 0);
  // HST applies to goods + delivery (delivery/freight is a taxable supply in
  // Ontario). Must match orders/create server billing. (Fix Aug 14 2026.)
  const tax = (subtotal + deliveryFee) * HST_RATE;
  return { subtotal, deliveryFee, tax, total: subtotal + tax + deliveryFee };
}

/** The name beside the figure: the delivery part is still open until a row is picked. */
export function totalLabel({ delivery = '', postalCode = '' } = {}) {
  return !isOutOfZone(postalCode) && !delivery ? 'Total (before delivery)' : 'Total';
}

// ── The card fee, in words ──
// Checkout starts on Credit Card and adds the fee there, so the cart says it first, in the same
// words. Words only: the fee itself is worked out in CheckoutClient.jsx and billed by the order route.
export const CARD_FEE_NOTE = '2.9% processing fee applies';               // under Credit Card at checkout
export const CARD_FEE_LINE = 'Credit Card Processing Fee (2.9%)';         // checkout's Order Summary
export const CART_FEE_NOTE = `Paying by Credit Card? ${CARD_FEE_NOTE} at checkout. No fee with E-Transfer.`;
export const CART_FEE_SHORT = `Credit Card: ${CARD_FEE_NOTE}`;            // the cart's phone bar

// ── The choice, carried between the cart and the checkout (this tab only) ──
const CHOICE_KEY = 'bbs_delivery_choice';

/** The saved choice, or '' when there is none, it is not one of ours, or storage is blocked. */
export function readDeliveryChoice() {
  try {
    const v = sessionStorage.getItem(CHOICE_KEY);
    return isDeliveryChoice(v) ? v : '';
  } catch { return ''; }
}

export function saveDeliveryChoice(value) {
  try {
    if (isDeliveryChoice(value)) sessionStorage.setItem(CHOICE_KEY, value);
    else sessionStorage.removeItem(CHOICE_KEY);
  } catch { /* private mode: the shopper picks again at checkout */ }
}
