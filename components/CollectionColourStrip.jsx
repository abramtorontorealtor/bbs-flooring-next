import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { createPageUrl } from '@/lib/routes';
import { shownPrice, formatPrice, isSoldOut } from '@/lib/collection-groups';
import { swatchVeneer, VENEER_SWATCH_TAG } from '@/lib/veneer';

const MAX_SWATCHES = 4; // from sm up

/* Keep the same swatch counts by width. Let 44px tiles wrap rather than shrink. */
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
 * The "Available in N colours" strip under a collection card. No hooks,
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
 * Jan 2 2027: the range is the price of colours in stock, so a sold-out colour comes last,
 * carries the grid's own two-line 'Sold out' mark (the product page keeps its own) and no price.
 * Same day: on a phone the header is one wide link, a discount number stands under it.
 */
export default function CollectionColourStrip({ group, priceOf = shownPrice }) {
  const {
    hero, colours = [], count = colours.length, maxDiscountPct = 0, discountsVary = false,
    priceMin = null, priceMax = null, pricesVary = false, veneerNote = null, clickNote = null,
  } = group;
  if (!hero || count <= 1) return null;

  // Sold out last. Mixed-price collection: lead with the colours that cost what the card says.
  const heroPrice = pricesVary ? priceOf(hero) : null;
  const offHeroPrice = (c) => heroPrice != null && priceOf(c) !== heroPrice;
  const ordered = [...colours].sort((a, b) => isSoldOut(a) - isSoldOut(b) || offHeroPrice(a) - offHeroPrice(b));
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
    <div className="rounded-b-card border border-t-0 border-line bg-band px-2 pb-2 text-ink sm:px-3 sm:pb-3">
      {/* Phone: one wide link. From sm up: the line below, where a phone shows only the discount. */}
      <Link
        href={seeAllHref}
        className="flex w-full min-h-tap flex-wrap items-center justify-between gap-x-1 py-1 text-label font-bold sm:hidden"
      >
        <span className="whitespace-nowrap">{count} colours</span>{' '}
        <span className="whitespace-nowrap text-link">{upToBadge ? `See all ${count} →` : 'See all →'}</span>
      </Link>
      <div className={`${upToBadge ? 'mb-1 flex sm:mb-0' : 'hidden sm:flex'} flex-wrap items-center justify-between gap-x-1`}>
        <Link href={seeAllHref} className="hidden min-h-tap text-label hover:text-link sm:inline-block sm:py-3 sm:text-note sm:font-bold">
          Available in {count} colours
        </Link>
        {upToBadge && (
          <span className="rounded-card bg-sale px-1.5 py-0.5 text-label font-bold text-page whitespace-nowrap">
            Up to -{maxDiscountPct}%
          </span>
        )}
      </div>
      {pricesVary && priceMin != null && priceMax != null && (
        <p className="text-label tabular-nums text-ink" data-price-range>
          <span className="font-semibold">{formatPrice(priceMin)} to {formatPrice(priceMax)}</span>
          <span className="text-second"> /sq ft<span className="hidden sm:inline">, by colour</span></span>
        </p>
      )}
      {veneerNote && (
        <p className="mt-1 text-label font-semibold text-good" data-veneer-note>
          {veneerNote}
        </p>
      )}
      {clickNote && (
        <p className="mt-1 text-label font-semibold text-ink" data-click-note>
          {clickNote}
        </p>
      )}
      <div data-swatch-row className={`mt-1 flex flex-wrap gap-1 ${pricesVary || swatches.some(isSoldOut) ? 'items-start' : 'items-center'}`}>
        {swatches.map((c, i) => {
          const soldOut = isSoldOut(c);
          const price = pricesVary && !soldOut ? priceOf(c) : null;
          const thick = swatchVeneer(c);
          const label = `${price != null ? `${c.name}, ${formatPrice(price)} per sq ft` : c.name}${thick ? ', 3mm+ veneer' : ''}${soldOut ? ', Sold out' : ''}`;
          const image = c.image_url ? (
            <Image
              src={c.image_url}
              alt={c.name || 'colour'}
              fill
              sizes="44px"
              quality={50}
              loading="lazy"
              className="object-cover"
            />
          ) : null;
          return (
            <Link
              key={c.id || c.slug}
              href={createPageUrl(`ProductDetail?slug=${c.slug || c.sku || c.id}`)}
              title={label}
              aria-label={label}
              data-swatch={soldOut ? 'sold-out' : 'in-stock'}
              className={`group/sw w-tap shrink-0 flex-col items-center gap-0.5 ${visibility(i < onSmall, i < onPhone, i < onWide)}`}
            >
              {/* Sold out: wood, veneer bar and words stacked, so the tile grows with its words. */}
              <span className={`${soldOut ? 'flex flex-col [&_img]:opacity-50' : 'relative block h-tap'} w-tap overflow-hidden rounded-photo border border-line group-hover/sw:ring-2 group-hover/sw:ring-ink`}>
                {soldOut ? <span className="relative block h-6 shrink-0">{image}</span> : image}
                {thick && (
                  <span data-swatch-veneer className={`${soldOut ? 'block shrink-0' : 'absolute inset-x-0 bottom-0'} h-1 sm:h-auto bg-good text-page text-label font-bold text-center`}>
                    <span className="hidden sm:inline">{VENEER_SWATCH_TAG}</span>
                  </span>
                )}
                {soldOut && (
                  <span className="block bg-ink px-px py-0.5 text-center text-xs font-bold leading-[1.1667] text-page">
                    <span className="block">Sold</span><span className="block">out</span>
                  </span>
                )}
              </span>
              {price != null && (
                <span className="hidden sm:block text-label font-semibold text-ink tabular-nums whitespace-nowrap">
                  C${price.toFixed(2)}
                </span>
              )}
            </Link>
          );
        })}
        {more.some((m) => m.left > 0) && (
          <Link
            href={seeAllHref}
            className={`h-tap w-tap shrink-0 items-center justify-center rounded-photo border border-line bg-page text-label font-bold text-ink hover:border-ink ${visibility(more[0].left > 0, more[1].left > 0, more[2].left > 0)}`}
            aria-label={`See all ${count} colours`}
          >
            {more.map((m) => (m.left > 0 ? <span key={m.className} className={m.className}>+{m.left}</span> : null))}
          </Link>
        )}
        <Link
          href={seeAllHref}
          className="ml-auto hidden min-h-tap items-center whitespace-nowrap text-note font-semibold text-link hover:underline sm:inline-flex"
        >
          See all {count} →
        </Link>
      </div>
    </div>
  );
}
