import { clickMix } from '@/lib/clickFloor';
import { veneerFilterBuckets, VENEER_3PLUS_LABEL } from '@/lib/veneer';

// Shared width leaves the fixed WhatsApp control its own gutter from lg up.
export const gridFrame = 'mx-auto max-w-7xl px-gutter text-ink lg:pr-24 min-[1408px]:pr-gutter [&_nav[aria-label=Breadcrumb]]:mb-0 [&_nav[aria-label=Breadcrumb]_ol]:flex-nowrap [&_nav[aria-label=Breadcrumb]_ol]:overflow-x-auto [&_nav[aria-label=Breadcrumb]_li]:shrink-0 [&_nav[aria-label=Breadcrumb]_a]:inline-flex [&_nav[aria-label=Breadcrumb]_a]:min-h-tap [&_nav[aria-label=Breadcrumb]_a]:items-center [&_nav[aria-label=Breadcrumb]_a]:text-second';

// Suspense replaces this whole frame, not just its cards. Match ProductToolbar's
// two 44px rows (one at xl), 8px vertical padding, divider and 8px bottom gap.
export function GridFallback({ children, products = [], categories = false }) {
  // Reserve a row only for grids carrying the mobile hardwood toggles.
  const quick = !products.some(p => p.category === 'vinyl') && products.some(p =>
    clickMix(p) || veneerFilterBuckets(p).includes(VENEER_3PLUS_LABEL)
  );
  return (
    <div className="lg:pl-[17.5rem]">
      {categories && <div aria-hidden="true" className="mb-1 h-tap rounded-card bg-band" />}
      <div aria-hidden="true" className="mb-2 border-b border-line py-1">
        <div className="h-tap rounded-button bg-band" />
        <div className="h-tap xl:hidden" />
      </div>
      {quick && <div aria-hidden="true" className="mb-2 h-tap rounded-card bg-band lg:hidden" />}
      {children}
    </div>
  );
}
