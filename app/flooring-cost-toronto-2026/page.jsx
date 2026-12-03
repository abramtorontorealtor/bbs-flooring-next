import { Suspense } from 'react';
import FlooringCostGuideClient from '@/components/FlooringCostGuideClient';
import { faqSchema, JsonLd } from '@/lib/schemas';
import DeepPageCapture from '@/components/DeepPageCapture';

import { COST_GUIDE_FAQ } from '@/data/flooringCostGuideFaq';
import { MATERIAL, LABOUR, money } from '@/data/flooringCostFigures';

export const metadata = {
  title: 'How Much Does Flooring Cost in Toronto & the GTA? (2026)',
  description: 'Complete 2026 flooring cost guide for Toronto and the GTA. Real prices: laminate from ' + money(MATERIAL.laminate.low) + '/sqft, installation from ' + money(LABOUR.floating) + '/sqft. Room-by-room budgets, hidden costs, and money-saving tips from BBS Flooring.',
  alternates: { canonical: '/flooring-cost-toronto-2026' },
  openGraph: {
    title: 'Flooring Cost Guide for Toronto & the GTA (2026)',
    description: 'Real 2026 flooring prices for Toronto homeowners. Material + labour breakdowns, room-size calculators, and expert tips from BBS Flooring.',
    url: 'https://bbsflooring.ca/flooring-cost-toronto-2026',
    type: 'article',
  },
};

export default function FlooringCostGuidePage() {
  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: 'How Much Does Flooring Cost in Toronto & the GTA? (2026)',
    description: metadata.description,
    author: {
      '@type': 'Organization',
      name: 'BBS Flooring',
      url: 'https://bbsflooring.ca',
    },
    publisher: {
      '@type': 'Organization',
      name: 'BBS Flooring',
      url: 'https://bbsflooring.ca',
      logo: {
        '@type': 'ImageObject',
        url: 'https://cdn.bbsflooring.ca/storage/v1/object/public/blog-images/bbs-logo-official-v2.png',
      },
    },
    datePublished: '2026-04-06',
    dateModified: '2026-12-03',
    mainEntityOfPage: 'https://bbsflooring.ca/flooring-cost-toronto-2026',
  };

  const schemas = [
    articleSchema,
    faqSchema(COST_GUIDE_FAQ),
  ];

  return (
    <>
      <JsonLd data={schemas} />
      <Suspense><FlooringCostGuideClient /></Suspense>
      <DeepPageCapture />
    </>
  );
}
