import { Suspense } from 'react';
import PriceMatchClient from '@/components/PriceMatchClient';
import { faqSchema, JsonLd } from '@/lib/schemas';

export const faqItems = [
  {
    question: 'Does BBS Flooring price match?',
    answer: 'We do not promise to match or beat every price. What we do: if you have a written quote from another local flooring store for the same brand and product, send it to us on WhatsApp, by text, or call (647) 428-1111. We work hard to beat it, and when we can not, we tell you straight. We buy direct from manufacturers, so our everyday prices start low, and you also get our Markham showroom, our own installers, and financing.',
  },
  {
    question: 'What should I send you?',
    answer: 'A written quote, flyer, ad, or screenshot from the other store that shows the brand, the product, and the price. The more detail we have, the faster we can give you a straight answer.',
  },
  {
    question: 'Which quotes can you look at?',
    answer: 'Quotes from a legitimate local flooring business in the GTA or Ontario, on the identical in-stock product (same brand and SKU). We can not compare against used, clearance, liquidation, going-out-of-business, or marketplace listings (Kijiji, Facebook Marketplace, scratch-and-dent), because those are not the same new, warrantied product we supply.',
  },
  {
    question: 'Does this cover installation?',
    answer: 'It is mainly about the product price, where the same brand and SKU can be compared like for like. Installation quotes differ in what they include (removal, subfloor prep, trims, stairs), so send the full written quote and we will go through it with you line by line.',
  },
  {
    question: 'How do I send my quote?',
    answer: 'The fastest way is WhatsApp at (647) 428-1111. You can also text the same number, or call during showroom hours (Mon–Sat, 10am–5pm). Tell us the product, the store, and the price, and we will come back with our best number or tell you we can not do better.',
  },
  {
    question: 'Why buy flooring from BBS instead of Home Depot or an online seller?',
    answer: 'BBS Flooring buys direct from manufacturers and sells at wholesale prices from a 1,000-plus floor showroom in Markham, then installs with its own WSIB-insured crews backed by a 2-year workmanship warranty. Big-box stores sell at retail shelf prices and book third-party installers; online-only sellers ship boxes and leave measurement and installation to you. If a local store quotes the same brand and product for less, send us the quote: we work hard to beat it, and we say so when we can not.',
  },
];

export const metadata = {
  title: 'Got a Lower Flooring Quote? Send It to BBS Flooring',
  description: 'Have a written quote for the same flooring from another GTA store? Send it to BBS Flooring. We work hard to beat it, and we tell you straight when we can not. Markham showroom, our own install crews, and financing. WhatsApp (647) 428-1111.',
  alternates: { canonical: '/price-match' },
};

export default function Page() {
  return (
    <>
      <JsonLd data={faqSchema(faqItems)} />
      <Suspense>
        <PriceMatchClient />
      </Suspense>
    </>
  );
}
