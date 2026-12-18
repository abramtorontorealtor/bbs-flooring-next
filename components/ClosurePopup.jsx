'use client';

import { useEffect, useState } from 'react';

/**
 * One-off temporary notice popup (floating modal — does NOT affect page layout).
 *
 * Notice: showroom visits are by appointment on Wed Dec 16, 2026 (winter hours day,
 * Abram's call that morning). Phones are answered 10am–5pm as usual; Saturday is walk-in.
 * Never says "closed": the store is open, a visit just needs a call or text first.
 *
 * Self-expiring: only renders until 5:00 PM America/Toronto on December 16, 2026.
 * After that it renders nothing, so a forgotten popup cannot linger.
 * Dismissible per-visitor via sessionStorage (won't nag on every page view).
 *
 * Rendered as a fixed-position overlay, so unlike the old top banner it never
 * reserves space in the document flow and cannot push/break the header layout.
 */

// Show until 2026-12-16 22:00 UTC == 2026-12-16 17:00 ET (EST, UTC-5).
const EXPIRES_AT = Date.parse('2026-12-16T22:00:00Z');
const DISMISS_KEY = 'bbs-appointment-2026-12-16-dismissed';

export default function ClosurePopup() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (Date.now() >= EXPIRES_AT) return;
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === '1') return;
    } catch (_) {
      // sessionStorage unavailable — still show the notice
    }
    setShow(true);
  }, []);

  if (!show) return null;

  const dismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch (_) {}
    setShow(false);
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="closure-title"
    >
      {/* backdrop */}
      <div
        className="absolute inset-0 bg-black/60"
        onClick={dismiss}
        aria-hidden="true"
      />

      {/* card */}
      <div className="relative w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl">
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close notice"
          className="absolute right-3 top-3 rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-400"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
          </svg>
        </button>

        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-2xl">
          <span aria-hidden="true">📅</span>
        </div>

        <h2 id="closure-title" className="text-lg font-bold text-slate-900">
          Showroom by appointment today
        </h2>
        <p className="mt-1 text-sm font-medium text-amber-700">Wednesday, Dec&nbsp;16</p>

        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Coming to our Markham showroom today? Call or text{' '}
          <a href="tel:6474281111" className="font-semibold text-slate-900 underline">647-428-1111</a>{' '}
          first and we will meet you there. We need 2&nbsp;hours&rsquo; notice, any time
          between 10am and 5pm.
        </p>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Saturday is walk-in as usual, 10am to 5pm. Phones, online quotes and
          orders are open today.
        </p>

        <a
          href="tel:6474281111"
          className="mt-5 block w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-500"
        >
          Call 647-428-1111
        </a>
        <a
          href="sms:6474281111"
          className="mt-2 block w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-400"
        >
          Text us
        </a>
        <button
          type="button"
          onClick={dismiss}
          className="mt-3 w-full rounded-lg px-4 py-2 text-sm font-medium text-slate-500 transition hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
