export const metadata = {
  title: 'Return Policy',
  description: 'BBS Flooring return, exchange and deposit policy: 14-day returns with conditions, and a 50% deposit that holds your order to your installation, delivery or pickup date.',
};

export default function ReturnPolicy() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <div className="animate-fade-in-up">
        <h1 className="text-4xl font-bold text-slate-800 mb-4">Return Policy</h1>
        <p className="text-slate-600 mb-8">BBS Flooring – Markham, Toronto & Durham</p>

        <div className="prose prose-slate max-w-none space-y-6">
          <p>
            At BBS Flooring, we want you to be satisfied with your purchase. Please read our return policy below:
          </p>

          <section>
            <h2 className="text-2xl font-bold text-slate-800 mt-8 mb-4">Returns</h2>
            <ul className="list-disc ml-6 space-y-2">
              <li>Returns are accepted within 14 days of purchase and are subject to a 25% restocking fee.</li>
              <li>No returns are accepted after 14 days from purchase.</li>
              <li>All returned items must be unused, in their original packaging, and in original color/condition.</li>
              <li>Returns will not be accepted for any materials that have been installed or cut.</li>
              <li>Restocking fees may be waived in the event of documented manufacturer defects or shipping damage.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-bold text-slate-800 mt-8 mb-4">Exchanges</h2>
            <p>Exchanges are subject to the same 14-day window and 25% restocking fee. All items must be unused, in original packaging, and in original color/condition.</p>
          </section>

          {/* Deposit rule = Abram, Dec 24 2026 (msgs 40817 to 40850): 50% flat, held to the job date,
              72 h cancel line, final once it leaves the warehouse except wrong / damaged, custom colour
              or gloss not refundable, balance before it leaves (material) or on completion (install).
              The deposit, hold and balance parts are quoted in components/ClearanceClient.jsx and
              data/flooringCostGuideFaq.js: change all three together. Those two sales answers do NOT
              carry the cancel / refund line, on purpose (Abram, Dec 24 2026: terms for cancelling live
              on this page only, never in a selling answer). */}
          <section id="deposits" className="scroll-mt-[calc(var(--header-h)+1.5rem)]">
            <h2 className="text-2xl font-bold text-slate-800 mt-8 mb-4">Deposits and Order Holds</h2>
            <ul className="list-disc ml-6 space-y-2">
              <li>A 50% deposit holds your order until your installation, delivery or pickup date.</li>
              <li>Cancel at least 72 hours before that date, before your order leaves our warehouse, and your deposit is refunded in full.</li>
              <li>Once your order has left the warehouse it is final and can no longer be cancelled, unless the product is wrong or damaged. Any return after that point follows the Returns terms above.</li>
              <li>Custom colour or custom gloss orders are made for you and are not refundable once the order is placed.</li>
              <li>Balance: a material-only order is paid in full before it leaves the warehouse. For installations, the balance is due on completion.</li>
              <li>Deposits are for orders placed in store, by phone or from a written estimate. Orders placed through our website checkout are paid in full or with Pay monthly.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-bold text-slate-800 mt-8 mb-4">How to Initiate a Return or Exchange</h2>
            <p>
              Please contact us at{' '}
              <a href="mailto:info@bbsflooring.ca" className="text-amber-600 hover:underline">
                info@bbsflooring.ca
              </a>
              {' '}or call{' '}
              <a href="tel:6474281111" className="text-amber-600 hover:underline">
                647-428-1111
              </a>
              {' '}to initiate your return or exchange. Proof of purchase is required.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-bold text-slate-800 mt-8 mb-4">Additional Notes</h2>
            <ul className="list-disc ml-6 space-y-2">
              <li>Customers are responsible for checking materials upon receipt.</li>
              <li>Custom colour or custom gloss products may not be eligible for return.</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
