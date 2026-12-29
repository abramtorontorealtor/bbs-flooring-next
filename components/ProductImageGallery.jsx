'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, ZoomIn, Expand } from 'lucide-react';
import SwipePhotos from '@/components/SwipePhotos';
import PhotoViewer from '@/components/PhotoViewer';

const PLACEHOLDER = '/images/product-placeholder.svg';

/** One photo in the frame, with its own loading shimmer. */
function MainPhoto({ photo, first, hidden, startsLoaded, onFail }) {
  // The photo in the server HTML starts as loaded: if onLoad fires before React hydrates, the state update
  // is lost and the photo would stay under the shimmer (M14/M15 in MISTAKES.md). It is never opacity-0 for loading.
  const [loaded, setLoaded] = useState(startsLoaded);
  return (
    <>
      {!loaded && (
        <div className="absolute inset-0 bg-gradient-to-r from-band via-line to-band animate-pulse z-[1]" />
      )}
      <Image
        src={photo.url}
        alt={photo.alt}
        className={`object-cover transition-opacity duration-300 ${hidden ? 'opacity-0' : 'opacity-100'}`}
        fill
        {...(first ? { priority: true } : { loading: 'eager' })}
        sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 600px"
        draggable={false}
        onLoad={() => setLoaded(true)}
        onError={() => { onFail(photo.url); setLoaded(true); }}
      />
    </>
  );
}

/**
 * World-class product image gallery.
 *
 * Features:
 * - Hover-to-zoom lens on desktop (2× magnification)
 * - Vertical thumbnail rail (desktop) / swipe on the photo (mobile, no thumbnail row)
 * - Full-screen viewer: the site's shared one (components/PhotoViewer.jsx)
 * - Image counter badge
 * - Smooth transitions & loading states
 *
 * Props:
 *   images: Array<{ url: string, alt: string }>
 *   badges: Array<React.ReactNode> (optional — sale/new badges)
 *   footer: React.ReactNode (optional, computer only: sits under the photo and moves with it when it sticks)
 */
