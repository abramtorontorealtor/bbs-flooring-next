'use client';

/**
 * ColourAcrossCollections — "this colour is also available in" strip.
 *
 * Nov 30 2026 (Abram: Tosca "Marble Grey" exists in Monarch 7½" / Noble 6½" /
 * Royal Oak 6" / Magic 5" Click and the search "feels all over the place").
 * Those are deliberately SEPARATE products (different width, thickness,
 * locking, price — and each PDP earns its own organic traffic), not variants.
 * This strip lets a shopper who is sold on the colour hop between the widths
 * on one page: a good/better/best ladder instead of four search results.
 *
 * Rows are SSR'd real <Link>s (crawlable). Sorted cheapest first by the server.
 * Renders nothing when matches is empty.
 */

import Link from 'next/link';
import Image from 'next/image';
import { swatchVeneer, withOptionVeneer, VENEER_SWATCH_TAG } from '@/lib/veneer';
import { Analytics } from '@/components/analytics';

const PLACEHOLDER = '/images/product-placeholder.svg';
const cleanUrl = (url) => (url ? url.split('?')[0] : PLACEHOLDER);

// Pull the plank width out of a dimensions string like '3/4" x 7 1/2" x RL'
// or '10mm x 9" x 60"'. Falls back to the thickness, then nothing.
export function widthLabel(p) {
  const dims = p?.dimensions || '';
  const parts = dims.split(/\s*[x×]\s*/i).map((s) => s.trim()).filter(Boolean);
  const inch = parts.find((s) => /"|”|in\b/i.test(s) && !/^\d+(\.\d+)?\s*mm/i.test(s) && !/^\d\/\d+"?$/.test(s));
  if (parts.length >= 2) {
    // Second token is the width in both '3/4" x 7 1/2" x RL' and '10mm x 9" x 60"'
    const w = parts[1];
    if (/"|”/.test(w)) return w.replace(/\s+/g, ' ').replace('”', '"');
  }
  if (inch) return inch.replace('”', '"');
  return p?.thickness || '';
}

function shortCollection(c) {
  return (c || '').replace(/\s+Collection$/i, '').trim();
}

export default function ColourAcrossCollections({ matches = [], current, hidePrice = false }) {
  if (!current || !Array.isArray(matches) || matches.length === 0) return null;
  const colour = current.colour || current.name;
  const brand = current.brand;

  const handleClick = (to) => {
    try {
      Analytics.trackEvent('colour_width_click', 'collection', `${colour}: ${current.slug} -> ${to.slug}`);
    } catch { /* never block navigation */ }
  };

  const priceOf = (p) => {
    if (hidePrice || p.hide_price) return null;
    const sale = p.sale_price_per_sqft && p.price_per_sqft && Number(p.sale_price_per_sqft) < Number(p.price_per_sqft);
    const v = sale ? p.sale_price_per_sqft : p.price_per_sqft;
    return v ? { text: `$${Number(v).toFixed(2)}`, sale } : null;
  };

  const rows = [current, ...matches];

  return (
    <section aria-labelledby="colour-widths-heading" className="mb-5 min-w-0 max-w-full">
      <h2 id="colour-widths-heading" className="text-sm font-semibold text-slate-800 mb-2">
        <span className="text-slate-500 font-medium">{colour}</span> also available in
        <span className="text-slate-400 font-normal"> · {rows.length} options</span>
      </h2>
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 overflow-hidden bg-white">
        {rows.map((p) => {
          const isCurrent = p.id === current.id;
          const oos = p.in_stock === false;
          const price = priceOf(p);
          const width = widthLabel(p);
          // 3mm+ veneer tag on the swatch (Dec 22 2026). The current row is the full product, so its options are read here.
          const thick = swatchVeneer(isCurrent ? withOptionVeneer(p) : p);
          const label = `${shortCollection(p.collection)}${width ? ` · ${width}` : ''}${p.thickness && !width.includes('mm') && /mm/i.test(p.thickness) ? ` · ${p.thickness}` : ''}`;
          const inner = (
            <>
              <div className="relative w-10 h-10 rounded-md overflow-hidden bg-slate-100 border border-slate-200 flex-shrink-0">
                <Image src={cleanUrl(p.image_url)} alt="" fill sizes="40px" quality={50} loading="lazy" className="object-cover" />
                {thick && (
                  <span data-swatch-veneer className="absolute inset-x-0 bottom-0 bg-emerald-600 text-white text-[8px] font-bold leading-[10px] text-center">{VENEER_SWATCH_TAG}</span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className={`text-sm truncate ${isCurrent ? 'font-semibold text-slate-900' : 'font-medium text-slate-700 group-hover:text-amber-700'}`}>
                  {label}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {isCurrent ? 'Viewing now' : oos ? 'Sold out' : p.grade ? p.grade : `${brand}`}
                </p>
              </div>
              <div className="flex-shrink-0 text-right">
                {price ? (
                  <span className={`text-sm font-bold ${price.sale ? 'text-red-600' : 'text-amber-600'}`}>{price.text}<span className="text-[10px] font-normal text-slate-400">/sf</span></span>
                ) : (
                  <span className="text-xs font-medium text-amber-600">Call</span>
                )}
              </div>
            </>
          );
          const cls = `flex items-center gap-3 px-3 py-2 ${isCurrent ? 'bg-amber-50/70' : 'group hover:bg-amber-50'} ${oos ? 'opacity-60' : ''}`;
          return (
            <li key={p.id}>
              {isCurrent ? (
                <div className={cls} aria-current="page">{inner}</div>
              ) : (
                <Link href={`/products/${p.slug}`} prefetch={false} scroll={false} onClick={() => handleClick(p)} className={cls} title={`${colour} — ${brand} ${p.collection}`}>
                  {inner}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
