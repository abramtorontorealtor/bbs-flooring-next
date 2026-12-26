import { cheapFlooringGtaData } from '@/data/landingPages';
import BrandLandingServer from '@/components/BrandLandingServer';
import { faqSchema, JsonLd } from '@/lib/schemas';
import { getProductsForGrid, deriveOfferStats } from '@/lib/products-server';
import CollectionCardStatic from '@/components/CollectionCardStatic';
import { cheapestFloorGroups } from '@/lib/cheapest-floors';
import FloorFinderCTA from '@/components/FloorFinderCTA';

export const revalidate = 3600; // 1-hour ISR (prices change a few times/mo; force-refresh via /api/revalidate after reconcile)

export const metadata = {
  title: cheapFlooringGtaData.title,
  description: cheapFlooringGtaData.description,
  alternates: { canonical: 'https://bbsflooring.ca/cheap-flooring-gta' },
};

export default async function CheapFlooringGtaPage() {
  // Every floor, not the first 100 by rank, so no cheap one is missed.
  const all = await getProductsForGrid();
  const isBudgetFloor = cheapFlooringGtaData.productFilter;
  const stats = deriveOfferStats(all.filter(isBudgetFloor));
  const groups = cheapestFloorGroups(all, isBudgetFloor);
  // Plain server cards on purpose. The filter grid the brand pages use ranks by "Recommended", and it
  // renders nothing for a page that is missing from its list (BrandProductGrid BRAND_DATA_MAP): that is
  // how this page came to have a heading over an empty shelf.
  const shelf = groups.length > 0 ? (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4" data-cheap-shelf>
      {groups.map((group, i) => (
        <CollectionCardStatic key={group.key} group={group} priority={i < 2} standalone />
      ))}
    </div>
  ) : null;

  return (
    <>
      <JsonLd data={[
        faqSchema(cheapFlooringGtaData.faqItems),
        ...(stats ? [{
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: 'Cheap Flooring GTA',
          description: `${stats.count} budget-friendly flooring options in stock in the Greater Toronto Area — laminate, waterproof vinyl (LVP/SPC), and engineered hardwood at contractor-direct prices, professionally installed.`,
          category: 'Flooring',
          brand: { '@type': 'Brand', name: 'BBS Flooring' },
          offers: {
            '@type': 'AggregateOffer',
            priceCurrency: 'CAD',
            lowPrice: stats.lowPrice,
            highPrice: stats.highPrice,
            offerCount: stats.count,
            availability: 'https://schema.org/InStock',
            url: 'https://bbsflooring.ca/cheap-flooring-gta',
            seller: { '@type': 'Organization', name: 'BBS Flooring', url: 'https://bbsflooring.ca' },
          },
          // Store-level Google rating intentionally omitted from Product schema
          // (self-serving → ignored by Google since Jul 2026). Lives on LocalBusiness only.
        }] : []),
      ]} />
      <BrandLandingServer
        {...cheapFlooringGtaData}
        shelf={shelf}
        guidedNav={<FloorFinderCTA context="budget floor" />}
      />
    </>
  );
}
