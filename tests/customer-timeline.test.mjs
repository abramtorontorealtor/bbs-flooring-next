// Customer Timeline (lib/customerTimelineEvents.js). Abram Dec 22 2026: the customer's own
// emails and texts show on the CRM timeline. The phone feed stores event_type as an integer
// (1 = text, 200 = call); these tests pin the labels on rows shaped like the real ones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { commsKind, commsEvent, followUpEvent, isThreadLogRow, CONVERSATION_TYPES } from '../lib/customerTimelineEvents.js';

test('event_type 1 is a text, 200 is a call (integer or string)', () => {
  assert.equal(commsKind({ event_type: 1, event_subtype: '0' }), 'text');
  assert.equal(commsKind({ event_type: '1', event_subtype: '0' }), 'text');
  assert.equal(commsKind({ event_type: 200, event_subtype: 'Call' }), 'call');
  assert.equal(commsKind({ event_type: 'sms' }), 'text');
  assert.equal(commsKind({}), 'call');
});

test('a text reads as a text, with its words, in both directions', () => {
  const inb = commsEvent({ event_type: 1, event_subtype: '0', direction: 'Inbound', transcription: 'Is the oak in stock?' });
  assert.deepEqual(inb, { kind: 'text', title: 'Text from customer', detail: 'Is the oak in stock?' });
  const out = commsEvent({ event_type: 1, event_subtype: '0', direction: 'Outbound', transcription: 'Yes, 40 boxes.' });
  assert.equal(out.title, 'Text sent');
  assert.equal(out.kind, 'text');
});

test('calls: missed, voicemail, summary before transcript', () => {
  assert.equal(commsEvent({ event_type: 200, direction: 'Inbound', is_missed: true }).title, 'Missed call');
  assert.equal(commsEvent({ event_type: 200, direction: 'Inbound', is_voicemail: true }).title, 'Voicemail');
  assert.equal(commsEvent({ event_type: 200, direction: 'Outbound' }).title, 'Call placed');
  const c = commsEvent({ event_type: 200, direction: 'Inbound', call_summary: 'Asked for a stair quote.', transcription: 'long words' });
  assert.equal(c.title, 'Call from customer');
  assert.equal(c.detail, 'Asked for a stair quote.');
  assert.equal(commsEvent({ event_type: 200, direction: 'Inbound' }).detail, null);
});

test('a long text is clipped, never dropped', () => {
  const d = commsEvent({ event_type: 1, direction: 'Inbound', transcription: 'x'.repeat(900) }).detail;
  assert.equal(d.length, 600);
});

test('follow-up rows: CRM email, automatic email, logged call, thread log row left out', () => {
  const crm = followUpEvent({ method: 'email', template: 'quote_followup', sent_by: 'admin', subject: 'Your BBS Flooring quote', recipient_email: 'a@b.ca' });
  assert.equal(crm.type, 'email');
  assert.equal(crm.title, 'Email sent (CRM) — Your BBS Flooring quote');
  assert.equal(crm.detail, 'Quote follow-up · to a@b.ca');
  const auto = followUpEvent({ method: 'email', template: 'quote_day7', sent_by: 'auto', subject: 'quote_day7' });
  assert.equal(auto.title, 'Email sent (automatic) — Quote follow-up, day 7');
  const call = followUpEvent({ method: 'call', notes: 'Left voicemail' });
  assert.deepEqual(call, { type: 'call', title: 'Call logged', detail: 'Left voicemail' });
  const thread = { method: 'email', subject: 'Re: quote', notes: "Sent from info@ inside the customer's email thread (not through the CRM composer)." };
  assert.equal(isThreadLogRow(thread), true);
  assert.equal(followUpEvent(thread), null);
});

test('conversation view keeps emails, texts, calls and notes', () => {
  assert.deepEqual(CONVERSATION_TYPES, ['email', 'text', 'call', 'note']);
});
