// How much of a card hold to take for an order (app/api/stripe/capture). Stripe allows ONE capture per
// hold and releases the rest at once, so the amount must be right the first time: the order row decides.
// Pure: no Stripe, no database.

/**
 * `orderTotal` is the order row's total in dollars, `amountCapturable` what Stripe still holds, in cents.
 * Returns { ok: true, cents, partial } or { ok: false, reason, cents? }:
 *   'no_total'   the total is missing, not a number, or under 1.00
 *   'no_hold'    there is no hold to take from
 *   'above_hold' the order is more than the hold
 */
export function captureAmount(orderTotal, amountCapturable) {
  const dollars = ['number', 'string'].includes(typeof orderTotal) ? Number(orderTotal) : NaN;
  if (!Number.isFinite(dollars) || dollars < 1) return { ok: false, reason: 'no_total' };
  if (!Number.isInteger(amountCapturable) || amountCapturable <= 0) return { ok: false, reason: 'no_hold' };
  const cents = Math.round(dollars * 100);
  if (cents > amountCapturable) return { ok: false, reason: 'above_hold', cents };
  return { ok: true, cents, partial: cents < amountCapturable };
}
