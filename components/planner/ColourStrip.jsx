'use client';

import React, { useEffect, useRef } from 'react';
import { priceSpread, collectionKey } from '@/lib/collection-groups';
import ColourTile from './ColourTile';

/** Under the picked floor: every colour of its collection, one tap switches the room to it. */
export default function ColourStrip({ product, colours, priceOf, onPick }) {
  const stripRef = useRef(null);
  const key = collectionKey(product);

  // Bring the picked colour into the strip's view (moves the strip only, never the page).
  useEffect(() => {
    const strip = stripRef.current;
    const tile = strip?.querySelector('[aria-pressed="true"]');
    if (!tile) return;
    const s = strip.getBoundingClientRect();
    const t = tile.getBoundingClientRect();
    if (t.left < s.left || t.right > s.right) strip.scrollLeft += t.left - s.left - 8;
  }, [key, product.id]);

  if (!colours || colours.length < 2) return null;
  const { pricesVary } = priceSpread(colours, priceOf);
  return (
    <div className="mt-2 print:hidden" data-colour-strip>
      <p className="text-xs font-semibold text-slate-700">
        {colours.length} colours in {product.collection || 'this collection'}. Tap one to switch.
      </p>
      <div ref={stripRef} role="group" aria-label="Colours in this collection" className="-mx-1 mt-1 flex items-start snap-x snap-mandatory scroll-px-1 gap-1.5 overflow-x-auto overscroll-x-contain p-1 pb-2">
        {colours.map((c) => (
          <ColourTile key={c.id} product={c} colours={colours} priceOf={priceOf} showPrice={pricesVary} selected={c.id === product.id}
            onPick={(p) => { if (p.id !== product.id) onPick(p); }} className="w-[84px] shrink-0 snap-start" />
        ))}
      </div>
    </div>
  );
}
