import './estimators.css';
import { Medal, ShieldCheck, Truck, Phone, CheckCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Suspense } from 'react';
import QuoteCalculatorClient from '@/components/QuoteCalculatorClient';
import Breadcrumbs from '@/components/Breadcrumbs';
import { getStaticBreadcrumbs } from '@/lib/breadcrumbs';
import GoogleReviewsBanner from '@/components/GoogleReviewsBanner';

export const metadata = {
  title: 'Free Flooring Quote Calculator | Hardwood, Vinyl, Laminate',
  description: 'Free online flooring quote for hardwood, vinyl or laminate: materials, installation and removal, itemized. Add your contact details to see the total.',
  alternates: { canonical: '/quote-calculator' },
};

export default function QuoteCalculatorPage() {
  return (
    <div data-install-path className="bg-page text-ink">
      <div className="max-w-3xl mx-auto px-gutter py-3 sm:py-5 [&_nav]:mb-3">
        <Suspense fallback={null}>
          <Breadcrumbs items={getStaticBreadcrumbs('/quote-calculator')} />
        </Suspense>

        {/* SSR: Header — Google sees H1 + description.
            Below lg the wizard comes right after the first two sentences: the intro wrappers step out of the way
            (contents) and the pieces are put in order. With a floor picked the wizard comes first (app/globals.css).
            From lg up nothing moves. */}
        <div className="flex flex-col gap-2 sm:gap-3">
          <h1 className="font-display text-product-name tracking-title text-balance">Get Your Custom Installation Quote</h1>
          <div data-intro className="max-lg:contents">
            <p className="text-body text-second max-lg:contents">
              <span className="max-lg:order-1">Build an itemized quote in about a minute: materials, installation and extras. At the last step, add your name, phone and email to see the total.</span>{' '}
              <span className="max-lg:order-3">We email you a copy. Choose from over 1,000 flooring products including engineered hardwood, solid hardwood,
              vinyl, and laminate from top brands like Vidar, Wickham, NAF, and more.</span>
            </p>
            <div className="mt-2 inline-flex gap-2 max-lg:order-3 max-lg:mt-0 items-center text-good text-note font-semibold">
              <CheckCircle size={18} aria-hidden /> Have a written quote from another store? Send it over.
            </div>
          </div>

          {/* Phone CTA strip: above the calculator from lg up. Under it on phones and tablets, without the "below" line */}
          <div className="max-lg:order-3 flex flex-wrap items-center gap-2 text-label text-second">
            <Button kind="second" asChild><a href="tel:6474281111"><Phone size={16} aria-hidden /> Call (647) 428-1111</a></Button>
            <span className="hidden lg:block">or use the calculator below</span>
            <span className="flex-1 text-center sm:hidden max-lg:hidden">— or use the calculator below —</span>
          </div>

          {/* Client Island: The interactive 4-step calculator wizard */}
          <div className="min-w-0 max-lg:order-2">
            <Suspense fallback={
              <div className="border-2 border-line rounded-info p-8 text-center min-h-[400px] flex items-center justify-center">
                <p className="text-second">Loading quote calculator…</p>
              </div>
            }>
              <QuoteCalculatorClient />
            </Suspense>
          </div>

        </div>

        {/* SSR: Why Choose BBS Installation */}
        <div className="mt-12 bg-ink text-page rounded-info p-6 md:p-8">
          <h2 className="font-display text-section text-page mb-6">Why Choose BBS Installation?</h2>
          <div className="grid md:grid-cols-3 gap-6">
            <div className="flex gap-4 items-start">
              <Medal className="size-6 shrink-0" aria-hidden />
              <div>
                <h3 className="font-semibold text-page mb-1">Certified Local Installers</h3>
                <p className="text-note text-line">Vetted, experienced professionals serving Markham and the GTA.</p>
              </div>
            </div>
            <div className="flex gap-4 items-start">
              <ShieldCheck className="size-6 shrink-0" aria-hidden />
              <div>
                <h3 className="font-semibold text-page mb-1">2-Year Labour Warranty</h3>
                <p className="text-note text-line">We stand behind our work with a full 2-year labour warranty.</p>
              </div>
            </div>
            <div className="flex gap-4 items-start">
              <Truck className="size-6 shrink-0" aria-hidden />
              <div>
                <h3 className="font-semibold text-page mb-1">Old Floor Removal Available</h3>
                <p className="text-note text-line">We handle tear-out, haul-away, and cleanup before we install. Add it in step 3 and it is priced per sq ft in your quote.</p>
              </div>
            </div>
          </div>
        </div>

        {/* SSR: Google Reviews */}
        <div className="mt-8 max-w-xl mx-auto">
          <Suspense fallback={null}>
            <GoogleReviewsBanner variant="compact" />
          </Suspense>
        </div>

        {/* SSR: Additional SEO content */}
        <div className="mt-12 text-center max-w-2xl mx-auto">
          <h2 className="text-lg font-bold text-ink mb-3">How Our Quote Calculator Works</h2>
          <p className="text-second text-note leading-relaxed mb-4">
            Our free flooring quote calculator gives you a transparent, itemized estimate for your entire
            project — including material costs, professional installation, old floor removal, baseboards,
            and delivery. Select from over 1,000 in-stock products, enter your room&apos;s square footage, and
            add your contact details to see the total. It takes about a minute, and we email you a copy.
          </p>
          <p className="text-second text-note leading-relaxed">
            All quotes include HST and are based on our current in-store pricing. For the most accurate
            estimate, book a <a href="/free-measurement" className="text-link font-semibold hover:underline">free in-home measurement</a> —
            our installer will measure your space, bring product samples, and provide a final quote on the spot.
            Serving Markham, Toronto, Scarborough, Richmond Hill, Vaughan, Durham, and the entire GTA.
          </p>
        </div>
      </div>
    </div>
  );
}
