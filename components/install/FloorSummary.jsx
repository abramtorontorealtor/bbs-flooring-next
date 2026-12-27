'use client';

import Link from 'next/link';
import Image from 'next/image';
import { ArrowLeft } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { TradePriceNote } from '@/components/TradeCardPrice';
import { getSupabaseBrowserClient } from '@/lib/supabase';

// The price the product page shows and checkout charges: the sale price when there is
// one below the regular price. (Until Dec 19 2026 both helpers read
// `price_per_sqft || sale_price_per_sqft`, so a floor on sale was listed and quoted at
// its regular price: 126 in-stock rows, e.g. C$4.29 here against C$3.59 on its page.)
function getEffectivePrice(product) {
  const regular = Number(product?.price_per_sqft) || 0;
  const sale = Number(product?.sale_price_per_sqft) || 0;
  return sale > 0 && (regular === 0 || sale < regular) ? sale : regular;
}

// What this visitor is quoted: { unit, regular }. `regular` is set only when `unit` is a trade
// price (signed-in trade account, lib/trade/shown-price.js); everyone else gets the price above.
export function getQuotePrice(product, tradeAt) {
  const shown = getEffectivePrice(product);
  return tradeAt(product, shown) || { unit: shown, regular: null };
}

// No price unless the caller asks with `showPrice`: a floor's row price is not the price of the
// width / grade the shopper picked. Only the calculator sets it: on its steps 1 to 3 and on the
// unlocked quote, never on the locked screen.
export function FloorSummary({ product, price, showPrice = false, sqft, children }) {
  if (!product) return null;
  const shown = showPrice && price ? price : null;
  return (
    <div data-floor-summary className="flex items-center gap-3 rounded-info bg-band px-3 py-2 text-ink sm:gap-4 sm:px-4">
      {product.image_url && <Image src={product.image_url.split('?')[0]} alt={product.name} width={88} height={88}
        className="size-[72px] shrink-0 rounded-photo object-cover sm:size-[88px]" />}
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        {children || <p className="text-card-title">{product.name}</p>}
        <p className="text-note text-second">
          {product.brand}
          {shown && <>{product.brand && ' · '}<strong className="whitespace-nowrap tabular-nums text-ink">C${shown.unit.toFixed(2)}/sqft</strong></>}
          {sqft && (shown
            ? <> <span className="inline-block">for {sqft} sq ft</span></>
            : <>{product.brand && ' · '}<span className="inline-block">{sqft} sq ft</span></>)}
        </p>
        {shown?.regular != null && <TradePriceNote regular={shown.regular} />}
        {product.slug && (
          <Button kind="text" asChild className="-mb-1 underline">
            <Link prefetch={false} href={`/products/${encodeURIComponent(product.slug)}`}><ArrowLeft size={16} aria-hidden /> Back to this floor</Link>
          </Button>
        )}
      </div>
    </div>
  );
}

// Never feed this display query into booking state. A name-only link may be free text:
// match locally, and don't guess a destination for ambiguous names. Never shows a price.
export function BookingFloor({ id, name, sqft, children }) {
  const { data } = useQuery({
    queryKey: ['booking-floor', id, name],
    enabled: !!name,
    staleTime: 5 * 60 * 1000,
    retry: false,
    queryFn: async () => {
      if (id) {
        const db = getSupabaseBrowserClient();
        if (!db) return null;
        const { data: floor } = await db.from('products')
          .select('id,name,slug,brand,image_url')
          .eq('id', id).maybeSingle();
        return floor?.name === name ? floor : null;
      }
      const res = await fetch('/api/products/grid');
      if (!res.ok) return null;
      const matches = (await res.json()).filter(p => p.name === name && !p.is_archived_variant);
      return matches.length === 1 ? matches[0] : null;
    },
  });
  return <FloorSummary product={data || { name }} sqft={sqft}>{children}</FloorSummary>;
}
