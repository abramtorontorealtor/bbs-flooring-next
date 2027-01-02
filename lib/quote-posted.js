// What /api/quotes/send accepts from the browser (Jan 1 2027). Pure, no I/O.
//
// The route takes no sign-in and emails the address it is given, so the posted body is anyone's text.
// Here: what one plain email address is, a removal type the calculator really has, and free text cut
// to a length no shopper reaches. Escaping is the templates' job (lib/email.js, lib/telegram.js).

/** The keys of REMOVAL_PRICING in components/QuoteCalculatorClient.jsx (a test keeps the two the same). */
export const REMOVAL_TYPES = ['none', 'carpet', 'vinyl', 'laminate', 'hardwood', 'parquet', 'tile'];

const ONE_EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/;

/** Exactly one address: no list, no 'Name <address>', no space or line break. */
export const isOneEmail = (v) => typeof v === 'string' && v.length <= 254 && ONE_EMAIL.test(v);

// Longest saved in `quotes` by Jan 1 2027: name 30, address 36, notes 298, product 78, phone 12, time 8.
const MAX = {
  customer_name: 120, name: 120,
  customer_address: 300, address: 300,
  customer_phone: 40, phone: 40,
  customer_email: 254,
  notes: 2000,
  product_name: 200,
  preferred_date: 40, preferred_time: 40,
  stair_species: 60,
};

// An emoji is two characters to slice(): half of one left at the cut would fail the database write.
const cut = (v, max) => (v.length > max ? v.slice(0, max).replace(/[\uD800-\uDBFF]$/, '') : v);

/** The posted quote with its free text cut and its removal type checked. Nothing is refused here. */
export function cleanPostedQuote(quote) {
  const out = { ...quote };
  for (const [field, max] of Object.entries(MAX)) {
    const v = out[field];
    if (typeof v === 'string') out[field] = cut(v, max);
    else if (v && typeof v === 'object') out[field] = cut(String(v), max);
  }
  // A stair quote sends no removal type: absent stays absent.
  if (out.removal_type != null && !REMOVAL_TYPES.includes(out.removal_type)) out.removal_type = 'none';
  return out;
}
