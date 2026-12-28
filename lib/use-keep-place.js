'use client';

import { useCallback, useLayoutEffect, useRef } from 'react';

// "Load more" must leave the shopper where they were. A browser that keeps the tapped
// button in the same spot on screen (scroll anchoring) pushes the page down past every
// new card, so the shopper lands at the bottom of the new rows and loses their place.
// Call the returned function in the click handler, before the list grows.
export function useKeepPlace(grownBy) {
  const saved = useRef(null);
  useLayoutEffect(() => {
    if (saved.current == null) return undefined;
    const top = saved.current;
    saved.current = null;
    const put = () => window.scrollTo({ top, left: window.scrollX, behavior: 'instant' });
    put();
    const id = requestAnimationFrame(put);
    return () => cancelAnimationFrame(id);
  }, [grownBy]);
  return useCallback(() => { saved.current = window.scrollY; }, []);
}

// On the wrapper of a "Load more" button: the button is never the thing the browser holds still.
export const NO_ANCHOR = { overflowAnchor: 'none' };
