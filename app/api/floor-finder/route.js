import { NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { fetchAllRows } from '@/lib/products-server';
import { findFloors, FINDER_CATEGORIES } from '@/lib/floor-finder';
import { ANSWER_VALUES, isComplete, QUESTIONS } from '@/lib/floor-finder-answers';

/**
 * Floor Finder: five answers in, up to 6 floors out. Reads `products` only.
 * How the floors are chosen: lib/floor-finder.js.
 *
 * Reply: { products, relaxed: ['budget'], exact }
 *   relaxed = answers set aside because too few floors fit all five (the page says so), else []
 *   exact   = how many of the products, from the top, fit every answer
 */

const COLUMNS = [
  'id', 'name', 'slug', 'category', 'brand', 'collection', 'species', 'colour', 'image_url',
  'price_per_sqft', 'sale_price_per_sqft', 'starting_price', 'has_variants', 'hide_price',
  'is_on_sale', 'is_clearance', 'is_new_arrival', 'is_waterproof', 'in_stock', 'is_variant', 'is_archived_variant',
  'thickness', 'dimensions', 'wear_layer', 'ac_rating', 'finish', 'review_rating', 'review_count',
  'sort_score', 'sort_score_all', 'product_description',
].join(', ');

// Every sellable floor (about 900 rows) is scored, not a slice of them. Kept for 5 minutes per server
// instance, so a run of quizzes is one read.
const KEEP_MS = 5 * 60 * 1000;
let kept = null;

async function sellableFloors() {
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.rows;
  const supabase = getSupabaseAdminClient();
  const { rows, error } = await fetchAllRows((from, to) => supabase
    .from('products')
    .select(COLUMNS)
    .in('category', FINDER_CATEGORIES)
    .eq('in_stock', true)
    .eq('is_variant', false)
    .eq('is_archived_variant', false)
    // Hidden prices (Vidar): a budget answer cannot be kept on a floor with no price.
    .eq('hide_price', false)
    .not('image_url', 'is', null)
    .order('sort_score_all', { ascending: false })
    .order('id', { ascending: true })
    .range(from, to), { label: 'floor-finder' });
  if (error) throw new Error('floor-finder read failed');
  kept = { at: Date.now(), rows };
  return rows;
}

export async function POST(request) {
  try {
    const body = await request.json();
    const answers = Object.fromEntries(QUESTIONS.map((q) => [q, body?.[q]]));
    if (!isComplete(answers)) {
      const missing = QUESTIONS.some((q) => !answers[q]);
      return NextResponse.json(
        { error: missing ? 'All quiz answers are required' : `Unknown answer: ${QUESTIONS.find((q) => !ANSWER_VALUES[q].includes(answers[q]))}` },
        { status: 400 }
      );
    }

    const { products, relaxed, exact } = findFloors(await sellableFloors(), answers);
    // The description is only read to tell a colour's shade: it does not travel to the phone.
    return NextResponse.json({ products: products.map(({ product_description, ...p }) => p), relaxed, exact });
  } catch (error) {
    console.error('Floor finder error:', error);
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 });
  }
}
