import { activePromo, promoFromPrice, formatPromoUntil } from '@/lib/promo-price';
import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { createPageUrl } from '@/lib/routes';
import TradeCardPrice from '@/components/TradeCardPrice';
import { callUrl, smsUrl, whatsappUrl } from '@/lib/contact';
import { veneerChip as veneerChipFor } from '@/lib/veneer';
import { clickChip as clickChipFor } from '@/lib/clickFloor';

function getProductBadges(product) {
  const badges = [];
  const name = (product.name || '').toLowerCase();
  const category = (product.category || '').toLowerCase();
  // House brand first (Oct 15, 2026): BBS Reserve is our own label — the card must read as
  // "ours" at a glance so it stands apart from the manufacturer brands without hiding them.
  const isHouseBrand = (product.brand || '').toLowerCase().includes('bbs reserve');
  // End-of-lot first: exact box count (counted lots only) — pushed before the rest so the slice(0, 2) keeps it.
  if (product.in_stock !== false && Number.isInteger(product.lot_boxes_left) && product.lot_boxes_left > 0) {
    badges.push({ key: 'lot', label: `${product.lot_boxes_left} ${product.lot_boxes_left === 1 ? 'box' : 'boxes'} left`, className: 'bg-sale text-page' });
  }
  if (isHouseBrand) badges.push({ key: 'house', label: '★ BBS Reserve · Our label', className: 'bg-ink text-page' });
  const isCanadian = !!product.is_canadian;
  if (isCanadian) badges.push({ key: 'canada', label: '🇨🇦 Canadian', className: 'bg-page text-ink' });
  const isVinylType = category.includes('vinyl') || name.includes('lvp') || name.includes('spc');
  const isWaterproof = product.is_waterproof || name.includes('waterproof');
  if (isWaterproof && !isVinylType) badges.push({ key: 'waterproof', label: '💧 Waterproof', className: 'bg-page text-ink' });
  // Only show price-related badges when price is visible
  if (!product.hide_price) {
    const hasDiscount = product.sale_price_per_sqft && product.sale_price_per_sqft < product.price_per_sqft;
    if (hasDiscount) {
      const pct = Math.round((1 - product.sale_price_per_sqft / product.price_per_sqft) * 100);
      badges.push({ key: 'deal', label: pct > 0 ? `-${pct}%` : 'Sale', className: 'bg-sale text-page' });
    } else if (product.is_clearance) {
      badges.push({ key: 'deal', label: 'Sale', className: 'bg-sale text-page' });
    }
  } else if (promoFromPrice(product) != null) {
    // hide_price brand with a live supplier promo (lib/promo-price.js)
    badges.push({ key: 'deal', label: 'Promo', className: 'bg-sale text-page' });
  }
  return badges.slice(0, 2);
}

const FAST_PICKUP_BRANDS = ['wickham', 'appalachian', 'northernest', 'sherwood', 'vidar', 'twelve oaks', 'falcon', 'infiniti'];

function getImageUrl(url) {
  if (!url) return '/images/product-placeholder.svg';
  return url.split('?')[0];
}

