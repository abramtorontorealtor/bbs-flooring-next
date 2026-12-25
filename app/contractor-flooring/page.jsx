import { Suspense } from 'react';
import ContractorFlooringClient from '@/components/ContractorFlooringClient';
import { faqSchema, contractorServiceSchema, JsonLd } from '@/lib/schemas';

const FAQ_ITEMS = [
  { question: 'Does BBS Flooring offer contractor pricing?', answer: 'Yes. Apply for a trade account (free). We review every application, and once yours is approved every quote we prepare for you is priced as trade: hardwood, vinyl, laminate, stairs and supplies. No annual fees, no minimums.' },
  { question: 'Can contractors buy material only without installation?', answer: 'Absolutely. Many of our contractor clients purchase material only for their own crews to install. We also offer our WSIB-insured installation team if you need additional labour for a project.' },
  { question: 'Do you offer bulk discounts for large projects?', answer: 'Yes. Multi-unit developments, condo projects, and large residential renovations are quoted as a whole job, with pricing set per project. Contact us with your project details for a custom quote.' },
  { question: 'How quickly can I pick up material?', answer: 'In-stock products are available for same-day pickup at our Markham warehouse during business hours. For large orders, we stage material and have it ready — just call ahead. GTA-wide delivery is also available.' },
  { question: 'What areas do you serve?', answer: 'We supply contractors across the entire GTA: Markham, Toronto, Scarborough, North York, Richmond Hill, Vaughan, Stouffville, Pickering, Ajax, Whitby, Oshawa, and all of Durham Region. Delivery available to any job site.' },
  { question: 'Do you price match other flooring stores?', answer: 'Our prices are already contractor-direct — we\'re the source, not a middleman. If you find the exact same product cheaper elsewhere in the GTA, bring the quote and we\'ll talk.' },
  { question: 'What brands do you carry?', answer: 'We stock a dozen brands including Vidar, Wickham, NAF, Triforest, Northernest, Woden, Falcon, Canadian Standard, and more. Over 1,000 products in stock at our Markham warehouse — engineered hardwood, SPC vinyl, laminate, and solid hardwood.' },
  { question: 'Is there a minimum order for contractor pricing?', answer: 'No minimum commitment and no annual fees. Trade pricing applies from your first quote once your account is approved. Larger projects are quoted per job.' },
  { question: 'Do trade accounts get net terms or credit?', answer: 'No. Trade accounts get trade pricing, not credit — payment (e-Transfer or card) is due before pickup or delivery. That keeps our pricing where it is and your material ready the moment you arrive.' },
];

export const metadata = {
  title: 'Contractor & Trade Flooring Pricing Markham | Pro Accounts',
  description: 'Trade accounts for GTA contractors & builders: per-job trade pricing, 1,000+ products in stock, same-day Markham pickup, job-site delivery. No annual fee. (647) 428-1111.',
  alternates: { canonical: '/contractor-flooring' },
};

export default function ContractorFlooringPage() {
  const schemas = [
    contractorServiceSchema(),
    faqSchema(FAQ_ITEMS),
  ].filter(Boolean);

  return (
    <>
      <JsonLd data={schemas} />
      <Suspense><ContractorFlooringClient /></Suspense>
    </>
  );
}
