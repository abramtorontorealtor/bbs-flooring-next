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
    <div className="bg-white sm:pt-[calc(var(--header-h)-8rem)] text-slate-900">
      <Showroom />

      <ReserveBand />
      <ProductShowcase clearance />

      <Installation />
      <ProductShowcase />

      <section className="bg-slate-900 text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-3 px-4 py-6 sm:px-8 md:grid-cols-2 md:gap-12 md:py-12">
          <div>
            <h2 className="text-[23px] font-bold tracking-tight md:text-3xl">Which floor fits your room?</h2>
            <p className="mb-2 mt-2 max-w-md text-[15px] text-slate-200">Send us a room photo for help choosing.</p>
            <ShowroomContact />
          </div>
          <div>
            <Link href="/floor-finder" className="flex min-h-14 items-center gap-3 border-y border-slate-600 font-semibold hover:underline">
              <Compass size={20} className="text-amber-400" aria-hidden />Find my floor in 60 seconds<ArrowRight className="ml-auto" size={18} aria-hidden />
            </Link>
            <Link href="/planner" className="flex min-h-14 items-center gap-3 border-b border-slate-600 font-semibold hover:underline">
              <Layers size={20} className="text-amber-400" aria-hidden />Plan several rooms<ArrowRight className="ml-auto" size={18} aria-hidden />
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-5 sm:px-8 md:py-10">
        <div>
          <h2 className="text-xl font-bold tracking-tight md:text-2xl">Finance $5,000 from ${getMonthlyPayment(5000)}/mo</h2>
          <p className="mt-1 text-sm text-slate-600">Through Financeit, on approved credit.</p>
        </div>
        <div className="flex items-center gap-6 text-sm font-semibold">
          <Link href="/financing" className="flex min-h-11 items-center gap-1 hover:underline">Financing options <ArrowRight size={16} aria-hidden /></Link>
          <a href={FINANCEIT_LINKS.freeProgram} data-fin-placement="home" target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-1 hover:underline">Apply <ArrowUpRight size={16} aria-hidden /></a>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pb-6 sm:px-8 md:pb-12">
        <StoreDetails />
      </div>

      <section className="bg-stone-100">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-4 py-6 sm:px-8 md:py-12">
          <div>
            <h2 className="text-[23px] font-bold tracking-tight md:text-3xl">Visit our Markham showroom</h2>
            <p className="mt-1 text-slate-700">6061 Highway 7, Unit B, Markham</p>
            <a href={callUrl()} className="inline-flex min-h-11 items-center gap-2 font-semibold hover:underline"><Phone size={17} aria-hidden /> {PHONE_DISPLAY}</a>
          </div>
          <HeroCtaLink href="/free-measurement" cta="home_visit_measure" className="flex min-h-12 w-full items-center justify-center gap-3 rounded-lg bg-amber-500 px-5 font-bold hover:bg-amber-400 sm:w-auto md:min-h-14">
            Get a free in-home quote <ArrowRight size={18} aria-hidden />
          </HeroCtaLink>
        </div>
      </section>
    </div>
  );
}
