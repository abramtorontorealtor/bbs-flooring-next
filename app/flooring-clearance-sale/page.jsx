import { Suspense } from 'react';
import { flooringClearanceSaleData } from '@/data/landingPages';
import BrandLandingServer from '@/components/BrandLandingServer';
import { faqSchema, JsonLd } from '@/lib/schemas';
import { getProductsForGrid } from '@/lib/products-server';
import ProductGridServer from '@/components/ProductGridServer';

export const revalidate = 3600; // 1-hour ISR (was 5-min; prices change a few times/mo, force-refresh via /api/revalidate after reconcile)

export const metadata = {
  title: flooringClearanceSaleData.title,
  description: flooringClearanceSaleData.description,
};

export default async function FlooringClearanceSalePage() {
  // Every floor on sale. This used to be the top 100 floors of the whole catalogue, and the
  // grid never loaded the rest, so most sale floors were missing from the page.
  const products = (await getProductsForGrid({ sale: true })).filter(flooringClearanceSaleData.productFilter);
  const serverGrid = <ProductGridServer products={products} />;
  return (
    <>
      <JsonLd data={faqSchema(flooringClearanceSaleData.faqItems)} />
      <BrandLandingServer
        {...flooringClearanceSaleData}
        brandKey="clearance-sale"
        initialProducts={products}
        serverGrid={serverGrid}
      />
    </>
  );
}
