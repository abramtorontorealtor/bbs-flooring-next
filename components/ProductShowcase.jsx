'use client';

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
    <div className="mt-1 min-h-7 text-xs text-slate-600 [&_[data-trade-price]_span]:!text-sm [&_[data-trade-price]_span]:!text-slate-700">
      <TradeCardPrice product={product}>
        {price ? (
          <div className="flex flex-wrap items-baseline gap-x-1 tabular-nums">
            {from ? 'From ' : null}
            <strong className={`text-lg tracking-tight ${sale ? 'text-red-700' : 'text-slate-900'}`}>${Number(price).toFixed(2)}</strong>
            <span>/sq ft</span>
            {sale ? <s>${Number(product.price_per_sqft).toFixed(2)}</s> : null}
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
        <div className="relative aspect-[5/4] overflow-hidden rounded-lg bg-stone-100">
          <Image src={product.image_url.split('?')[0]} alt={product.name} fill sizes="(max-width: 639px) 48vw, (max-width: 1023px) 33vw, 290px" className="object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105" />
        </div>
        <h3 className="mt-2 truncate font-semibold tracking-tight group-hover:underline">{label}</h3>
        <p className="truncate text-[13px] leading-5 text-slate-600">{category}</p>
        <FloorPrice product={product} />
      </Link>
      <SaveButton product={product} user={user} className="absolute right-2 top-2 size-11 justify-center rounded-full bg-white/95 shadow-sm hover:bg-white [&.text-slate-400]:text-slate-700" />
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
    : 'grid grid-flow-col auto-cols-[calc((100%-0.75rem)/2)] gap-3 overflow-x-auto snap-x snap-mandatory motion-safe:scroll-smooth sm:auto-cols-[calc((100%-1.5rem)/3)] lg:auto-cols-[calc((100%-3.75rem)/4)] lg:gap-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';
  const destination = clearance ? '/clearance' : tab === 'new' ? '/products?sort=newest' : '/products';
  return (
    <>
      <div ref={rail} role="group" className={grid} aria-label={title} aria-busy={isPending}>
        {isPending ? Array.from({ length: 4 }, (_, i) => (
          <div key={i} aria-hidden className="snap-start pb-[84px]"><div className="aspect-[5/4] rounded-lg bg-stone-100" /></div>
        )) : products.map(product => <Floor key={product.id} product={product} user={user} />)}
      </div>
      {!isPending && products.length === 0 && (
        <p className="flex min-h-44 items-center text-sm text-slate-600">No featured floors to show right now.</p>
      )}
      {!clearance && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <Link href={destination} className="flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline">All floors <ArrowUpRight size={17} aria-hidden /></Link>
          {products.length > 2 && (
            <div className={`flex gap-2 ${products.length === 3 ? 'sm:hidden' : products.length === 4 ? 'lg:hidden' : ''}`}>
              {[-1, 1].map(direction => (
                <button key={direction} type="button" onClick={() => move(direction)} aria-label={direction < 0 ? 'Previous floors' : 'Next floors'} className="grid size-11 place-content-center rounded-full border border-stone-300 hover:bg-stone-100">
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
    <section className="mx-auto max-w-7xl px-4 py-5 sm:px-8 md:py-12">
      <div className="mb-2 flex items-center justify-between md:mb-5">
        <h2 className="text-[23px] font-bold tracking-tight md:text-3xl">{title}</h2>
        {clearance && <Link href="/clearance" className="flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline">All clearance <ArrowUpRight size={17} aria-hidden /></Link>}
      </div>
      {!clearance && (
        <div className="mb-4 flex gap-5 border-b border-stone-200 sm:gap-8">
          {tabs.map(({ key, label }) => (
            <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)} className={`min-h-11 border-b-[3px] text-sm font-semibold ${tab === key ? 'border-amber-500' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>
              {label}
            </button>
          ))}
        </div>
      )}
      <Shelf key={tab} tab={clearance ? 'clearance' : tab} title={title} />
    </section>
  );
}
