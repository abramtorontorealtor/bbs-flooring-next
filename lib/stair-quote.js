// The stair calculator prices the job before tax and saves tax 0, so its quotes must never print an
// 'HST (13%) $0.00' line: a customer reads that as 'no HST' (owner's wording, Dec 27 2026).
// Shared by the calculator, the two quote emails and the Telegram alert.
export const STAIR_TOTAL_LABEL = 'Estimate before HST';
export const STAIR_HST_NOTE = 'HST (13%) is added on your invoice.';

/** True when the quote carries any stair_* work. */
export function isStairQuote(quote) {
  return !!(quote?.stair_tread_count || quote?.stair_pie_count || quote?.stair_posts ||
    quote?.stair_pickets || quote?.stair_stringers || quote?.stair_nosing || quote?.stair_railing || quote?.stair_landing);
}

/** A stair quote saved without tax. One that does carry tax keeps its HST line. */
export function isStairQuoteBeforeHst(quote) {
  return isStairQuote(quote) && !(Number(quote.tax) > 0);
}
