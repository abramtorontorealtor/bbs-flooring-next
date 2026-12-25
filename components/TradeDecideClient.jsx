'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';

const fmt = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  } catch { return ''; }
};

function Row({ label, children }) {
  if (!children) return null;
  return (
    <div className="flex gap-3 py-2 border-b border-slate-100 last:border-0">
      <dt className="w-28 flex-shrink-0 text-sm text-slate-500">{label}</dt>
      <dd className="text-sm text-slate-800 break-words min-w-0">{children}</dd>
    </div>
  );
}

/** One trade application + Approve / Decline. Used on /trade/decide (link token) only. */
export default function TradeDecideClient({ app, token }) {
  const [status, setStatus] = useState(app.status);
  const [busy, setBusy] = useState(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const decide = async (decision) => {
    setBusy(decision);
    setError('');
    try {
      const res = await fetch('/api/trade/decide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ a: app.id, t: token, decision }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || 'failed');
      setStatus(data.status);
      if (decision === 'declined') {
        setNote('Declined. Nothing was sent to the applicant.');
      } else if (data.already) {
        setNote('Already approved. No second email was sent.');
      } else if (data.emailed) {
        setNote(data.needs_activation
          ? `Approved. ${app.email} was emailed the link that turns trade on for their account.`
          : `Approved. Trade is on for the account they applied from, and ${app.email} was emailed.`);
      } else {
        setNote(`Approved, but the email to ${app.email} did NOT go out. Tell them yourself, or decline and approve again.`);
      }
    } catch {
      setError('That did not go through. Try again, or use Admin, Customers.');
    } finally {
      setBusy(null);
    }
  };

  const badge = {
    pending: 'bg-amber-100 text-amber-800',
    approved: 'bg-green-100 text-green-800',
    declined: 'bg-slate-200 text-slate-700',
  }[status] || 'bg-slate-100 text-slate-700';

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h1 className="text-2xl font-bold text-slate-800">Trade application</h1>
        <span className={`text-xs font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full ${badge}`}>{status}</span>
      </div>

      <dl>
        <Row label="Name">{app.contact_name}</Row>
        <Row label="Company">{app.company_name}</Row>
        <Row label="Email">{app.email}</Row>
        <Row label="Phone">{app.phone ? <a className="text-amber-700 underline" href={`tel:${app.phone}`}>{app.phone}</a> : null}</Row>
        <Row label="Trade">{app.trade_type}</Row>
        <Row label="Volume">{app.monthly_volume ? `${app.monthly_volume} projects a month` : null}</Row>
        <Row label="HST number">{app.hst_number}</Row>
        <Row label="Notes">{app.message}</Row>
        <Row label="Applied">{fmt(app.created_at)}</Row>
        <Row label="Account">{app.user_id ? 'Signed in when applying' : 'No account yet (was not signed in)'}</Row>
      </dl>

      <p className="text-sm text-slate-600 mt-5">
        {app.user_id
          ? 'Approve turns trade on for the account they applied from and emails them.'
          : 'Approve emails them a link. Trade turns on for the account they sign in to, or create, from that link.'}
        {' '}Decline sends nothing. Trade is a label for now: no price changes on the site.
      </p>

      <div className="grid grid-cols-2 gap-3 mt-4">
        <Button
          onClick={() => decide('approved')}
          disabled={!!busy || status === 'approved'}
          className="bg-green-600 hover:bg-green-700 text-white font-bold py-6 text-base"
        >
          {busy === 'approved' ? 'Approving...' : status === 'approved' ? 'Approved' : 'Approve'}
        </Button>
        <Button
          onClick={() => decide('declined')}
          disabled={!!busy || status === 'declined'}
          variant="outline"
          className="font-bold py-6 text-base"
        >
          {busy === 'declined' ? 'Declining...' : status === 'declined' ? 'Declined' : 'Decline'}
        </Button>
      </div>

      {note && <p className="mt-4 text-sm font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-3">{note}</p>}
      {error && <p className="mt-4 text-sm font-medium text-red-700">{error}</p>}
    </div>
  );
}
