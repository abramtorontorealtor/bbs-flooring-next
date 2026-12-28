import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase';
import { fetchAllRows } from '@/lib/products-server';
import { withQuoteOptions } from '@/lib/quote-option';

// Lightweight product endpoint for the quote calculator
// Returns ONLY the fields needed for product selection + pricing
// ~50KB vs ~1.8MB for select(*)
// Oct 30 2026: + box size / stock / lot fields for the /planner page (thickness +
// specifications let lib/installKit.js underpadMode() tell attached-pad floors apart).
// Dec 26 2026: + collection / colour / sort scores / species / dimensions / wear_layer / is_waterproof for the
// planner's picker (components/planner/ProductPicker.jsx: one row per collection, Recommended order, spec line).
// Dec 25 2026: + sale / clearance / hide_price flags, which the trade price reads (lib/trade/shown-price.js).
// Dec 28 2026: + the options of a floor sold by width / grade, each with its own price (lib/quote-option.js).
export async function GET() {
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
  }

  // PostgREST caps any single request at 1000 rows; 1,221 priced products (Oct 30 2026) —
  // page via fetchAllRows like the grid does, or Vidar/Wickham/Woden silently vanish from pickers.
  const { rows: data, error } = await fetchAllRows((from, to) => supabase
    .from('products')
    .select('id, name, slug, sku, category, subcategory, brand, price_per_sqft, sale_price_per_sqft, is_on_sale, is_clearance, hide_price, image_url, sqft_per_box, in_stock, lot_boxes_left, is_parent_product, has_variants, thickness, specifications, collection, colour, species, dimensions, wear_layer, is_waterproof, sort_score, sort_score_all, variants_json')
    .eq('hide_price', false)
    .order('name', { ascending: true })
    .order('id', { ascending: true })
    .range(from, to), { label: 'calculator/products' });

  if (error) {
    console.error('[calculator/products] Supabase error:', error);
    return NextResponse.json({ error: 'Failed to load products' }, { status: 500 });
  }

  return NextResponse.json((data || []).map(withQuoteOptions), {
    headers: {
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  });
}
