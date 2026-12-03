import { Suspense } from 'react';
import FlooringInstallationCostClient from '@/components/FlooringInstallationCostClient';
import { faqSchema, installationCostServiceSchema, JsonLd } from '@/lib/schemas';
import { INSTALL_COST_FAQ } from '@/data/installCostFaq';

export const metadata = {
  title: 'Flooring Installation Cost per Sq Ft: Laminate, Vinyl & Hardwood',
  description: 'Flooring installation cost in the GTA, Ontario: laminate & vinyl $2.00/sqft, hardwood $2.25–$3.25, herringbone to $4.25. Installed totals by material + free calculator.',
  alternates: { canonical: '/flooring-installation-cost' },
};

export default function FlooringInstallationCostPage() {
  const schemas = [
    installationCostServiceSchema(),
    faqSchema(INSTALL_COST_FAQ),
  ].filter(Boolean);

  return (
    <>
      <JsonLd data={schemas} />
      <Suspense><FlooringInstallationCostClient /></Suspense>
    </>
  );
}
