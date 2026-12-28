// /clearance: the search-result title and description, and the price set behind them.
//
// Dec 28 2026: the title was typed by hand ('From $1.79/sqft') and went stale when the cheapest
// clearance floor moved to 1.49; at 83 characters Google also cut it before the price. The price
// in the title now comes from the SAME in-stock set the page's JSON-LD `lowPrice` is computed
// from, so the two cannot disagree and nobody types a price here again.
//
// Titles keep a plain `$` (the site-wide `C$x.xx /sq ft` form is for prices on the page).

/** In-stock clearance rows: what the grid shows and what the schema counts. */
export function clearanceInStock(all) {
  return (Array.isArray(all) ? all : []).filter((p) => p && p.in_stock !== false);
}

/** Per-sq-ft prices a shopper can see on /clearance: no variant rows, no call-for-pricing rows. */
export function clearancePrices(products) {
  return (Array.isArray(products) ? products : [])
    .filter((p) => p && !p.is_variant && !p.hide_price)
    .map((p) => Number(p.sale_price_per_sqft ?? p.price_per_sqft))
    .filter((n) => Number.isFinite(n) && n > 0);
}

/** Lowest price as '1.49', or null when there is nothing priced. Same value as JSON-LD lowPrice. */
export function clearanceLowPrice(prices) {
  return Array.isArray(prices) && prices.length ? Math.min(...prices).toFixed(2) : null;
}

/** Title + description for /clearance. `low` = clearanceLowPrice(...) or null. */
export function clearanceMeta(low) {
  const title = low
    ? `Flooring Sale & Clearance: Hardwood, Vinyl from $${low}/sq ft`
    : 'Flooring Sale & Clearance: Hardwood, Vinyl & Laminate';
  const from = low ? `, from $${low}/sq ft` : '';
  const description =
    `Flooring sale in Markham — hardwood sale, vinyl flooring clearance and laminate deals up to 30% off${from}. ` +
    'First-quality, in stock, same-day pickup. Premium brands, better prices. Call (647) 428-1111.';
  return { title, description };
}
