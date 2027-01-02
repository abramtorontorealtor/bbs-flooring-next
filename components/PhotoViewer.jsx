'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Image from 'next/image';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import SwipePhotos from '@/components/SwipePhotos';
import { backCloses, focusBack, onPicture, pullsClosed, zoomOut } from '@/lib/photo-swipe';

const PLACEHOLDER = '/images/product-placeholder.svg';
const ROUND = 'grid size-12 place-content-center rounded-full bg-black/60 text-white ring-1 ring-white/30 transition-colors hover:bg-black/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white';

function BigPhoto({ photo, active, enlarge }) {
  const [failed, setFailed] = useState(false);
  if (!photo.url) return <div className="grid h-full place-content-center">{photo.fallback}</div>;
  return (
    // Plain img on purpose: the original file, sharp when zoomed in.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={failed ? PLACEHOLDER : photo.url}
      alt={photo.alt}
      onError={() => setFailed(true)}
      fetchPriority={active ? 'high' : 'low'}
      draggable={false}
      className={`h-full w-full select-none ${enlarge ? 'object-contain' : 'object-scale-down'}`}
    />
  );
}

/**
 * The one full-screen photo viewer of the site. Swipe, arrows or arrow keys = next / previous (wraps
 * round); X, tap outside the photo, Esc, swipe down or the phone's Back = close. Mount it to open it.
 *
 * @param {{ url, alt, caption?, fallback? }[]} photos - in the order the shopper was looking at
 * @param {number} index, (i) => void onIndexChange - the open photo, held by the parent
 * @param {() => void} onClose
 * @param {boolean} thumbs - row of thumbnails at the bottom
 * @param {boolean} enlarge - blow a small photo up to the screen
 * @param {React.ReactNode} details - text and button of the open photo, under it: the viewer is then a
 *   white card. A button that should close goes in <DialogClose asChild>; a link needs `replace`, or
 *   Back lands on this page twice.
 */
