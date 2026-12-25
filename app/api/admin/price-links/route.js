import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { sendTelegramAlert } from '@/lib/telegram';
import { siteOrigin } from '@/lib/trade/application';
import { parseVariants, variantOptionLabel } from '@/lib/promo-price';
import { holdDateLabel } from '@/lib/cart-quote-hold';
import { priceLinkUrl, referencePrices, formatPriceLinkAlert } from '@/lib/price-link/core';
import { createPriceLink, cancelPriceLink, listPriceLinks, loadLineSources } from '@/lib/price-link/handlers';

export const dynamic = 'force-dynamic';

// Price links (Abram, Dec 25 2026): only he sets a price. Two ways in, one code path:
//   the Admin form  -> an admin session
//   by chat         -> the agent's script on the box, with the server secret (CRON_SECRET)
// Every link made pings his Telegram, whoever made it (the office PC shares his login).
async function authorize(request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get('authorization') === `Bearer ${secret}`) return { via: 'chat', error: null };
  const { error } = await requireAdmin();
  return { via: 'admin', error };
}

const noStore = { headers: { 'Cache-Control': 'no-store' } };
const view = (origin, l) => ({ ...l, url: priceLinkUrl(origin, l.code), held_label: holdDateLabel(l.held_to) });

/** GET -> the latest links. GET ?search=sky -> floors to put on a link, with today's reference prices. */
export async function GET(request) {
  const { error } = await authorize(request);
  if (error) return error;
  const sb = getSupabaseAdminClient();
  const origin = siteOrigin(request.url);
  try {
    const search = new URL(request.url).searchParams.get('search');
    if (search != null) {
      const term = search.replace(/[%_,()\\]/g, ' ').trim().slice(0, 60);
      if (term.length < 2) return NextResponse.json({ success: true, products: [] }, noStore);
      const { data: rows, error: dbErr } = await sb.from('products')
        .select('id, name')
        .ilike('name', `%${term.split(/\s+/).join('%')}%`)
        .not('is_variant', 'is', true)
        .order('in_stock', { ascending: false }).order('name').limit(12);
      if (dbErr) throw dbErr;
      const { productsById, quoteById } = await loadLineSources(sb, (rows || []).map((r) => r.id));
      const products = (rows || []).map((r) => productsById[r.id]).filter(Boolean).map((p) => {
        const q = quoteById[p.id] || {};
        const options = p.has_variants ? parseVariants(p).map((o) => ({
          sku: o.sku, label: variantOptionLabel(o) || o.label || o.sku, sqft_per_box: Number(o.sqft_box) || null,
          in_stock: !(o.in_stock === false && !o.made_to_order),
          ...(({ site, usual }) => ({ site_price: site, usual_price: usual }))(referencePrices(p, o, q)),
        })) : null;
        const own = p.has_variants ? { site: null, usual: null } : referencePrices(p, null, q);
        return {
          id: p.id, name: p.name, sku: p.sku || null, in_stock: p.in_stock !== false, hide_price: p.hide_price === true,
          sqft_per_box: Number(p.sqft_per_box) || null, site_price: own.site, usual_price: own.usual, options,
        };
      });
      return NextResponse.json({ success: true, products }, noStore);
    }
    const links = await listPriceLinks(sb);
    return NextResponse.json({ success: true, links: links.map((l) => view(origin, l)) }, noStore);
  } catch (e) {
    console.error('[PriceLink] admin GET failed:', e?.message);
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 });
  }
}

/** POST { action: 'create', ... } | { action: 'cancel', id } */
export async function POST(request) {
  const { via, error } = await authorize(request);
  if (error) return error;
  let body;
  try { body = await request.json(); } catch { body = null; }
  const sb = getSupabaseAdminClient();
  const origin = siteOrigin(request.url);
  try {
    if (body?.action === 'cancel') {
      const r = await cancelPriceLink(sb, String(body.id || ''));
      if (!r.ok) return NextResponse.json({ success: false, error: 'not_found', message: 'That link was not found.' }, { status: 404 });
      return NextResponse.json({ success: true, already: r.already });
    }
    if (body?.action !== 'create') {
      return NextResponse.json({ success: false, error: 'invalid', message: 'Unknown action.' }, { status: 400 });
    }
    const r = await createPriceLink(sb, body, { via });
    if (!r.ok) {
      const status = r.error === 'needs_confirm' ? 409 : r.error === 'db' ? 500 : 400;
      return NextResponse.json({ success: false, error: r.error, message: r.message, warnings: r.warnings || [] }, { status });
    }
    const link = view(origin, { ...r.link, state: 'open' });
    try {
      await sendTelegramAlert(formatPriceLinkAlert(r.link, link.url), { buttons: [[{ text: 'Open the link', url: link.url }]] });
    } catch (e) {
      console.error('[PriceLink] Telegram alert failed:', e?.message);
    }
    return NextResponse.json({ success: true, link, warnings: r.warnings });
  } catch (e) {
    console.error('[PriceLink] admin POST failed:', e?.message);
    return NextResponse.json({ success: false, error: 'server', message: 'Something went wrong. Try again.' }, { status: 500 });
  }
}
