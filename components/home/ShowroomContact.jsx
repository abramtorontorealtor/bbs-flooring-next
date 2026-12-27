'use client';

import { MessageCircle, MessageSquare, Phone } from 'lucide-react';
import { PHONE_DISPLAY, PHONE_INTL, smsUrl } from '@/lib/contact';
import { track } from '@/lib/track';

const channels = [
  { cta: 'call', icon: Phone, href: `tel:${PHONE_INTL}`, label: PHONE_DISPLAY },
  { cta: 'text', icon: MessageSquare, href: smsUrl(), label: 'Text' },
  { cta: 'whatsapp', icon: MessageCircle, href: 'https://wa.me/message/CQQRGZKI3U2VH1', label: 'WhatsApp' },
];

export default function ShowroomContact() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2 sm:justify-start sm:gap-x-6">
      {channels.map(({ cta, icon: Icon, href, label }) => (
        <a key={cta} href={href} target={cta === 'whatsapp' ? '_blank' : undefined} rel="noopener noreferrer"
          onClick={() => track('cta_click', { meta: { cta, placement: 'home_showroom' } })}
          className="flex min-h-tap items-center gap-1 text-note font-semibold hover:underline sm:gap-2 sm:text-body sm:font-semibold">
          <Icon size={16} aria-hidden />{label}
        </a>
      ))}
    </div>
  );
}
