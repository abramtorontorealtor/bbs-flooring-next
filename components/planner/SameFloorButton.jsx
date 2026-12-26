'use client';

import React from 'react';
import { formatPrice } from '@/lib/collection-groups';
import { FloorPhoto } from './ColourTile';

/** "Same floor as Living room": a floor already picked in another room of this plan, one tap. */
export default function SameFloorButton({ product, rooms, priceOf, onPick }) {
  return (
    <button
      type="button"
      onClick={() => onPick(product)}
      className="flex min-h-[56px] w-full items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-2 text-left transition-colors hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
    >
      <span className="relative block h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-slate-100">
        <FloorPhoto src={product.image_url} sizes="48px" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-bold leading-snug text-slate-900">Same floor as {rooms.join(', ')}</span>
        <span className="block break-words text-xs leading-snug text-slate-600">{product.name} · {formatPrice(priceOf(product))}/sqft</span>
      </span>
    </button>
  );
}
