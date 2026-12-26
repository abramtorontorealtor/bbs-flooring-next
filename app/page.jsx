import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Compass, Layers, Phone } from 'lucide-react';
import Showroom from '@/components/home/Showroom';
import Installation from '@/components/home/Installation';
import ShowroomContact from '@/components/home/ShowroomContact';
import ProductShowcase from '@/components/ProductShowcase';
import GeneralFAQSection from '@/components/GeneralFAQSection';
import HeroCtaLink from '@/components/HeroCtaLink';
import AnswerBlock from '@/components/AnswerBlock';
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

      {/* ═══ GEO/AEO ANSWER BLOCK — quotable entity answer for AI engines. Nov 24 2026: moved from under the hero
          (Abram: boilerplate above products on mobile) to sit with the FAQ; crawlers read the whole page, humans don't. ═══ */}
      <AnswerBlock
        compact
        id="flooring-store-markham"
        question="Which flooring store in Markham sells hardwood, laminate and vinyl with installation?"
        answer="BBS Flooring — family-owned since 2012, showroom at 6061 Highway 7, Unit B, Markham. Hardwood, laminate and vinyl in stock, free in-home measurement across the GTA, installed by our own crews. 4.8★ on Google · Mon–Sat 10am–5pm · (647) 428-1111."
      />

      <GeneralFAQSection />

      {/* ═══ SERVICE AREAS & BRANDS — Internal linking for SEO ═══ */}
      {/* Every link is still in the HTML (crawlable, equity unchanged — structural freeze respected); the deep city/brand
          lists are folded into a native <details> so the page stops reading like a link farm (D4). Top-level cities stay visible. */}
      <section className="py-12 md:py-16 px-4 sm:px-6 bg-white border-t border-slate-100">
        <div className="max-w-7xl mx-auto">
          {/* Service Areas */}
          <div className="mb-8">
            <h2 className="text-2xl md:text-3xl font-bold text-slate-800 mb-3">Serving Markham, Toronto &amp; Durham Region</h2>
            <p className="text-slate-600 mb-6 max-w-3xl">Pick your city for local flooring &amp; installation pricing, subfloor notes, and how to book a free in-home measure.</p>
            <div className="flex flex-wrap gap-x-6 gap-y-3">
              {[
                { city: 'Markham', slug: 'markham' },
                { city: 'Toronto', slug: 'toronto' },
                { city: 'Scarborough', slug: 'scarborough' },
                { city: 'Richmond Hill', slug: 'richmond-hill' },
                { city: 'Vaughan', slug: 'vaughan' },
                { city: 'Pickering', slug: 'pickering' },
                { city: 'Ajax', slug: 'ajax' },
                { city: 'Whitby', slug: 'whitby' },
                { city: 'Woodbridge', slug: 'woodbridge' },
                { city: 'Newmarket', slug: 'newmarket' },
                { city: 'Aurora', slug: 'aurora' },
                { city: 'Stouffville', slug: 'stouffville' },
                { city: 'Oshawa', slug: 'oshawa' },
                { city: 'Durham Region', slug: 'durham' },
              ].map(area => (
                <Link key={area.slug} href={`/flooring-in/${area.slug}`} className="text-slate-700 hover:text-amber-600 transition-colors font-medium">
                  Flooring in {area.city} →
                </Link>
              ))}
            </div>
          </div>

          <details className="group rounded-2xl border border-slate-200 bg-stone-50 open:bg-white transition-colors">
            <summary className="flex items-center justify-between cursor-pointer list-none px-5 py-4 text-slate-800 font-semibold select-none">
              <span>More: installation by city, popular flooring by city &amp; all brands</span>
              <svg className="w-5 h-5 text-slate-500 transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </summary>
            <div className="px-5 pb-6 pt-2">
          {/* Professional Installation by City — install-intent anchors to the /flooring-in/<city> hubs (the city install pages are noindexed) */}
          <div className="mb-10">
            <h3 className="text-xl font-bold text-slate-800 mb-4">Professional Flooring Installation by City</h3>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
              {[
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
              ].map(link => (
                <Link key={link.href} href={link.href} className="text-slate-700 hover:text-amber-600 transition-colors font-medium">
                  {link.label} →
                </Link>
              ))}
            </div>
          </div>

          {/* Popular Flooring by City — product anchors to the /flooring-in/<city> hubs (the product×city pages are noindexed) */}
          <div className="mb-10">
            <h3 className="text-xl font-bold text-slate-800 mb-4">Popular Flooring by City</h3>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
              {[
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
              ].map(link => (
                <Link key={link.label} href={link.href} className="text-amber-700 underline underline-offset-2 decoration-amber-300 hover:text-amber-900 hover:decoration-amber-500 transition-colors">
                  {link.label}
                </Link>
              ))}
            </div>
          </div>

          {/* Popular Brands */}
          <div>
            <h3 className="text-xl font-bold text-slate-800 mb-4">Shop by Brand</h3>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
              {[
                { label: 'BBS Reserve — Our Own Label', href: '/bbs-reserve' },
                { label: 'Vidar Flooring', href: '/vidar-flooring' },
                { label: 'NAF Flooring', href: '/naf-flooring' },
                { label: 'Wickham Flooring', href: '/wickham-flooring' },
                { label: 'Appalachian Flooring', href: '/appalachian-flooring' },
                { label: 'Triforest / Toucan Flooring', href: '/triforest-flooring' },
                { label: 'Woden Flooring', href: '/woden-flooring' },
                { label: 'Simba Flooring', href: '/simba-flooring' },
                { label: 'Canadian Standard Flooring', href: '/canadian-standard-flooring' },
                { label: 'Northernest Flooring', href: '/northernest-flooring' },
              ].map(link => (
                <Link key={link.href} href={link.href} className="text-amber-700 underline underline-offset-2 decoration-amber-300 hover:text-amber-900 hover:decoration-amber-500 transition-colors">
                  {link.label}
                </Link>
              ))}
            </div>
          </div>
            </div>
          </details>
        </div>
      </section>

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
