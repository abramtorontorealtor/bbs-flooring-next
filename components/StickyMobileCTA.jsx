'use client';

import React from 'react';
import { Phone, MessageCircle, FileText, Compass, MapPin } from 'lucide-react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import useBusinessHours from '@/components/useBusinessHours';
import { GOOGLE_MAPS_URL } from '@/lib/service-constants';
import { track } from '@/lib/track';
import { usePageBarActive } from '@/lib/page-bar';

const HIDDEN_PATHS = [
  '/carpet-removal',
  '/cart',
  '/checkout',
  '/view-booking',
  '/quote-booking',
];

// Deep-link the Instant Quote to the right intent based on the page the visitor is on,
// so stairs/removal traffic lands on the matching quote branch (not the flooring gate).
function quoteHrefForPath(pathname) {
  if (/stair/.test(pathname)) return '/quote-calculator?intent=stairs';
  if (/removal/.test(pathname)) return '/quote-calculator?intent=removal';
  return '/quote-calculator';
}

export default function StickyMobileCTA() {
  const pathname = usePathname();
  const { open } = useBusinessHours();
  // A page with its own bottom bar (lib/page-bar.js) wins: one bar, never two stacked.
  const pageBarUp = usePageBarActive();

  // Hide on explicit paths + individual product detail pages (they have StickyAddToCart)
  const isProductDetail = /^\/products\/[^/]+/.test(pathname);
  const isHiddenPage = isProductDetail || HIDDEN_PATHS.some((p) => pathname.startsWith(p));

  if (isHiddenPage || pageBarUp) return null;

  const quoteHref = quoteHrefForPath(pathname);
  const hours = open ? 'open' : 'closed';

  const trackStickyClick = (button) => {
    if (typeof window.gtag === 'function') {
      window.gtag('event', 'sticky_cta_click', {
        button,
        surface: 'mobile_bar',
        hours,
      });
    }
    track('cta_click', { meta: { cta: button } });
  };

  const handleCallClick = () => {
    trackStickyClick('call');
  };

  const handleWhatsAppClick = () => {
    if (typeof window.gtag === 'function') {
      window.gtag('event', 'click', {
        event_category: 'Contact',
        event_label: 'whatsapp_sticky_cta',
        event_action: 'whatsapp_click',
      });
    }
    if (typeof window.fbq === 'function') {
      window.fbq('track', 'Contact', { content_name: 'whatsapp_sticky_cta' });
    }
    trackStickyClick('whatsapp');
  };

  const handleQuoteClick = () => {
    trackStickyClick('quote');
  };

  const handleFinderClick = () => {
    trackStickyClick('finder');
  };

  // While `open` is unresolved (pre-mount, hydration-safe), fall back to the
  // default open-hours UI (Instant Quote).
  // Not on the finder itself: 'Find my floor' there is a link to the page you are on.
  const showFinder = open === false && pathname !== '/floor-finder';

  const cell = 'flex min-h-14 flex-col items-center justify-center gap-1 text-label font-semibold whitespace-nowrap active:brightness-95 sm:flex-row sm:gap-2 sm:text-note sm:font-semibold';
  const DestinationIcon = showFinder ? Compass : FileText;

  return (
    <div data-sticky-bar className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-page pb-[env(safe-area-inset-bottom)] text-ink shadow-panel lg:hidden">
      <div className="grid grid-cols-4 divide-x divide-line">
        <a href="tel:6474281111" onClick={handleCallClick} className={`${cell} bg-action`}>
          <Phone size={18} aria-hidden />
          <strong>Call Now</strong>
        </a>
        <a href="https://wa.me/message/CQQRGZKI3U2VH1" target="_blank" rel="noopener noreferrer" onClick={handleWhatsAppClick} className={cell}>
          <MessageCircle size={18} aria-hidden />
          WhatsApp
        </a>
        <Link href={showFinder ? '/floor-finder' : quoteHref} onClick={showFinder ? handleFinderClick : handleQuoteClick} className={cell}>
          <DestinationIcon size={18} aria-hidden />
          {showFinder ? 'Find my floor' : 'Free Quote'}
        </Link>
        <a href={GOOGLE_MAPS_URL} target="_blank" rel="noopener noreferrer" className={cell}
          onClick={() => track('cta_click', { meta: { cta: 'directions', placement: 'bottom_bar' } })}>
          <MapPin size={18} aria-hidden />
          Directions
        </a>
      </div>
    </div>
  );
}
