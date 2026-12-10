import { Suspense } from 'react';
import { zinbahrFlooringData } from '@/data/brandPages';
import BrandLandingServer from '@/components/BrandLandingServer';
import { faqSchema, JsonLd } from '@/lib/schemas';
import { getProductsForGrid } from '@/lib/products-server';
import ProductGridServer from '@/components/ProductGridServer';

export const revalidate = 3600; // 1-hour ISR, same as the other brand pages

export const metadata = {
  title: zinbahrFlooringData.title,
  description: zinbahrFlooringData.description,
  alternates: { canonical: '/zinbahr-flooring' },
};

export default async function ZinbahrFlooringPage() {
  const products = await getProductsForGrid({ brand: 'Zinbahr' });
  const serverGrid = <ProductGridServer products={products} />;
  return (
    <>
      <JsonLd data={faqSchema(zinbahrFlooringData.faqItems)} />
      <BrandLandingServer
        {...zinbahrFlooringData}
        brandKey="zinbahr"
        initialProducts={products}
        serverGrid={serverGrid}
      />
    </>
  );
}
