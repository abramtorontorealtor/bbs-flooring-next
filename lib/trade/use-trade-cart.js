'use client';

// Cart + checkout: the lines as an approved trade account is billed (lib/trade/cart-lines.js).
// For everyone else it hands back the very same array and reads nothing.
// The order route decides the price that is charged; this only makes the screen agree with it.

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import { getSupabaseBrowserClient } from '@/lib/supabase';
import { usePriceLink } from '@/lib/price-link/use-price-link';
import { tradeCartLines } from './cart-lines';

const COLUMNS = 'id, brand, price_per_sqft, sale_price_per_sqft, is_on_sale, is_clearance, hide_price, promo, has_variants, variants_json';

export function useTradeCart(rawItems) {
  const { user } = useAuth();
  const isTrade = user?.role === 'trade';
  const priceLink = usePriceLink(rawItems);

  const ids = useMemo(() => (isTrade
    ? [...new Set((rawItems || []).filter((i) => i.product_id && (!i.item_type || i.item_type === 'product')).map((i) => i.product_id))].sort()
    : []), [isTrade, rawItems]);

  const { data: productsById = null } = useQuery({
    queryKey: ['trade-cart-products', ids],
    queryFn: async () => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase || !ids.length) return {};
      const { data } = await supabase.from('products').select(COLUMNS).in('id', ids);
      return Object.fromEntries((data || []).map((p) => [p.id, p]));
    },
    enabled: isTrade && ids.length > 0,
    staleTime: 0,
    refetchOnMount: 'always',
  });

  return useMemo(() => {
    if (!isTrade) return { items: rawItems, isTrade: false, lines: 0, saved: 0, ready: true };
    if (!productsById) return { items: rawItems, isTrade: true, lines: 0, saved: 0, ready: ids.length === 0 };
    const skip = new Set([...priceLink.quoted.keys(), ...priceLink.issues.keys()]);
    return { ...tradeCartLines(rawItems, productsById, { skip }), isTrade: true, ready: true };
  }, [isTrade, rawItems, productsById, priceLink, ids]);
}
