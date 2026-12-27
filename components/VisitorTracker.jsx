'use client';

import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { getVisitorId, track } from '@/lib/track';

/**
 * Mounted once in the root layout (inside a <Suspense> boundary because
 * useSearchParams requires one). Ensures a visitor id exists and fires a
 * `page_view` event on every pathname change. Skips /admin/* entirely.
 */
export function VisitorTracker() {
  const pathname = usePathname();
  // The text, not the object: Next hands out a new object when only the part after '#' changes, and
  // the floor finder keeps its answers there (lib/floor-finder-answers.js). That is not a page view.
  const query = useSearchParams()?.toString() || '';

  useEffect(() => {
    getVisitorId();
  }, []);

  useEffect(() => {
    if (!pathname || pathname.startsWith('/admin')) return;
    track('page_view');
    // The query is included so UTM-bearing query strings on the same
    // pathname (e.g. ad landing redirects) still trigger a fresh page_view.
  }, [pathname, query]);

  // One row per click on any link to Financeit, site-wide (Dec 2026). The link names itself with
  // data-fin-placement and, where a total sits beside it, data-fin-amount.
  useEffect(() => {
    const onClick = (e) => {
      try {
        const a = e.target?.closest?.('a[href*="financeit.ca"]');
        if (!a) return;
        const amount = Number(a.getAttribute('data-fin-amount'));
        const meta = {
          placement: a.getAttribute('data-fin-placement') || 'unlabelled',
          amount: Number.isFinite(amount) && amount > 0 ? amount : null,
        };
        track('financing_click', { meta });
        if (window.gtag) window.gtag('event', 'financing_click', meta);
      } catch { /* tracking must never break a link */ }
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  return null;
}

export default VisitorTracker;
