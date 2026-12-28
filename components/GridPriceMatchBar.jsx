'use client';

import Link from 'next/link';

/**
 * Slim store-wide competing-quote bar for listing/grid pages (no price promise: Abram Dec 21 2026)
 * (category, brand, city-product grids). ONE instance under the grid header —
 * catches comparison-shoppers at the price-scanning moment before they bounce.
 * Phone-first (calls > forms). Reuses the PDP negotiation-door voice. Reversible.
 */
export default function GridPriceMatchBar({ className = '' }) {
  return (
    <div
      className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded-info bg-band p-4 text-note ${className}`}
    >
      <span className="font-semibold text-ink">
        <span aria-hidden="true">🏷️ </span>Have a written quote from another store?
      </span>
      <span className="text-second">
        Send it over. We work hard to beat it, and we tell you straight when we can&apos;t.
      </span>
      <a
        href="tel:6474281111"
        className="inline-flex min-h-tap items-center gap-1 font-bold text-link hover:underline"
      >
        📞 Call (647) 428-1111
      </a>
      <Link
        href="/price-match"
        className="inline-flex min-h-tap items-center text-note text-link underline"
      >
        Details
      </Link>
    </div>
  );
}
