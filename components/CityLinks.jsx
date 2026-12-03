import Link from 'next/link';

// Dec 3 2026: the "<Product> by City" chips go to the /flooring-in/<city> hubs.
// They used to point at the /<product>-flooring-<city> pages, which have been
// noindexed since Aug 2026 (Phase D) and cannot rank.
const FEATURED_CITIES = [
  { city: 'Markham', href: '/flooring-in/markham' },
  { city: 'Toronto', href: '/flooring-in/toronto' },
  { city: 'Scarborough', href: '/flooring-in/scarborough' },
  { city: 'Richmond Hill', href: '/flooring-in/richmond-hill' },
  { city: 'Vaughan', href: '/flooring-in/vaughan' },
];

const CATEGORIES_WITH_CITY_CHIPS = new Set(['engineered-hardwood', 'vinyl', 'laminate', 'solid-hardwood']);

const GENERAL_CITY_LINKS = [
  { city: 'Markham', href: '/flooring-in/markham' },
  { city: 'Toronto', href: '/flooring-in/toronto' },
  { city: 'Scarborough', href: '/flooring-in/scarborough' },
  { city: 'Richmond Hill', href: '/flooring-in/richmond-hill' },
  { city: 'Vaughan', href: '/flooring-in/vaughan' },
  { city: 'Pickering', href: '/flooring-in/pickering' },
  { city: 'Ajax', href: '/flooring-in/ajax' },
  { city: 'Whitby', href: '/flooring-in/whitby' },
  { city: 'Newmarket', href: '/flooring-in/newmarket' },
  { city: 'Aurora', href: '/flooring-in/aurora' },
  { city: 'Stouffville', href: '/flooring-in/stouffville' },
  { city: 'Woodbridge', href: '/flooring-in/woodbridge' },
  { city: 'Oshawa', href: '/flooring-in/oshawa' },
  { city: 'Durham Region', href: '/flooring-in/durham' },
];

/**
 * Server component that renders city cross-links on category pages.
 * @param {{ category: string, productLabel: string }} props
 */
export default function CityLinks({ category, productLabel }) {
  const cityProductLinks = CATEGORIES_WITH_CITY_CHIPS.has(category) ? FEATURED_CITIES : [];

  return (
    <div className="mt-8">
      {cityProductLinks.length > 0 && (
        <>
          <h3 className="text-lg font-semibold text-slate-700 mb-3">{productLabel} by City</h3>
          <div className="flex flex-wrap gap-2 mb-6">
            {cityProductLinks.map(({ city, href }) => (
              <Link
                key={href}
                href={href}
                className="text-sm bg-slate-100 hover:bg-amber-50 border border-slate-200 hover:border-amber-300 text-slate-700 hover:text-amber-700 px-3 py-1.5 rounded-lg transition-all"
              >
                {productLabel} in {city}
              </Link>
            ))}
          </div>
        </>
      )}
      <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-3">All Service Areas</h3>
      <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-slate-600">
        {GENERAL_CITY_LINKS.map(({ city, href }) => (
          <Link key={href} href={href} className="hover:text-amber-600 transition-colors">
            Flooring in {city}
          </Link>
        ))}
      </div>
    </div>
  );
}
