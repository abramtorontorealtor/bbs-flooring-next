'use client';

import { trackPdpTap } from '@/lib/pdp-contact';

/** Plain <a> for server components (the footer): counts the tap when a product page is open. */
export default function PdpContactLink({ channel, placement, children, ...props }) {
  return <a {...props} onClick={() => trackPdpTap(channel, placement)}>{children}</a>;
}
