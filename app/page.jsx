import { Band, Heading } from '@/components/ui/storefront';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Compass, Layers, Phone } from 'lucide-react';
import Showroom from '@/components/home/Showroom';
import ReserveBand from '@/components/home/ReserveBand';
import Installation from '@/components/home/Installation';
import ShowroomContact from '@/components/home/ShowroomContact';
import ProductShowcase from '@/components/ProductShowcase';
import HeroCtaLink from '@/components/HeroCtaLink';
import StoreDetails from '@/components/home/StoreDetails';
import { FINANCEIT_LINKS, getMonthlyPayment } from '@/lib/financing';
import { callUrl, PHONE_DISPLAY } from '@/lib/contact';

// 1-hour ISR, like /bbs-reserve and the category pages: the BBS Reserve band reads its 'from' prices and
// its colours from product rows, and a fully static page would hold them until the next deploy.
// After a price reconcile, force-refresh with /api/revalidate for '/'.
export const revalidate = 3600;

export const metadata = {
  title: 'Flooring Store Markham, Toronto & Durham | 1,000+ Floors from $1.49/sqft',
  description: '1,000+ hardwood, vinyl, and laminate floors from $1.49/sqft. Free in-home measurements, expert installation. Visit our Markham showroom or call (647) 428-1111.',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'Premium Flooring in Markham, Toronto & Durham',
    description: 'Premium flooring in Markham, Toronto & Durham. 1,000+ products, expert installation. Free measurements.',
    images: [
      {
        url: 'https://cdn.bbsflooring.ca/storage/v1/object/public/Base44/hero-optimized-v2.webp',
        width: 1920,
        height: 1080,
        alt: 'Warm modern living room with premium hardwood flooring by BBS Flooring in Markham',
      },
    ],
  },
};

export default function HomePage() {
  return (
    // <main> (app/providers.jsx) already pads 3.5rem, 8rem from sm up. This adds only what the taller header still needs.
    <div className="bg-page sm:pt-[calc(var(--header-h)-8rem)] text-body text-ink">
      <Showroom />

      <ReserveBand />
      <ProductShowcase clearance />

      <Installation />
      <ProductShowcase />

      <Band tone="ink" className="grid items-center gap-3 md:grid-cols-2 md:gap-12">
        <div>
          <Heading>Which floor fits your room?</Heading>
          <p className="mb-2 mt-2 max-w-md text-page/90">Send us a room photo for help choosing.</p>
          <ShowroomContact />
        </div>
        <div>
          <Link href="/floor-finder" className="flex min-h-14 items-center gap-3 border-y border-page/30 font-semibold hover:underline">
            <Compass size={20} aria-hidden />Find my floor in 60 seconds<ArrowRight className="ml-auto" size={18} aria-hidden />
          </Link>
          <Link href="/planner" className="flex min-h-14 items-center gap-3 border-b border-page/30 font-semibold hover:underline">
            <Layers size={20} aria-hidden />Plan several rooms<ArrowRight className="ml-auto" size={18} aria-hidden />
          </Link>
        </div>
      </Band>

      <Band className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <div>
          <Heading>Finance C$5,000 from C${getMonthlyPayment(5000)}/mo</Heading>
          <p className="mt-1 text-note text-second">Through Financeit, on approved credit.</p>
        </div>
        <div className="flex items-center gap-6">
          <Button kind="text" asChild>
            <Link href="/financing">Financing options <ArrowRight size={16} aria-hidden /></Link>
          </Button>
          <Button kind="text" asChild>
            <a href={FINANCEIT_LINKS.freeProgram} data-fin-placement="home" target="_blank" rel="noopener noreferrer">Apply <ArrowUpRight size={16} aria-hidden /></a>
          </Button>
        </div>
      </Band>

      <div className="mx-auto max-w-7xl px-gutter pb-section">
        <StoreDetails />
      </div>

      <Band tone="band" className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2">
        <div>
          <Heading>Visit our Markham showroom</Heading>
          <p className="mt-1 text-second">6061 Highway 7, Unit B, Markham</p>
          <a href={callUrl()} className="inline-flex min-h-tap items-center gap-2 font-semibold text-link hover:underline"><Phone size={17} aria-hidden /> {PHONE_DISPLAY}</a>
        </div>
        <Button kind="main" className="w-full sm:w-auto" asChild>
          <HeroCtaLink href="/free-measurement" cta="home_visit_measure">
            Get a free in-home quote <ArrowRight size={18} aria-hidden />
          </HeroCtaLink>
        </Button>
      </Band>
    </div>
  );
}
