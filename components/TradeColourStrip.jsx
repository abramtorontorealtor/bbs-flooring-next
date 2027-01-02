'use client';

import React from 'react';
import { useAuth } from '@/lib/auth-context';
import { useTradePrices } from '@/lib/trade/use-trade-prices';
import { buyableColours, priceSpread } from '@/lib/collection-groups';
import CollectionColourStrip from '@/components/CollectionColourStrip';

/**
 * The colour strip under a collection card. `children` is the strip as everyone sees it. A trade
 * account gets the same strip with its own prices, so the range and the swatches agree with the
 * card above. The range is worked out again: colours at one regular price can differ at trade
 * prices (a clearance colour gets none).
 */
export default function TradeColourStrip({ group, children }) {
  const { user } = useAuth();
  if (user?.role !== 'trade') return children;
  return <TradeStrip group={group} />;
}

function TradeStrip({ group }) {
  const { pay } = useTradePrices();
  return <CollectionColourStrip group={{ ...group, ...priceSpread(buyableColours(group.colours), pay) }} priceOf={pay} />;
}
