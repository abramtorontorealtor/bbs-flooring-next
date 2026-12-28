// Which option of a floor a quote is for, and its price (Dec 28 2026). Pure, no I/O.
//
// A floor sold by option (products.has_variants + variants_json) has a price per width / grade; the
// row carries one of them. The calculator, /api/quotes/send and the quote resume link all read the
// option and its price here. No price rule lives here: the option's price is priceOrderLine's answer
// (the cart and the order route), the opening option is defaultVariant's (the product page).

import { priceOrderLine } from './order-line-price.js';
import { defaultVariant, parseVariants, variantOptionLabel } from './promo-price.js';

const text = (v) => String(v ?? '').trim();

/** The option this quote is for: the one picked, else the one the product page opens on. Null = floor without options. */
export function quotedOption(product, sku) {
  if (!product?.has_variants) return null;
  const picked = text(sku);
  return (picked && parseVariants(product).find((v) => text(v?.sku) === picked)) || defaultVariant(product);
}

/** What a quote carries about its option: { sku, label }, label as stored. */
export const optionTag = (option) => (option ? { sku: text(option.sku), label: text(option.label) || variantOptionLabel(option) } : null);

/**
 * The price the product page shows, before any trade price: the option's own, or for a floor without
 * options the sale price when there is one below the regular price. A sold-out option keeps its price
 * on the page, so stock is not read here; the cart is where it is refused.
 */
export function quotedUnit(product, option = null) {
  if (option) {
    const one = { ...product, variants_json: [{ ...option, in_stock: true }] };
    return Number(priceOrderLine(one, { sku: option.sku }).unit) || 0;
  }
  const regular = Number(product?.price_per_sqft) || 0;
  const sale = Number(product?.sale_price_per_sqft) || 0;
  return sale > 0 && (regular === 0 || sale < regular) ? sale : regular;
}

const FEED_FIELDS = ['sku', 'label', 'pattern', 'width', 'grade', 'veneer', 'price_per_sqft', 'sale_price', 'on_sale', 'in_stock', 'made_to_order'];

/** A row for /api/products/calculator: options cut down to what the functions above read, none on any other floor. */
export function withQuoteOptions({ variants_json, ...row }) {
  if (!row.has_variants || row.hide_price !== false) return row;
  const options = parseVariants({ variants_json }).map((v) => Object.fromEntries(FEED_FIELDS.filter((k) => v[k] != null).map((k) => [k, v[k]])));
  return { ...row, variants_json: options };
}

// quotes has no option column, and product_name is matched by name (the resume link, the booking step,
// the showroom sort), so the option travels as one line of the row's notes.
const NOTE = /^Option: .*\[([^\[\]\n]+)\]$/m;
const oneLine = (v, max) => text(v).replace(/[\s\[\]]+/g, ' ').slice(0, max);

/** The option named in a posted quote, made safe to store and print. Null when it names none. */
export function postedOption(quote) {
  const sku = typeof quote?.option_sku === 'string' ? oneLine(quote.option_sku, 120) : '';
  return sku ? { sku, label: oneLine(quote.option_label, 120) } : null;
}

export const withOptionNote = (notes, option) => (option ? [`Option: ${option.label} [${option.sku}]`, notes].filter(Boolean).join('\n') : notes);

export const optionSkuFromNotes = (notes) => NOTE.exec(String(notes || ''))?.[1] || null;
