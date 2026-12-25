import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { checkRateLimit, getClientIP } from '@/lib/rate-limit';
import { publicLink } from '@/lib/price-link/core';
import { loadPriceLink, seedCart } from '@/lib/price-link/handlers';

export const dynamic = 'force-dynamic';

// A price link as its customer may see it (lib/price-link/core.js publicLink: no note, no reference
// prices). The code is the key. Guessing is rate limited per address.
const noStore = { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } };
const limited = (request) => !checkRateLimit(`price-link:${getClientIP(request)}`, { maxRequests: 60, windowMs: 10 * 60 * 1000 }).ok;
const tooMany = () => NextResponse.json({ success: false, error: 'Too many tries. Wait a few minutes.' }, { status: 429 });

/** GET -> { success, link } for the cart: which lines carry the quoted price, and whether it still stands. */
export async function GET(request, { params }) {
  if (limited(request)) return tooMany();
  try {
    const { code } = await params;
    const loaded = await loadPriceLink(getSupabaseAdminClient(), code);
    if (!loaded.link) return NextResponse.json({ success: true, link: { state: 'not_found', lines: [] } }, noStore);
    return NextResponse.json({ success: true, link: publicLink(loaded.link, loaded) }, noStore);
  } catch (e) {
    console.error('[PriceLink] read failed:', e?.message);
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 });
  }
}

/** POST { session_id } -> the link's lines go into that cart (display only: the order route bills from the link). */
export async function POST(request, { params }) {
  if (limited(request)) return tooMany();
  let body;
  try { body = await request.json(); } catch { body = null; }
  try {
    const { code } = await params;
    const sb = getSupabaseAdminClient();
    const loaded = await loadPriceLink(sb, code);
    if (!loaded.link || loaded.state !== 'open') {
      return NextResponse.json({ success: false, state: loaded.state, error: 'This price is no longer available.' }, { status: 409 });
    }
    const r = await seedCart(sb, loaded.link, body?.session_id);
    if (!r.ok) return NextResponse.json({ success: false, error: 'Please refresh the page and try again.' }, { status: 400 });
    return NextResponse.json({ success: true, lines: r.lines });
  } catch (e) {
    console.error('[PriceLink] cart failed:', e?.message);
    return NextResponse.json({ success: false, error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
