'use client';

/**
 * CollectionSiblings — "other colours in this collection" swatch strip.
 *
 * Renders on standalone colour PDPs (one indexed page per colour) so a shopper
 * who lands on one colour can hop to the other 6–20 colours of the same
 * brand + collection without back/scroll/click. Every swatch is a REAL
 * <Link> (crawlable, SSR) — never a JS swap or query param — so the strip also
 * acts as a dense internal-link cluster for the collection query
 * ("aquaplus vinyl flooring", "falcon 7mm vinyl") that today splits across
 * 8–16 sibling pages. See memory/COLLECTION-SIBLINGS-PLAN.md (Phase 2).
 *
 * Oct 15 2026 (Abram: "colour comparison clicks somewhere smart"): the strip now
 * sits FIRST in the buy box (under the photo on mobile), swatch links navigate
 * with scroll={false} so the page stays put while the photo/name/price swap, and
 * the mobile scroller auto-centres the current colour so the next one is a flick
 * away. Compare 12 colours in 12 taps without scrolling.
 *
 * Dec 16 2026 (Abram: "if I click another colour it'll show a different price and
 * that can piss price shoppers off"): when the colours of a collection do not all
 * cost the same, every swatch carries its own price, the strip is ordered low to
 * high (same-price colours sit together; the order never depends on the current
 * colour, so nothing moves while comparing) and a line under the heading states
 * the range. Same-price collections render exactly as before.
 *
 * Dec 18 2026 (Abram: 3mm veneer hunters): when only some colours of an engineered
 * collection have a 3mm or thicker veneer, a line under the heading gives the count.
 *
 * Dec 22 2026 (Abram: 'all current and future 3mm veneer hardwoods have this 3mm+ tag
 * on the swatch'): EVERY swatch of a 3mm+ colour carries the green '3mm+' tag, also in
 * a collection where all colours are 3mm+ (until now only a mixed collection was
 * tagged). The test is swatchVeneer() in lib/veneer.js: the colour's wear_layer, or a
 * 3mm+ option (veneer_mix, set by the server query). Nothing else to set per product.
 *
 * Dec 22 2026 (Abram: 'put a click tag on click engineered. So people know'): when only
 * SOME colours of an engineered collection are click (NAF Designer: the 7 1/2" Click, 7 of
 * 21), those swatches carry a blue 'Click' tag and a line under the heading gives the
 * count. A collection where every colour is click gets no swatch tag: the chip under the
 * product name already says it. The test is clickMix() in lib/clickFloor.js.
 *
 * Renders nothing when siblings.length < 2 (self is included in siblings).
 * Parent/variant products (Vidar, Impressive) never receive siblings — they
 * have VariantSelector — the server query already excludes them.
 */

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Analytics } from '@/components/analytics';
import { BRAND_PAGES } from '@/lib/breadcrumbs';
import { shownPrice, priceSpread, formatPrice } from '@/lib/collection-groups';
import { groupVeneer, swatchVeneer, VENEER_SWATCH_TAG } from '@/lib/veneer';
import { groupClick, clickMix } from '@/lib/clickFloor';

const PLACEHOLDER = '/images/product-placeholder.svg';
// Desktop: 2 rows × 8 columns before collapsing behind "+N more"
const DESKTOP_VISIBLE = 16;
// First N swatches load eagerly (above the fold on desktop); the rest lazy.
const EAGER_COUNT = 6;

const cleanUrl = (url) => (url ? url.split('?')[0] : PLACEHOLDER);

function swatchLabel(p) {
  // Prefer the DB colour field. No colour on the row (18 rows, Dec 20 2026, e.g.
  // '685507 - Simba Galaxy 6.5mm Vinyl Flooring'): the part of the name before ' - ',
  // which is the colour or its code, so the tile does not try to fit the whole product name.
  return p.colour || String(p.name || '').split(' - ')[0];
}

