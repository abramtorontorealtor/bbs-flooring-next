import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Compass, Layers, Phone } from 'lucide-react';
import Showroom from '@/components/home/Showroom';
import Installation from '@/components/home/Installation';
import ShowroomContact from '@/components/home/ShowroomContact';
import ProductShowcase from '@/components/ProductShowcase';
import GeneralFAQSection from '@/components/GeneralFAQSection';
import HeroCtaLink from '@/components/HeroCtaLink';
import StoreDetails from '@/components/home/StoreDetails';
import { FINANCEIT_LINKS, getMonthlyPayment } from '@/lib/financing';
import { callUrl, PHONE_DISPLAY } from '@/lib/contact';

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
    <div className="bg-white pt-[var(--header-h)] text-slate-900">
      <Showroom />

      <Link href="/bbs-reserve" className="group block bg-slate-900 text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-8 md:py-6">
          <div className="md:flex md:items-center md:gap-8">
            <h2 className="text-lg font-bold tracking-tight md:text-2xl">BBS Reserve <span className="ml-1 text-sm font-medium text-amber-400">Our own label</span></h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-100 md:mt-0 md:text-base">6½&quot; engineered oak from $3.59/sq ft<br className="md:hidden" /><span className="hidden md:inline"> · </span>7mm vinyl from $1.89/sq ft</p>
          </div>
          <ArrowRight aria-hidden className="size-6 shrink-0 text-amber-400 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
        </div>
      </Link>
      <ProductShowcase clearance />

      <Installation />
      <ProductShowcase />

      <section className="bg-slate-900 text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-5 px-4 py-7 sm:px-8 md:grid-cols-2 md:gap-12 md:py-12">
          <div>
            <h2 className="text-[23px] font-bold tracking-tight md:text-3xl">Which floor fits your room?</h2>
            <p className="mb-2 mt-2 max-w-md text-[15px] text-slate-200">Send a photo of your room. We’ll help you choose a floor.</p>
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

      <section className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-6 sm:px-8 md:py-10">
        <div>
          <h2 className="text-xl font-bold tracking-tight md:text-2xl">Finance $5,000 from ${getMonthlyPayment(5000)}/mo</h2>
          <p className="mt-1 text-sm text-slate-600">Through Financeit, on approved credit.</p>
        </div>
        <div className="flex items-center gap-6 text-sm font-semibold">
          <Link href="/financing" className="flex min-h-11 items-center gap-1 hover:underline">Financing options <ArrowRight size={16} aria-hidden /></Link>
          <a href={FINANCEIT_LINKS.freeProgram} data-fin-placement="home" target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-1 hover:underline">Apply <ArrowUpRight size={16} aria-hidden /></a>
        </div>
      </section>

      <div className="mx-auto max-w-4xl border-t border-stone-200 px-4 py-7 sm:px-8 md:py-12">
        <GeneralFAQSection />
        <StoreDetails />
      </div>

      <section className="bg-stone-100">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 py-7 sm:px-8 md:py-12">
          <div>
            <h2 className="text-[23px] font-bold tracking-tight md:text-3xl">Visit our Markham showroom</h2>
            <p className="mt-1 text-slate-700">6061 Highway 7, Unit B, Markham</p>
            <a href={callUrl()} className="inline-flex min-h-11 items-center gap-2 font-semibold hover:underline"><Phone size={17} aria-hidden /> {PHONE_DISPLAY}</a>
          </div>
          <HeroCtaLink href="/free-measurement" cta="home_visit_measure" className="flex min-h-12 items-center justify-center gap-3 rounded-lg bg-amber-500 px-5 font-bold hover:bg-amber-400 md:min-h-14">
            Get a free in-home quote <ArrowRight size={18} aria-hidden />
          </HeroCtaLink>
        </div>
      </section>
    </div>
  );
}
