'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { TRADE_ACTIVATE_KEY, postTradeActivation } from '@/lib/trade/activate-client';

const MESSAGES = {
  invalid_link: 'This link is not valid. Open the button in your approval email again.',
  not_approved: 'This trade account is not approved at the moment. Call (647) 428-1111 and we will sort it out.',
  already_used: 'This link has already turned on a different account. Call (647) 428-1111 if that was not you.',
  role: 'Trade could not be turned on for this account. Call (647) 428-1111.',
};

export default function TradeActivateClient() {
  const params = useSearchParams();
  const a = params.get('a') || '';
  const t = params.get('t') || '';
  const { user, isAuthenticated, isLoadingAuth } = useAuth();
  const [state, setState] = useState('idle'); // idle | busy | done | error
  const [error, setError] = useState('');

  // Signed out: remember the link on this device, so the account page finishes the job after
  // sign-up + email confirmation (those end on /account, not here).
  useEffect(() => {
    if (isLoadingAuth || isAuthenticated || !a || !t) return;
    try { localStorage.setItem(TRADE_ACTIVATE_KEY, JSON.stringify({ a, t })); } catch { /* private mode */ }
  }, [isLoadingAuth, isAuthenticated, a, t]);

  const activate = async () => {
    setState('busy');
    setError('');
    const result = await postTradeActivation({ a, t });
    if (result.ok) {
      try { localStorage.removeItem(TRADE_ACTIVATE_KEY); } catch { /* ignore */ }
      setState('done');
    } else {
      setError(MESSAGES[result.error] || 'That did not go through. Try again, or call (647) 428-1111.');
      setState('error');
    }
  };

  const here = `/trade/activate?a=${encodeURIComponent(a)}&t=${encodeURIComponent(t)}`;

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">Turn on your trade account</h1>

          {(!a || !t) && <p className="text-slate-600 mt-3">{MESSAGES.invalid_link}</p>}

          {a && t && isLoadingAuth && (
            <div className="mt-6 w-8 h-8 border-4 border-amber-400 border-t-transparent rounded-full animate-spin" />
          )}

          {a && t && !isLoadingAuth && state === 'done' && (
            <>
              <p className="text-green-700 font-semibold mt-3">Trade is on for {user?.email}.</p>
              <p className="text-slate-600 mt-2">
                Your trade price now shows on our regular-price floors while you are signed in, and it is the price you pay at checkout. Sale and clearance floors are already at their lowest price.
              </p>
              <Link href="/account" className="inline-block mt-5 bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold px-6 py-3 rounded-xl">Go to my account</Link>
            </>
          )}

          {a && t && !isLoadingAuth && state !== 'done' && isAuthenticated && (
            <>
              <p className="text-slate-600 mt-3">
                You are signed in as <strong>{user?.email}</strong>. Trade will be turned on for this account.
              </p>
              <Button
                onClick={activate}
                disabled={state === 'busy'}
                className="mt-5 w-full bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold py-6 text-base rounded-xl"
              >
                {state === 'busy' ? 'Turning it on...' : 'Turn on trade for this account'}
              </Button>
              {error && <p className="mt-4 text-sm font-medium text-red-700">{error}</p>}
            </>
          )}

          {a && t && !isLoadingAuth && state !== 'done' && !isAuthenticated && (
            <>
              <p className="text-slate-600 mt-3">
                Your application is approved. Sign in, or create your free account, and trade turns on for that account.
              </p>
              <div className="grid sm:grid-cols-2 gap-3 mt-5">
                <Link href={`/login?redirect=${encodeURIComponent(here)}`} className="text-center bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold px-6 py-3 rounded-xl">Sign in</Link>
                <Link href="/signup" className="text-center border border-slate-300 hover:bg-slate-50 text-slate-800 font-bold px-6 py-3 rounded-xl">Create a free account</Link>
              </div>
              <p className="text-sm text-slate-500 mt-4">
                New account: after you confirm your email, trade turns on by itself on this device. On another device, open the button in your approval email again.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
