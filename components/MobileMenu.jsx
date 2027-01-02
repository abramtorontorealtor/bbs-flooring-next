'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight, User, X } from 'lucide-react';
import { Sheet, SheetClose, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { PHONE_DISPLAY, callUrl } from '@/lib/contact';
import { trackPdpTap } from '@/lib/pdp-contact';
import { allFloors, clearance, explore, finder, materials, moreFloors, services, showroom, trade } from './header-nav';

const ROW = 'flex min-h-tap items-center gap-2 border-b border-line text-body hover:text-link focus-visible:outline-offset-[-2px]';
const SHOP = [allFloors, ...materials, clearance];
// On a phone the calculator has its own row at the top, so it leaves the closed group.
const calculator = services.find((s) => s.path === '/quote-calculator');
const planning = services.filter((s) => s !== calculator);
const MORE = [trade, ...explore, { name: 'About', path: '/about' }, { name: 'Home', path: '/' }];

function MenuGroup({ label, children }) {
  return (
    <details className="group">
      <summary className={`${ROW} cursor-pointer list-none justify-between font-semibold [&::-webkit-details-marker]:hidden`}>
        {label}<ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden />
      </summary>
      <div className="pl-3">{children}</div>
    </details>
  );
}

export default function MobileMenu({ open, onOpenChange, hours, menuButton, user, onLogin, onLogout }) {
  const close = () => onOpenChange(false);
  const menuLink = ({ path, name, accent }) => (
    <Link key={path} href={path} onClick={close}
      className={`${ROW} justify-between ${accent ? 'font-bold text-link' : ''}`}>
      {name}<ChevronRight className="size-4 shrink-0" aria-hidden />
    </Link>
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" hideClose aria-describedby={undefined}
        onCloseAutoFocus={(e) => { e.preventDefault(); menuButton?.current?.focus(); }}
        className="flex w-80 max-w-full flex-col gap-0 border-0 bg-page p-0 text-ink motion-reduce:!animate-none motion-reduce:!transition-none">
        <div className="flex h-14 shrink-0 items-center justify-between px-4">
          <SheetTitle className="font-bold text-ink">Menu</SheetTitle>
          <SheetClose className="flex size-tap items-center justify-center rounded-card hover:bg-band">
            <X className="size-5" aria-hidden />
            <span className="sr-only">Close</span>
          </SheetClose>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
          <Link href="/free-measurement" onClick={close}
            className="flex min-h-action items-center justify-center rounded-button bg-ink text-card-title text-page hover:underline focus-visible:outline-offset-[-4px]">
            Book free measurement
          </Link>
          {menuLink({ ...calculator, accent: true })}
          <a href={callUrl()} onClick={() => trackPdpTap('call', 'menu_mobile')}
            className="flex min-h-action items-center text-card-title tabular-nums hover:underline">
            Call or Text: {PHONE_DISPLAY}
          </a>
          {menuLink({ ...finder, accent: true })}
          <p className="pb-1 pt-4 text-label font-semibold uppercase tracking-wide text-second">Shop floors</p>
          {SHOP.map(menuLink)}
          <Link href={showroom.path} onClick={close} className="my-2 block rounded-info bg-band px-3 py-2 text-note text-second">
            <span className="flex items-center justify-between text-card-title text-ink">
              {showroom.name}<ChevronRight className="size-4 text-link" aria-hidden />
            </span>
            6061 Highway 7, Unit B, Markham
            <span className="mt-1 block min-h-[60px]">
              {hours && (
                <>
                  <span className={`block font-semibold ${hours.state === 'Open now' ? 'text-good' : 'text-ink'}`}>{hours.state}</span>
                  {hours.line}
                </>
              )}
            </span>
          </Link>
          <MenuGroup label="More flooring & supplies">{moreFloors.map(menuLink)}</MenuGroup>
          <MenuGroup label="Services & planning">{planning.map(menuLink)}</MenuGroup>
          {MORE.map(menuLink)}

          {/* From sm up the account controls are in the header. */}
          <div className="flex flex-col sm:hidden">
            {user ? (
              <>
                <Link href="/account" onClick={close} data-menu-account className={ROW}><User size={18} aria-hidden />My Account</Link>
                {user.role === 'admin' && (
                  <>
                    <Link href="/admin" onClick={close} className={ROW}>Admin Dashboard</Link>
                    <Link href="/admin/crm" onClick={close} className={ROW}>CRM</Link>
                  </>
                )}
                <button type="button" onClick={() => { close(); onLogout?.(); }} className={`${ROW} text-red-600`}>Sign Out</button>
              </>
            ) : (
              <button type="button" onClick={() => { close(); onLogin?.(); }} data-menu-account className={ROW}>
                <User size={18} aria-hidden />Login
              </button>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
