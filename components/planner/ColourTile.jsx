'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { formatPrice } from '@/lib/collection-groups';
import { colourLabel, colourNote, onSale } from '@/lib/planner-picker';
import { swatchVeneer, VENEER_SWATCH_TAG } from '@/lib/veneer';

/** Floor photo that fills its (relative) parent. Small file, loaded when it comes near the screen. */
export function FloorPhoto({ src, sizes = '112px' }) {
  const [failed, setFailed] = useState(null);
  const url = src ? src.split('?')[0] : null;
  if (!url || failed === url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src="/images/product-placeholder.svg" alt="" className="absolute inset-0 h-full w-full object-cover" />;
  }
  return <Image src={url} alt="" fill sizes={sizes} className="object-cover" onError={() => setFailed(url)} />;
}

/**
 * One colour: photo, name, and only what differs inside its collection (size, wood, price).
 * `colours` = the whole collection. Tap = this floor is picked.
 */
export default function ColourTile({ product, colours, priceOf, showPrice, showSale = false, selected = false, onPick, className = '' }) {
  const note = colourNote(product, colours);
  const lot = Number(product.lot_boxes_left) || 0;
  const veneer = swatchVeneer(product);
  const sale = onSale(product);
  return (
    <button
      type="button"
      onClick={() => onPick(product)}
      aria-pressed={selected}
      data-colour-tile={product.id}
      className={`flex min-w-0 flex-col rounded-lg p-1 text-left align-top transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
        selected ? 'bg-amber-100 ring-2 ring-amber-500' : '[@media(hover:hover)]:hover:bg-amber-50'
      } ${className}`}
    >
      <span className="relative block aspect-square w-full overflow-hidden rounded-md bg-slate-100 ring-1 ring-slate-200">
        <FloorPhoto src={product.image_url} sizes="128px" />
        {showSale && sale && <span className="absolute left-1 top-1 rounded bg-red-600 px-1.5 py-0.5 text-xs font-bold leading-none text-white">Sale</span>}
        {veneer && (
          <span className="absolute inset-x-0 bottom-0 bg-emerald-600 text-center text-xs font-bold leading-4 text-white">
            {VENEER_SWATCH_TAG}<span className="sr-only"> veneer</span>
          </span>
        )}
      </span>
      <span className="mt-1 block w-full break-words text-[13px] font-semibold leading-tight text-slate-800">{colourLabel(product)}</span>
      {note && <span className="block w-full break-words text-xs leading-tight text-slate-600">{note}</span>}
      {showPrice && <span className={`block text-xs font-bold leading-tight ${sale ? 'text-red-700' : 'text-slate-900'}`}>{formatPrice(priceOf(product))}</span>}
      {lot > 0 && <span className="block text-xs font-semibold leading-tight text-red-700">Only {lot} {lot === 1 ? 'box' : 'boxes'} left</span>}
      {selected && <span className="block text-xs font-bold leading-tight text-amber-800">Picked</span>}
    </button>
  );
}
