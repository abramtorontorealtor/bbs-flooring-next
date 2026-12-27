import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import GeneralFAQSection from '@/components/GeneralFAQSection';
import { Heading, InfoCard } from '@/components/ui/storefront';

const directories = [
  {
    title: 'Flooring by city',
    links: [
      { label: 'Flooring in Markham', href: '/flooring-in/markham' },
      { label: 'Flooring in Toronto', href: '/flooring-in/toronto' },
      { label: 'Flooring in Scarborough', href: '/flooring-in/scarborough' },
      { label: 'Flooring in Richmond Hill', href: '/flooring-in/richmond-hill' },
      { label: 'Flooring in Vaughan', href: '/flooring-in/vaughan' },
      { label: 'Flooring in Pickering', href: '/flooring-in/pickering' },
      { label: 'Flooring in Ajax', href: '/flooring-in/ajax' },
      { label: 'Flooring in Whitby', href: '/flooring-in/whitby' },
      { label: 'Flooring in Woodbridge', href: '/flooring-in/woodbridge' },
      { label: 'Flooring in Newmarket', href: '/flooring-in/newmarket' },
      { label: 'Flooring in Aurora', href: '/flooring-in/aurora' },
      { label: 'Flooring in Stouffville', href: '/flooring-in/stouffville' },
      { label: 'Flooring in Oshawa', href: '/flooring-in/oshawa' },
      { label: 'Flooring in Durham Region', href: '/flooring-in/durham' },
    ],
  },
  {
    title: 'Professional flooring installation by city',
    links: [
      { label: 'Flooring Installation Markham', href: '/flooring-in/markham' },
      { label: 'Flooring Installation Toronto', href: '/flooring-in/toronto' },
      { label: 'Flooring Installation Scarborough', href: '/flooring-in/scarborough' },
      { label: 'Flooring Installation Richmond Hill', href: '/flooring-in/richmond-hill' },
      { label: 'Flooring Installation Vaughan', href: '/flooring-in/vaughan' },
      { label: 'Flooring Installation Pickering', href: '/flooring-in/pickering' },
      { label: 'Flooring Installation Ajax', href: '/flooring-in/ajax' },
      { label: 'Flooring Installation Whitby', href: '/flooring-in/whitby' },
      { label: 'Flooring Installation Newmarket', href: '/flooring-in/newmarket' },
      { label: 'Flooring Installation Oshawa', href: '/flooring-in/oshawa' },
    ],
  },
  {
    title: 'Popular flooring by city',
    links: [
      { label: 'Vinyl Flooring Markham', href: '/flooring-in/markham' },
      { label: 'Hardwood Flooring Toronto', href: '/flooring-in/toronto' },
      { label: 'Engineered Hardwood Markham', href: '/flooring-in/markham' },
      { label: 'Laminate Flooring Scarborough', href: '/flooring-in/scarborough' },
      { label: 'Vinyl Flooring Richmond Hill', href: '/flooring-in/richmond-hill' },
      { label: 'Hardwood Flooring Vaughan', href: '/flooring-in/vaughan' },
      { label: 'Vinyl Flooring Toronto', href: '/flooring-in/toronto' },
      { label: 'Laminate Flooring Markham', href: '/flooring-in/markham' },
      { label: 'Engineered Hardwood Toronto', href: '/flooring-in/toronto' },
      { label: 'Hardwood Flooring Pickering', href: '/flooring-in/pickering' },
      { label: 'Vinyl Flooring Scarborough', href: '/flooring-in/scarborough' },
      { label: 'Laminate Flooring Vaughan', href: '/flooring-in/vaughan' },
    ],
  },
  {
    title: 'Shop by brand',
    links: [
      { label: 'BBS Reserve, our own label', href: '/bbs-reserve' },
      { label: 'Vidar Flooring', href: '/vidar-flooring' },
      { label: 'NAF Flooring', href: '/naf-flooring' },
      { label: 'Wickham Flooring', href: '/wickham-flooring' },
      { label: 'Appalachian Flooring', href: '/appalachian-flooring' },
      { label: 'Triforest / Toucan Flooring', href: '/triforest-flooring' },
      { label: 'Woden Flooring', href: '/woden-flooring' },
      { label: 'Simba Flooring', href: '/simba-flooring' },
      { label: 'Canadian Standard Flooring', href: '/canadian-standard-flooring' },
      { label: 'Northernest Flooring', href: '/northernest-flooring' },
    ],
  },
];

export default function StoreDetails() {
  return (
    <InfoCard>
      <GeneralFAQSection />
      <details className="group border-b border-line">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-3 font-semibold [&::-webkit-details-marker]:hidden">
          About our Markham store <ChevronDown className="size-5 shrink-0 group-open:rotate-180" aria-hidden />
        </summary>
        <section id="flooring-store-markham" aria-label="Which flooring store in Markham sells hardwood, laminate and vinyl with installation?" className="border-y border-line py-section">
          <Heading className="mb-2">Which flooring store in Markham sells hardwood, laminate and vinyl with installation?</Heading>
          <p className="text-second">BBS Flooring has been family owned since 2012. Visit our showroom at 6061 Highway 7, Unit B, Markham. Hardwood, laminate and vinyl in stock, free in-home measurement across the GTA, installed by our own crews. 4.8★ on Google · Mon to Sat 10am to 5pm · (647) 428-1111.</p>
        </section>
        <p className="py-4 text-second">A dozen brands, 1,000+ products in stock. We install hardwood, vinyl and laminate. We also remove carpet, refinish hardwood and renovate stairs.</p>
      </details>
      <details className="group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-3 font-semibold [&::-webkit-details-marker]:hidden">
          Service areas and brands <ChevronDown className="size-5 shrink-0 group-open:rotate-180" aria-hidden />
        </summary>
        <p className="text-second">Pick your city for local flooring and installation pricing, subfloor notes and how to book a free in-home measure.</p>
        {directories.map(({ title, links }) => (
          <div key={title} className="py-4">
            <h3 className="mb-2 text-card-title">{title}</h3>
            <div className="flex flex-wrap gap-x-6">
              {links.map(({ label, href }) => (
                <Link key={label} href={href} className="flex min-h-tap items-center text-note font-medium text-link underline underline-offset-4 hover:text-ink">{label}</Link>
              ))}
            </div>
          </div>
        ))}
      </details>
    </InfoCard>
  );
}
