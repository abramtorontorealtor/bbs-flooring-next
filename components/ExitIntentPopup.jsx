'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { X, Calculator, Mail, ArrowRight, Sparkles } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { GOOGLE_RATING } from '@/lib/service-constants';

const STORAGE_KEY = 'bbs_exit_popup_shown';
const NAV_SETTLE_MS = 1500; // after a page change: scroll events ignored (phone trigger)
const TAP_SETTLE_MS = 2000; // after any tap: same
// Dec 19 2026: also off inside the tools (finder, calculator, measurement form, planner):
// it interrupted people who were mid-way through giving us the lead.
const SUPPRESSED_PATHS = ['/cart', '/checkout', '/view-booking', '/quote-booking', '/admin', '/floor-finder', '/quote-calculator', '/free-measurement', '/planner'];

export default function ExitIntentPopup() {
  const [visible, setVisible] = useState(false);
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  const isSuppressed = SUPPRESSED_PATHS.some((p) => pathname.startsWith(p));

  const showPopup = useCallback(() => {
    if (isSuppressed) return;
    if (sessionStorage.getItem(STORAGE_KEY)) return;
    setVisible(true);
    sessionStorage.setItem(STORAGE_KEY, '1');
    if (typeof window.gtag === 'function') {
      window.gtag('event', 'exit_intent_shown', { event_category: 'Engagement' });
    }
  }, [isSuppressed]);

  // Phone state lives per page. Dec 20 2026: it used to live for the whole visit, and since
  // every page opens at the top after a tap (063bc8a) the jump to the top that a tap causes
  // read as the 'flick to the top' leaving gesture: anyone who had read half a page for 35 s
  // got the popup on their next tap. Now the clock and the scroll depth restart on each page,
  // and a scroll that a tap or a page change caused is never read as leaving.
  const phone = useRef(null);
  const pageKey = () => window.location.pathname + window.location.search;
  const startPhonePage = () => {
    const now = Date.now();
    phone.current = { start: now, maxScroll: 0, lastY: window.scrollY || 0, dir: 0, quietUntil: now + NAV_SETTLE_MS, key: pageKey() };
  };
  useEffect(() => { startPhonePage(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isSuppressed) return;
    if (typeof window !== 'undefined' && sessionStorage.getItem(STORAGE_KEY)) return;

    const pageLoadTime = Date.now();

    // ── Engagement gates (intelligent timing) ───────────────────────────────
    // Don't bother people who just landed. Only treat a leave as "exit intent"
    // once the visitor has actually engaged with the page.
    const DESKTOP_MIN_TIME_MS = 25000;   // 25s minimum dwell before arming
    const DESKTOP_ENGAGED_TIME_MS = 40000; // OR 40s = engaged regardless of scroll
    const DESKTOP_SCROLL_PX = 400;       // OR scrolled a meaningful amount
    const MOBILE_MIN_TIME_MS = 35000;    // mobile needs real dwell too
    const MOBILE_SCROLL_RATIO = 0.45;    // ...and to have read ~half the page
    const MOBILE_ENGAGED_TIME_MS = 70000; // OR a long dwell with some scroll

    // Desktop keeps the whole-visit clock and depth, as before.
    let maxScroll = 0;
    const scrollDepthPx = () => maxScroll;

    const onScroll = () => {
      const y = window.scrollY || 0;
      if (y > maxScroll) maxScroll = y;
    };

    // Desktop exit-intent: cursor bolts to the top chrome (tabs/address bar),
    // but only after genuine engagement.
    const desktopEngaged = () => {
      const t = Date.now() - pageLoadTime;
      if (t < DESKTOP_MIN_TIME_MS) return false;
      return t >= DESKTOP_ENGAGED_TIME_MS || scrollDepthPx() >= DESKTOP_SCROLL_PX;
    };

    const handleMouseLeave = (e) => {
      if (e.clientY <= 5 && desktopEngaged()) {
        showPopup();
      }
    };

    // Mobile exit signal: a fast flick back to the very top (the classic
    // "I'm done, leaving" gesture) OR a back-navigation attempt — gated behind
    // real engagement so we never interrupt an actively-reading visitor.
    // Time and depth are read on THIS page only (see the note above the effect).
    const mobileEngaged = (p, now) => {
      const t = now - p.start;
      if (t < MOBILE_MIN_TIME_MS) return false;
      const doc = document.documentElement;
      const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
      if (Math.min(1, p.maxScroll / scrollable) >= MOBILE_SCROLL_RATIO) return true;
      return t >= MOBILE_ENGAGED_TIME_MS && p.maxScroll > 200;
    };

    const onMobileScroll = () => {
      if (!phone.current) startPhonePage();
      const y = window.scrollY || 0;
      const now = Date.now();
      // A new page (path or query changed): start over, and ignore the scroll it arrived with.
      if (phone.current.key !== pageKey()) { startPhonePage(); return; }
      const p = phone.current;
      // Just after a tap or a page change the scroll is the site's doing, not the visitor's.
      if (now < p.quietUntil) { p.lastY = y; p.dir = 0; return; }
      if (y > p.maxScroll) p.maxScroll = y;
      p.dir = y < p.lastY ? -1 : y > p.lastY ? 1 : p.dir;
      p.lastY = y;
      if (window.innerWidth >= 1024) return;
      // Idle guard: only consider it an exit gesture if they've stopped at the
      // top after scrolling up — not mid-scroll.
      if (p.dir === -1 && y <= 4 && p.maxScroll > 600 && mobileEngaged(p, now)) {
        showPopup();
      }
    };

    // Any tap (a link, a button, a 'back to top' control): what scrolls next is not a leave.
    const onTap = () => {
      if (!phone.current) startPhonePage();
      phone.current.quietUntil = Math.max(phone.current.quietUntil, Date.now() + TAP_SETTLE_MS);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('scroll', onMobileScroll, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);
    document.addEventListener('click', onTap, true);

    return () => {
      document.removeEventListener('click', onTap, true);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('scroll', onMobileScroll);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [isSuppressed, showPopup]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => setVisible(false);

  const goToQuote = () => {
    if (typeof window.gtag === 'function') {
      window.gtag('event', 'exit_intent_cta_click', {
        event_category: 'Engagement',
        event_label: 'quote_calculator',
      });
    }
    if (typeof window.fbq === 'function') {
      window.fbq('trackCustom', 'ExitIntentCTA', { destination: 'QuoteCalculator' });
    }
    close();
    router.push('/quote-calculator');
  };

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    if (!email || submitting) return;
    setSubmitting(true);

    // Route through /api/contact (server-side insert + Telegram alert + admin email +
    // spam filter) instead of a bare client-side insert that nobody ever saw.
    // Conversion events fire ONLY on a confirmed save — no ghost signals to Smart Bidding.
    let saved = false;
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Website visitor (exit popup)',
          email,
          source: 'exit_intent_popup',
          message: `Email subscriber via exit-intent popup on ${pathname || '/'} — wants deals + buying guide. No phone captured; reply by email.`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      saved = res.ok && data?.success !== false;
    } catch (err) {
      console.warn('Email subscribe save failed:', err);
    }

    if (saved) {
      if (typeof window.gtag === 'function') {
        window.gtag('event', 'generate_lead', {
          event_category: 'Email Capture',
          event_label: 'exit_intent_popup',
          value: 5.0,
          currency: 'CAD',
        });
      }
      if (typeof window.fbq === 'function') {
        window.fbq('track', 'Lead', { content_name: 'exit_intent_email', value: 5.0, currency: 'CAD' });
      }
    }

    setSubmitting(false);
    setSubmitted(true);
  };

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" onClick={close}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />

      <div
        className="relative bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={close}
          className="absolute top-3 right-3 p-1.5 rounded-full hover:bg-slate-100 transition-colors z-10"
          aria-label="Close"
        >
          <X className="w-5 h-5 text-slate-400" />
        </button>

        <div className="h-1.5 bg-gradient-to-r from-amber-400 to-amber-600" />

        <div className="p-6 sm:p-8">
          {submitted ? (
            <div className="text-center py-4">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Mail className="w-8 h-8 text-green-600" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">You're In!</h3>
              <p className="text-slate-600 text-sm">
                We'll send you exclusive deals and flooring tips. No spam — ever.
              </p>
              <button
                onClick={close}
                className="mt-5 px-6 py-2.5 bg-amber-500 text-slate-900 font-semibold rounded-lg hover:bg-amber-600 transition-colors"
              >
                Continue Browsing
              </button>
            </div>
          ) : (
            <>
              <div className="text-center mb-6">
                <div className="w-14 h-14 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Calculator className="w-7 h-7 text-amber-600" />
                </div>
                <h2 className="text-2xl font-bold text-slate-900 mb-2">
                  Before You Go...
                </h2>
                <p className="text-slate-600">
                  Get a <span className="font-semibold text-amber-600">FREE flooring estimate</span> in
                  30 seconds — no commitment, no pressure.
                </p>
              </div>

              <button
                onClick={goToQuote}
                className="w-full py-3.5 bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold rounded-xl transition-colors flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 mb-2.5"
              >
                <Calculator className="w-5 h-5" />
                Get My Free Estimate
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                onClick={() => { close(); router.push('/floor-finder'); }}
                className="w-full py-3 border-2 border-amber-200 hover:border-amber-400 text-amber-700 font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                Not sure? Find My Floor
              </button>

              <div className="flex items-center gap-3 my-5">
                <div className="flex-1 h-px bg-slate-200" />
                <span className="text-xs text-slate-400 font-medium uppercase tracking-wide">or</span>
                <div className="flex-1 h-px bg-slate-200" />
              </div>

              {showEmailForm ? (
                <form onSubmit={handleEmailSubmit} className="space-y-3">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    className="w-full px-4 py-3 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-transparent"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <Mail className="w-4 h-4" />
                    {submitting ? 'Saving...' : 'Get Exclusive Deals'}
                  </button>
                  <p className="text-xs text-slate-400 text-center">
                    No spam. Unsubscribe anytime.
                  </p>
                </form>
              ) : (
                <button
                  onClick={() => setShowEmailForm(true)}
                  className="w-full py-3 border-2 border-slate-200 hover:border-amber-400 text-slate-700 font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
                >
                  <Mail className="w-4 h-4 text-slate-400" />
                  Get Exclusive Deals by Email
                </button>
              )}

              <div className="flex items-center justify-center gap-4 mt-5 text-xs text-slate-400">
                <span>🔒 No spam</span>
                <span>💳 Financing from $68/mo</span>
                <span>⭐ {GOOGLE_RATING} on Google</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
