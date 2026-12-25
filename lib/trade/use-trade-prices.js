'use client';

// Cards, search box and quote calculator: the prices of a signed-in approved trade account
// (lib/trade/shown-price.js). For everyone else it returns NO_TRADE and reads nothing.
// Display only: the order route decides on the server what is charged.

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth-context';
import { NO_TRADE, tradePricer } from './shown-price';

const COLUMNS = 'id, brand, price_per_sqft, sale_price_per_sqft, is_on_sale, is_clearance, hide_price, has_variants, variants_json';

export function useTradePrices() {
  const { user } = useAuth();
  const isTrade = user?.role === 'trade';

  // Card queries do not carry variants_json. One read, shared by every card on the page, brings
  // the options of the floors that are sold by option and show a price.
  const { data: optionRows = null } = useQuery({
    queryKey: ['trade-option-floors'],
    queryFn: async () => {
      const { getSupabaseBrowserClient } = await import('@/lib/supabase');
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return {};
      const { data, error } = await supabase.from('products').select(COLUMNS)
        .eq('has_variants', true)
        .or('hide_price.is.null,hide_price.eq.false')
        .limit(1000);
      if (error) throw error;
      return Object.fromEntries((data || []).map((p) => [p.id, p]));
    },
    enabled: isTrade,
    staleTime: 5 * 60 * 1000,
  });

  return useMemo(() => (isTrade ? tradePricer(optionRows) : NO_TRADE), [isTrade, optionRows]);
}
