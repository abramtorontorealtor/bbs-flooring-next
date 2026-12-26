import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { createPageUrl } from '@/lib/routes';
import { shownPrice, formatPrice } from '@/lib/collection-groups';
import { swatchVeneer, VENEER_SWATCH_TAG } from '@/lib/veneer';

const MAX_SWATCHES = 4; // from sm up

/* How many swatches fit before the '+N' tile. Phone cards sit two a row, so the strip is about
   155 px wide on a 390 px phone and 120 px on the smallest one. A tile must stay at least 24 px
   wide with 8 px between tiles (they were 8.5 px and nobody could see or tap them), so there are
   5 tiles from 390 px and 4 below it, the '+N' tile included. */
const SLOTS_SMALL = 4;
const SLOTS_PHONE = 5;
const shownIn = (slots, count) => (count <= slots ? count : slots - 1);

/* Three screen sizes in one HTML (server and client print the same): small phone, phone, sm up. */
function visibility(small, phone, wide) {
  return [
    small ? 'flex' : 'hidden',
    phone ? 'min-[390px]:flex' : 'min-[390px]:hidden',
    wide ? 'sm:flex' : 'sm:hidden',
  ].join(' ');
}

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
 * on a phone the bar is a plain green edge.
 *
 * Dec 26 2026: on a phone the swatches are real tiles (24 px or wider, 8 px apart) and 'See all'
 * moved off their row, where it had squeezed them to slivers.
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
  const swatches = ordered.slice(0, SLOTS_PHONE);
  const onSmall = Math.min(swatches.length, shownIn(SLOTS_SMALL, count));
  const onPhone = Math.min(swatches.length, shownIn(SLOTS_PHONE, count));
  const onWide = Math.min(swatches.length, MAX_SWATCHES);
  const more = [
    { left: count - onSmall, className: 'min-[390px]:hidden' },
    { left: count - onPhone, className: 'hidden min-[390px]:inline sm:hidden' },
    { left: count - onWide, className: 'hidden sm:inline' },
  ];
  const heroHref = createPageUrl(`ProductDetail?slug=${hero.slug || hero.sku || hero.id}`);
  const seeAllHref = `${heroHref}#collection-siblings-heading`;
  const upToBadge = discountsVary && maxDiscountPct > 0;

  return (
    <div className="-mt-1 rounded-b-xl border border-t-0 border-amber-200 bg-amber-50/70 px-2 sm:px-2.5 pt-2.5 pb-2">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={seeAllHref}
          className="text-xs font-bold text-slate-900 leading-tight hover:text-amber-700"
        >
          <span className="hidden sm:inline">Available in </span>{count} colours
        </Link>
        {!upToBadge && (
          <Link href={seeAllHref} className="sm:hidden py-1.5 -my-1.5 text-[11px] font-semibold text-amber-700 whitespace-nowrap">
            See all →
          </Link>
        )}
        {upToBadge && (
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
      <div data-swatch-row className={`mt-1.5 flex gap-2 sm:gap-1.5 ${pricesVary ? 'items-start' : 'items-center'}`}>
        {swatches.map((c, i) => {
          const price = pricesVary ? priceOf(c) : null;
          const thick = swatchVeneer(c);
          const label = `${price != null ? `${c.name}, ${formatPrice(price)} per sqft` : c.name}${thick ? ', 3mm+ veneer' : ''}`;
          return (
            <Link
              key={c.id || c.slug}
              href={createPageUrl(`ProductDetail?slug=${c.slug || c.sku || c.id}`)}
              title={label}
              aria-label={label}
              className={`group/sw flex-1 min-w-6 max-w-9 sm:flex-initial sm:min-w-0 sm:max-w-none flex-col items-center gap-0.5 ${visibility(i < onSmall, i < onPhone, i < onWide)}`}
            >
              <span className="relative block w-full sm:w-9 sm:max-w-full h-9 rounded-md overflow-hidden border border-white shadow-sm ring-1 ring-slate-200 group-hover/sw:ring-2 group-hover/sw:ring-amber-500 transition">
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
                  /* Phone: the tile is about 25 px wide, too narrow for readable text, so the bar is
                     a plain green edge there (same green as the card's 3mm+ pill / the 'N of M
                     colours' line above). From sm up it reads '3mm+'. */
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
        {more.some((m) => m.left > 0) && (
          <Link
            href={seeAllHref}
            className={`flex-1 min-w-6 max-w-9 sm:flex-initial sm:min-w-[auto] sm:max-w-none sm:w-9 h-9 rounded-md bg-white ring-1 ring-slate-200 text-[11px] font-bold text-slate-700 items-center justify-center hover:ring-amber-500 hover:text-amber-700 transition ${visibility(more[0].left > 0, more[1].left > 0, more[2].left > 0)}`}
            aria-label={`See all ${count} colours`}
          >
            {more.map((m) => (m.left > 0 ? <span key={m.className} className={m.className}>+{m.left}</span> : null))}
          </Link>
        )}
        <Link
          href={seeAllHref}
          className="ml-auto h-9 hidden sm:inline-flex items-center text-[11px] font-semibold text-amber-700 hover:text-amber-800 whitespace-nowrap"
        >
          See all {count} →
        </Link>
      </div>
      {/* Phone, when the discount badge has the corner: 'See all' gets its own line. */}
      {upToBadge && (
        <Link href={seeAllHref} className="sm:hidden mt-1.5 block text-[11px] font-semibold text-amber-700">
          See all {count} →
        </Link>
      )}
    </div>
  );
}
