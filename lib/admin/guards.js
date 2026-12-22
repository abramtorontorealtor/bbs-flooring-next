/**
 * Small guards for one-click admin buttons that cannot be undone
 * (CRM stress test round 1, Dec 22 2026). Pure except typedConfirm, which needs a browser.
 */

/** A browser prompt that only passes when the word is typed. OK on an empty box is a no. */
export function typedConfirm(message, word = 'DELETE') {
  if (typeof window === 'undefined') return false;
  const typed = window.prompt(`${message}\n\nType ${word} to go ahead. Anything else leaves it alone.`);
  return typed != null && typed.trim().toUpperCase() === String(word).toUpperCase();
}

/**
 * Bulk price box on the Variants tab: "+0.50", "-0.25" or "=4.99".
 * Returns { ok:true, mode:'set'|'add', amount } or { ok:false, error }.
 * A comma, a stray letter, or an empty number is refused; parseFloat used to turn
 * "4,99" into 4 and "=abc" into NaN, which saved as a blank price.
 */
export function parsePriceAdjustment(input) {
  const raw = String(input ?? '').trim().replace(/\s+/g, '').replace(/^([=+-]?)\$/, '$1');
  const m = raw.match(/^([=+-])(\d+(?:\.\d{1,2})?|\.\d{1,2})$/);
  if (!m) {
    return { ok: false, error: `"${String(input ?? '').trim()}" is not a price change. Use +0.50, -0.25 or =4.99 (a dot, not a comma). Nothing was changed.` };
  }
  const n = parseFloat(m[2]);
  if (m[1] === '=') {
    if (!(n > 0)) return { ok: false, error: 'A price has to be above $0. Nothing was changed.' };
    return { ok: true, mode: 'set', amount: n };
  }
  return { ok: true, mode: 'add', amount: m[1] === '-' ? -n : n };
}

/** New price for one variant, rounded to cents; null when it would be $0 or less. */
export function applyPriceAdjustment(current, adj) {
  const base = Number(current) || 0;
  const next = Math.round((adj.mode === 'set' ? adj.amount : base + adj.amount) * 100) / 100;
  return next > 0 ? next : null;
}
