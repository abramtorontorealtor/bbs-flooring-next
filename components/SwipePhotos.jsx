'use client';

import { useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { dragAxis, shortestStep, slidesAround, speed, swipeStep, wrap } from '@/lib/photo-swipe';

/**
 * Photos side by side in one frame: the photo follows the finger and settles on the next or previous one.
 * Shared by the product page's main photo and the full-screen viewer, so both feel the same.
 *
 * @param {number} count, index - how many photos, which one shows; onIndexChange(i) when a swipe or step() moves it
 * @param {(i: number, active: boolean) => React.ReactNode} renderPhoto - only the photos near the open one are drawn
 * @param {boolean} neighbours - keep the next and previous photo loaded
 * @param {boolean} off - ignore the finger (the shopper has zoomed in)
 * @param {(dy: number) => void} onPull, ({dy, vy}) => void onPullEnd - up / down drag; without them it belongs to the page
 * @param ref - { step(1 | -1) } for arrows and keys; children - badges, buttons, drawn over the photo
 */
export default function SwipePhotos({
  ref, frameRef, count, index, onIndexChange, renderPhoto, neighbours = true, off = false,
  onPull, onPullEnd, className = '', style, children, ...rest
}) {
  // pos counts on past the last photo (6, 7, 8 of 7), so wrapping round still slides the right way.
  // jump changes when a far photo must simply appear (tapped thumbnail): a fresh track does not slide.
  const [view, setView] = useState({ pos: index, from: index, jump: 0, count });
  let now = view;
  if (view.count !== count) now = { pos: index, from: index, jump: view.jump + (view.pos === index ? 0 : 1), count };
  else if (wrap(view.pos, count) !== index) {
    const way = shortestStep(wrap(view.pos, count), index, count);
    const pos = view.pos + way;
    now = Math.abs(way) === 1 ? { ...view, pos, from: view.pos } : { ...view, pos, from: pos, jump: view.jump + 1 };
  }
  if (now !== view) setView(now);

  const posRef = useRef(now.pos);
  useLayoutEffect(() => { posRef.current = now.pos; }, [now.pos]);
  const step = (way) => {
    const from = posRef.current;
    const pos = from + way;
    posRef.current = pos;
    setView((v) => ({ ...v, pos, from }));
    onIndexChange(wrap(pos, count));
  };
  useImperativeHandle(ref, () => ({ step }));

  const track = useRef(null);
  const drag = useRef(null);
  const moved = useRef(false);

  const follow = (px) => {
    track.current.style.transitionDuration = px == null ? '' : '0ms';
    track.current.style.setProperty('--drag', `${px || 0}px`);
  };
  const letGo = (e, dropped) => {
    const d = drag.current;
    if (!d || (e && e.pointerId !== d.id)) return;
    drag.current = null;
    if (!d.axis) return;
    const dx = d.last.x - d.x;
    const dy = d.last.y - d.y;
    const { vx, vy } = speed(d.path, e ? e.timeStamp : 0);
    if (d.axis === 'y') { onPullEnd?.(dropped ? { dy: 0, vy: 0 } : { dy, vy }); return; }
    follow(null);
    const way = dropped ? 0 : swipeStep({ dx, vx, width: track.current.clientWidth, count });
    if (way) step(way);
  };

  const onPointerDown = (e) => {
    moved.current = false;
    if (e.pointerType === 'mouse') return;
    if (!e.isPrimary) { letGo(null, true); return; } // second finger: a pinch, not a swipe
    if (off) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: null, last: { x: e.clientX, y: e.clientY }, path: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] };
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    d.last = { x: e.clientX, y: e.clientY };
    d.path.push({ ...d.last, t: e.timeStamp });
    if (d.path.length > 30) d.path.shift();
    const dx = d.last.x - d.x;
    const dy = d.last.y - d.y;
    if (!d.axis) {
      d.axis = dragAxis(dx, dy);
      if (!d.axis) return;
      if (d.axis === 'y' && !onPull) { drag.current = null; return; }
      moved.current = true;
    }
    if (d.axis === 'y') onPull(dy);
    else follow(count > 1 ? dx : dx / 4);
  };

  return (
    <div
      {...rest}
      ref={frameRef}
      className={`relative overflow-hidden ${className}`}
      style={{ touchAction: onPull ? 'pinch-zoom' : count > 1 ? 'pan-y pinch-zoom' : undefined, ...style }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => letGo(e, false)}
      onPointerCancel={(e) => letGo(e, true)}
      // The end of a swipe is not a tap. (detail 0 = pressed with a key)
      onClickCapture={(e) => { if (moved.current && e.detail) { moved.current = false; e.stopPropagation(); e.preventDefault(); } }}
    >
      <div
        key={now.jump}
        ref={track}
        className="absolute inset-0 transition-transform duration-300 ease-out motion-reduce:transition-none"
        style={{ transform: `translate3d(calc(${-now.pos * 100}% + var(--drag, 0px)), 0, 0)` }}
      >
        {slidesAround(now, count, neighbours).map((p) => (
          <div key={p} className="absolute inset-y-0 w-full" style={{ left: `${p * 100}%` }} aria-hidden={p !== now.pos || undefined} data-photo-slide={p === now.pos ? 'open' : 'near'}>
            {renderPhoto(wrap(p, count), p === now.pos)}
          </div>
        ))}
      </div>
      {children}
    </div>
  );
}
