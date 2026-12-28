import React from 'react';
import ProductCardStatic from '@/components/ProductCardStatic';
import CollectionColourStrip from '@/components/CollectionColourStrip';
import TradeColourStrip from '@/components/TradeColourStrip';

/* ── Static Collection Card (Server Component) ──
 * SSR twin of CollectionCard: hero via ProductCardStatic + the same
 * CollectionColourStrip, so the server grid matches the hydrated grid
 * card-for-card (no CLS, crawlers see the swatch links).
 *
 * `standalone`: no hydrated grid replaces this one (/commercial-vinyl-flooring), so the strip
 * itself has to show a trade account its prices.
 */
export default function CollectionCardStatic({ group, priority = false, standalone = false }) {
  const { hero, count = 1 } = group;
  if (!hero) return null;

  if (count <= 1) {
    return <ProductCardStatic product={hero} priority={priority} />;
  }

  const strip = <CollectionColourStrip group={group} />;

  return (
    <div className="flex h-full min-w-0 flex-col [&>[data-floor-card]]:h-auto [&>[data-floor-card]]:flex-1 [&>[data-floor-card]]:rounded-b-none">
      <ProductCardStatic product={hero} priority={priority} veneerChip={group.veneerChip ?? null} clickChip={group.clickChip ?? null} />
      {standalone ? <TradeColourStrip group={group}>{strip}</TradeColourStrip> : strip}
    </div>
  );
}
