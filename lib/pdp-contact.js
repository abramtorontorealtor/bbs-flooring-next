// Phone / text / WhatsApp taps made on a product page -> one `cta_click` row each in site_events.
//   meta.cta = pdp_call | pdp_text | pdp_whatsapp, meta.placement = where on the page.
//
// ProductDetailClient registers the floor on screen with usePdpProduct(). Links that also live on
// other pages (header, footer, product cards, trust strip, documents) call trackPdpTap() too: with
// no product page open it does nothing, so other pages write no new rows.
// Links that already write their own cta_click (ClosurePopup) spread pdpProductFields() into it
// instead of calling trackPdpTap(), so one tap is never two rows.
import { useEffect } from 'react';
import { track } from '@/lib/track';

let current = null; // { product_id, product_slug, product_name } of the product page on screen

export function setPdpProduct(fields) {
  current = fields || null;
}

/** Product fields of the open product page, or {} on every other page. */
export function pdpProductFields() {
  return current ? { ...current } : {};
}

export function usePdpProduct(product, slug) {
  const id = product?.id ?? null;
  const name = product?.name ?? null;
  useEffect(() => {
    if (!id) return undefined;
    setPdpProduct({ product_id: id, product_slug: slug, product_name: name });
    return () => setPdpProduct(null);
  }, [id, name, slug]);
}

/**
 * @param {'call'|'text'|'whatsapp'} channel
 * @param {string} placement - where on the page
 * @param {object} [cardProduct] - a product card names ITS floor; the page is in the row's `path`
 */
export function trackPdpTap(channel, placement, cardProduct = null) {
  try {
    if (!current) return;
    const fields = cardProduct?.id
      ? { product_id: cardProduct.id, product_slug: cardProduct.slug, product_name: cardProduct.name }
      : current;
    track('cta_click', { ...fields, meta: { cta: `pdp_${channel}`, placement } });
  } catch { /* tracking must never break a tap */ }
}
