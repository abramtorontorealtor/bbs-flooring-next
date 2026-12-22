import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/api-auth';
import { getSupabaseAdminClient } from '@/lib/supabase';

/**
 * POST /api/admin/set-all-in-stock
 * Sets all products to in_stock = true.
 *
 * CRM stress test round 1 (Dec 22 2026): this flips every out-of-stock product on the live
 * site (416 of 1,576 that day) and there is no undo, so a bare POST no longer does it.
 *   { dryRun: true }                       → { success, wouldUpdate } and nothing changes
 *   { confirm: 'IN STOCK', expected: N }   → runs only if N still equals the out-of-stock count
 *   anything else                          → 400, nothing changes
 */
const SET_ALL_CONFIRM_PHRASE = 'IN STOCK';

export async function POST(request) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    let body = {};
    try { body = (await request.json()) || {}; } catch { body = {}; }

    const supabase = getSupabaseAdminClient();
    const { count, error: countError } = await supabase
      .from('products')
      .select('id', { count: 'exact', head: true })
      .neq('in_stock', true);
    if (countError) throw countError;
    const outOfStock = count ?? 0;

    if (body.dryRun) return NextResponse.json({ success: true, dryRun: true, wouldUpdate: outOfStock });

    if (body.confirm !== SET_ALL_CONFIRM_PHRASE || Number(body.expected) !== outOfStock) {
      return NextResponse.json(
        {
          success: false,
          code: 'not_confirmed',
          wouldUpdate: outOfStock,
          error: `Nothing changed. Putting all ${outOfStock} out-of-stock products back in stock needs the typed confirmation.`,
        },
        { status: 400 }
      );
    }

    const { data, error: dbError } = await supabase
      .from('products')
      .update({ in_stock: true })
      .neq('in_stock', true)
      .select('id');

    if (dbError) throw dbError;

    // Purge every cached PDP + listing so the stock flip is live immediately.
    revalidatePath('/products/[slug]', 'page');
    revalidatePath('/products');
    revalidatePath('/clearance');

    return NextResponse.json({
      success: true,
      updated: data?.length ?? 0,
      message: `${data?.length ?? 0} products set to in-stock`,
    });
  } catch (err) {
    console.error('[Admin] setAllInStock error:', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