// Keep document order stable for served HTML. CSS puts the public/trade price first.
export default function ProductCardBody({
  product, tradeProduct, priority = false, veneerChip, clickChip, cardRef, save,
  onSelect, onCall, onText, onWhatsApp,
}) {
  // undefined = work it out from the product, null = show none, string = show that text
  const chip = veneerChip === undefined ? veneerChipFor(product) : veneerChip;
  // Click pill: a collection card passes its own value (null unless every colour is click)
  const click = clickChip === undefined ? clickChipFor(product) : clickChip;
  const isOutOfStock = product.in_stock === false;
  const autoBadges = getProductBadges(product);
  const isFastPickup = product.in_stock !== false && FAST_PICKUP_BRANDS.some(b => (product.brand || '').toLowerCase().includes(b));
  const hidePrice = product.hide_price === true;
  // Promo-only pricing: lowest promo price while the supplier promo is live, else null.
  const promoFrom = hidePrice ? promoFromPrice(product) : null;
  const promoEnds = promoFrom != null ? formatPromoUntil(activePromo(product)?.until) : '';
  const hasSale = !hidePrice && product.sale_price_per_sqft && product.price_per_sqft && product.sale_price_per_sqft < product.price_per_sqft;
  const displayPrice = hasSale ? product.sale_price_per_sqft : product.price_per_sqft;
  const href = createPageUrl(`ProductDetail?slug=${product.slug || product.sku || product.id}`);

  return (
    <div ref={cardRef} data-floor-card className="group flex h-full min-w-0 flex-col overflow-hidden rounded-card border border-line bg-page text-ink transition-shadow hover:shadow-panel">
      <div className="relative">
        <Link href={href} onClick={onSelect} className="block">
          <div className="relative aspect-[4/3] min-h-28 w-full overflow-hidden bg-band">
            <Image
              src={getImageUrl(product.image_url)}
              alt={product.image_alt_text || product.name}
              className="object-cover transition-transform group-hover:scale-105"
              {...(priority ? { priority: true } : { loading: 'lazy' })}
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              quality={75}
            />

            {autoBadges.length > 0 && (
              <div className="absolute inset-x-1 top-1 flex flex-wrap items-start gap-1">
                {autoBadges.map(badge => (
                  <span key={badge.key} className={`max-w-full text-balance rounded-card px-1 py-0.5 text-label font-bold tracking-tight shadow-control ${badge.className}`}>
                    {badge.label}
                  </span>
                ))}
              </div>
            )}
            <div className="absolute bottom-1 left-1 flex">
              {isOutOfStock && <span className="rounded-card bg-ink px-2 py-1 text-label font-bold text-page">Sold Out</span>}
              {product.is_new_arrival && !isOutOfStock && <span className="rounded-card bg-good px-2 py-1 text-label font-bold text-page">New</span>}
            </div>
          </div>
        </Link>
        {save}
      </div>

      <div className="flex flex-1 flex-col gap-1 px-1.5 py-2 min-[375px]:px-2 sm:p-3 [overflow-wrap:anywhere]">
        {/* Brand + Category row */}
        <div className="flex flex-wrap items-center gap-x-2 text-label">
          <span className="font-semibold uppercase tracking-wide text-second">{product.brand || product.subcategory}</span>
          {isFastPickup && (
            <span className="flex items-center gap-1 font-semibold text-good">
              <span className="w-1.5 h-1.5 rounded-full bg-good inline-block" />Fast Pickup
            </span>
          )}
        </div>

        {/* Product Name */}
        <Link href={href} onClick={onSelect} className="min-h-tap">
          <h3 className="line-clamp-3 text-card-title group-hover:text-link">
            {product.name}
          </h3>
        </Link>

        <div data-card-price className="order-first">
          {hidePrice ? (
            <div className="flex flex-wrap items-center gap-1">
              {promoFrom != null ? (
                <span className="text-label">
                  <span className="text-price tabular-nums text-sale">Promo from C${promoFrom.toFixed(2)}</span>
                  <span className="ml-1 text-label text-second">/sq ft{promoEnds ? ` · ends ${promoEnds}` : ''}</span>
                </span>
              ) : (
                <span className="text-card-title text-link">Call for Pricing</span>
              )}
              {/* Contact channels */}
              <div className="flex flex-wrap gap-1 max-[374px]:gap-0">
                <a href={callUrl()} aria-label="Call us" onClick={onCall}
                  className="flex h-tap w-tap items-center justify-center rounded-button border border-line text-ink hover:bg-band">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 13 19.79 19.79 0 0 1 1.61 4.38 2 2 0 0 1 3.59 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l.77-.77a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 17.2z"/></svg>
                </a>
                <a href={smsUrl(product.name)} aria-label="Text us" onClick={onText}
                  className="flex h-tap w-tap items-center justify-center rounded-button border border-line text-ink hover:bg-band">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                </a>
                <a href={whatsappUrl(product.name)} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" onClick={onWhatsApp}
                  className="flex h-tap w-tap items-center justify-center rounded-button border border-line text-ink hover:bg-band">
                  <svg viewBox="0 0 24 24" className="h-5 w-5 fill-good" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                </a>
              </div>
            </div>
          ) : (
            <TradeCardPrice listing product={tradeProduct}>
              {product.has_variants && product.starting_price ? (
                <div className="flex items-baseline gap-1 flex-wrap">
                  <span className="text-label text-second">From</span>
                  <span className="whitespace-nowrap text-price tabular-nums text-ink">C${product.starting_price.toFixed(2)}</span>
                  <span className="text-label text-second">/sq ft</span>
                  {product.variant_count > 1 && (
                    <span className="text-label text-link font-semibold">{product.variant_count} options</span>
                  )}
                </div>
              ) : hasSale ? (
                <div>
                  <div className="flex flex-wrap items-baseline gap-1">
                    <span className="whitespace-nowrap text-price tabular-nums text-sale">C${parseFloat(product.sale_price_per_sqft).toFixed(2)}</span>
                    <span className="whitespace-nowrap text-label text-second tabular-nums line-through">C${parseFloat(product.price_per_sqft).toFixed(2)}</span>
                    <span className="text-label text-second">/sq ft</span>
                  </div>
                </div>
              ) : product.price_per_sqft ? (
                <div className="flex flex-wrap items-baseline gap-1">
                  <span className="whitespace-nowrap text-price tabular-nums text-ink">C${parseFloat(product.price_per_sqft).toFixed(2)}</span>
                  <span className="text-label text-second">/sq ft</span>
                </div>
              ) : (
                <span className="text-note text-second">Call for Pricing</span>
              )}
            </TradeCardPrice>
          )}
        </div>

        {/* Spec pills — compact, key info only */}
        <div className="flex flex-wrap gap-1 pt-1 text-label">
          {chip && (
            <span className="rounded-card bg-good px-2 py-1 font-semibold text-page">
              {chip}
            </span>
          )}
          {click && (
            <span data-click-chip className="rounded-card bg-ink px-2 py-1 font-semibold text-page">
              {click}
            </span>
          )}
          {product.category && (
            <span className="rounded-card bg-band px-1.5 py-0.5 font-medium text-second">
              {product.category.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}
            </span>
          )}
          {product.colour && (
            <span className="rounded-card bg-band px-1.5 py-0.5 font-medium text-second">
              {product.colour}
            </span>
          )}
          {product.thickness && (
            <span className="rounded-card bg-band px-1.5 py-0.5 font-medium text-second">
              {product.thickness}
            </span>
          )}
        </div>

        {/* Footer — stock + financing */}
        <div className="mt-auto pt-1 text-label">
          <div className="flex flex-wrap items-center justify-between gap-1">
            {!isOutOfStock ? (
              <span className="text-good font-semibold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-good flex-shrink-0" />In Stock
              </span>
            ) : (
              <span className="text-ink font-bold">Out of Stock</span>
            )}
            {!hidePrice && !isOutOfStock && (displayPrice >= 4 || (product.has_variants && product.starting_price >= 4)) && (
              <span className="text-link font-medium">💳 Financing</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
