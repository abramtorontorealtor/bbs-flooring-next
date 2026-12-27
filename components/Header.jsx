'use client';

import React, { useState, lazy, Suspense } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import useBusinessHours from '@/components/useBusinessHours';
import { CLOSE_HOUR } from '@/lib/business-hours';
import { Button } from '@/components/ui/button';
import { GOOGLE_MAPS_URL } from '@/lib/service-constants';
import { pdpProductFields, trackPdpTap } from '@/lib/pdp-contact';
import { track } from '@/lib/track';

// Heavy components lazy-loaded — not in the critical JS path
const MobileMenu = lazy(() => import('./MobileMenu'));
const AdvancedSearchBar = lazy(() => import('./AdvancedSearchBar'));

// Desktop nav = 8 top-level items + the Free Measure button. `mobileOnly` items only
// appear in the slide-out menu. Home = logo. About lives in the menu + footer.
// Keep overflow items in the menu below xl.
const NAV_ITEMS = [
  { name: 'Home', path: '/', mobileOnly: true },
  {
    name: 'Products',
    submenu: [
      { name: 'All Products', path: '/products' },
      { name: 'Vinyl', path: '/vinyl' },
      { name: 'Laminate', path: '/laminate' },
      { name: 'Engineered Hardwood', path: '/engineered-hardwood' },
      { name: 'Solid Hardwood', path: '/solid-hardwood' },
      { name: 'White Oak Flooring', path: '/white-oak-flooring' },
      { name: 'Walnut Flooring', path: '/walnut-flooring' },
      { name: 'BBS Reserve — Our Label', path: '/bbs-reserve' },
      { name: 'Waterproof Flooring', path: '/waterproof-flooring' },
      { name: 'Accessories & Supplies', path: '/flooring-accessories' },
    ],
  },
  {
    name: 'Services',
    submenu: [
      { name: 'Installation', path: '/installation' },
      { name: 'Stairs', path: '/stairs' },
      { name: 'Hardwood Refinishing', path: '/hardwood-refinishing' },
      { name: 'Carpet Removal', path: '/carpet-removal' },
      { name: 'Quote Calculator', path: '/quote-calculator' },
      { name: 'Project Planner', path: '/planner' },
      { name: 'Find My Floor', path: '/floor-finder' },
      { name: 'Contractor & Trade Pricing', path: '/contractor-flooring' },
    ],
  },
  { name: 'Clearance', path: '/clearance', accent: true },
  { name: 'Gallery', path: '/gallery', wide: true },
  { name: 'Financing', path: '/financing', wide: true },
  { name: 'Pro', path: '/contractor-flooring', wide: true },
  { name: 'Blog', path: '/blog', wide: true },
  { name: 'About', path: '/about', mobileOnly: true },
  { name: 'Contact', path: '/contact', wide: true },
];
const DESKTOP_NAV_ITEMS = NAV_ITEMS.filter((i) => !i.mobileOnly);

