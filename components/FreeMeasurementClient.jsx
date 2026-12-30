'use client';

import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { getLeadMeta } from '@/lib/leadMeta';
import StepBar from '@/components/install/StepBar';
import { BookingFloor } from '@/components/install/FloorSummary';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import SlotPicker from '@/components/booking/SlotPicker';
import AlternateTimePanel from '@/components/booking/AlternateTimePanel';
import ProductTypeahead from '@/components/booking/ProductTypeahead';
import { CheckCircle, Phone, Star, ArrowRight, Loader2, MapPin, TreePine, Droplets, Layers, Footprints } from 'lucide-react';
import { validatePhone, validateEmail } from '@/lib/validations';
import { GOOGLE_RATING } from '@/lib/service-constants';
import { usePageBar } from '@/lib/page-bar';
import { interpretBookingSubmit, readJsonSafe } from '@/lib/booking/submit-result';
import { trackBookingConversion } from '@/lib/booking/conversion';
import { logBookingStep } from '@/lib/booking/form-events';
import { toE164, splitName } from '@/components/analytics';
import { BOOKING_COPY, submitFailure, newIdempotencyKey, formatBookingDate, savedSlotFromResponse } from '@/lib/booking/picker-model';

const PROJECT_TYPES = [
  { value: 'hardwood', label: 'Hardwood', icon: TreePine },
  { value: 'vinyl', label: 'Vinyl', icon: Droplets },
  { value: 'laminate', label: 'Laminate', icon: Layers },
  { value: 'stairs', label: 'Stairs', icon: Footprints },
];

// Multi-select flooring interests (Phase E). These fold into `notes`, which
// already propagates to Telegram + admin email + CRM/DB.
const FLOORING_INTERESTS = [
  { value: 'Engineered Hardwood', label: 'Engineered Hardwood' },
  { value: 'Vinyl / LVP', label: 'Vinyl / LVP' },
  { value: 'Laminate', label: 'Laminate' },
  { value: 'Solid Hardwood', label: 'Solid Hardwood' },
  { value: 'Stairs', label: 'Stairs' },
  { value: 'Not Sure Yet', label: 'Not Sure Yet' },
];

// Map a ?service= slug (passed by Phase D city-service CTAs) to a readable label.
const SERVICE_LABELS = {
  'hardwood-refinishing': 'Hardwood Refinishing',
  'hardwood-refinishing-markham': 'Hardwood Refinishing (Markham)',
  'stair-refinishing': 'Stair Refinishing',
  'stair-refinishing-markham': 'Stair Refinishing (Markham)',
  'carpet-removal': 'Carpet Removal',
  'carpet-removal-markham': 'Carpet Removal (Markham)',
  'installation': 'Flooring Installation',
};

