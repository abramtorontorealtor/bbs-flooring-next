'use client';

// The cart's view of a price link. The link's code is kept in this browser (set by the price link
// page); the lines and whether the price still stands are read from the server every time.
import { useEffect, useMemo, useState } from 'react';
import { matchLinkLines, carriesQuotedPrice } from './match';

export const PRICE_LINK_KEY = 'bbs_price_link';

export const readPriceLinkCode = () => {
  try { return localStorage.getItem(PRICE_LINK_KEY) || null; } catch { return null; }
};
export const clearPriceLinkCode = () => {
  try { localStorage.removeItem(PRICE_LINK_KEY); } catch { /* private mode */ }
};

/**
 * @param cartItems  cart_items rows
 * @returns {{
 *   code: string|null,
 *   link: object|null,            the server's public view of the link
 *   quoted: Map<id, object>,      cart line id -> its link line (price locked, quantity fixed)
 *   issues: Map<id, string>,      cart line id -> 'ended' | 'changed' (blocks checkout until removed or reset)
 *   heldLabel: string|null,
 * }}
 */
export function usePriceLink(cartItems) {
  const [code, setCode] = useState(null);
  const [link, setLink] = useState(null);

  useEffect(() => { setCode(readPriceLinkCode()); }, []);
  useEffect(() => {
    if (!code) { setLink(null); return undefined; }
    let live = true;
    fetch(`/api/price-link/${encodeURIComponent(code)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && d?.success) setLink(d.link); })
      .catch(() => { /* the order route is the check that counts */ });
    return () => { live = false; };
  }, [code]);

  return useMemo(() => {
    const quoted = new Map();
    const issues = new Map();
    if (link && Array.isArray(link.lines) && link.lines.length) {
      if (link.state === 'open') {
        const { pairs, changed } = matchLinkLines(link.lines, cartItems || []);
        pairs.forEach((line, item) => quoted.set(item.id, line));
        changed.forEach(({ item }) => { if (carriesQuotedPrice(item, link.lines)) issues.set(item.id, 'changed'); });
      } else if (link.state !== 'not_found') {
        (cartItems || []).forEach((item) => { if (carriesQuotedPrice(item, link.lines)) issues.set(item.id, 'ended'); });
      }
    }
    return { code, link, quoted, issues, heldLabel: link?.held_label || null };
  }, [code, link, cartItems]);
}
