'use client';

import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import StepBar from '@/components/install/StepBar';
import { BookingFloor } from '@/components/install/FloorSummary';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import SlotPicker from '@/components/booking/SlotPicker';
import AlternateTimePanel from '@/components/booking/AlternateTimePanel';
import { CheckCircle, Clock, ArrowRight, Loader2, MapPin, Phone, Star, CalendarCheck, FileText } from 'lucide-react';
import { validatePhone, validateEmail } from '@/lib/validations';
import { Analytics, toE164, splitName } from '@/components/analytics';
import { getLeadMeta } from '@/lib/leadMeta';
import { readQuoteHandoff, cleanQuoteAddress } from '@/lib/quote-handoff';
import GoogleReviewsBanner from '@/components/GoogleReviewsBanner';
import Breadcrumbs from '@/components/Breadcrumbs';
import { getStaticBreadcrumbs } from '@/lib/breadcrumbs';
import { ServiceGallery } from '@/components/service';
import { stairsImages, flooringImages } from '@/data/galleryImages';
import { GOOGLE_RATING } from '@/lib/service-constants';
import { interpretBookingSubmit, readJsonSafe } from '@/lib/booking/submit-result';
import { trackBookingConversion } from '@/lib/booking/conversion';
import { logBookingStep } from '@/lib/booking/form-events';
import { BOOKING_COPY, submitFailure, newIdempotencyKey, formatBookingDate, savedSlotFromResponse } from '@/lib/booking/picker-model';

const QUOTE_PROOF = [
  stairsImages[2], flooringImages[3], stairsImages[0],
  flooringImages[5], stairsImages[4], flooringImages[0],
];

function formatPostalCode(value) {
  const clean = value.replace(/\s/g, '').toUpperCase();
  if (clean.length <= 3) return clean;
  return clean.slice(0, 3) + ' ' + clean.slice(3, 6);
}