export default function ProductImageGallery({ images = [], reserveRail = false, badges = [], footer = null, activeIdx: controlledIdx, onActiveIdxChange }) {
  const [internalIdx, setInternalIdx] = useState(0);
  const activeIdx = controlledIdx !== undefined ? controlledIdx : internalIdx;
  const setActiveIdx = onActiveIdxChange || setInternalIdx;
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [isZoomHover, setIsZoomHover] = useState(false);
  const [zoomPos, setZoomPos] = useState({ x: 50, y: 50 });
  // Detect touch device to disable hover-zoom (prevents white flash on mobile tap)
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  useEffect(() => {
    setIsTouchDevice('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }, []);

  // False only for the photo that came in the server HTML.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // Track errored image URLs to swap in placeholder
  const [erroredUrls, setErroredUrls] = useState(new Set());
  const mainRef = useRef(null);
  const thumbnailRefs = useRef([]);

  const gallery = images.length > 0 ? images : [{ url: PLACEHOLDER, alt: 'Product image' }];
  // If this URL has errored, swap in the placeholder
  const shown = (photo) => (erroredUrls.has(photo.url) ? { ...photo, url: PLACEHOLDER } : photo);
  const current = shown(gallery[activeIdx] || gallery[0]);

  // Phone: once the page has settled, load the photo on each side so a swipe never shows a blank.
  const [neighbours, setNeighbours] = useState(false);
  useEffect(() => {
    if (!isTouchDevice || gallery.length < 2) return undefined;
    let timer;
    const soon = () => { timer = setTimeout(() => setNeighbours(true), 1000); };
    if (document.readyState === 'complete') soon();
    else window.addEventListener('load', soon, { once: true });
    return () => { clearTimeout(timer); window.removeEventListener('load', soon); };
  }, [isTouchDevice, gallery.length]);

  // Keep activeIdx in bounds if images change
  useEffect(() => {
    if (activeIdx >= gallery.length) setActiveIdx(0);
  }, [gallery.length, activeIdx]);

  // Scroll active thumbnail into view. Not on the first render: the photo has not changed yet, and on a
  // page opened at the colours block (card link '#collection-siblings-heading') it pulled the page back up.
  const thumbScrollReady = useRef(false);
  useEffect(() => {
    if (!thumbScrollReady.current) { thumbScrollReady.current = true; return; }
    thumbnailRefs.current[activeIdx]?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'nearest',
    });
  }, [activeIdx]);

  const swipe = useRef(null); // sideways only: an up / down drag is the page scrolling

  // Hover zoom handler
  const handleMouseMove = useCallback((e) => {
    if (!mainRef.current) return;
    const rect = mainRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomPos({ x, y });
  }, []);

  return (
    <>
      <div className="lg:sticky lg:top-[calc(var(--header-h)+1rem)]">
        <div className="flex gap-3">
          {/* Parent floors fetch variant photos after hydration. Keep the photo
              aligned while the thumbnail rail fills in. */}
          {reserveRail && gallery.length === 1 && <div aria-hidden="true" className="hidden md:block w-[76px] shrink-0" />}
          {/* Vertical thumbnail rail — desktop only */}
          {gallery.length > 1 && (
            <div className="hidden md:flex flex-col gap-2 max-h-[600px] overflow-y-auto scrollbar-thin pr-1">
              {gallery.map((img, idx) => (
                <button
                  key={`thumb-${idx}`}
                  ref={(el) => (thumbnailRefs.current[idx] = el)}
                  onClick={() => setActiveIdx(idx)}
                  className={`relative flex-shrink-0 w-[72px] h-[72px] rounded-card overflow-hidden border-2 transition-all duration-200 ${
                    idx === activeIdx
                      ? 'border-ink ring-1 ring-ink'
                      : 'border-line hover:border-second'
                  }`}
                >
                  <Image
                    src={img.url}
                    alt={img.alt}
                    className="object-cover"
                    fill
                    sizes="72px"
                  />
                </button>
              ))}
            </div>
          )}

          {/* Main image. min-w-0: the mobile thumbnail strip must scroll inside this column, not widen it. */}
          <div className="flex-1 relative min-w-0">
            <SwipePhotos
              ref={swipe}
              frameRef={mainRef}
              count={gallery.length}
              index={gallery[activeIdx] ? activeIdx : 0}
              onIndexChange={setActiveIdx}
              neighbours={neighbours}
              renderPhoto={(i, active) => (
                <MainPhoto photo={shown(gallery[i])} first={i === 0} hidden={active && isZoomHover} startsLoaded={!mounted}
                  onFail={(url) => setErroredUrls((prev) => new Set(prev).add(url))} />
              )}
              data-main-photo
              className={`aspect-[4/3] md:aspect-square rounded-photo bg-band group ${isTouchDevice ? 'cursor-pointer' : 'cursor-crosshair'}`}
              onMouseEnter={() => { if (!isTouchDevice) setIsZoomHover(true); }}
              onMouseLeave={() => { if (!isTouchDevice) setIsZoomHover(false); }}
              onMouseMove={isTouchDevice ? undefined : handleMouseMove}
              onClick={() => setLightboxOpen(true)}
            >
              {/* Zoom layer — 2× magnification on hover (desktop) */}
              {isZoomHover && (
                <div
                  className="absolute inset-0 hidden md:block"
                  style={{
                    backgroundImage: `url(${current.url})`,
                    backgroundSize: '200%',
                    backgroundPosition: `${zoomPos.x}% ${zoomPos.y}%`,
                    backgroundRepeat: 'no-repeat',
                  }}
                />
              )}

              {/* Badges (sale, new arrival, etc.) */}
              {badges.length > 0 && (
                <div className="absolute top-3 left-3 right-16 flex flex-col items-start gap-1.5 z-10">
                  {badges}
                </div>
              )}

              {/* Fullscreen button */}
              <button
                className="absolute top-3 md:top-auto md:bottom-3 right-3 bg-page/90 backdrop-blur-sm rounded-full p-3 shadow-control md:opacity-0 group-hover:opacity-100 transition-opacity z-10"
                onClick={(e) => { e.stopPropagation(); setLightboxOpen(true); }}
                aria-label="View fullscreen"
              >
                <Expand className="w-5 h-5 text-ink" />
              </button>

              {/* Image counter */}
              {gallery.length > 1 && (
                <div className="absolute bottom-3 left-3 bg-ink/80 text-page text-sm tabular-nums font-semibold px-3 py-1.5 rounded-full z-10">
                  {activeIdx + 1} / {gallery.length}
                </div>
              )}

              {/* Hover hint — only when NOT zooming */}
              {!isZoomHover && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="bg-black/40 backdrop-blur-sm text-page text-sm font-medium px-3 py-1.5 rounded-full flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <ZoomIn className="w-4 h-4" /> Hover to zoom
                  </div>
                </div>
              )}
            </SwipePhotos>

            {/* Arrow nav on main image — desktop */}
            {gallery.length > 1 && (
              <>
                <button
                  onClick={(e) => { e.stopPropagation(); swipe.current.step(-1); }}
                  className="hidden md:flex absolute left-2 top-1/2 -translate-y-1/2 bg-page/90 backdrop-blur-sm rounded-full p-3 shadow-control hover:bg-page transition-colors z-10"
                  aria-label="Previous image"
                >
                  <ChevronLeft className="w-5 h-5 text-ink" />
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); swipe.current.step(1); }}
                  className="hidden md:flex absolute right-2 top-1/2 -translate-y-1/2 bg-page/90 backdrop-blur-sm rounded-full p-3 shadow-control hover:bg-page transition-colors z-10"
                  aria-label="Next image"
                >
                  <ChevronRight className="w-5 h-5 text-ink" />
                </button>
              </>
            )}
          </div>
        </div>
        {footer && <div className="hidden md:flex justify-center mt-3">{footer}</div>}
      </div>

      {lightboxOpen && (
        <PhotoViewer
          photos={gallery.map(shown)}
          index={gallery[activeIdx] ? activeIdx : 0}
          onIndexChange={setActiveIdx}
          onClose={() => setLightboxOpen(false)}
          thumbs
          enlarge
        />
      )}
    </>
  );
}
