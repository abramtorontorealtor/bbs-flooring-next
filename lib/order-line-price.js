// Server-side unit price for one flooring line of an order (app/api/orders/create).
//
// The order route used to price every line from the product ROW
// (sale_price_per_sqft ?? price_per_sqft). That is wrong for products sold by option
// (products.has_variants + variants_json), where each width / grade carries its own price:
//   - hide_price brands (Vidar): the row price is a hidden internal figure. The only price a
//     shopper may be billed is a LIVE supplier promo on the exact option (lib/promo-price.js).
//     No live promo on that option = the line is refused, never billed at the hidden figure.
//   - priced brands (Impressive): the option's own price is billed, not the parent row's.
//
// The option is identified by the cart line's SKU (variants_json[].sku). The client's
// price_per_sqft / line_total are never read.
//
// Trade price (Dec 25 2026): `opts.trade === true` = the buyer is an approved trade account.
// The line is priced as above first, then lib/trade-price.js takes its flat rate off a
// regular-price line (never a sale, clearance, promo, quoted or call-for-price line). The
// caller decides who is trade: the server from the signed-in session (lib/trade/session.js),
// never from the posted body. Without the flag nothing changes.

import { parseVariants, variantPromoPrice, activePromo } from './promo-price.js';
import { withTradePrice } from './trade-price.js';

const rowPrice = (p) => (p.sale_price_per_sqft != null ? p.sale_price_per_sqft : p.price_per_sqft) || 0;

function findVariant(product, item) {
  if (!product?.has_variants) return null;
  const sku = String(item?.sku || '').trim();
  if (!sku) return null;
  return parseVariants(product).find((v) => String(v?.sku || '').trim() === sku) || null;
}

/**
 * @returns {{ unit: number|null, source: 'row'|'option'|'promo'|'trade'|null, refuse: null|'PRICE_UNAVAILABLE'|'OUT_OF_STOCK', variant: object|null, promo: object|null, trade?: { rate: number, regular: number } }}
 */
export function priceOrderLine(product, item, now = new Date(), opts = {}) {
  const lp = priceRegularLine(product, item, now || new Date());
  return opts && opts.trade === true ? withTradePrice(product, lp) : lp;
}

function priceRegularLine(product, item, now) {
  const variant = findVariant(product, item);

  if (product.hide_price === true) {
    const unit = variant ? variantPromoPrice(product, variant, now) : null;
    if (unit == null) {
      // A promo option that sold out reads as sold out; everything else is "no price to bill".
      const promoLive = !!activePromo(product, now);
      const soldOut = promoLive && variant && Number(variant.promo_price) > 0 && variant.in_stock === false;
      return { unit: null, source: null, refuse: soldOut ? 'OUT_OF_STOCK' : 'PRICE_UNAVAILABLE', variant, promo: null };
    }
    return { unit, source: 'promo', refuse: null, variant, promo: activePromo(product, now) };
  }

  if (variant) {
    if (variant.in_stock === false && !variant.made_to_order) {
      return { unit: null, source: null, refuse: 'OUT_OF_STOCK', variant, promo: null };
    }
    const sale = Number(variant.sale_price);
    const regular = Number(variant.price_per_sqft);
    const unit = variant.on_sale && Number.isFinite(sale) && sale > 0 ? sale : regular;
    if (Number.isFinite(unit) && unit > 0) return { unit, source: 'option', refuse: null, variant, promo: null };
  }

  return { unit: rowPrice(product), source: 'row', refuse: null, variant, promo: null };
}
