import { Suspense } from 'react';
import TradeActivateClient from '@/components/TradeActivateClient';

// Where the approval email's button lands. Turns trade on for the account the visitor signs in to.
export const metadata = {
  title: 'Turn On Your Trade Account',
  robots: { index: false, follow: false },
};

export default function TradeActivatePage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><div className="text-slate-600">Loading...</div></div>}>
      <TradeActivateClient />
    </Suspense>
  );
}
