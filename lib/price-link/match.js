// Price links: pairing a link's lines with cart / order lines. No imports, safe in the browser:
// the cart (to tag and lock the quoted lines) and app/api/orders/create (to bill them) use the
// same rule, so the cart never shows a quoted price the order route would not bill.
//
// Rule: a quoted line is one flooring line with the same product, the same option (SKU) and the
// same number of boxes. Another quantity is another price link (Abram, Dec 25 2026).

const isFloorLine = (it) => !it?.item_type || it.item_type === 'product';
const skuOf = (v) => String(v ?? '').trim();
const pidOf = (it) => it?.product_id || it?.id || null;

export const sameFloor = (item, line) => isFloorLine(item) && !!line && pidOf(item) === line.product_id && skuOf(item.sku) === skuOf(line.sku);

/**
 * @param linkLines  the link's lines [{ product_id, sku, boxes, price_per_sqft, ... }]
 * @param items      cart_items rows or order lines
 * @returns {{ pairs: Map<object, object>, changed: {line: object, item: object}[], missing: object[] }}
 *   pairs   = item -> its link line (each link line pairs with at most one item)
 *   changed = the floor is in the cart, but not at the quoted number of boxes
 *   missing = the floor is not in the cart at all
 */
export function matchLinkLines(linkLines, items) {
  const pairs = new Map();
  const changed = [];
  const missing = [];
  for (const line of linkLines || []) {
    const cands = (items || []).filter((it) => !pairs.has(it) && sameFloor(it, line));
    const exact = cands.find((it) => Number(it.boxes_required) === Number(line.boxes));
    if (exact) pairs.set(exact, line);
    else if (cands.length) changed.push({ line, item: cands[0] });
    else missing.push(line);
  }
  return { pairs, changed, missing };
}

/** A line that carries a quoted price whose link can no longer be used (ended, cancelled, already ordered). */
export function carriesQuotedPrice(item, linkLines) {
  return (linkLines || []).some((line) => sameFloor(item, line) && Math.abs(Number(item.price_per_sqft) - Number(line.price_per_sqft)) < 0.005);
}
