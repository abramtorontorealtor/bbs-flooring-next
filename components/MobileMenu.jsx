'use client';

import React from 'react';
import Link from 'next/link';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { PHONE_DISPLAY, callUrl } from '@/lib/contact';
import { trackPdpTap } from '@/lib/pdp-contact';

const ACCOUNT_ROW = 'flex items-center gap-3 min-h-[48px] text-base font-medium text-slate-700 border-b border-slate-100';
const USER_ICON = (
  <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 flex-shrink-0 text-slate-500" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
);

export default function MobileMenu({ open, onOpenChange, navItems, user, onLogin, onLogout }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-80 flex flex-col">
        <div className="flex flex-col gap-6 mt-8 overflow-y-auto flex-1 min-h-0 overscroll-contain pb-[max(2rem,env(safe-area-inset-bottom))]">
          {/* Free Measurement — prominent CTA */}
          <Link
            href="/free-measurement"
            onClick={() => onOpenChange(false)}
            className="flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold px-6 py-3.5 rounded-xl transition-colors text-base"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.4 2.4 0 0 1 0-3.4l2.6-2.6a2.4 2.4 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/></svg>
            Book Free Measurement
          </Link>

          {/* Phones only: the number and the account link left the header row for this menu. */}
          <div className="sm:hidden -mt-3 flex flex-col">
            <a
              href={callUrl()}
              onClick={() => trackPdpTap('call', 'menu_mobile')}
              className="flex items-center gap-3 min-h-[48px] text-base font-bold text-slate-900 border-b border-slate-100"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 flex-shrink-0 text-amber-700" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.99 12 19.79 19.79 0 0 1 1.93 3.29 2 2 0 0 1 3.92 1h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 8.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
              Call or Text: {PHONE_DISPLAY}
            </a>
            {user ? (
              <>
                <Link href="/account" onClick={() => onOpenChange(false)} data-menu-account className={ACCOUNT_ROW}>{USER_ICON}My Account</Link>
                {user.role === 'admin' && (
                  <>
                    <Link href="/admin" onClick={() => onOpenChange(false)} className={ACCOUNT_ROW}>Admin Dashboard</Link>
                    <Link href="/admin/crm" onClick={() => onOpenChange(false)} className={ACCOUNT_ROW}>CRM</Link>
                  </>
                )}
                <button type="button" onClick={() => { onOpenChange(false); onLogout?.(); }} className={`${ACCOUNT_ROW} text-red-600`}>Sign Out</button>
              </>
            ) : (
              <button type="button" onClick={() => { onOpenChange(false); onLogin?.(); }} data-menu-account className={ACCOUNT_ROW}>{USER_ICON}Login</button>
            )}
          </div>

          {navItems.map((item) =>
            item.submenu ? (
              <div key={item.name} className="py-2 border-b border-slate-100">
                <p className="text-sm font-semibold text-slate-700 mb-2">{item.name}</p>
                <div className="flex flex-col gap-2 ml-4">
                  {item.submenu.map((sub) => (
                    <Link
                      key={sub.name}
                      href={sub.path}
                      onClick={() => onOpenChange(false)}
                      className="text-sm text-slate-600 hover:text-amber-500 transition-colors"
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
                onClick={() => onOpenChange(false)}
                className="text-lg font-medium text-slate-700 hover:text-amber-500 transition-colors py-2 border-b border-slate-100"
              >
                {item.name}
              </Link>
            )
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
