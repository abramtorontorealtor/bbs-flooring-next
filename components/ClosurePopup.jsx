'use client';

import { useEffect, useState } from 'react';
import { showroomNotice, shortDateLabel, weekdayLabel } from '@/lib/business-hours';

/**
 * Standing showroom notice (floating modal, does NOT affect page layout).
 *
 * Driven by the dated lists in lib/business-hours.js, so a new closure or a new
 * by-appointment day is one line there, never a hand-edit here:
 *   - by-appointment day (APPOINTMENT_DATES): shows until 5pm that day. Never says
 *     "closed": the store is open, a visit just needs a call or text first.
 *   - the evening before a by-appointment day (from 5pm, or all day on the Sunday
 *     before): "by appointment tomorrow", so the trip is planned with a call or text.
 *   - real closure (CLOSED_RANGES): shows from 5pm the evening before to the end of
 *     the last closed day.
 *   - any other day: renders nothing.
 * Dismissible per visitor via sessionStorage, keyed per notice (won't nag on every page view).
 *
 * Rendered as a fixed-position overlay, so unlike the old top banner it never
 * reserves space in the document flow and cannot push/break the header layout.
 */

const PHONE_HREF = 'tel:6474281111';
const PHONE_LABEL = '647-428-1111';
const range = (from, to) => `${shortDateLabel(from)} to ${shortDateLabel(to)}`;
const day = (ymd) => `${weekdayLabel(ymd)}, ${shortDateLabel(ymd)}`;

export default function ClosurePopup() {
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    const n = showroomNotice();
    if (!n) return;
    try {
      if (sessionStorage.getItem(`bbs-notice-${n.key}-dismissed`) === '1') return;
    } catch (_) {
      // sessionStorage unavailable — still show the notice
    }
    setNotice(n);
  }, []);

  if (!notice) return null;

  const dismiss = () => {
    try {
      sessionStorage.setItem(`bbs-notice-${notice.key}-dismissed`, '1');
    } catch (_) {}
    setNotice(null);
  };

  const closure = notice.kind === 'closure';
  const eve = notice.kind === 'appointment-eve';
  const eveDay = eve ? (notice.tomorrow ? 'tomorrow' : weekdayLabel(notice.ymd)) : null;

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

        {closure ? (
          <>
            <h2 id="closure-title" className="text-lg font-bold text-slate-900">
              Showroom closed for the holidays
            </h2>
            <p className="mt-1 text-sm font-medium text-amber-700">{range(notice.from, notice.to)}</p>

            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Our Markham showroom is closed {range(notice.from, notice.to)}.
              {notice.back && (
                <>
                  {' '}We are back {day(notice.back)}
                  {notice.backByAppointment ? ', by appointment that week: call or text first.' : '.'}
                </>
              )}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Online orders, instant quotes and free measurement bookings stay open
              the whole time.
            </p>

            <a
              href="/quote-calculator"
              onClick={dismiss}
              className="mt-5 block w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-500"
            >
              Get an instant quote
            </a>
            <a
              href="/free-measurement"
              onClick={dismiss}
              className="mt-2 block w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-400"
            >
              Book a free measurement
            </a>
          </>
        ) : eve ? (
          <>
            <h2 id="closure-title" className="text-lg font-bold text-slate-900">
              Showroom by appointment {eveDay}
            </h2>
            <p className="mt-1 text-sm font-medium text-amber-700">{day(notice.ymd)}</p>

            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Planning to visit our Markham showroom {eveDay}? Call or text{' '}
              <a href={PHONE_HREF} className="font-semibold text-slate-900 underline">{PHONE_LABEL}</a>{' '}
              first and we will meet you there. We need 2&nbsp;hours&rsquo; notice, any time
              between 10am and 5pm.
            </p>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {notice.closureAfter
                ? `We are closed for the holidays ${range(notice.closureAfter[0], notice.closureAfter[1])}. `
                : notice.nextWalkIn
                  ? `Next walk-in day: ${day(notice.nextWalkIn)}, 10am to 5pm. `
                  : ''}
              Online quotes and orders are open right now.
            </p>

            <a
              href="sms:6474281111"
              className="mt-5 block w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-500"
            >
              Text {PHONE_LABEL}
            </a>
            <a
              href="/quote-calculator"
              onClick={dismiss}
              className="mt-2 block w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-400"
            >
              Get an instant quote
            </a>
          </>
        ) : (
          <>
            <h2 id="closure-title" className="text-lg font-bold text-slate-900">
              Showroom by appointment today
            </h2>
            <p className="mt-1 text-sm font-medium text-amber-700">{day(notice.ymd)}</p>

            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Coming to our Markham showroom today? Call or text{' '}
              <a href={PHONE_HREF} className="font-semibold text-slate-900 underline">{PHONE_LABEL}</a>{' '}
              first and we will meet you there. We need 2&nbsp;hours&rsquo; notice, any time
              between 10am and 5pm.
            </p>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {notice.closureTomorrow
                ? `We are closed for the holidays ${range(notice.closureTomorrow[0], notice.closureTomorrow[1])}. `
                : notice.nextWalkIn
                  ? `Next walk-in day: ${day(notice.nextWalkIn)}, 10am to 5pm. `
                  : ''}
              Phones, online quotes and orders are open today.
            </p>

            <a
              href={PHONE_HREF}
              className="mt-5 block w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-500"
            >
              Call {PHONE_LABEL}
            </a>
            <a
              href="sms:6474281111"
              className="mt-2 block w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-400"
            >
              Text us
            </a>
          </>
        )}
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
