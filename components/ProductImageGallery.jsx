'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import { X, ChevronLeft, ChevronRight, ZoomIn, Expand } from 'lucide-react';

/**
 * World-class product image gallery.
 *
 * Features:
 * - Hover-to-zoom lens on desktop (2× magnification)
 * - Vertical thumbnail rail (desktop) / swipe on the photo (mobile, no thumbnail row)
 * - Fullscreen lightbox with arrow navigation
 * - Keyboard navigation (← → Esc)
 * - Touch swipe support in lightbox
 * - Image counter badge
 * - Smooth transitions & loading states
 * - Pinch-to-zoom in lightbox (native)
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
  const [touchStart, setTouchStart] = useState(null);
  // Detect touch device to disable hover-zoom (prevents white flash on mobile tap)
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  useEffect(() => {
    setIsTouchDevice('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }, []);

  // Track image loading state to show shimmer while loading
  // Default to true to prevent white-flash on mobile hydration race condition:
  // If onLoad fires before React hydrates, state update is lost → image stuck at opacity-0.
  // The shimmer overlay handles the loading UX; the image itself should always be visible.
  const [mainLoaded, setMainLoaded] = useState(true);
  // Track errored image URLs to swap in placeholder
  const [erroredUrls, setErroredUrls] = useState(new Set());
  const mainRef = useRef(null);
  const thumbnailRefs = useRef([]);

  const PLACEHOLDER = '/images/product-placeholder.svg';
  const gallery = images.length > 0 ? images : [{ url: PLACEHOLDER, alt: 'Product image' }];
  const rawCurrent = gallery[activeIdx] || gallery[0];
  // If this URL has errored, swap in the placeholder
  const current = erroredUrls.has(rawCurrent.url)
    ? { ...rawCurrent, url: PLACEHOLDER }
    : rawCurrent;

  // Track whether initial mount has happened (to skip shimmer on first render)
  const hasMounted = useRef(false);

  // Reset loading state when active image changes (show shimmer for new image)
  useEffect(() => {
    // Skip the first render — image is already visible via priority loading.
    // Only show shimmer on subsequent image switches (thumbnail clicks, variant changes).
    if (!hasMounted.current) {
      hasMounted.current = true;
      return;
    }
    setMainLoaded(false);
  }, [activeIdx]);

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

  // Keyboard nav
  useEffect(() => {
    if (!lightboxOpen) return;
    const handler = (e) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowRight') setActiveIdx((i) => (i + 1) % gallery.length);
      if (e.key === 'ArrowLeft') setActiveIdx((i) => (i - 1 + gallery.length) % gallery.length);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [lightboxOpen, gallery.length]);

  // Lock body scroll when lightbox open
  useEffect(() => {
    if (lightboxOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [lightboxOpen]);

  const goNext = useCallback(() => setActiveIdx((i) => (i + 1) % gallery.length), [gallery.length]);
  const goPrev = useCallback(() => setActiveIdx((i) => (i - 1 + gallery.length) % gallery.length), [gallery.length]);

  // Hover zoom handler
  const handleMouseMove = useCallback((e) => {
    if (!mainRef.current) return;
    const rect = mainRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomPos({ x, y });
  }, []);

  // Touch swipe for lightbox
  const handleTouchStart = (e) => setTouchStart(e.touches[0].clientX);
  const handleTouchEnd = (e) => {
    if (touchStart === null) return;
    const diff = e.changedTouches[0].clientX - touchStart;
    if (Math.abs(diff) > 50) {
      if (diff > 0) goPrev();
      else goNext();
    }
    setTouchStart(null);
  };

  // Phone (Dec 19 2026): the thumbnail row under the photo is gone; a sideways swipe on the photo changes it
  // (the counter shows there is more, a tap still opens the full-screen viewer with its own thumbnails).
  // Sideways only: a mostly-vertical drag is the page scrolling.
  const mainTouch = useRef(null);
  const handleMainTouchStart = (e) => { mainTouch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const handleMainTouchEnd = (e) => {
    const s = mainTouch.current; mainTouch.current = null;
    if (!s) return;
    const dx = e.changedTouches[0].clientX - s.x;
    const dy = e.changedTouches[0].clientY - s.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (dx > 0) goPrev(); else goNext(); }
  };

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
            <div
              ref={mainRef}
              className={`aspect-[4/3] md:aspect-square rounded-photo overflow-hidden bg-band relative group ${isTouchDevice ? 'cursor-pointer' : 'cursor-crosshair'}`}
              onMouseEnter={() => { if (!isTouchDevice) setIsZoomHover(true); }}
              onMouseLeave={() => { if (!isTouchDevice) setIsZoomHover(false); }}
              onMouseMove={isTouchDevice ? undefined : handleMouseMove}
              onClick={() => setLightboxOpen(true)}
              onTouchStart={gallery.length > 1 ? handleMainTouchStart : undefined}
              onTouchEnd={gallery.length > 1 ? handleMainTouchEnd : undefined}
            >
              {/* Loading shimmer — shown while image loads */}
              {!mainLoaded && (
                <div className="absolute inset-0 bg-gradient-to-r from-band via-line to-band animate-pulse z-[1]" />
              )}

              {/* Normal image — always visible (shimmer overlay handles loading UX).
                  Only hide for desktop zoom-hover effect. Never opacity-0 by default
                  to avoid hydration race condition on mobile (M14/M15 in MISTAKES.md). */}
              <Image
                src={current.url}
                alt={current.alt}
                className={`object-cover transition-opacity duration-300 ${
                  isZoomHover ? 'opacity-0' : 'opacity-100'
                }`}
                fill
                priority={activeIdx === 0}
                sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 600px"
                onLoad={() => setMainLoaded(true)}
                onError={() => {
                  setErroredUrls((prev) => new Set(prev).add(rawCurrent.url));
                  setMainLoaded(true);
                }}
              />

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
            </div>

            {/* Arrow nav on main image — desktop */}
            {gallery.length > 1 && (
              <>
                <button
                  onClick={(e) => { e.stopPropagation(); goPrev(); }}
                  className="hidden md:flex absolute left-2 top-1/2 -translate-y-1/2 bg-page/90 backdrop-blur-sm rounded-full p-3 shadow-control hover:bg-page transition-colors z-10"
                  aria-label="Previous image"
                >
                  <ChevronLeft className="w-5 h-5 text-ink" />
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); goNext(); }}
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

      {/* Fullscreen Lightbox — rendered via portal to bypass ancestor transforms
          that break position:fixed (e.g. animate-fade-in-up sets transform) */}
      {lightboxOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 bg-black/95 z-[60] flex items-center justify-center animate-fade-in"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {/* Close button */}
          <button
            className="absolute top-4 right-4 text-page/80 hover:text-page bg-page/10 hover:bg-page/20 backdrop-blur-sm rounded-full p-2.5 transition-colors z-50"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close"
          >
            <X className="w-6 h-6" />
          </button>

          {/* Image counter */}
          {gallery.length > 1 && (
            <div className="absolute top-5 left-1/2 -translate-x-1/2 text-page/80 text-sm font-medium z-50">
              {activeIdx + 1} / {gallery.length}
            </div>
          )}

          {/* Nav arrows */}
          {gallery.length > 1 && (
            <>
              <button
                onClick={goPrev}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-page/70 hover:text-page bg-page/10 hover:bg-page/20 backdrop-blur-sm rounded-full p-3 transition-colors z-50"
                aria-label="Previous"
              >
                <ChevronLeft className="w-7 h-7" />
              </button>
              <button
                onClick={goNext}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-page/70 hover:text-page bg-page/10 hover:bg-page/20 backdrop-blur-sm rounded-full p-3 transition-colors z-50"
                aria-label="Next"
              >
                <ChevronRight className="w-7 h-7" />
              </button>
            </>
          )}

          {/* Main lightbox image — use native img to bypass Next.js srcset
              and load the original full-res image for zoom/pinch */}
          <div className="w-full max-h-[80vh] px-2 md:px-12 flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current.url}
              alt={current.alt}
              className="animate-scale-in select-none max-h-[80vh] w-full object-contain"
              draggable={false}
              style={{ touchAction: 'pinch-zoom' }}
            />
          </div>

          {/* Bottom thumbnail strip in lightbox */}
          {gallery.length > 1 && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 px-4 py-2 bg-black/50 backdrop-blur-md rounded-full max-w-[90vw] overflow-x-auto">
              {gallery.map((img, idx) => (
                <button
                  key={`lb-${idx}`}
                  onClick={() => setActiveIdx(idx)}
                  className={`relative flex-shrink-0 w-12 h-12 rounded-md overflow-hidden border-2 transition-all ${
                    idx === activeIdx
                      ? 'border-ink ring-1 ring-ink'
                      : 'border-white/20 hover:border-white/50 opacity-60 hover:opacity-100'
                  }`}
                >
                  <Image
                    src={img.url}
                    alt={img.alt}
                    className="object-cover"
                    fill
                    sizes="48px"
                  />
                </button>
              ))}
            </div>
          )}
        </div>,
        document.body
      )}
    </>
  );
}
