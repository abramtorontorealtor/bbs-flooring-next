// Browser side of the trade activation link (/trade/activate + the account page). No secrets here:
// the token came from the applicant's own approval email and the server checks it.
export const TRADE_ACTIVATE_KEY = 'bbs-trade-activate';

/** POST the link to the server for the signed-in account. -> { ok, error? } */
export async function postTradeActivation({ a, t }) {
  try {
    const res = await fetch('/api/trade/activate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ a, t }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) return { ok: true };
    return { ok: false, error: data.error || 'failed' };
  } catch {
    return { ok: false, error: 'network' };
  }
}

/**
 * Account page, after sign-up: finish a link remembered on this device. Keeps the link only while
 * the visitor is not signed in yet; any final answer from the server clears it.
 */
export async function finishRememberedActivation() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(TRADE_ACTIVATE_KEY) || 'null'); } catch { saved = null; }
  if (!saved || typeof saved.a !== 'string' || typeof saved.t !== 'string') return { ran: false };
  const result = await postTradeActivation(saved);
  if (result.ok || !['sign_in', 'network', 'failed', 'Too many requests'].includes(result.error)) {
    try { localStorage.removeItem(TRADE_ACTIVATE_KEY); } catch { /* ignore */ }
  }
  return { ran: true, ok: result.ok };
}