export default function PhotoViewer({ photos, index, onIndexChange, onClose, thumbs = false, enlarge = false, details }) {
  const count = photos.length;
  const swipe = useRef(null);
  const shade = useRef(null);
  const panel = useRef(null);
  const strip = useRef(null);
  const content = useRef(null);
  const [zoomed, setZoomed] = useState(false);

  const latest = useRef(onClose);
  useEffect(() => { latest.current = onClose; });
  const back = useRef(null);
  useEffect(() => {
    back.current = backCloses(window, () => { zoomOut(window); latest.current(); });
    return () => back.current.stop();
  }, []);
  const close = useCallback(() => back.current.close(), []);

  const opener = useRef(null);
  const focus = useRef(null);
  useLayoutEffect(() => { // the dialog takes the focus in an effect, after this
    opener.current ??= document.activeElement;
    focus.current = focusBack(window, opener.current);
    return focus.current.stop;
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      const way = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!way || count < 2) return;
      e.preventDefault();
      swipe.current.step(way);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [count]);

  // Two fingers zoom (the browser's own zoom). While zoomed in, one finger moves the photo instead of swiping.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const look = () => setZoomed(vv.scale > 1.05);
    look();
    vv.addEventListener('resize', look);
    return () => vv.removeEventListener('resize', look);
  }, []);
  useEffect(() => {
    const el = content.current;
    if (!zoomed || !el) return undefined;
    const keep = (e) => e.stopPropagation(); // the dialog's page lock would cancel the one-finger move
    el.addEventListener('touchmove', keep, { passive: true });
    return () => el.removeEventListener('touchmove', keep);
  }, [zoomed]);

  // Keep the open photo's thumbnail in the middle of the row.
  useEffect(() => {
    const row = strip.current;
    const tile = row?.children[index];
    if (tile) row.scrollLeft = tile.offsetLeft - (row.clientWidth - tile.clientWidth) / 2;
  }, [index]);

  const pull = (dy) => {
    const y = dy > 0 ? dy : dy / 5;
    panel.current.style.transition = 'none';
    panel.current.style.transform = `translateY(${y}px)`;
    shade.current.style.opacity = String(1 - Math.min(Math.max(y, 0) / 500, 0.6));
  };
  const pullEnd = (end) => {
    if (pullsClosed(end)) { close(); return; }
    panel.current.style.transition = 'transform 200ms ease-out';
    panel.current.style.transform = '';
    shade.current.style.opacity = '';
  };

  const tap = (e) => {
    if (details || e.target.closest('button')) return;
    const img = e.target.closest('img');
    const outside = !img || !onPicture({
      x: e.clientX, y: e.clientY, box: img.getBoundingClientRect(), enlarge,
      natural: { width: img.naturalWidth, height: img.naturalHeight },
    });
    if (outside) close();
  };

  const caption = photos[index]?.caption;
  const stage = (
    <SwipePhotos
      ref={swipe}
      count={count}
      index={index}
      onIndexChange={onIndexChange}
      off={zoomed}
      onPull={pull}
      onPullEnd={pullEnd}
      onClick={tap}
      style={zoomed ? { touchAction: 'auto' } : undefined}
      className={details ? 'aspect-square max-h-[60vh] min-h-0 w-full bg-band' : 'min-h-0 w-full flex-1'}
      renderPhoto={(i, active) => (
        <div className={`h-full w-full ${details ? 'p-4' : 'md:px-20'}`}><BigPhoto photo={photos[i]} active={active} enlarge={enlarge} /></div>
      )}
    >
      {count > 1 && (
        <>
          <button type="button" aria-label="Previous photo" onClick={() => swipe.current.step(-1)} className={`${ROUND} absolute left-2 top-1/2 -translate-y-1/2 md:left-4`}><ChevronLeft className="size-7" aria-hidden /></button>
          <button type="button" aria-label="Next photo" onClick={() => swipe.current.step(1)} className={`${ROUND} absolute right-2 top-1/2 -translate-y-1/2 md:right-4`}><ChevronRight className="size-7" aria-hidden /></button>
        </>
      )}
    </SwipePhotos>
  );

  return (
    <DialogPrimitive.Root open onOpenChange={(o) => { if (!o) close(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay ref={shade} className={`fixed inset-0 z-[70] ${details ? 'bg-black/80' : 'bg-black/95'}`} />
        <DialogPrimitive.Content
          ref={content}
          data-photo-viewer
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => { e.preventDefault(); content.current.focus({ preventScroll: true }); }}
          onCloseAutoFocus={(e) => { e.preventDefault(); focus.current.give(); }}
          onClick={(e) => { if (e.target === e.currentTarget) close(); }}
          className="fixed inset-0 z-[70] flex flex-col pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] focus:outline-none"
        >
          <DialogPrimitive.Title className="sr-only">Photo viewer</DialogPrimitive.Title>
          <div className="flex h-16 shrink-0 items-center justify-between px-2 md:px-4" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
            <span className="w-12" aria-hidden />
            {count > 1 && <p data-photo-count aria-live="polite" className="text-base font-semibold tabular-nums text-white">{index + 1} / {count}</p>}
            <button type="button" aria-label="Close" onClick={close} className={ROUND}><X className="size-6" aria-hidden /></button>
          </div>
          {details ? (
            <div ref={panel} className="m-auto flex min-h-0 w-full max-w-md flex-col overflow-hidden bg-background sm:rounded-lg">
              {stage}
              <div className="shrink-0">{details}</div>
            </div>
          ) : (
            <div ref={panel} className="flex min-h-0 flex-1 flex-col">{stage}</div>
          )}
          {caption && <p className="shrink-0 px-4 pt-3 text-center text-sm text-white">{caption}</p>}
          {thumbs && count > 1 ? (
            <div ref={strip} className="relative mx-auto my-3 flex max-w-[92vw] shrink-0 snap-x gap-2 overflow-x-auto overscroll-x-contain rounded-full bg-white/10 px-4 py-2 [scrollbar-width:none] [touch-action:pan-x]">
              {photos.map((photo, i) => (
                <button key={`${i}-${photo.url}`} type="button" onClick={() => onIndexChange(i)} aria-label={`Photo ${i + 1}`} aria-current={i === index || undefined}
                  className={`relative size-12 shrink-0 snap-center overflow-hidden rounded-md border-2 transition-opacity ${i === index ? 'border-white' : 'border-white/20 opacity-60 hover:opacity-100'}`}>
                  <Image src={photo.url} alt={photo.alt} className="object-cover" fill sizes="48px" />
                </button>
              ))}
            </div>
          ) : <div className="h-4 shrink-0" />}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
