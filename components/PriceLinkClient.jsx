'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Loader2, Lock } from 'lucide-react';
import { PRICE_LINK_KEY } from '@/lib/price-link/use-price-link';
import { resumePath } from '@/lib/order-link-address';

// The button on a price link page (app/q/[code]). It puts the quoted lines in this browser's cart
// and remembers the link's code, which checkout posts with the order. The price itself is billed
// from the server's copy of the link, not from the cart.
export default function PriceLinkClient({ code, resumeOrder, resumeKey }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const addToCart = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      let sessionId = localStorage.getItem('bbs_session_id');
      if (!sessionId) {
        sessionId = 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        localStorage.setItem('bbs_session_id', sessionId);
      }
      const res = await fetch(`/api/price-link/${encodeURIComponent(code)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        if (res.status === 409) { window.location.reload(); return; } // the page then says why
        throw new Error(data.error || 'Something went wrong. Please try again.');
      }
      localStorage.setItem(PRICE_LINK_KEY, code);
      window.dispatchEvent(new Event('cartUpdated'));
      window.location.href = '/cart';
    } catch (e) {
      setError(e?.message || 'Something went wrong. Please try again.');
      setBusy(false);
    }
  };

  return (
    <div className="mt-6">
      {resumeOrder && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-base text-slate-800" data-price-link-resume>
          <div className="font-semibold">You started order {resumeOrder} at this price.</div>
          <a href={resumePath(resumeOrder, resumeKey)} className="mt-1 inline-block font-semibold text-amber-800 underline">Finish paying for it</a>
          <span className="text-slate-600">, or start again below.</span>
        </div>
      )}
      <Button onClick={addToCart} disabled={busy} className="w-full h-14 text-lg font-bold bg-amber-600 hover:bg-amber-700 text-white" data-price-link-cta>
        {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Lock className="w-5 h-5 mr-2" />Check out at this price</>}
      </Button>
      {error && <p className="mt-2 text-base text-red-700" role="alert">{error}</p>}
      <p className="mt-2 text-sm text-slate-500 text-center">Next: your cart, then delivery or pickup, then payment.</p>
    </div>
  );
}