export default function CollectionSiblings({ siblings = [], current, hidePrice = false }) {
  const [expanded, setExpanded] = useState(false);
  const stripRef = useRef(null);
  const currentId = current?.id;

  // Mobile: keep the current colour centred in the horizontal scroller. Adjust
  // scrollLeft directly (not scrollIntoView) so the page never moves vertically.
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const el = strip.querySelector('[aria-current="page"]');
    if (!el) return;
    if (strip.scrollWidth <= strip.clientWidth) return; // desktop grid — nothing to scroll
    const target = el.offsetLeft - strip.clientWidth / 2 + el.clientWidth / 2;
    strip.scrollLeft = Math.max(0, target);
  }, [currentId]);

  if (!current || !Array.isArray(siblings) || siblings.length < 2) return null;

  const collection = current.collection;
  const brand = current.brand;
  // Mixed-price collection: price on every swatch, cheapest first. Array.sort is
  // stable, so colours at one price keep the server's name order.
  // Dec 20 2026: the range and the 'prices vary' switch read the colours that can be
  // bought. A sold-out colour used to set the low end of the range (NAF Royal said
  // 'C$2.59 to C$3.39' with every 2.59 colour sold out). No colour in stock = all rows, as before.
  const buyable = siblings.filter((p) => p.in_stock !== false);
  const priced = buyable.length ? buyable : siblings;
  const { priceMin, priceMax, pricesVary: spreadVaries } = hidePrice ? { pricesVary: false } : priceSpread(priced);
  const pricesVary = Boolean(spreadVaries);
  // Part of the collection is 3mm+ veneer: note text is '3mm+ veneer on N of M colours', else null.
  const { veneerNote } = groupVeneer(siblings);
  // Part of the collection is click: note text is 'Click install on N of M colours', else null.
  const { clickNote } = groupClick(siblings);
  // In stock first, sold out last (then price when prices vary). The sort is stable and
  // never reads the current colour, so nothing moves while a shopper compares.
  const soldOut = (p) => (p.in_stock === false ? 1 : 0);
  const ordered = [...siblings].sort((a, b) =>
    soldOut(a) - soldOut(b) || (pricesVary ? (shownPrice(a) ?? 1e9) - (shownPrice(b) ?? 1e9) : 0));
  const total = ordered.length;
  const brandPage = BRAND_PAGES[brand];
  const hiddenCount = Math.max(0, total - DESKTOP_VISIBLE);
  const inStockCount = siblings.filter((p) => p.in_stock !== false).length;

  const handleClick = (to) => {
    try {
      Analytics.trackEvent('sibling_swatch_click', 'collection', `${collection}: ${current.slug} -> ${to.slug}`);
    } catch { /* analytics must never break navigation */ }
  };

  const renderSwatch = (p, idx, extraClass = '') => {
    const isCurrent = p.id === current.id;
    const oos = p.in_stock === false;
    const onSale = !hidePrice && p.sale_price_per_sqft && p.price_per_sqft && Number(p.sale_price_per_sqft) < Number(p.price_per_sqft);
    const label = swatchLabel(p);
    const price = pricesVary ? shownPrice(p) : null;
    const thick = swatchVeneer(p); // 'all' | 'some' (a 3mm+ option) | null
    const click = clickNote ? clickMix(p) : null; // tagged only in a mixed collection
    const Wrapper = isCurrent ? 'div' : Link;
    const wrapperProps = isCurrent
      ? { 'aria-current': 'page' }
      : { href: `/products/${p.slug}`, prefetch: false, scroll: false, onClick: () => handleClick(p), title: `${label} — ${brand} ${collection}${price != null ? ` — ${formatPrice(price)}/sqft` : ''}` };

    return (
      <Wrapper
        key={p.id}
        {...wrapperProps}
        data-swatch={oos ? 'sold-out' : 'in-stock'}
        data-swatch-slug={p.slug}
        data-veneer={thick || undefined}
        data-click={click || undefined}
        className={`group flex-none w-[72px] sm:w-auto snap-start text-center ${extraClass}`}
      >
        <div
          className={`relative aspect-square rounded-lg overflow-hidden bg-slate-100 border-2 transition-all
            ${isCurrent ? 'border-amber-500 ring-2 ring-amber-200 ring-offset-1' : 'border-slate-200 group-hover:border-slate-400 group-hover:shadow-md'}
            ${oos ? 'opacity-45' : ''}`}
        >
          <Image
            src={cleanUrl(p.image_url)}
            alt={p.image_alt_text || `${label} — ${brand} ${collection}`}
            fill
            sizes="(max-width: 640px) 72px, 96px"
            quality={60}
            loading={idx < EAGER_COUNT ? 'eager' : 'lazy'}
            className="object-cover"
          />
          {((onSale && !oos) || click) && (
            <span className="absolute top-1 left-1 flex flex-col items-start gap-0.5">
              {onSale && !oos && (
                <span className="bg-red-600 text-white text-[9px] font-bold px-1 py-px rounded leading-tight">SALE</span>
              )}
              {click && (
                <span data-swatch-click title={click === 'some' ? 'Click install option' : 'Click install'} className="bg-sky-700 text-white text-[9px] font-bold px-1 py-px rounded leading-tight">Click</span>
              )}
            </span>
          )}
          {thick && (
            <span data-swatch-veneer title={thick === 'some' ? '3mm+ veneer option' : '3mm+ veneer'} className="absolute top-1 right-1 bg-emerald-600 text-white text-[9px] font-bold px-1 py-px rounded leading-tight">{VENEER_SWATCH_TAG}</span>
          )}
          {oos && (
            <span className="absolute inset-x-0 bottom-0 bg-slate-800/80 text-white text-[9px] font-semibold py-px leading-tight">Sold out</span>
          )}
        </div>
        {/* A name may take two lines instead of ending in '…' (10 of 18 were cut on Playter at
            1440; 'Roncesvalles' and 'Alabaster Oak' were cut on a phone). The label is 4 px
            (phone) / 8 px (sm+) wider than its tile, inside the gap, so 8-letter names such as
            'Barnyard' stay on one line; only a single word wider than that breaks. */}
        <span
          data-swatch-label
          className={`mt-1 -mx-0.5 sm:-mx-1 block text-[11px] leading-tight [overflow-wrap:anywhere] line-clamp-2 ${isCurrent ? 'font-semibold text-slate-900' : 'text-slate-600 group-hover:text-slate-900'}`}
        >
          {label}
        </span>
        {price != null && (
          <span
            data-swatch-price
            className={`block text-[11px] leading-tight tabular-nums ${onSale ? 'text-red-600' : 'text-slate-900'} ${isCurrent ? 'font-bold' : 'font-semibold'} ${oos ? 'opacity-60' : ''}`}
          >
            {formatPrice(price)}
          </span>
        )}
      </Wrapper>
    );
  };

  return (
    <section aria-labelledby="collection-siblings-heading" className="mb-5 min-w-0 max-w-full scroll-mt-[calc(var(--header-h)+1.5rem)]">
      <div className="flex items-baseline justify-between gap-3 mb-2">
        <h2 id="collection-siblings-heading" className="text-sm font-semibold text-slate-800 scroll-mt-[calc(var(--header-h)+1.5rem)]">
          {collection && collection !== brand ? (
            <>
              <span className="text-slate-500 font-medium">{brand}</span> {collection}
            </>
          ) : (
            brand
          )}
          <span className="text-slate-400 font-normal"> · {total} colours{inStockCount < total ? ` (${inStockCount} in stock)` : ''}</span>
        </h2>
        {brandPage && (
          <Link
            href={brandPage.url}
            className="text-xs font-medium text-amber-700 hover:text-amber-800 whitespace-nowrap"
          >
            View all {brandPage.label.replace(/ Flooring$/, '')} →
          </Link>
        )}
      </div>

      {pricesVary && (
        <p className="-mt-1 mb-2 text-xs text-slate-600" data-price-range>
          Price varies by colour:{' '}
          <span className="font-semibold text-slate-800">{formatPrice(priceMin)} to {formatPrice(priceMax)}</span> /sqft.
          <span className="hidden sm:inline"> Shown low to high{inStockCount < total ? ', sold out last' : ''}.</span>
        </p>
      )}

      {veneerNote && (
        <p className="-mt-1 mb-2 text-xs font-semibold text-emerald-800" data-veneer-note>
          {veneerNote}<span className="font-normal text-slate-600">, tagged 3mm+ below.</span>
        </p>
      )}

      {clickNote && (
        <p className="-mt-1 mb-2 text-xs font-semibold text-sky-800" data-click-note>
          {clickNote}<span className="font-normal text-slate-600">, tagged Click below.</span>
        </p>
      )}

      {/* Mobile: horizontal snap strip (~4.5 visible). Desktop: wrapping grid,
          max 2 rows then "+N more". */}
      <div
        ref={stripRef}
        className="flex sm:grid gap-2 sm:gap-3 overflow-x-auto sm:overflow-visible snap-x snap-mandatory sm:snap-none pb-1 -mx-1 px-1 min-w-0 max-w-full [-webkit-overflow-scrolling:touch]
                   sm:grid-cols-6 md:grid-cols-8 [scrollbar-width:thin]"
      >
        {ordered.map((p, idx) =>
          // The current colour is never folded behind "+N more".
          renderSwatch(p, idx, idx >= DESKTOP_VISIBLE && !expanded && p.id !== current.id ? 'sm:hidden' : '')
        )}
      </div>

      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="hidden sm:inline-flex items-center gap-1 mt-2 text-xs font-medium text-slate-600 hover:text-slate-900"
          aria-expanded={expanded}
        >
          {expanded ? (
            <><ChevronUp className="w-3.5 h-3.5" /> Show fewer</>
          ) : (
            <><ChevronDown className="w-3.5 h-3.5" /> +{hiddenCount} more colours</>
          )}
        </button>
      )}
    </section>
  );
}
