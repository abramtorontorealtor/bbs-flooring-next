'use client';

// Cart, orders of $1,000 or more: 'Not ready to pay today? We send you this price in writing.'
// One email field. POST /api/quotes/cart prices the saved cart on the server, writes a
// `quotes` row, emails the price and alerts the store. Event: cart_quote_send.
// The price is held (lib/cart-quote-hold.js): `heldTo` is the date the box promises.

import React, { useState } from 'react';
import Link from 'next/link';
import { track } from '@/lib/track';
import { PHONE_DISPLAY, callUrl } from '@/lib/contact';
import { holdDateLabel, addDaysYmd, CART_QUOTE_HOLD_DAYS } from '@/lib/cart-quote-hold';
import { closureLabelInSpan } from '@/lib/business-hours';

// A hold that runs into a listed showroom closure says so (lib/business-hours.js CLOSED_RANGES).
const holdClosureNote = (to) => {
  const closed = /^\d{4}-\d{2}-\d{2}$/.test(String(to || '')) ? closureLabelInSpan(addDaysYmd(to, -CART_QUOTE_HOLD_DAYS), to) : '';
  return closed ? `Our showroom is closed ${closed}. Online checkout stays open the whole time.` : '';
};

export default function CartQuoteBox({ sessionId, lineCount = 0, heldTo = null }) {
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState(''); // honeypot, never shown
  const [status, setStatus] = useState('idle'); // idle | sending | sent | error
  const [message, setMessage] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [sentHeldTo, setSentHeldTo] = useState(''); // the server's date, shown once sent

  const submit = async (e) => {
    e.preventDefault();
    if (status === 'sending') return;
    const value = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
      setStatus('error');
      setMessage('Please enter a valid email address.');
      return;
    }
    setStatus('sending');
    setMessage('');
    try {
      const res = await fetch('/api/quotes/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: value, session_id: sessionId, website }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setStatus('error');
        setMessage(data.error || `We could not send the email. Please call us at ${PHONE_DISPLAY}.`);
        return;
      }
      setSentTo(value);
      setSentHeldTo(typeof data.heldTo === 'string' ? data.heldTo : '');
      setStatus('sent');
      if (!data.repeat) {
        const total = Number(data.total) || 0;
        track('cart_quote_send', { meta: { total, lines: data.lines || lineCount } });
        if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
          window.gtag('event', 'cart_quote_send', { currency: 'CAD', value: total });
        }
      }
    } catch {
      setStatus('error');
      setMessage(`We could not send the email. Please call us at ${PHONE_DISPLAY}.`);
    }
  };

  return (
    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4" data-cart-quote>
      <p className="text-base font-bold text-slate-900">Not ready to pay today?</p>
      {status === 'sent' ? (
        <div data-cart-quote-sent>
          <p className="mt-1 text-sm text-emerald-800" role="status">
            Sent to <span className="font-semibold break-all">{sentTo}</span>. It should arrive in a minute; check the junk folder too.
          </p>
          {holdDateLabel(sentHeldTo) && (
            <p className="mt-1 text-sm text-slate-700" data-cart-quote-held>
              Your price is held to <span className="font-semibold">{holdDateLabel(sentHeldTo)}</span>, while stock lasts.
            </p>
          )}
          {holdClosureNote(sentHeldTo) && (
            <p className="mt-1 text-sm font-medium text-amber-800" data-cart-quote-closure>{holdClosureNote(sentHeldTo)}</p>
          )}
          <button
            type="button"
            className="mt-2 text-sm font-semibold text-slate-700 underline underline-offset-2 hover:text-slate-900"
            onClick={() => { setStatus('idle'); setEmail(''); }}
            data-cart-quote-again
          >
            Send to another address
          </button>
        </div>
      ) : (
        <>
          <p className="mt-1 text-sm text-slate-600" data-cart-quote-pitch>
            {holdDateLabel(heldTo)
              ? <>We send you this price in writing and hold it to <span className="font-semibold text-slate-800">{holdDateLabel(heldTo)}</span>, while stock lasts. No payment, no account.</>
              : 'We send you this price in writing. No payment, no account.'}
          </p>
          {holdClosureNote(heldTo) && (
            <p className="mt-1 text-sm font-medium text-amber-800" data-cart-quote-closure>{holdClosureNote(heldTo)}</p>
          )}
          {/* Stacked: side by side the field was 112 px wide on a phone, too narrow to read an address in. */}
          <form onSubmit={submit} className="mt-3 flex flex-col gap-2" noValidate>
            <label htmlFor="cart-quote-email" className="sr-only">Email address</label>
            <input
              id="cart-quote-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="Email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); if (status === 'error') { setStatus('idle'); setMessage(''); } }}
              // w-full, not only min-w-0: a text field's built-in width (about 20 characters) still counts toward
              // the narrowest the summary column can be, and on a 390 px phone that pushed the whole cart 100 px
              // past the screen edge. A percentage width takes the field out of that sum.
              className="h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-slate-500 focus:outline-none"
              aria-invalid={status === 'error'}
              aria-describedby={message ? 'cart-quote-msg' : undefined}
              data-cart-quote-input
            />
            {/* Honeypot: off screen, out of the tab order, hidden from screen readers. */}
            <input
              type="text"
              name="website"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="absolute -left-[9999px] h-0 w-0 opacity-0"
            />
            <button
              type="submit"
              disabled={status === 'sending' || !sessionId}
              className="h-11 w-full whitespace-nowrap rounded-lg bg-slate-900 px-4 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
              data-cart-quote-send
            >
              {status === 'sending' ? 'Sending…' : 'Send my quote'}
            </button>
          </form>
          {message && <p id="cart-quote-msg" className="mt-2 text-sm text-red-700" role="alert" data-cart-quote-error>{message}</p>}
        </>
      )}
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-slate-700">
        <Link
          href="/free-measurement"
          className="underline underline-offset-2 hover:text-slate-900"
          onClick={() => track('cta_click', { meta: { cta: 'cart_measure' } })}
          data-cart-quote-measure
        >
          Book a free measurement
        </Link>
        <a
          href={callUrl()}
          className="underline underline-offset-2 hover:text-slate-900"
          onClick={() => track('cta_click', { meta: { cta: 'cart_call' } })}
          data-cart-quote-call
        >
          Call {PHONE_DISPLAY}
        </a>
      </div>
    </div>
  );
}
