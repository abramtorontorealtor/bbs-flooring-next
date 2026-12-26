// Customer Timeline rows built from the phone system feed (comms_events) and the CRM
// follow-up log (lead_follow_ups). Pure functions: app/api/admin/customer-timeline calls
// them, tests/customer-timeline.test.mjs pins them.
//
// comms_events.event_type is an INTEGER from the phone system: 1 = text message, 200 = call
// (event_subtype '0' / 'Call'). The route used to test the words text / sms / message against
// it, which never matched, so every text read as 'Call received' or 'Call placed' and the
// Texts count stayed at 0 (Dec 22 2026: 5,604 text rows, all labelled as calls).

export function commsKind(c) {
  const t = Number(c?.event_type);
  if (t === 1) return 'text';
  if (t === 200) return 'call';
  return /text|sms|message/i.test(`${c?.event_type ?? ''} ${c?.event_subtype ?? ''}`) ? 'text' : 'call';
}

function clip(s, n) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

// -> { kind: 'text' | 'call', title, detail }
export function commsEvent(c) {
  const kind = commsKind(c);
  const inbound = String(c?.direction || '').toLowerCase() === 'inbound';
  if (kind === 'text') {
    return {
      kind,
      title: inbound ? 'Text from customer' : 'Text sent',
      detail: clip(c?.transcription, 600),
    };
  }
  let title = inbound ? 'Call from customer' : 'Call placed';
  if (c?.is_voicemail) title = 'Voicemail';
  else if (c?.is_missed) title = 'Missed call';
  return { kind, title, detail: clip(c?.call_summary, 400) || clip(c?.transcription, 240) };
}

const TEMPLATE_LABELS = {
  quote_day1: 'Quote follow-up, day 1',
  quote_day3: 'Quote follow-up, day 3',
  quote_day7: 'Quote follow-up, day 7',
  quote_followup: 'Quote follow-up',
  price_quote: 'Price quote',
  general_checkin: 'Check-in',
  abandoned_cart_followup: 'Cart reminder',
  abandoned_checkout_recovery: 'Checkout reminder',
};

// A reply sent from info@ inside the customer's own email thread is logged to lead_follow_ups
// as a log-only row. The same message is already on the timeline from the mailbox
// ('Email sent (info@)'), so the log row is left out here to keep it from showing twice.
export function isThreadLogRow(fu) {
  return /^Sent from info@/i.test(String(fu?.notes || ''));
}

// -> { type, title, detail } or null when the row should not be shown
export function followUpEvent(fu) {
  if (!fu || isThreadLogRow(fu)) return null;
  const method = String(fu.method || 'email').toLowerCase();
  const label = TEMPLATE_LABELS[fu.template] || null;
  if (method === 'email') {
    const auto = String(fu.sent_by || '').toLowerCase() === 'auto';
    const subject = fu.subject && fu.subject !== fu.template ? fu.subject : (label || fu.subject || '(no subject)');
    return {
      type: 'email',
      title: `${auto ? 'Email sent (automatic)' : 'Email sent (CRM)'} — ${subject}`,
      detail: [label && subject !== label ? label : null, fu.recipient_email ? `to ${fu.recipient_email}` : null].filter(Boolean).join(' · ') || null,
    };
  }
  const titles = { call: 'Call logged', text: 'Text logged', note: 'Note' };
  return {
    type: method === 'call' ? 'call' : method === 'text' ? 'text' : 'note',
    title: titles[method] || 'Follow-up logged',
    detail: clip(fu.notes, 400) || clip(fu.subject, 200),
  };
}

// Buttons tapped on a product page (site_events cta_click). Any other meta.cta prints as before.
const CTA_LABELS = {
  pdp_call: 'Call',
  pdp_text: 'Text',
  pdp_whatsapp: 'WhatsApp',
  pdp_install_quote: 'Installed price',
  pdp_install_measure: 'Free measurement',
  pdp_soldout_ask: 'Ask about a sold-out floor',
  pdp_see_in_person: 'See it in person',
};

// -> { title, detail }: 'Tapped Call — <floor>', 'Product page, sticky bar'
export function ctaClickEvent(s) {
  const { cta, placement } = s?.meta || {};
  const label = Object.hasOwn(CTA_LABELS, cta ?? '') ? CTA_LABELS[cta] : null;
  if (!label) return { title: `Tapped ${cta || 'CTA'}`, detail: null };
  const floor = s.product_name || s.product_slug;
  return {
    title: `Tapped ${label}${floor ? ` — ${floor}` : ''}`,
    detail: `Product page${placement ? `, ${String(placement).replace(/_/g, ' ')}` : ''}`,
  };
}

// Types that make up the conversation with the customer (the 'Conversation only' view).
export const CONVERSATION_TYPES = ['email', 'text', 'call', 'note'];
