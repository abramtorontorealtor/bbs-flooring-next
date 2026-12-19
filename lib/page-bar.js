'use client';

// One bottom bar at a time on phones and tablets.
// A page that shows its own fixed bottom bar (Book Free Measurement, Apply for Trade
// Pricing, the planner total) calls usePageBar(isShowing). The site-wide bar
// (StickyMobileCTA: Call / WhatsApp / Instant Quote) reads usePageBarActive() and steps
// aside while one is up. Before this the two bars sat on top of each other.
import { useEffect, useSyncExternalStore } from 'react';

let count = 0;
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function usePageBar(active = true) {
  useEffect(() => {
    if (!active) return undefined;
    count += 1;
    emit();
    return () => {
      count -= 1;
      emit();
    };
  }, [active]);
}

export function usePageBarActive() {
  return useSyncExternalStore(subscribe, () => count > 0, () => false);
}
