'use client';

import { useEffect, useRef } from 'react';
import { watchTableSwipe } from '@/lib/table-swipe';

const MARGIN = /^(?:[a-z]+:)?-?m[trblxy]?-/;

/**
 * Frame for a table that can be wider than a phone: scrolls sideways inside itself and, only while
 * columns are hidden, says "Swipe for more" above and fades out at the right edge.
 * Margin classes go on the frame, the rest (border, radius) on the scrolling box.
 */
export default function TableScroll({ className = '', children }) {
  const frame = useRef(null);
  const scroller = useRef(null);
  useEffect(() => watchTableSwipe(frame.current, scroller.current), []);
  const classes = className.split(/\s+/).filter(Boolean);
  return (
    <div ref={frame} className={['table-swipe', ...classes.filter((c) => MARGIN.test(c))].join(' ')}>
      <p className="table-swipe-hint" aria-hidden="true">Swipe for more →</p>
      <div className="table-swipe-box">
        <div ref={scroller} className={['overflow-x-auto', ...classes.filter((c) => !MARGIN.test(c))].join(' ')}>
          {children}
        </div>
      </div>
    </div>
  );
}
