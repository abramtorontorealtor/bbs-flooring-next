import Link from 'next/link';

/**
 * FloorFinderCTA — the "help me choose" escape hatch for the overwhelmed shopper.
 *
 * Choice-overload killer: a customer staring at 600+ SKUs needs a guided path,
 * not more filters. Keep the link in source order, but place it below the floors.
 *
 * Pure server component (a plain link) — zero JS, stays in the SSR payload.
 *
 * @param {string} [context] Optional category label to personalize the copy.
 */
export default function FloorFinderCTA({ context }) {
  const line = context
    ? `Not sure which ${context.toLowerCase()} is right for your space?`
    : 'Not sure which floor is right for your space?';

  return (
    <Link
      href="/floor-finder"
      className="group order-last mt-6 flex flex-wrap items-center gap-3 rounded-info bg-band p-4 text-ink"
    >
      <span className="text-lead shrink-0" aria-hidden="true">🧭</span>
      <div className="min-w-40 flex-1">
        <p className="text-card-title">
          {line}
        </p>
        <p className="text-note text-second mt-1">
          Find your floor in 60 seconds — 5 quick questions, 3 real matches from our in-stock floors.
        </p>
      </div>
      <span className="inline-flex min-h-tap items-center gap-1 text-note font-bold text-link group-hover:underline">
        Find my floor
        <span className="transition-transform group-hover:translate-x-0.5" aria-hidden="true">→</span>
      </span>
    </Link>
  );
}