function serviceLabelFromSlug(slug) {
  if (!slug) return '';
  return SERVICE_LABELS[slug] || slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatPostalCode(value) {
  const clean = value.replace(/\s/g, '').toUpperCase();
  if (clean.length <= 3) return clean;
  return clean.slice(0, 3) + ' ' + clean.slice(3, 6);
}

export default function FreeMeasurementClient() {
  const [step, setStep] = useState(1);
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showStickyBar, setShowStickyBar] = useState(false);
  usePageBar(showStickyBar); // the site-wide bottom bar steps aside while this page's bar is up
  const [error, setError] = useState('');

  const [postalCode, setPostalCode] = useState('');
  const [projectType, setProjectType] = useState('');
  const [productsInterested, setProductsInterested] = useState('');
  const [flooringInterests, setFlooringInterests] = useState([]);
  const [serviceInterest, setServiceInterest] = useState('');

  const toggleInterest = (value) => {
    setFlooringInterests((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]
    );
  };

  const [formData, setFormData] = useState({
    customer_name: '',
    customer_email: '',
    customer_phone: '',
    customer_address: '',
    preferred_date: '',
    preferred_time: '',
  });

  const formRef = useRef(null);
  // B2/B3: one idempotency key per request (reused across retries/double-clicks), picker override on 409.
  const [idemKey, setIdemKey] = useState(() => newIdempotencyKey());
  const [slotOverride, setSlotOverride] = useState(null);
  const [showAlternate, setShowAlternate] = useState(false);
  const [submittedSlot, setSubmittedSlot] = useState(null);
  const timePickedRef = useRef(false); // booking_time_picked is logged once per booking
  const searchParams = useSearchParams();

  useEffect(() => {
    const productParam = searchParams?.get('product');
    if (productParam) {
      setProductsInterested(productParam);
    }
    // Phase D city-service pages link here with ?service=<slug>. Capture it so the
    // service intent flows into the lead notes (Telegram + email + CRM).
    const serviceParam = searchParams?.get('service');
    if (serviceParam) {
      setServiceInterest(serviceLabelFromSlug(serviceParam));
    }
  }, [searchParams]);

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

  const handleCheckAvailability = () => {
    if (!postalCode || postalCode.replace(/\s/g, '').length < 6) {
      setError('Please enter a valid postal code');
      return;
    }
    if (!projectType) {
      setError('Please select a project type');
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
      const res = await fetch('/api/booking/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idemKey },
        body: JSON.stringify({
          booking: {
            session_id: getLeadMeta().session_id || undefined,
            customer_name: formData.customer_name,
            customer_email: formData.customer_email,
            customer_phone: formData.customer_phone,
            customer_address: formData.customer_address,
            postal_code: postalCode,
            preferred_date: formData.preferred_date,
            preferred_time: formData.preferred_time,
            flooring_type: projectType,
            product_name: productsInterested.trim() || undefined,
            notes: [
              projectType && `Project Type: ${projectType}`,
              serviceInterest && `Service: ${serviceInterest}`,
              flooringInterests.length && `Interested in: ${flooringInterests.join(', ')}`,
              productsInterested && `Products interested in: ${productsInterested}`,
              getLeadMeta().planner_summary,
            ].filter(Boolean).join(' | '),
          },
        }),
      });
      // Success ONLY when the server persisted a booking (res.ok && success && bookingId).
      const data = await readJsonSafe(res);
      const outcome = interpretBookingSubmit(res, data);
      if (!outcome.success) {
        // B2: 409 → refreshed options, selected time cleared, contact details kept.
        const f = submitFailure(res.status, data);
        if (f.kind === 'slot_taken') {
          setSlotOverride(f.availability);
          setFormData((d) => ({ ...d, preferred_time: '' }));
        }
        refuse(`http_${res.status}`, f.message);
        return;
      }

      // R3: commit the saved-booking UI FIRST; analytics are isolated and can never undo it.
      // R-B2-REPLAY: show the SAVED slot from the server (a replay may differ from what was just sent).
      setSubmittedSlot(savedSlotFromResponse(data, formData));
      setSubmitted(true);
      logBookingStep('booking_saved');
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch { /* ignore */ }
      // Conversion tracking — ONLY for a newly persisted booking (not a duplicate resubmit).
      if (outcome.fireConversion && typeof window !== 'undefined') trackBookingConversion(window, 'free_measurement', {}, {
        email: String(formData.customer_email || '').trim().toLowerCase() || undefined,
        phone_number: toE164(formData.customer_phone) || undefined,
        address: (() => { const n = splitName(formData.customer_name); return { first_name: n.firstName, last_name: n.lastName }; })(),
      });
    } catch {
      refuse('network', 'We couldn\'t send your request. Please try again or call (647) 428-1111.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const scrollToForm = () => {
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (submitted) {
    return (
      <div className="flex items-center justify-center py-12">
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
            <p className="text-second mb-6">Check your email for the details and a link to manage your request.</p>
            <Button kind="purchase"
              onClick={() => { timePickedRef.current = false; setIdemKey(newIdempotencyKey()); setSlotOverride(null); setShowAlternate(false); setSubmitted(false); setStep(1); setPostalCode(''); setProjectType(''); setProductsInterested(''); setFlooringInterests([]); setServiceInterest(''); setFormData({ customer_name: '', customer_email: '', customer_phone: '', customer_address: '', preferred_date: '', preferred_time: '' }); }}
              className="!whitespace-normal min-h-action !h-auto py-2"
            >
              Book Another Measurement
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={formRef} className="scroll-mt-[calc(var(--header-h)+12px)]">
      {step === 1 && productsInterested && productsInterested === searchParams.get('product') && (
        <div className="mb-3">
          <BookingFloor name={productsInterested} id={searchParams.get('product_id')} sqft={searchParams.get('sqft')} />
        </div>
      )}
      {(step === 1 || step === 2) && (
        <StepBar current={step} labels={['Location & Service', 'Contact & Schedule']} />
      )}

      {error && step !== 2 && <p role="alert" className="text-red-500 text-note mb-4 font-medium">{error}</p>}

      {/* Step 1 */}
      {step === 1 && (
        <div className="bg-page rounded-info sm:border sm:border-line sm:p-5 sm:shadow-control">
          <h2 className="font-display text-[21px] font-bold leading-tight text-ink sm:text-2xl mb-1">Check Availability in Your Area</h2>
          <p className="text-second text-note mb-3">Takes 30 seconds. No commitment required.</p>
          <div className="space-y-3">
            <div>
              <Label htmlFor="booking-postal" className="font-semibold">Postal Code *</Label>
              <Input className="mt-1 h-action rounded-button border-second md:text-base" id="booking-postal" placeholder="L3P 3B2" value={postalCode} onChange={(e) => setPostalCode(formatPostalCode(e.target.value))} maxLength={7} />
            </div>
            <div>
              <Label className="font-semibold">Project Type *</Label>
              <div className="grid grid-cols-2 gap-2 mt-1">
                {PROJECT_TYPES.map(({ value, label, icon: Icon }) => (
                  <button key={value} type="button" onClick={() => setProjectType(value)}
                    aria-pressed={projectType === value}
                    className={`inline-flex items-center justify-center gap-2 border-2 rounded-button min-h-action px-2 text-note font-semibold transition-colors ${projectType === value ? 'border-ink bg-band text-ink' : 'border-line hover:border-ink text-ink'}`}>
                    <Icon size={18} aria-hidden /> {label}
                  </button>
                ))}
              </div>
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

      {/* Step 2 */}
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
            {serviceInterest && (
              <div className="flex items-center gap-2 bg-band border border-line rounded-card px-3 py-2 text-note text-ink">
                <CheckCircle className="w-4 h-4 flex-shrink-0 text-link" />
                <span><strong>Service requested:</strong> {serviceInterest}</span>
              </div>
            )}
            <div>
              <Label className="font-semibold mb-1.5 block">What are you looking to floor? <span className="font-normal text-second">(select all that apply)</span></Label>
              <div className="grid grid-cols-2 gap-2">
                {FLOORING_INTERESTS.map(({ value, label }) => {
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
                      {label}
                    </button>
                  );
                })}
              </div>
              <p className="text-label text-second mt-1">Helps us bring the right samples to your measurement.</p>
            </div>
            <div>
              <Label htmlFor="products-interested" className="font-semibold">Which product caught your eye? <span className="font-normal text-second">(we&apos;ll bring the sample)</span></Label>
              <div className="mt-1">
                <ProductTypeahead
                  id="products-interested"
                  value={productsInterested}
                  onChange={setProductsInterested}
                  placeholder="Start typing a product name, e.g. Fiji, Vidar, Timberwolf"
                  inputClassName="w-full px-3 h-action border border-second rounded-button text-base focus:outline-none focus:ring-2 focus:ring-ink focus:border-transparent"
                />
              </div>
              <p className="text-label text-second mt-1">Pick from our catalogue or describe it in your own words. Our installer brings the samples to your measurement.</p>
            </div>
            <div>
              <SlotPicker
                idPrefix="fm"
                date={formData.preferred_date}
                time={formData.preferred_time}
                override={slotOverride}
                onDateChange={(d) => { setError(''); setSlotOverride(null); setFormData((f) => ({ ...f, preferred_date: d, preferred_time: '' })); }}
                onTimeChange={pickTime}
                onAlternate={() => setShowAlternate(true)}
              />
              {showAlternate && (
                <AlternateTimePanel
                  idPrefix="fm-alt"
                  prefill={{ name: formData.customer_name, phone: formData.customer_phone, email: formData.customer_email }}
                  context={{ postalCode, projectType, serviceInterest, flooringInterests, products: productsInterested, page: 'free-measurement', triedDate: formData.preferred_date }}
                  onClose={() => setShowAlternate(false)}
                />
              )}
            </div>
            {error && <p role="alert" className="text-note text-red-700">{error}</p>}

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
