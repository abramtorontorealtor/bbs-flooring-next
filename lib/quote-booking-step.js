// Booking a measurement from a finished quote: the server side of /api/quotes/send for that step.
//
// The quote was saved when the shopper unlocked it. Until Dec 27 2026 the booking step inserted it a
// second time with no cost lines, and that empty copy was emailed to the customer and the shop. Now the
// booking details go onto the saved row. Everything here is about one table, `quotes`, and never throws.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOOK_BACK_MS = 30 * 24 * 60 * 60 * 1000;

const same = (a, b) => Math.abs(Number(a) - Number(b)) <= 0.02;

export const hasCostLines = (q) => Number(q?.subtotal) > 0;

/** Same floor, same size, same total: an id alone never decides which row gets the booking. */
const isThisQuote = (row, quote) => hasCostLines(row) && row.product_name === quote.product_name
  && same(row.square_footage, quote.square_footage) && same(row.total, quote.total);

/**
 * The row saved at unlock, or null. By id; without one (Book tapped before the save answered, or an
 * old ?quote= address) by the customer's email and the same floor, size and total.
 */
export async function findSavedQuote(supabase, quoteId, quote) {
  try {
    if (typeof quoteId === 'string' && UUID_RE.test(quoteId)) {
      const { data } = await supabase.from('quotes').select('*').eq('id', quoteId).maybeSingle();
      if (data && isThisQuote(data, quote)) return data;
    }
    const { data } = await supabase.from('quotes').select('*')
      .eq('customer_email', quote.customer_email)
      .eq('product_name', quote.product_name)
      .gte('created_at', new Date(Date.now() - LOOK_BACK_MS).toISOString())
      .order('created_at', { ascending: false })
      .limit(10);
    return (Array.isArray(data) ? data : []).find((row) => isThisQuote(row, quote)) || null;
  } catch (e) {
    console.warn('[Quote] saved quote not read:', e?.message);
    return null;
  }
}

/**
 * Put the booking on the saved quote. Cost lines, contact and status stay as saved; notes are added
 * after what is there (the financing line, for one, must survive).
 * @returns {{ data, error }} data = what the shop is told: the saved lines, with the contact, date and
 *   notes just typed. It is returned when the write fails too: the row still holds the quote itself.
 */
export async function attachBooking(supabase, row, quote) {
  const typed = String(quote.notes || '').trim();
  const had = row.notes || '';
  const update = {
    customer_address: quote.customer_address || row.customer_address,
    preferred_date: quote.preferred_date,
    preferred_time: quote.preferred_time,
    ...(typed && !had.includes(typed) && { notes: had ? `${had}\n${typed}` : typed }),
  };
  let error = null;
  try {
    ({ error } = await supabase.from('quotes').update(update).eq('id', row.id));
  } catch (e) {
    error = e;
  }
  return {
    error,
    data: {
      ...row, ...update, notes: quote.notes,
      customer_name: quote.customer_name || row.customer_name,
      customer_email: quote.customer_email,
      customer_phone: quote.customer_phone || row.customer_phone,
    },
  };
}
