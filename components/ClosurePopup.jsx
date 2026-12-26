'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { showroomNotice, shortDateLabel, weekdayLabel } from '@/lib/business-hours';
import { track } from '@/lib/track';
import { pdpProductFields } from '@/lib/pdp-contact';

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
 * Never drawn over /checkout (Dec 26 2026): someone paying does not need the showroom notice, and
 * the checkout's phone box carries the holiday hours. It is not marked as seen there.
 *
 * What is still open leads (Dec 21 2026): a green strip sits right under the headline on
 * every variant, because most visitors were never coming to the showroom and must not read
 * the notice as "this store is shut". Every variant also carries one online button.
 *
 * Every tap writes a cta_click row: meta.cta = notice_call / notice_text / notice_quote /
 * notice_measure / notice_dismiss, meta.notice = the variant. Visitors that day with none
 * of those rows and no later page_view are the ones the notice lost. On a product page the row also
 * carries that product (lib/pdp-contact.js).
 *
 * Rendered as a fixed-position overlay, so unlike the old top banner it never
 * reserves space in the document flow and cannot push/break the header layout.
 */

const SUPPRESSED_PATHS = ['/checkout']; // same rule as ExitIntentPopup

const PHONE_HREF = 'tel:6474281111';
const SMS_HREF = 'sms:6474281111';
const PHONE_LABEL = '647-428-1111';
const range = (from, to) => `${shortDateLabel(from)} to ${shortDateLabel(to)}`;
const day = (ymd) => `${weekdayLabel(ymd)}, ${shortDateLabel(ymd)}`;
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
// The "Next walk-in day" line only helps when that day is close. Two weeks out (Dec 21 to 23 2026 -> Jan 5)
// it reads as "shut for two weeks" beside a notice whose job is to say what is open.
const WALK_IN_LINE_MAX_DAYS = 3;

const PRIMARY_BTN =
  'mt-5 block w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-500';
const SECONDARY_BTN =
  'mt-2 block w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-400';
const INLINE_LINK = 'font-semibold text-slate-900 underline';

/** What is open right now: the first thing read after the headline. */
function OpenStrip({ items }) {
  return (
    <ul className="mt-4 space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-left text-sm font-semibold text-emerald-900">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2">
          <svg className="mt-0.5 h-4 w-4 flex-none text-emerald-600" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0L3.3 9.7a1 1 0 1 1 1.4-1.4l3.8 3.8 6.8-6.8a1 1 0 0 1 1.4 0Z"
            />
          </svg>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export default function ClosurePopup() {
  const [notice, setNotice] = useState(null);
  const pathname = usePathname() || '';
  const isSuppressed = SUPPRESSED_PATHS.some((p) => pathname.startsWith(p));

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

  if (!notice || isSuppressed) return null;

  const close = () => {
    try {
      sessionStorage.setItem(`bbs-notice-${notice.key}-dismissed`, '1');
    } catch (_) {}
    setNotice(null);
  };
  const log = (cta) => track('cta_click', { ...pdpProductFields(), meta: { cta: `notice_${cta}`, notice: notice.kind } });
  const dismiss = () => {
    log('dismiss');
    close();
  };
  // A page on this site: log the tap, then get the notice out of the way of the page.
  const follow = (cta) => () => {
    log(cta);
    close();
  };
  // Call / text: log the tap; the notice stays up behind the dialer.
  const tap = (cta) => () => log(cta);

  const closure = notice.kind === 'closure';
  const eve = notice.kind === 'appointment-eve';
  const eveDay = eve ? (notice.tomorrow ? 'tomorrow' : weekdayLabel(notice.ymd)) : null;

  const after = eve ? notice.closureAfter : notice.closureTomorrow;
  const nextLine = closure
    ? null
    : after
      ? `We are closed for the holidays ${range(after[0], after[1])}.`
      : notice.nextWalkIn && daysBetween(notice.ymd, notice.nextWalkIn) <= WALK_IN_LINE_MAX_DAYS
        ? `Next walk-in day: ${day(notice.nextWalkIn)}, 10am to 5pm.`
        : null;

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

      {/* card: scrolls inside itself on a short screen, so the close button and "Got it" stay reachable */}
      <div className="relative max-h-full w-full max-w-sm overflow-y-auto rounded-2xl bg-white p-6 text-center shadow-2xl">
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

            <OpenStrip items={['Online orders and quotes stay open', 'Free measurement bookings open']} />

            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Our Markham showroom is closed {range(notice.from, notice.to)}.
              {notice.back && (
                <>
                  {' '}We are back {day(notice.back)}
                  {notice.backByAppointment ? ', by appointment that week: call or text first.' : '.'}
                </>
              )}
            </p>

            <a href="/quote-calculator" onClick={follow('quote')} className={PRIMARY_BTN}>
              Get a free quote
            </a>
            <a href="/free-measurement" onClick={follow('measure')} className={SECONDARY_BTN}>
              Book a free measurement
            </a>
          </>
        ) : eve ? (
          <>
            <h2 id="closure-title" className="text-lg font-bold text-slate-900">
              Showroom by appointment {eveDay}
            </h2>
            <p className="mt-1 text-sm font-medium text-amber-700">{day(notice.ymd)}</p>

            <OpenStrip items={[`Phones open ${eveDay}, 10am to 5pm`, 'Online quotes and orders open now']} />

            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Planning to visit our Markham showroom {eveDay}? Call or text{' '}
              <a href={PHONE_HREF} onClick={tap('call')} className={INLINE_LINK}>{PHONE_LABEL}</a>{' '}
              first and we will meet you there. We need 2&nbsp;hours&rsquo; notice, any time
              between 10am and 5pm.
            </p>
            {nextLine && <p className="mt-2 text-sm leading-relaxed text-slate-600">{nextLine}</p>}

            <a href={SMS_HREF} onClick={tap('text')} className={PRIMARY_BTN}>
              Text {PHONE_LABEL}
            </a>
            <a href="/quote-calculator" onClick={follow('quote')} className={SECONDARY_BTN}>
              Get a free quote
            </a>
          </>
        ) : (
          <>
            <h2 id="closure-title" className="text-lg font-bold text-slate-900">
              Showroom by appointment today
            </h2>
            <p className="mt-1 text-sm font-medium text-amber-700">{day(notice.ymd)}</p>

            <OpenStrip items={['Phones open today, 10am to 5pm', 'Online quotes and orders open']} />

            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Coming to our Markham showroom today? Call or{' '}
              <a href={SMS_HREF} onClick={tap('text')} className={INLINE_LINK}>text</a>{' '}
              <a href={PHONE_HREF} onClick={tap('call')} className={INLINE_LINK}>{PHONE_LABEL}</a>{' '}
              first and we will meet you there. We need 2&nbsp;hours&rsquo; notice, any time
              between 10am and 5pm.
            </p>
            {nextLine && <p className="mt-2 text-sm leading-relaxed text-slate-600">{nextLine}</p>}

            <a href={PHONE_HREF} onClick={tap('call')} className={PRIMARY_BTN}>
              Call {PHONE_LABEL}
            </a>
            <a href="/quote-calculator" onClick={follow('quote')} className={SECONDARY_BTN}>
              Get a free quote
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