export default function Header({ cartCount = 0 }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileMenuLoaded, setMobileMenuLoaded] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoaded, setSearchLoaded] = useState(false);
  const { user, logout, navigateToLogin } = useAuth();
  // Hydration-safe: `open === null` until mounted → reserve the status line.
  const { open: showroomOpen, nextOpen } = useBusinessHours();
  const statusLabel =
    showroomOpen === null ? null : showroomOpen ? `Open now · until ${CLOSE_HOUR > 12 ? CLOSE_HOUR - 12 : CLOSE_HOUR}pm` : `Closed · opens ${nextOpen}`;

  const openMobileMenu = () => {
    setMobileMenuLoaded(true);
    setMobileMenuOpen(true);
  };

  const openSearch = () => {
    setSearchLoaded(true);
    setSearchOpen(true);
  };

  function trackHeaderCall() {
    // The existing PDP tracker intentionally does nothing off product pages.
    if (pdpProductFields().product_id) trackPdpTap('call', 'header_desktop');
    else track('cta_click', { meta: { cta: 'call', placement: 'header_desktop' } });
  }

  const hoverColor = 'hover:underline underline-offset-4';

  return (
    <header className="fixed inset-x-0 top-0 z-50 bg-ink text-page shadow-control">
      {/* 44 + 84 px from sm, 56 px on phones. Keep --header-h in sync. */}
      <div className="hidden bg-band text-ink sm:block">
        <div className="mx-auto flex h-tap max-w-7xl items-center justify-between gap-2 px-4 lg:px-gutter">
          <div data-topbar-trust className="flex items-center gap-3 text-label md:text-note">
            <a href={GOOGLE_MAPS_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-tap items-center font-semibold text-link underline underline-offset-4">Directions</a>
            <span className="inline-flex items-center gap-2 font-semibold">
              <span className={`size-2 shrink-0 rounded-full ${showroomOpen ? 'bg-good' : 'bg-second'}`} aria-hidden="true" />
              Showroom{statusLabel && `: ${statusLabel}`}
            </span>
          </div>
          <a
            href="tel:+16474281111"
            onClick={trackHeaderCall}
            className="flex min-h-tap shrink-0 touch-manipulation items-center gap-2 text-note font-bold tabular-nums hover:underline md:text-body md:font-bold"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.99 12 19.79 19.79 0 0 1 1.93 3.29 2 2 0 0 1 3.92 1h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 8.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
            Call/Text: 647-428-1111
          </a>
        </div>
      </div>

      {/* ── Main header ── */}
      <div className="max-w-7xl mx-auto px-4 h-14 sm:h-[calc(var(--header-h)-var(--tap))] lg:px-gutter">
        <div className="h-full flex items-center justify-between">

          {/* Logo */}
          <Link href="/" className="flex min-h-tap shrink-0 items-center">
            <div className="flex items-baseline gap-1.5 sm:flex-col sm:items-stretch sm:gap-0">
              <span data-logo-mark className="text-2xl sm:text-3xl font-black tracking-tight text-action">BBS</span>
              <span className="text-label font-semibold tracking-widest">FLOORING</span>
            </div>
          </Link>

          {/* ── Desktop Nav — pure CSS dropdowns, zero Radix ── */}
          <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-1">
            {DESKTOP_NAV_ITEMS.map((item) =>
              item.submenu ? (
                <div key={item.name} className="relative group">
                  <button
                    className={`text-note font-medium transition-colors ${hoverColor} px-2 min-h-tap flex items-center gap-1 whitespace-nowrap`}
                    aria-haspopup="true"
                  >
                    {item.name}
                    {/* ChevronDown */}
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
                  </button>
                  {/* Dropdown panel — CSS only, no JS */}
                  <div className="absolute top-full left-0 w-60 bg-page text-ink rounded-card shadow-panel border border-line opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible transition-all duration-150 z-50">
                    {item.submenu.map((sub) => (
                      <Link
                        key={sub.name}
                        href={sub.path}
                        className="flex min-h-tap items-center px-4 text-note text-ink hover:bg-band hover:text-link first:rounded-t-card last:rounded-b-card transition-colors"
                      >
                        {sub.name}
                      </Link>
                    ))}
                  </div>
                </div>
              ) : (
                <Link
                  key={item.name}
                  href={item.path}
                  className={`text-note min-h-tap min-w-tap justify-center items-center ${hoverColor} px-2 whitespace-nowrap ${item.wide ? 'hidden xl:flex' : 'flex'} ${item.accent ? 'font-semibold' : 'font-medium'}`}
                >
                  {item.name}
                </Link>
              )
            )}
          </nav>

          {/* ── Actions ── */}
          <div className="flex items-center -mr-2.5 sm:mr-0 sm:gap-2">

            {/* Free Measure CTA — desktop */}
            <div className="hidden shrink-0 lg:block">
              <Button kind="second" asChild>
                <Link href="/free-measurement">
                  {/* Ruler icon */}
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.4 2.4 0 0 1 0-3.4l2.6-2.6a2.4 2.4 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/></svg>
                  Free Measure
                </Link>
              </Button>
            </div>

            {/* Desktop search — lazy-loaded, rendered once opened */}
            <div className="hidden md:block w-56 lg:w-48">
              {searchLoaded ? (
                <Suspense fallback={<SearchPlaceholder />}>
                  <AdvancedSearchBar />
                </Suspense>
              ) : (
                <SearchPlaceholder onFocus={openSearch} onClick={openSearch} />
              )}
            </div>

            {/* Mobile search toggle */}
            <button
              className={`md:hidden size-tap flex items-center justify-center sm:p-2 rounded-card transition-colors hover:bg-page/10`}
              onClick={searchOpen ? () => setSearchOpen(false) : openSearch}
              aria-label={searchOpen ? 'Close search' : 'Open search'}
            >
              {searchOpen
                ? /* X */ <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                : /* Search */ <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              }
            </button>

            {/* Account — pure CSS dropdown for user menu. Phone: in the slide-out menu. */}
            {user ? (
              <div className="hidden sm:block relative group">
                <button
                  className={`flex items-center justify-center size-tap rounded-full bg-band text-ink font-bold text-label`}
                  aria-haspopup="true"
                  aria-label="Account menu"
                >
                  {(user.full_name || user.email || '?')[0].toUpperCase()}
                </button>
                <div className="absolute top-full right-0 w-48 bg-page text-ink rounded-card shadow-panel border border-line opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible transition-all duration-150 z-50">
                  <Link href="/account" className="flex min-h-tap items-center px-4 text-note text-ink hover:bg-band hover:text-link rounded-t-card transition-colors">My Account</Link>
                  {user.role === 'admin' && (
                    <>
                      <Link href="/admin" className="flex min-h-tap items-center px-4 text-note font-medium text-ink hover:bg-band hover:text-link transition-colors">Admin Dashboard</Link>
                      <Link href="/admin/crm" className="flex min-h-tap items-center px-4 text-note text-ink hover:bg-band hover:text-link transition-colors">CRM</Link>
                    </>
                  )}
                  <button
                    onClick={() => logout()}
                    className="w-full min-h-tap text-left px-4 text-note text-ink hover:bg-band rounded-b-card transition-colors"
                  >
                    Sign Out
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => navigateToLogin()}
                className={`hidden sm:block text-note font-medium transition-colors ${hoverColor} px-2 min-h-tap`}
              >
                Login
              </button>
            )}

            {/* Cart */}
            <Link href="/cart" aria-label="Shopping cart" className={`relative size-tap flex items-center justify-center sm:p-2 transition-colors ${hoverColor}`}>
              {/* ShoppingCart */}
              <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/></svg>
              {cartCount > 0 && (
                <span className="absolute top-0.5 right-0.5 sm:-top-1 sm:-right-1 h-5 w-5 flex items-center justify-center bg-page text-ink text-label font-bold rounded-full">
                  {cartCount}
                </span>
              )}
            </Link>

            {/* Menu button (below xl: the desktop nav shows 3 items there) — lazy-loads Sheet on first tap */}
            <button
              className={`xl:hidden size-tap flex items-center justify-center sm:p-2 rounded-card transition-colors hover:bg-page/10`}
              onClick={openMobileMenu}
              aria-label="Open menu"
            >
              {/* Menu (hamburger) */}
              <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/></svg>
            </button>
          </div>
        </div>
      </div>

      {/* ── Mobile search drawer — lazy-loaded ── */}
      {searchLoaded && searchOpen && (
        <div className="md:hidden bg-page text-ink border-t border-line px-4 py-3 shadow-panel">
          <Suspense fallback={<SearchPlaceholder />}>
            <AdvancedSearchBar onClose={() => setSearchOpen(false)} />
          </Suspense>
        </div>
      )}

      {/* ── Mobile slide-out menu — lazy-loaded ── */}
      {mobileMenuLoaded && (
        <Suspense fallback={null}>
          <MobileMenu
            open={mobileMenuOpen}
            onOpenChange={setMobileMenuOpen}
            navItems={NAV_ITEMS}
            user={user}
            onLogin={navigateToLogin}
            onLogout={logout}
          />
        </Suspense>
      )}
    </header>
  );
}

/** Lightweight placeholder rendered until AdvancedSearchBar chunk loads */
function SearchPlaceholder({ onFocus, onClick }) {
  return (
    <div
      role="search"
      className="flex items-center gap-2 min-h-tap bg-page/10 border border-page/20 rounded-card px-3 py-2 cursor-text"
      onClick={onClick}
      onFocus={onFocus}
      tabIndex={0}
      aria-label="Search products"
    >
      <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-page/80 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
      <span className="text-note text-page/80">Search products…</span>
    </div>
  );
}
