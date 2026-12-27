import { CheckCircle, ClipboardList, Clock, Users, Phone, Star } from 'lucide-react';
import { Suspense } from 'react';
import FreeMeasurementClient from '@/components/FreeMeasurementClient';
import { freeMeasurementSchema, faqSchema, JsonLd } from '@/lib/schemas';
import { FREE_MEASUREMENT_FAQS } from '@/data/faqs';
import Breadcrumbs from '@/components/Breadcrumbs';
import { getStaticBreadcrumbs } from '@/lib/breadcrumbs';
import { ServiceGallery } from '@/components/service';
import { stairsImages, flooringImages } from '@/data/galleryImages';
import { GOOGLE_RATING } from '@/lib/service-constants';

const MEASUREMENT_PROOF = [
  stairsImages[0], flooringImages[0], stairsImages[4],
  flooringImages[5], stairsImages[2], flooringImages[3],
];

export const metadata = {
  title: 'Free In-Home Flooring Measurement Markham & GTA 2026',
  description: 'Book a free, no-obligation in-home flooring measurement in Markham, Toronto & Durham. Accurate quotes for hardwood, vinyl, laminate & tile installation. Call (647) 428-1111.',
  alternates: { canonical: '/free-measurement' },
};

export default function FreeMeasurementPage() {
  return (
    <>
      <JsonLd data={[freeMeasurementSchema(), faqSchema(FREE_MEASUREMENT_FAQS)]} />

      <div data-install-path className="bg-page text-ink">
        {/* SSR Hero */}
        <div className="pt-3 md:pt-5 [&_nav]:mb-2">
          <div className="max-w-6xl mx-auto px-gutter">
            <Suspense fallback={null}>
              <Breadcrumbs items={getStaticBreadcrumbs('/free-measurement')} />
            </Suspense>
            <div className="inline-flex items-center gap-2 text-good text-note font-semibold mb-1">
              <CheckCircle className="size-4 text-good" aria-hidden /> 100% Free &amp; No Obligation
            </div>
            <h1 className="font-display text-product-name tracking-title text-ink">
              Free In-Home Flooring Consultation &amp; Measurement
            </h1>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-label font-medium text-ink md:hidden">
              <span className="flex items-center gap-1"><CheckCircle className="size-4 text-good" aria-hidden /> Free</span>
              <span className="flex items-center gap-1"><CheckCircle className="size-4 text-good" aria-hidden /> No Obligation</span>
              <span className="flex items-center gap-1"><Star className="size-4 fill-action text-action" aria-hidden /> {GOOGLE_RATING} on Google</span>
            </div>
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-gutter pt-3 pb-section md:pt-6">
          <div className="grid lg:grid-cols-2 gap-8 md:gap-12">
            {/* Client Island: Interactive booking form */}
            <div className="order-1 min-w-0 lg:order-2">
              <Suspense fallback={
                <div className="bg-page rounded-info sm:border sm:border-line sm:p-5 sm:shadow-control min-h-[300px] flex items-center justify-center">
                  <p className="text-second">Loading booking form…</p>
                </div>
              }>
                <FreeMeasurementClient />
              </Suspense>
            </div>

            {/* SSR: Benefits column — Google sees all of this */}
            <div className="order-2 lg:order-1">
              <p className="text-body text-second mb-5">
                Dedicated time for your flooring project. Get professional measurements, discuss installation, and understand your flooring options. Serving Markham, Durham &amp; Toronto (GTA).
              </p>
              <h2 className="font-display text-section tracking-tight text-ink mb-5">Why Book With BBS Flooring?</h2>
              <div className="space-y-5">
                <div className="flex gap-4">
                  <ClipboardList className="size-7 shrink-0 text-link" aria-hidden />
                  <div>
                    <h3 className="font-bold text-lg text-ink mb-1">Accurate Quotes</h3>
                    <p className="text-second text-note">We measure your space for a precise, all-in quote—no surprises.</p>
                  </div>
                </div>
                <div className="flex gap-4">
                  <Users className="size-7 shrink-0 text-link" aria-hidden />
                  <div>
                    <h3 className="font-bold text-lg text-ink mb-1">Expert Advice</h3>
                    <p className="text-second text-note">Get recommendations on materials and options that fit your needs and budget.</p>
                  </div>
                </div>
                <div className="flex gap-4">
                  <CheckCircle className="size-7 shrink-0 text-link" aria-hidden />
                  <div>
                    <h3 className="font-bold text-lg text-ink mb-1">No Pressure, Guaranteed</h3>
                    <p className="text-second text-note">100% free, no obligation. Every job ends with a final walkthrough — we don&apos;t consider it done until you&apos;re satisfied.</p>
                  </div>
                </div>
                <div className="flex gap-4">
                  <Clock className="size-7 shrink-0 text-link" aria-hidden />
                  <div>
                    <h3 className="font-bold text-lg text-ink mb-1">Quick &amp; Easy</h3>
                    <p className="text-second text-note">Flexible scheduling, Monday to Saturday, across the GTA.</p>
                  </div>
                </div>
              </div>

              <div className="mt-8 bg-band rounded-info p-5">
                <h3 className="text-lg font-bold text-ink mb-2">How It Works:</h3>
                <ol className="space-y-1.5 list-decimal list-inside text-ink text-note">
                  <li>Enter your postal code &amp; project type</li>
                  <li>We confirm availability near you</li>
                  <li>Book your free in-home visit</li>
                  <li>Receive a detailed quote — no obligation</li>
                </ol>
              </div>

              <div className="mt-5 bg-ink text-page rounded-info p-5">
                <h3 className="text-lg font-bold mb-2">Prefer to Call?</h3>
                <div className="flex items-center gap-3 mb-1">
                  <Phone className="size-5 text-action" aria-hidden />
                  <a href="tel:6474281111" className="text-xl font-bold hover:text-action transition-colors">(647) 428-1111</a>
                </div>
                <p className="text-line text-note">Available for calls &amp; texts</p>
              </div>
            </div>
          </div>
        </div>

        {/* SSR: Real project proof — reassure before they book */}
        <ServiceGallery
          title="Real GTA Projects — What You're Booking"
          subtitle="Every measurement leads to work like this: installed by our own Markham crew across Markham, Toronto & Durham since 2012."
          images={MEASUREMENT_PROOF}
          bg="bg-band"
        />

        {/* SSR: FAQ section with native details/summary for crawlers */}
        <div className="mt-16 max-w-3xl mx-auto px-4 pb-16">
          <h2 className="text-2xl font-bold text-ink mb-3 text-center">Frequently Asked Questions About Free Measurements</h2>
          <p className="text-second text-center mb-8">Everything you need to know about our free in-home measurement service</p>
          <div className="bg-page rounded-info border border-line shadow-sm divide-y divide-line">
            {FREE_MEASUREMENT_FAQS.map((faq, i) => (
              <details key={i} className="group">
                <summary className="px-6 py-4 text-left font-semibold text-ink cursor-pointer hover:text-link list-none flex items-center justify-between">
                  {faq.question}
                  <span className="ml-2 text-second group-open:rotate-180 transition-transform">▾</span>
                </summary>
                <div className="px-6 pb-4 text-ink leading-relaxed">{faq.answer}</div>
              </details>
            ))}
          </div>
        </div>

        {/* SSR: Service area content block */}
        <div className="bg-band py-12">
          <div className="max-w-3xl mx-auto px-4 text-center">
            <h2 className="text-xl font-bold text-ink mb-3">Free Flooring Measurement Service Areas</h2>
            <p className="text-second text-note leading-relaxed">
              Our free in-home measurement service covers Markham, Toronto, Scarborough, Richmond Hill,
              Vaughan, Pickering, Ajax, Whitby, Newmarket, Aurora, Stouffville, Woodbridge, Oshawa, and
              the entire Durham Region. We bring product samples directly to your home so you can see how
              they look in your space before making a decision. All measurements include a detailed,
              itemized quote with material, installation, and any removal costs — no hidden fees.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
