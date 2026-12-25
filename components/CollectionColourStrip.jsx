import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { createPageUrl } from '@/lib/routes';
import { shownPrice, formatPrice } from '@/lib/collection-groups';
import { swatchVeneer, VENEER_SWATCH_TAG } from '@/lib/veneer';

const MAX_SWATCHES = 4;

/**
 * The amber "Available in N colours" strip under a collection card. No hooks,
 * no 'use client' — renders identically from the SSR grid (CollectionCardStatic)
 * and the hydrated grid (CollectionCard) so the server HTML and the client DOM
 * match. The strip is the click motivator: a hero image alone reads as one
 * product and kills clicks (Abram, Sep 14 2026) — never shrink it to small print.
 *
 * Dec 16 2026 (Abram): colours of one collection do not always cost the same, and
 * the card above shows only the hero colour's price. When they differ the strip
 * states the range, the swatches at the hero's price come first, and (≥sm, where
 * a swatch is wide enough) each swatch carries its own price.
 *
 * Dec 18 2026 (Abram): engineered collections where only some colours have a 3mm or
 * thicker veneer say so here ('3mm+ veneer on N of M colours'); the card's own pill
 * is kept for collections where every colour has it. Text from lib/veneer.js.
 *
 * Dec 22 2026 (Abram: every 3mm+ colour carries the tag on its swatch): a 3mm+ colour's
 * small swatch has a green '3mm+' bar along its bottom edge (swatchVeneer, lib/veneer.js);
 * on a phone, where the swatch is a sliver, the bar is a plain green edge.
 */
export default function CollectionColourStrip({ group, priceOf = shownPrice }) {
  const {
    hero, colours = [], count = colours.length, maxDiscountPct = 0, discountsVary = false,
    priceMin = null, priceMax = null, pricesVary = false, veneerNote = null, clickNote = null,
  } = group;
  if (!hero || count <= 1) return null;

  // Mixed-price collection: lead with the colours that cost what the card says.
  const heroPrice = pricesVary ? priceOf(hero) : null;
  const ordered = heroPrice != null
    ? [...colours.filter((c) => priceOf(c) === heroPrice), ...colours.filter((c) => priceOf(c) !== heroPrice)]
    : colours;
  const swatches = ordered.slice(0, MAX_SWATCHES);
  const extra = count - swatches.length;
  const heroHref = createPageUrl(`ProductDetail?slug=${hero.slug || hero.sku || hero.id}`);
  const seeAllHref = `${heroHref}#collection-siblings-heading`;

  return (
    <div className="-mt-1 rounded-b-xl border border-t-0 border-amber-200 bg-amber-50/70 px-2.5 pt-2.5 pb-2">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={seeAllHref}
          className="text-xs font-bold text-slate-900 leading-tight hover:text-amber-700"
        >
          <span className="hidden sm:inline">Available in </span>{count} colours
        </Link>
        {discountsVary && maxDiscountPct > 0 && (
          <span className="text-[10px] font-bold text-white bg-red-600 rounded px-1.5 py-0.5 whitespace-nowrap">
            Up to -{maxDiscountPct}%
          </span>
        )}
      </div>
      {pricesVary && priceMin != null && priceMax != null && (
        <p className="mt-0.5 text-[11px] leading-tight text-slate-700" data-price-range>
          <span className="font-semibold">{formatPrice(priceMin)} to {formatPrice(priceMax)}</span>
          <span className="text-slate-500"> /sqft<span className="hidden sm:inline">, by colour</span></span>
        </p>
      )}
      {veneerNote && (
        <p className="mt-0.5 text-[11px] leading-tight font-semibold text-emerald-800" data-veneer-note>
          {veneerNote}
        </p>
      )}
      {clickNote && (
        <p className="mt-0.5 text-[11px] leading-tight font-semibold text-sky-800" data-click-note>
          {clickNote}
        </p>
      )}
      <div className={`mt-1.5 flex gap-1.5 ${pricesVary ? 'items-start' : 'items-center'}`}>
        {swatches.map((c) => {
          const price = pricesVary ? priceOf(c) : null;
          const thick = swatchVeneer(c);
          const label = `${price != null ? `${c.name}, ${formatPrice(price)} per sqft` : c.name}${thick ? ', 3mm+ veneer' : ''}`;
          return (
            <Link
              key={c.id || c.slug}
              href={createPageUrl(`ProductDetail?slug=${c.slug || c.sku || c.id}`)}
              title={label}
              aria-label={label}
              className="group/sw min-w-0 flex flex-col items-center gap-0.5"
            >
              <span className="relative block w-9 max-w-full h-9 rounded-md overflow-hidden border border-white shadow-sm ring-1 ring-slate-200 group-hover/sw:ring-2 group-hover/sw:ring-amber-500 transition">
                {c.image_url ? (
                  <Image
                    src={c.image_url}
                    alt={c.name || 'colour'}
                    fill
                    sizes="36px"
                    quality={50}
                    loading="lazy"
                    className="object-cover"
                  />
                ) : null}
                {thick && (
                  /* Phone: two cards a row squeeze these swatches to about 10 px, too narrow for
                     text, so the bar is a plain green edge there (same green as the card's 3mm+
                     pill / the 'N of M colours' line above). From sm up it reads '3mm+'. */
                  <span data-swatch-veneer className="absolute inset-x-0 bottom-0 h-1 sm:h-auto bg-emerald-600 text-white text-[8px] font-bold leading-[10px] text-center">
                    <span className="hidden sm:inline">{VENEER_SWATCH_TAG}</span>
                  </span>
                )}
              </span>
              {price != null && (
                <span className="hidden sm:block text-[10px] leading-none font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                  ${price.toFixed(2)}
                </span>
              )}
            </Link>
          );
        })}
        {extra > 0 && (
          <Link
            href={seeAllHref}
            className="w-9 h-9 rounded-md bg-white ring-1 ring-slate-200 text-[11px] font-bold text-slate-700 inline-flex items-center justify-center hover:ring-amber-500 hover:text-amber-700 transition"
            aria-label={`See ${extra} more colours`}
          >
            +{extra}
          </Link>
        )}
        <Link
          href={seeAllHref}
          className="ml-auto h-9 inline-flex items-center text-[11px] font-semibold text-amber-700 hover:text-amber-800 whitespace-nowrap"
        >
          See all {count} →
        </Link>
      </div>
    </div>
  );
}
