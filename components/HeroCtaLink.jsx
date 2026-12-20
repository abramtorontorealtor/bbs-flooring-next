'use client';

import Link from 'next/link';
import { track } from '@/lib/track';

// Homepage hero buttons. Same Link as before, plus one `cta_click` row (meta.cta) so the
// two buttons can be compared: until Dec 20 2026 neither tap was recorded.
export default function HeroCtaLink({ href, cta, className, children }) {
  return (
    <Link href={href} className={className} onClick={() => track('cta_click', { meta: { cta } })}>
      {children}
    </Link>
  );
}
