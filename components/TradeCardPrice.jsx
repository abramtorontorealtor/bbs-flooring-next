'use client';

import React from 'react';
import { useAuth } from '@/lib/auth-context';
import { useTradePrices } from '@/lib/trade/use-trade-prices';

/** 'Trade price · regular C$3.99/sq ft': the words the cart uses under a trade line. */
export function TradePriceNote({ regular, listing = false, className = '' }) {
  return (
    <p className={`${listing ? 'text-label font-medium text-good' : 'text-[11px] leading-tight font-medium text-emerald-700'} ${className}`} data-trade-line>
      <span className="whitespace-nowrap">Trade price ·</span>{' '}
      <span className="whitespace-nowrap">regular C${Number(regular).toFixed(2)}/sq ft</span>
    </p>
  );
}

/**
 * The price on a product card. `children` is the price as everyone sees it, and that is what is
 * rendered, untouched, unless the visitor is an approved trade account AND this floor has a trade
 * price (lib/trade/shown-price.js). Client component, so the server-rendered cards
 * (ProductCardStatic) can use it: their HTML stays the public price for everybody.
 *
 * `shown`: set it when the card prints the row's own price rather than 'From' its cheapest option.
 */
export default function TradeCardPrice({ product, shown, children, listing = false }) {
  const { user } = useAuth();
  if (user?.role !== 'trade') return children;
  return <TradePrice product={product} shown={shown} listing={listing}>{children}</TradePrice>;
}

function TradePrice({ product, shown, children, listing = false }) {
  const trade = useTradePrices();
  const price = shown === undefined ? trade.card(product) : trade.at(product, shown);
  if (!price) return children;
  const from = shown === undefined && product.has_variants && product.starting_price;
  return (
    <div data-trade-price>
      <div className="flex items-baseline gap-1 flex-wrap">
        {from && <span className={listing ? 'text-label text-second' : 'text-[11px] text-slate-500'}>From</span>}
        <span className={listing ? 'text-price tabular-nums text-ink' : 'text-lg font-bold text-slate-900'}>C${price.unit.toFixed(2)}</span>
        <span className={listing ? 'text-label text-second' : 'text-[11px] text-slate-400'}>/sq ft</span>
        {from && product.variant_count > 1 && (
          <span className={listing ? 'text-label text-link font-semibold' : 'text-[10px] text-amber-700 font-medium ml-auto'}>{product.variant_count} options</span>
        )}
      </div>
      <TradePriceNote listing={listing} regular={price.regular} />
    </div>
  );
}
