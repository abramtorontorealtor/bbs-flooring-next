import { cache } from 'react';
import ClearanceClient from '@/components/ClearanceClient';
import { getClearanceProducts } from '@/lib/products-server';
import { brandAggregateOfferSchema, JsonLd } from '@/lib/schemas';
import { clearanceInStock, clearancePrices, clearanceLowPrice, clearanceMeta } from '@/lib/clearance-meta';

export const revalidate = 3600; // 1-hour ISR; refresh via /api/revalidate after price reconciles

// One fetch per render, shared by the title and the page (React cache), so the price in the
// title, the JSON-LD lowPrice and the grid all come from the same rows.
const loadClearance = cache(async () => clearanceInStock(await getClearanceProducts()));

export async function generateMetadata() {
  const products = await loadClearance();
  const { title, description } = clearanceMeta(clearanceLowPrice(clearancePrices(products)));
  return {
    // absolute: no ' | BBS Flooring' suffix here, so the whole title (price included) fits in a
    // search result. Google shows the site name on its own line above the title.
    title: { absolute: title },
    description,
    alternates: { canonical: '/clearance' },
  };
}

export default async function ClearancePage() {
  // Fetch clearance/sale products SERVER-SIDE so the grid + prices render in the
  // initial HTML (crawler- and AI-visible). ClearanceClient still hydrates on top
  // for interactive filtering/sorting.
  const products = await loadClearance();

  // AggregateOffer signal derived live from the in-stock clearance catalog.
  const prices = clearancePrices(products);
  const offerSchema = prices.length
    ? brandAggregateOfferSchema({
        name: 'BBS Flooring Clearance — Engineered Hardwood, Vinyl & Laminate',
        description:
          'First-quality flooring clearance in Markham — engineered hardwood, luxury vinyl, and laminate at up to 30% off.',
        url: 'https://bbsflooring.ca/clearance',
        lowPrice: clearanceLowPrice(prices),
        highPrice: Math.max(...prices).toFixed(2),
        offerCount: prices.length,
        image: products.find((p) => p.image_url)?.image_url,
        brandName: null, // mixed-brand clearance — no single Brand (D2)
      })
    : null;

  return (
    <>
      <JsonLd data={offerSchema} />
      {/* ClearanceClient is seeded with server-fetched products, so its grid renders
          in the initial SSR HTML (crawler-visible, no empty-page problem, no loading flash),
          then hydrates for interactive filtering. No <Suspense> here: React holds a big
          boundary back to the end of the HTML, so the footer was painted first and then
          pushed off the screen (Jan 2 2027). Nothing in it reads the address bar. */}
      <ClearanceClient initialProducts={products} />
    </>
  );
}
