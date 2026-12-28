'use client';

import React from 'react';
import ProductCard from '@/components/ProductCard';
import CollectionColourStrip from '@/components/CollectionColourStrip';
import TradeColourStrip from '@/components/TradeColourStrip';
import { veneerEventValue } from '@/lib/veneer';

/**
 * One grid card per brand+collection (hydrated grids). Renders the hero colour
 * via the existing ProductCard and, when the collection has
 * more than one colour, the CollectionColourStrip beneath it. Groups come from
 * lib/collection-groups.js. SSR twin: CollectionCardStatic.
 */
export default function CollectionCard({ group, index, listName = 'clearance_collections', isSaved, user }) {
  const { hero, count = 1 } = group;
  if (!hero) return null;

  if (count <= 1) {
    return <ProductCard product={hero} index={index} listName={listName} isSaved={isSaved} user={user} />;
  }

  return (
    <div className="flex h-full min-w-0 flex-col [&>[data-floor-card]]:h-auto [&>[data-floor-card]]:flex-1 [&>[data-floor-card]]:rounded-b-none">
      {/* The card speaks for the whole collection: the 3mm+ pill only when every colour has it
          (a part-3mm collection says so in the strip instead). */}
      <ProductCard
        product={hero}
        index={index}
        listName={listName}
        isSaved={isSaved}
        user={user}
        veneerChip={group.veneerChip ?? null}
        clickChip={group.clickChip ?? null}
        veneerEvent={veneerEventValue(group.veneerChip ?? null, group.veneerNote ?? null)}
      />
      <TradeColourStrip group={group}>
        <CollectionColourStrip group={group} />
      </TradeColourStrip>
    </div>
  );
}