export default function QuoteBookingClient() {
  const searchParams = useSearchParams();

  // Quote context: handed over by the calculator (lib/quote-handoff.js), or ?product&sqft&estimate from
  // the planner and the account page. Read once: the address of an old link is cleaned right after.
  const [handoff] = useState(() => readQuoteHandoff(searchParams));
  useEffect(() => { cleanQuoteAddress(handoff); }, [handoff]);
  const quoteData = handoff.quote;

  const productName = quoteData.product_name || searchParams.get('product') || null;
  // On screen and in the booking's notes the floor carries its option; product_name stays the floor's own name.
  const productLabel = productName && quoteData.option_label ? `${productName} · ${quoteData.option_label}` : productName;
  const sqft = quoteData.square_footage || searchParams.get('sqft') || null;
  const estimate = handoff.estimate || searchParams.get('estimate') || null;
  const serviceInterest = (() => {
    const s = searchParams.get('service');
    if (!s) return '';
    const map = {
      'hardwood-refinishing': 'Hardwood Refinishing',
      'hardwood-refinishing-markham': 'Hardwood Refinishing (Markham)',
      'stair-refinishing': 'Stair Refinishing',
      'stair-refinishing-markham': 'Stair Refinishing (Markham)',
      'carpet-removal': 'Carpet Removal',
      'carpet-removal-markham': 'Carpet Removal (Markham)',
      'installation': 'Flooring Installation',
    };
    return map[s] || s.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  })();

  const [step, setStep] = useState(1);
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showStickyBar, setShowStickyBar] = useState(false);

  const [postalCode, setPostalCode] = useState('');
  const [flooringInterests, setFlooringInterests] = useState([]);

  const toggleInterest = (value) => {
    setFlooringInterests((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]
    );
  };

  const [formData, setFormData] = useState({
    customer_name: quoteData.customer_name || '',
    customer_email: quoteData.customer_email || '',
    customer_phone: quoteData.customer_phone || '',
    customer_address: '',
    preferred_date: '',
    preferred_time: '',
    notes: '',
  });

  const formRef = useRef(null);
  // B2/B3: per-request idempotency key, 409 picker override, alternate-time panel.
  const [idemKey] = useState(() => newIdempotencyKey());
  const [slotOverride, setSlotOverride] = useState(null);
  const [showAlternate, setShowAlternate] = useState(false);
  const [submittedSlot, setSubmittedSlot] = useState(null);
  const timePickedRef = useRef(false); // booking_time_picked is logged once per booking

  useEffect(() => {
    if (submitted) return;
    const observer = new IntersectionObserver(
      ([entry]) => setShowStickyBar(!entry.isIntersecting),
      { threshold: 0.1 }
    );
    const el = formRef.current;
    if (el) observer.observe(el);
    return () => { if (el) observer.unobserve(el); };
  }, [submitted, step]);

  // Mon-Sat 11am–2pm & 5pm
  const handleCheckAvailability = () => {
    if (!postalCode || postalCode.replace(/\s/g, '').length < 6) {
      setError('Please enter a valid postal code');
      return;
    }
    setError('');
    const firstChar = postalCode.trim().toUpperCase()[0];
    if (!['L', 'M', 'K'].includes(firstChar)) {
      setStep('out-of-area');
      return;
    }
    setStep(2);
    logBookingStep('booking_step2');
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const pickTime = (t) => {
    setError('');
    setFormData((f) => (f.preferred_time === t ? f : { ...f, preferred_time: t }));
    if (t && !timePickedRef.current) {
      timePickedRef.current = true;
      logBookingStep('booking_time_picked');
    }
  };

  const refuse = (code, message) => {
    setError(message);
    logBookingStep('booking_error', code);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.customer_name) { refuse('name_missing', 'Full name is required'); return; }
    if (!formData.customer_phone) { refuse('phone_missing', 'Phone number is required'); return; }
    if (!formData.customer_email) { refuse('email_invalid', 'Email is required'); return; }
    if (!formData.customer_address) { refuse('address_missing', 'Street address is required'); return; }
    if (!formData.preferred_date) { refuse('date_missing', 'Please select a preferred date'); return; }
    if (!formData.preferred_time) { refuse('time_missing', 'Please select a preferred time'); return; }
    if (!validatePhone(formData.customer_phone)) { refuse('phone_invalid', 'Please enter a valid phone number'); return; }
    if (!validateEmail(formData.customer_email)) { refuse('email_invalid', 'Please enter a valid email address'); return; }
    setError('');
    setIsSubmitting(true);
    logBookingStep('booking_submit');

    try {
      // 1. Create booking record → shows in admin calendar, sends customer + admin emails
      const leadMeta = getLeadMeta();
      const bookingPayload = {
        booking: {
          session_id: leadMeta.session_id || undefined,
          customer_name: formData.customer_name,
          customer_email: formData.customer_email,
          customer_phone: formData.customer_phone,
          customer_address: formData.customer_address,
          postal_code: postalCode,
          preferred_date: formData.preferred_date,
          preferred_time: formData.preferred_time,
          flooring_type: productName || 'quote_estimate',
          service_type: 'quote_estimate',
          product_name: productName || undefined,
          quote_total: estimate ? parseFloat(estimate) : undefined,
          square_footage: sqft || undefined,
          notes: [
            productName && `Product: ${productLabel}`,
            sqft && `${sqft} sq ft`,
            estimate && `Estimate: C$${parseFloat(estimate).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
            serviceInterest && `Service: ${serviceInterest}`,
            flooringInterests.length && `Interested in: ${flooringInterests.join(', ')}`,
            leadMeta.planner_summary,
            formData.notes,
          ].filter(Boolean).join(' · '),
        },
      };

      const res = await fetch('/api/booking/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idemKey },
        body: JSON.stringify(bookingPayload),
      });
      // Success ONLY when the server persisted a booking (res.ok && success && bookingId).
      const data = await readJsonSafe(res);
      const outcome = interpretBookingSubmit(res, data);
      if (!outcome.success) {
        // B2: 409 → refreshed options, time cleared, contact + quote details kept.
        const f = submitFailure(res.status, data);
        if (f.kind === 'slot_taken') {
          setSlotOverride(f.availability);
          setFormData((d) => ({ ...d, preferred_time: '' }));
        }
        refuse(`http_${res.status}`, f.message);
        return;
      }
      // R-B2-REPLAY: show the SAVED slot from the server (a replay may differ from what was just sent).
      setSubmittedSlot(savedSlotFromResponse(data, formData));

      // R3: the booking is saved. Commit the success UI now, before any optional work,
      // so analytics or the secondary quote save can never show "failed" for a saved booking.
      setSubmitted(true);
      logBookingStep('booking_saved');
      if (outcome.fireConversion && typeof window !== 'undefined') {
        trackBookingConversion(window, 'quote_booking', { quoteValue: estimate, productName }, {
          email: String(formData.customer_email || '').trim().toLowerCase() || undefined,
          phone_number: toE164(formData.customer_phone) || undefined,
          address: (() => { const n = splitName(formData.customer_name); return { first_name: n.firstName, last_name: n.lastName }; })(),
        });
      }

      // 2. Came from a finished quote: put this booking on the saved quote and tell the shop. The date in
      // the body marks this step for the server, which never emails the customer from it.
      if (quoteData.total) {
        try {
          await fetch('/api/quotes/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              quote: {
                ...quoteData,
                session_id: leadMeta.session_id || undefined,
                customer_name: formData.customer_name,
                customer_email: formData.customer_email,
                customer_phone: formData.customer_phone,
                customer_address: formData.customer_address,
                preferred_date: formData.preferred_date,
                preferred_time: formData.preferred_time,
                notes: [
                  serviceInterest && `Service: ${serviceInterest}`,
                  flooringInterests.length && `Interested in: ${flooringInterests.join(', ')}`,
                  formData.notes,
                ].filter(Boolean).join(' · '),
              },
              quote_id: handoff.quoteId || undefined,
              is_member: !!quoteData.is_member,
            }),
          });
        } catch (quoteErr) {
          console.error('[QuoteBooking] Quote save failed (non-critical):', quoteErr);
        }
      }

      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch { /* ignore */ }
    } catch {
      refuse('network', 'We couldn\'t send your request. Please try again or call (647) 428-1111.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const scrollToForm = () => {
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // ─── SUCCESS STATE ───
  if (submitted) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-page">
        <div className="max-w-md mx-auto px-4 text-center">
          <div className="bg-page rounded-info shadow-panel p-8">
            <div className="w-16 h-16 bg-band rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle className="w-10 h-10 text-good" />
            </div>
            <h2 className="text-2xl font-bold text-ink mb-3">{BOOKING_COPY.success}</h2>
            {submittedSlot && (
              <p className="text-ink mb-2 font-medium">Requested: {formatBookingDate(submittedSlot.date)}{submittedSlot.time ? ` at ${submittedSlot.time} ET` : ''}</p>
            )}
            {submittedSlot?.changed && (
              <p className="text-link text-note mb-2">{BOOKING_COPY.alreadyRequested}</p>
            )}
            <p className="text-second text-note mb-6">Check your email for details and a confirmation link.</p>
            {estimate && (
              <div className="bg-band border border-line rounded-info px-4 py-3 mb-6 text-note text-link">
                <span className="font-semibold">Your quote estimate:</span>{' '}
                <span className="font-bold">C${parseFloat(estimate).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                {productName && <span> for {productLabel}</span>}
              </div>
            )}
            <div className="flex flex-col sm:flex-row gap-3">
              <Button kind="second"
                onClick={() => window.location.href = '/quote-calculator'}
                className="!h-auto min-h-action !whitespace-normal py-2"
              >
                Calculate Another Quote
              </Button>
              <Button kind="second"
                onClick={() => window.location.href = '/'}
                className="!h-auto min-h-action !whitespace-normal py-2"
              >
                Return Home
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ─── MAIN LAYOUT ───
  return (
    <div data-install-path className="bg-page text-ink">
      {/* Hero */}
      <div className="pt-3 md:pt-5 [&_nav]:mb-2">
        <div className="max-w-6xl mx-auto px-gutter">
          <Breadcrumbs items={getStaticBreadcrumbs('/quote-booking')} />
          <div className="inline-flex items-center gap-2 text-good text-note font-semibold mb-1">
            <CalendarCheck className="w-3.5 h-3.5 md:w-4 md:h-4" /> Book Your Free In-Home Estimate
          </div>
          <h1 className="font-display text-product-name tracking-title text-ink">
            {BOOKING_COPY.h1}
          </h1>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-label font-medium text-ink md:hidden">
            <span className="flex items-center gap-1"><CheckCircle className="w-3.5 h-3.5 text-good" /> Free</span>
            <span className="flex items-center gap-1"><CheckCircle className="w-3.5 h-3.5 text-good" /> No Obligation</span>
            <span className="flex items-center gap-1"><Star className="w-3.5 h-3.5 text-link fill-action" /> {GOOGLE_RATING}★ on Google</span>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-gutter pt-3 pb-section md:pt-6">
        <div className="grid lg:grid-cols-2 gap-8 md:gap-12">
          {/* Form Column */}
          <div className="order-1 min-w-0 lg:order-2 scroll-mt-[calc(var(--header-h)+12px)]" ref={formRef}>
            {(productName || sqft || estimate) && (
              <div className="mb-3">
                <BookingFloor name={productName} id={quoteData.product_id}>
                  <div className="text-note text-ink">
                    <span className="font-semibold">Your quote:</span>{' '}
                    {productName && <span className="font-bold">{productLabel}</span>}
                    {sqft && <span> — ~{sqft} sq ft</span>}
                    {estimate && (
                      <span> — Est. <span className="font-semibold">C${parseFloat(estimate).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></span>
                    )}
                  </div>
                </BookingFloor>
              </div>
            )}
            {(step === 1 || step === 2) && (
              <StepBar current={step} labels={['Your Location', 'Contact & Schedule']} />
            )}

            {error && step !== 2 && <p role="alert" className="text-red-500 text-note mb-4 font-medium">{error}</p>}

            {/* Step 1 — Postal Code */}
            {step === 1 && (
              <div className="bg-page rounded-info sm:border sm:border-line sm:p-5 sm:shadow-control">
                <h2 className="font-display text-[21px] font-bold leading-tight text-ink sm:text-2xl mb-1">Check Availability in Your Area</h2>
                <p className="text-second text-note mb-3">Takes 30 seconds. No commitment required.</p>
                <div className="space-y-3">
                  <div>
                    <Label htmlFor="booking-postal" className="font-semibold">Postal Code *</Label>
                    <Input className="mt-1 h-action rounded-button border-second md:text-base" id="booking-postal" placeholder="L3P 3B2" value={postalCode} onChange={(e) => setPostalCode(formatPostalCode(e.target.value))} maxLength={7} />
                  </div>
                  <Button kind="purchase" onClick={handleCheckAvailability} className="w-full">
                    Check Availability <ArrowRight className="ml-2 w-5 h-5" />
                  </Button>
                  <p className="text-label text-second text-center">No spam. We only contact you to confirm your appointment.</p>
                </div>
              </div>
            )}

            {/* Out of Area */}
            {step === 'out-of-area' && (
              <div className="bg-page rounded-info sm:border sm:border-line sm:p-5 sm:shadow-control text-center">
                <MapPin className="w-12 h-12 text-second mx-auto mb-4" />
                <h3 className="text-xl font-bold text-ink mb-2">We don&apos;t currently serve that area</h3>
                <p className="text-second mb-4">Our free in-home measurement service covers the Greater Toronto Area.</p>
                <p className="text-second mb-6">If you&apos;re nearby or willing to visit our showroom, give us a call!</p>
                <div className="flex flex-col sm:flex-row gap-3 justify-center">
                  <a href="tel:6474281111" className="inline-flex items-center justify-center gap-2 bg-page border-button border-ink text-ink hover:bg-band font-semibold px-3 py-3 rounded-button transition-colors">
                    <Phone className="w-4 h-4" /> Call (647) 428-1111
                  </a>
                  <button onClick={() => { setStep(1); setPostalCode(''); }} className="border border-line text-ink font-semibold px-6 py-3 rounded-info hover:bg-band transition-colors">
                    Try Another Postal Code
                  </button>
                </div>
              </div>
            )}

            {/* Step 2 — Contact & Schedule */}
            {step === 2 && (
              <div className="bg-page rounded-info sm:border sm:border-line sm:p-5 sm:shadow-control">
                <div className="flex items-center gap-3 bg-band border border-line rounded-info px-4 py-3 mb-5">
                  <CheckCircle className="w-5 h-5 text-good flex-shrink-0" />
                  <p className="text-good font-semibold text-note">We have installers near <span className="font-bold">{postalCode}</span>!</p>
                </div>
                <h2 className="font-display text-[21px] font-bold leading-tight text-ink sm:text-2xl mb-1">Choose your consultation time</h2>
                <p className="text-second text-note mb-1">{BOOKING_COPY.support}</p>
                <p className="text-ink text-note font-semibold mb-5">{BOOKING_COPY.reassurance}</p>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <Label htmlFor="booking-name" className="font-semibold">Full Name *</Label>
                    <Input className="mt-1 h-action rounded-button border-second md:text-base" id="booking-name" placeholder="Jane Smith" value={formData.customer_name} onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })} />
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="booking-phone" className="font-semibold">Phone *</Label>
                      <Input type="tel" className="mt-1 h-action rounded-button border-second md:text-base" id="booking-phone" placeholder="(647) 000-0000" value={formData.customer_phone} onChange={(e) => setFormData({ ...formData, customer_phone: e.target.value })} />
                    </div>
                    <div>
                      <Label htmlFor="booking-email" className="font-semibold">Email *</Label>
                      <Input type="email" className="mt-1 h-action rounded-button border-second md:text-base" id="booking-email" placeholder="you@email.com" value={formData.customer_email} onChange={(e) => setFormData({ ...formData, customer_email: e.target.value })} />
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="booking-address" className="font-semibold">Street Address *</Label>
                    <Input className="mt-1 h-action rounded-button border-second md:text-base" id="booking-address" placeholder="123 Main St" value={formData.customer_address} onChange={(e) => setFormData({ ...formData, customer_address: e.target.value })} />
                  </div>

                  <div>
                    <SlotPicker
                      idPrefix="qb"
                      date={formData.preferred_date}
                      time={formData.preferred_time}
                      override={slotOverride}
                      onDateChange={(d) => { setError(''); setSlotOverride(null); setFormData((f) => ({ ...f, preferred_date: d, preferred_time: '' })); }}
                      onTimeChange={pickTime}
                      onAlternate={() => setShowAlternate(true)}
                    />
                    {showAlternate && (
                      <AlternateTimePanel
                        idPrefix="qb-alt"
                        prefill={{ name: formData.customer_name, phone: formData.customer_phone, email: formData.customer_email }}
                        context={{ postalCode, serviceInterest, flooringInterests, productName, quoteSummary: estimate ? `Estimate C$${estimate}` : '', page: 'quote-booking', triedDate: formData.preferred_date }}
                        onClose={() => setShowAlternate(false)}
                      />
                    )}
                  </div>
                  {error && <p role="alert" className="text-note text-red-700">{error}</p>}

                  {/* Flooring interests (Phase E) */}
                  {serviceInterest && (
                    <div className="flex items-center gap-2 bg-band border border-line rounded-card px-3 py-2 text-note text-ink">
                      <CheckCircle className="w-4 h-4 flex-shrink-0 text-link" />
                      <span><strong>Service requested:</strong> {serviceInterest}</span>
                    </div>
                  )}
                  <div>
                    <Label className="font-semibold text-second mb-1.5 block">What are you looking to floor? <span className="font-normal text-second">(select all that apply)</span></Label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        'Engineered Hardwood', 'Vinyl / LVP', 'Laminate', 'Solid Hardwood', 'Stairs', 'Not Sure Yet',
                      ].map((value) => {
                        const active = flooringInterests.includes(value);
                        return (
                          <button
                            key={value}
                            type="button"
                            onClick={() => toggleInterest(value)}
                            aria-pressed={active}
                            className={`flex items-center gap-2 border-2 rounded-button min-h-action py-2 px-2 text-note font-medium text-left transition-all ${active ? 'border-ink bg-band text-ink' : 'border-line hover:border-ink text-ink'}`}
                          >
                            <span className={`flex items-center justify-center w-4 h-4 shrink-0 rounded border ${active ? 'bg-ink border-ink' : 'border-line'}`}>
                              {active && <CheckCircle className="w-3.5 h-3.5 text-page" />}
                            </span>
                            {value}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Notes */}
                  <div>
                    <Label className="font-semibold text-second">Notes (Optional)</Label>
                    <textarea
                      placeholder="Any details we should know about your project..."
                      value={formData.notes}
                      onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                      className="mt-1 w-full h-20 rounded-button border border-second bg-page px-3 py-2 text-base resize-none focus:outline-none focus:ring-2 focus:ring-ink focus:border-transparent"
                    />
                  </div>


                  <Button kind="purchase" type="submit" disabled={isSubmitting || !formData.customer_name || !formData.customer_phone || !formData.customer_email || !formData.customer_address || !formData.preferred_date || !formData.preferred_time}
                    className="w-full !h-auto min-h-action !whitespace-normal py-2">
                    {isSubmitting ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> {BOOKING_COPY.submitting}</> : BOOKING_COPY.submit}
                  </Button>
                  <div className="flex flex-wrap items-center justify-center gap-2 text-note text-second">
                    <div className="flex">{[1,2,3,4,5].map(i => <Star key={i} className="w-4 h-4 fill-action text-action" />)}</div>
                    <span className="font-medium">{GOOGLE_RATING}★ on Google</span>
                    <span className="text-second">· 100% Free</span>
                  </div>
                </form>
              </div>
            )}
          </div>

          {/* Benefits Column */}
          <div className="order-2 lg:order-1">
              <p className="text-body text-second mb-5">
            {productName
              ? `You've calculated your quote. Next, we measure your space and go over installation and your flooring options.`
              : `Serving Markham, Durham & Toronto (GTA) — Professional measurement and no-obligation quote.`}
          </p>
            <h2 className="font-display text-section tracking-tight text-ink mb-5">Why Book With BBS Flooring?</h2>
            <div className="space-y-5">
              {[
                { icon: FileText, title: 'Accurate Quotes', desc: 'We measure your space for a precise, all-in quote—no surprises.' },
                { icon: CheckCircle, title: 'No Pressure, Guaranteed', desc: '100% free, no obligation. Every job ends with a final walkthrough — we make it right until you\'re satisfied.' },
                { icon: Clock, title: 'Quick & Easy', desc: 'Flexible scheduling, Monday to Saturday, across the GTA.' },
                { icon: CalendarCheck, title: 'Real-Time Availability', desc: 'Choose from the times that are actually open. We confirm your appointment by email.' },
              ].map(({ icon: Icon, title, desc }) => (
                <div key={title} className="flex gap-4">
                  <Icon className="size-7 text-link flex-shrink-0" />
                  <div>
                    <h3 className="font-bold text-lg text-ink mb-1">{title}</h3>
                    <p className="text-second text-note">{desc}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* What happens next */}
            <div className="mt-8 bg-band rounded-info p-5">
              <h3 className="text-lg font-bold text-ink mb-2">What Happens Next:</h3>
              <ol className="space-y-1.5 list-decimal list-inside text-ink text-note">
                <li>We confirm your appointment</li>
                <li>Our measurer visits your home — no cost, no pressure</li>
                <li>You receive a detailed, itemized quote by email</li>
                <li>Decide on your timeline — we work around your schedule</li>
              </ol>
            </div>

            <div className="mt-5 bg-ink text-page rounded-info p-5">
              <h3 className="text-lg font-bold mb-2">Prefer to Call?</h3>
              <div className="flex items-center gap-3 mb-1">
                <Phone className="w-5 h-5 text-action" />
                <a href="tel:6474281111" className="text-xl font-bold hover:text-action transition-colors">(647) 428-1111</a>
              </div>
              <p className="text-line text-note">Available for calls & texts</p>
            </div>

            <div className="mt-5">
              <GoogleReviewsBanner variant="compact" />
            </div>
          </div>
        </div>

        {/* Real project proof — reassure before they book */}
        <ServiceGallery
          title="Real GTA Projects — What You're Booking"
          subtitle="Installed by our own Markham crew across Markham, Toronto & Durham since 2012."
          images={QUOTE_PROOF}
          totalCount={47}
          bg="bg-band"
        />
      </div>

      {/* Sticky Mobile CTA */}
      {showStickyBar && (
        <div data-sticky-bar className="fixed bottom-0 inset-x-0 z-50 bg-page border-t border-line shadow-[0_-4px_12px_rgba(0,0,0,0.1)] px-4 py-3 lg:hidden">
          <div className="flex items-center gap-3 max-w-lg mx-auto">
            <Button kind="purchase" onClick={scrollToForm} className="flex-1 !whitespace-normal !h-auto min-h-action py-2">
              Book Free Measurement
            </Button>
            <a href="tel:6474281111" aria-label="Call (647) 428-1111" className="flex items-center justify-center w-12 h-12 rounded-button border-button border-ink bg-page text-ink hover:bg-band flex-shrink-0">
              <Phone className="w-5 h-5" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
