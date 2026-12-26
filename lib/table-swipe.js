/**
 * Tells the page whether a wide table still has columns to the right.
 * Sets data-swipe on the frame (.table-swipe): 'more' = columns hidden to the right, 'end' = scrolled
 * to the last column, no attribute = the table fits. The look is in app/globals.css.
 */
export function swipeState({ scrollLeft, scrollWidth, clientWidth }) {
  if (scrollWidth - clientWidth <= 1) return null;
  return scrollLeft + clientWidth >= scrollWidth - 2 ? 'end' : 'more';
}

/** @returns {() => void} stop watching */
export function watchTableSwipe(frame, scroller) {
  if (!frame || !scroller) return () => {};
  const update = () => {
    const s = swipeState(scroller);
    if (s) frame.dataset.swipe = s;
    else delete frame.dataset.swipe;
  };
  update();
  scroller.addEventListener('scroll', update, { passive: true });
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
  ro?.observe(scroller);
  if (scroller.firstElementChild) ro?.observe(scroller.firstElementChild);
  return () => { scroller.removeEventListener('scroll', update); ro?.disconnect(); };
}
