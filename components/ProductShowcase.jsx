'use client';

import { Band, Heading } from '@/components/ui/storefront';
import { Button } from '@/components/ui/button';
import { useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { createPageUrl } from '@/lib/routes';
import { hasRealImage } from '@/lib/imagePlaceholder';
import SaveButton from '@/components/SaveButton';
import TradeCardPrice from '@/components/TradeCardPrice';

const tabs = [
  { key: 'new', label: 'New arrivals' },
  { key: 'popular', label: 'Best sellers' },
  { key: 'sale', label: 'On sale' },
];

const material = {
  engineered_hardwood: 'Engineered hardwood',
  solid_hardwood: 'Solid hardwood',
  vinyl: 'Vinyl',
  laminate: 'Laminate',
};

async function getFloors(tab) {
  const clearance = tab === 'clearance';
  const res = await fetch(clearance ? '/api/products/grid?clearance=true&limit=4' : `/api/products/showcase?tab=${tab}`);
  if (!res.ok) throw new Error('No floors available');
  const rows = await res.json();
  return rows.filter(p => !p.hide_price && hasRealImage(p)).slice(0, clearance ? 4 : 8);
}

// Same order as ProductCard: cheapest variant, sale, regular. Never substitute
// a regular price for a hidden price. The feeds above exclude hidden rows.
function FloorPrice({ product }) {
  const from = product.has_variants && product.starting_price;
  const sale = !from && product.sale_price_per_sqft && product.sale_price_per_sqft < product.price_per_sqft;
  const price = from || (sale ? product.sale_price_per_sqft : product.price_per_sqft);
  return (
    <div className="mt-1 min-h-7 text-label text-second [&_[data-trade-price]_span]:!text-note [&_[data-trade-price]_span]:!text-second">
      <TradeCardPrice product={product}>
        {price ? (
          <div className="flex flex-wrap items-baseline gap-x-1 tabular-nums">
            {from ? 'From ' : null}
            <strong className={`text-price tracking-tight ${sale ? 'text-sale' : 'text-ink'}`}>C${Number(price).toFixed(2)}</strong>
            <span>/sq ft</span>
            {sale ? <s>C${Number(product.price_per_sqft).toFixed(2)}</s> : null}
          </div>
        ) : 'Call for pricing'}
      </TradeCardPrice>
    </div>
  );
}

function rememberPosition() {
  try {
    sessionStorage.setItem('products_scroll', window.scrollY.toString());
    sessionStorage.setItem('product_referrer', window.location.pathname + window.location.search);
  } catch { /* Private browsing may block storage. */ }
}

function Floor({ product, user }) {
  const category = material[product.category?.replaceAll('-', '_')] || product.brand;
  const label = product.colour || product.name.split(' - ')[0];
  return (
    <article className="relative min-w-0 snap-start">
      <Link className="group block" onClick={rememberPosition} href={createPageUrl(`ProductDetail?slug=${product.slug || product.sku || product.id}`)}>
        <div className="relative aspect-[5/4] overflow-hidden rounded-photo bg-band">
          <Image src={product.image_url.split('?')[0]} alt={product.name} fill sizes="(max-width: 639px) 48vw, (max-width: 1023px) 33vw, 290px" className="object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105" />
        </div>
        <h3 className="mt-2 truncate text-card-title tracking-tight group-hover:underline">{label}</h3>
        <p className="truncate text-note text-second">{category}</p>
        <FloorPrice product={product} />
      </Link>
      <SaveButton product={product} user={user} className="absolute right-2 top-2 size-tap justify-center rounded-full bg-page/95 shadow-control hover:bg-page [&.text-slate-400]:text-second" />
    </article>
  );
}

function Shelf({ tab, title }) {
  const rail = useRef(null);
  const { user } = useAuth();
  const clearance = tab === 'clearance';
  const { data: products = [], isPending } = useQuery({
    queryKey: clearance ? ['clearanceProductsHome'] : ['showcase', tab],
    queryFn: () => getFloors(tab),
  });
  function move(direction) {
    const list = rail.current;
    const gap = parseFloat(getComputedStyle(list).columnGap);
    const end = list.scrollWidth - list.clientWidth;
    // Wrap at the edges so neither arrow dead-ends on the first or last set.
    if (direction > 0 && list.scrollLeft >= end - 1) list.scrollTo({ left: 0 });
    else if (direction < 0 && list.scrollLeft <= 1) list.scrollTo({ left: end });
    else list.scrollBy({ left: direction * (list.clientWidth + gap) });
  }
  const grid = clearance
    ? 'grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-4 md:gap-5'
    : 'grid grid-flow-col auto-cols-[calc((100%-0.75rem)/2)] gap-3 overflow-x-auto overscroll-x-contain snap-x snap-mandatory motion-safe:scroll-smooth sm:auto-cols-[calc((100%-1.5rem)/3)] lg:auto-cols-[calc((100%-3.75rem)/4)] lg:gap-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';
  const destination = clearance ? '/clearance' : tab === 'new' ? '/products?sort=newest' : '/products';
  return (
    <>
      <div ref={rail} role="group" className={grid} aria-label={title} aria-busy={isPending}>
        {isPending ? Array.from({ length: 4 }, (_, i) => (
          <div key={i} aria-hidden className="snap-start pb-[82px]"><div className="aspect-[5/4] rounded-photo bg-band" /></div>
        )) : products.map(product => <Floor key={product.id} product={product} user={user} />)}
      </div>
      {!isPending && products.length === 0 && (
        <p className="flex min-h-44 items-center text-note text-second">No featured floors to show right now.</p>
      )}
      {!clearance && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <Button kind="text" asChild><Link href={destination}>All floors <ArrowUpRight size={17} aria-hidden /></Link></Button>
          {products.length > 2 && (
            <div className={`flex gap-2 ${products.length === 3 ? 'sm:hidden' : products.length === 4 ? 'lg:hidden' : ''}`}>
              {[-1, 1].map(direction => (
                <button key={direction} type="button" onClick={() => move(direction)} aria-label={direction < 0 ? 'Previous floors' : 'Next floors'} className="grid size-tap place-content-center rounded-full border border-line hover:bg-band">
                  {direction < 0 ? <ArrowLeft size={18} aria-hidden /> : <ArrowRight size={18} aria-hidden />}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}

export default function ProductShowcase({ clearance = false }) {
  const [tab, setTab] = useState('new');
  const title = clearance ? 'Clearance picks' : 'Explore more floors';
  return (
    <Band>
      <div className="mb-2 flex items-center justify-between md:mb-5">
        <Heading>{title}</Heading>
        {clearance && <Button kind="text" asChild><Link href="/clearance">All clearance <ArrowUpRight size={17} aria-hidden /></Link></Button>}
      </div>
      {!clearance && (
        <div className="mb-4 flex gap-5 border-b border-line sm:gap-8">
          {tabs.map(({ key, label }) => (
            <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)} className={`min-h-tap border-b-[3px] text-note font-semibold ${tab === key ? 'border-link' : 'border-transparent text-second hover:text-ink'}`}>
              {label}
            </button>
          ))}
        </div>
      )}
      <Shelf key={tab} tab={clearance ? 'clearance' : tab} title={title} />
    </Band>
  );
}
