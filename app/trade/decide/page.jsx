import { getSupabaseAdminClient } from '@/lib/supabase';
import { verifyTradeToken, isUuid } from '@/lib/trade/application';
import TradeDecideClient from '@/components/TradeDecideClient';

// Abram's review page for one trade application. Reached only through the signed link in his
// Telegram alert. Opening it changes nothing: the decision is the button (a POST).
export const metadata = {
  title: 'Trade application',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

const FIELDS = 'id, created_at, email, contact_name, phone, company_name, trade_type, monthly_volume, hst_number, message, user_id, status, decided_at, activated_at';

function Shell({ children }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-xl mx-auto px-4 py-10">{children}</div>
    </div>
  );
}

export default async function TradeDecidePage({ searchParams }) {
  const sp = (await searchParams) || {};
  const id = typeof sp.a === 'string' ? sp.a : '';
  const token = typeof sp.t === 'string' ? sp.t : '';

  if (!isUuid(id) || !verifyTradeToken('decide', id, token)) {
    return (
      <Shell>
        <h1 className="text-2xl font-bold text-slate-800">This link is not valid</h1>
        <p className="text-slate-600 mt-2">Open the Review button on the Telegram alert again, or use Admin, Customers.</p>
      </Shell>
    );
  }

  const { data: app } = await getSupabaseAdminClient().from('trade_applications').select(FIELDS).eq('id', id).maybeSingle();
  if (!app) {
    return (
      <Shell>
        <h1 className="text-2xl font-bold text-slate-800">Application not found</h1>
        <p className="text-slate-600 mt-2">It may have been removed.</p>
      </Shell>
    );
  }

  return (
    <Shell>
      <TradeDecideClient app={app} token={token} />
    </Shell>
  );
}
