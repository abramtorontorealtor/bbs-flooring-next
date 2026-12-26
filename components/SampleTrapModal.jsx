'use client';

import { useState } from 'react';
import HolidayHoursNote from '@/components/HolidayHoursNote';
import Link from 'next/link';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CheckCircle2, Phone, Ruler, Store } from 'lucide-react';
import { PHONE_DISPLAY, callUrl } from '@/lib/contact';
import { track } from '@/lib/track';
import { trackPdpTap } from '@/lib/pdp-contact';

// The owner's terms, word for word (Dec 26 2026). No time limit, and never a promise that every floor has a board.
const BOARD_TERMS = 'Borrow a sample board and see it in your own light. $20 deposit per board, refunded when you bring it back or taken off your invoice.';

const MEASUREMENT_URL = (productName) =>
  productName ? `/free-measurement?product=${encodeURIComponent(productName)}` : '/free-measurement';

export default function SampleTrapModal({ open, onOpenChange, product }) {
  const productName = product?.name || '';
  const [step, setStep] = useState('choices'); // choices | sent
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const reset = () => {
    setStep('choices'); setError('');
    setName(''); setEmail(''); setPhone(''); setSubmitting(false);
  };

  const handleClose = (next) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name || !email) { setError('Name and email are required.'); return; }
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          phone,
          source: 'sample_request_showroom',
          message:
            `SAMPLE / SHOWROOM REQUEST\n` +
            `Product: ${productName || 'N/A'}\n` +
            `Customer wants to see this floor in person at the Markham showroom or have it brought to a free in-home measurement.`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) throw new Error('Request failed');
      setStep('sent');
      // Lead events only for persisted leads (spam-filtered = success without `saved`).
      if (data.saved) {
        track('sample_request', {
          product_id: product?.id,
          product_slug: product?.slug,
          product_name: productName,
          meta: { product_name: productName },
        });
        if (typeof window !== 'undefined' && window.gtag) {
          window.gtag('event', 'generate_lead', {
            event_category: 'sample_showroom',
            event_label: productName || 'sample_request_showroom',
            value: 0,
            currency: 'CAD',
          });
        }
        if (typeof window !== 'undefined' && typeof window.fbq === 'function') {
          window.fbq('track', 'Lead', { content_name: 'Sample / Showroom Request' });
        }
      }
    } catch {
      setError('Something went wrong. Please call us at (647) 428-1111 or try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      {/* The heading and the X stay put, the choices scroll under them on a short screen. The X is 44 px. */}
      <DialogContent
        // Focus the dialog, not its first field: a phone would open the keyboard over the two choices.
        onOpenAutoFocus={(e) => { e.preventDefault(); e.currentTarget.focus(); }}
        className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-md [&>button]:right-1 [&>button]:top-1 [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center focus:outline-none"
      >
        <DialogHeader>
          <DialogTitle className="px-6 text-xl sm:pl-0">
            {step === 'sent' ? "Got it, we'll be in touch" : 'See this floor in person'}
          </DialogTitle>
        </DialogHeader>

        {step === 'choices' && (
          <form className="-mx-6 -mb-6 min-h-0 space-y-4 overflow-y-auto px-6 pb-6" onSubmit={handleSubmit}>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4" data-sip-card="showroom">
              <h3 className="flex items-center gap-2 font-bold text-slate-900">
                <Store className="h-5 w-5 flex-none text-amber-700" aria-hidden="true" />
                At our Markham showroom
              </h3>
              <p className="mt-1 text-sm text-slate-700">6061 Highway 7, Unit B, Markham</p>
              <p className="text-sm text-slate-700">Mon to Sat, 10am to 5pm</p>
              <HolidayHoursNote where="sample-modal" className="text-sm font-medium text-amber-900 mt-1" />
              <a
                href="https://maps.google.com/?q=6061+Highway+7+Unit+B+Markham+Ontario+L3P+3B2"
                target="_blank" rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center text-sm font-medium text-amber-800 underline"
              >
                Get directions
              </a>
              <p className="text-sm text-slate-800">{BOARD_TERMS}</p>
              <p className="mt-2 text-sm text-slate-800">Ask us which floors have a board.</p>
              <a
                href={callUrl()}
                onClick={() => trackPdpTap('call', 'sample_modal')}
                className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-amber-800 underline"
              >
                <Phone className="h-4 w-4 flex-none" aria-hidden="true" />
                {PHONE_DISPLAY}
              </a>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4" data-sip-card="home">
              <h3 className="flex items-center gap-2 font-bold text-slate-900">
                <Ruler className="h-5 w-5 flex-none text-amber-700" aria-hidden="true" />
                At your home
              </h3>
              <p className="mt-1 text-sm text-slate-700">
                Book a free in-home measurement and we will bring this sample to your appointment.
              </p>
              <Link
                href={MEASUREMENT_URL(productName)}
                className="inline-flex min-h-11 items-center text-sm font-medium text-amber-800 underline"
                onClick={() => handleClose(false)}
              >
                Book my free measurement
              </Link>
            </div>
            <div className="pt-2 border-t border-slate-100">
              <p className="text-sm font-semibold text-slate-800 mb-2">Or have us reach out to you:</p>
              <div className="grid gap-2">
                <Input className="h-11" aria-label="Your name" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
                <Input className="h-11" aria-label="Email" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
                <Input className="h-11" aria-label="Phone (optional)" type="tel" placeholder="Phone (optional)" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
              <Button type="submit" disabled={submitting} className="w-full h-11 mt-3 bg-slate-900 hover:bg-slate-800 text-white font-bold">
                {submitting ? 'Sending…' : 'Have BBS contact me'}
              </Button>
            </div>
          </form>
        )}

        {/* After the form is sent */}
        {step === 'sent' && (
          <div className="space-y-4 text-center py-2">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" aria-hidden="true" />
            <p className="text-sm text-slate-600">
              Thanks, {name.split(' ')[0]}! We&apos;ve got your request for{' '}
              <strong>{productName || 'this floor'}</strong> and will reach out shortly to set up your
              showroom visit or measurement.
            </p>
            <Button className="w-full h-11 bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold" onClick={() => handleClose(false)}>
              Done
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
