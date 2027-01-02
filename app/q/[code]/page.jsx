import Link from 'next/link';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { PHONE_DISPLAY, callUrl } from '@/lib/contact';
import { publicLink } from '@/lib/price-link/core';
import { loadPriceLink, noteOpened } from '@/lib/price-link/handlers';
import PriceLinkClient from '@/components/PriceLinkClient';

// Where a price link lands: the price Abram set for this customer, and one button to check out
// at it. Private (the code is the key), never indexed, never cached.
export const metadata = {
  title: 'Your price from BBS Flooring',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

const money = (n) => `C$${Number(n).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Shell({ children }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-xl mx-auto px-4 py-8 sm:py-12">{children}</div>
    </div>
  );
}

function CallUs({ lead = 'Questions?' }) {
  // A lead that ends in a comma runs on into the sentence: 'For a current price, call or text us'.
  const verb = /,\s*$/.test(lead) ? 'call' : 'Call';
  return (
    <p className="text-slate-600 mt-6 text-base">
      {lead} {verb} or text us at{' '}
      <a href={callUrl()} className="font-semibold text-amber-800 underline whitespace-nowrap">{PHONE_DISPLAY}</a>.
    </p>
  );
}

function Lines({ link }) {
  return (
    <ul className="mt-5 space-y-3" data-price-link-lines>
      {link.lines.map((l) => (
        <li key={`${l.product_id}|${l.sku}`} className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-slate-100 flex-shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={l.image_url || '/images/product-placeholder.svg'} alt={l.product_name} className="w-full h-full object-cover" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-slate-800">{l.product_name}</div>
            {l.variant_label && <div className="text-sm text-slate-700 mt-0.5">{l.variant_label}</div>}
            <div className="text-sm text-slate-600 mt-1">{l.boxes} {l.boxes === 1 ? 'box' : 'boxes'} · {Number(l.sqft).toFixed(2)} sq ft</div>
            <div className="mt-1 flex items-baseline justify-between gap-3">
              <span className="flex flex-wrap items-baseline gap-x-2 text-base text-slate-900">
                <span className="whitespace-nowrap"><span className="font-extrabold">{money(l.price_per_sqft)}</span> / sq ft</span>
                {l.regular_price != null && <span className="whitespace-nowrap text-sm text-slate-500 line-through">{money(l.regular_price)}</span>}
              </span>
              <span className="whitespace-nowrap font-extrabold text-slate-900">{money(l.line_total)}</span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function PriceLinkPage({ params }) {
  const { code } = await params;
  const sb = getSupabaseAdminClient();
  let loaded = { link: null, state: 'not_found', resume: null };
  try { loaded = await loadPriceLink(sb, code); } catch (e) { console.error('[PriceLink] page load failed:', e?.message); }

  if (!loaded.link) {
    return (
      <Shell>
        <h1 className="text-2xl font-bold text-slate-800">We could not find this price link</h1>
        <p className="text-slate-600 mt-2 text-base">Check that the whole link was copied, or ask us to send it again.</p>
        <CallUs lead="Need a hand?" />
      </Shell>
    );
  }

  const link = publicLink(loaded.link, loaded);
  if (link.state === 'open') await noteOpened(sb, loaded.link);
  const hello = link.first_name ? `${link.first_name}, here is your price` : 'Here is your price';

  if (link.state === 'ordered') {
    return (
      <Shell>
        <h1 className="text-2xl font-bold text-slate-800">This price was used on your order</h1>
        <p className="text-slate-600 mt-2 text-base">
          {link.order_number ? <>Order <span className="font-semibold text-slate-800">{link.order_number}</span> was placed at this price. </> : 'An order was placed at this price. '}
          Your confirmation email has the details.
        </p>
        <CallUs lead="Questions about your order?" />
      </Shell>
    );
  }

  if (link.state === 'expired' || link.state === 'cancelled') {
    return (
      <Shell>
        <h1 className="text-2xl font-bold text-slate-800">
          {link.state === 'expired' ? `This price ended on ${link.held_label}` : 'This price link is no longer active'}
        </h1>
        <p className="text-slate-600 mt-2 text-base">We are happy to look at it again for you.</p>
        <CallUs lead="For a current price," />
        {link.lines[0]?.slug && (
          <p className="mt-4"><Link href={`/products/${link.lines[0].slug}`} className="font-semibold text-amber-800 underline">See the floor on our site</Link></p>
        )}
      </Shell>
    );
  }

  return (
    <Shell>
      <p className="text-sm font-semibold uppercase tracking-wide text-amber-800">BBS Flooring</p>
      <h1 className="text-2xl sm:text-3xl font-bold text-slate-800 mt-1">{hello}</h1>
      <p className="text-slate-600 mt-2 text-base">
        Held for you to <span className="font-semibold text-slate-800">{link.held_label}</span>, while stock lasts.
      </p>
      <Lines link={link} />
      <div className="mt-4 flex items-baseline justify-between text-base">
        <span className="text-slate-600">Subtotal</span>
        <span className="text-xl font-extrabold text-slate-900">{money(link.subtotal)}</span>
      </div>
      <p className="text-sm text-slate-500 mt-1">HST and your choice of delivery or warehouse pickup are added at checkout.</p>
      <PriceLinkClient code={code} resumeOrder={link.resume_order} resumeKey={link.resume_key} />
      <p className="text-sm text-slate-500 mt-4">
        This price is for the quantity shown. Need more or less? Tell us and we will update it.
      </p>
      <CallUs />
    </Shell>
  );
}
