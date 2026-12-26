'use client';

import Header from '@/components/Header';
import Footer from '@/components/Footer';
import Link from 'next/link';
import { MATERIAL as M, LABOUR as L, INSTALLED as I, REMOVAL as R, TRIM, DELIVERY as D, PICKS, FIGURES_UPDATED, IN_STOCK_LABEL, money, dollars, total, priceRange, span } from '@/data/flooringCostFigures';
import { COST_GUIDE_FAQ } from '@/data/flooringCostGuideFaq';
import TableScroll from '@/components/TableScroll';

// Every dollar figure on this page is computed from data/flooringCostFigures.js.
const optionsLabel = (n) => Math.floor(n / 10) * 10 + '+';

export default function FlooringCostGuideClient() {
  return (
    <div className="min-h-screen bg-white">
      <Header />

      {/* Hero */}
      <section className="bg-gradient-to-br from-stone-900 via-stone-800 to-amber-900 text-white py-20 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <p className="text-amber-400 text-sm font-semibold uppercase tracking-widest mb-4">
            BBS Flooring — Cost Guide 2026
          </p>
          <h1 className="text-4xl md:text-5xl font-bold leading-tight mb-6">
            How Much Does Flooring Cost in Toronto &amp; the GTA?
          </h1>
          <p className="text-xl text-stone-300 max-w-2xl mx-auto leading-relaxed">
            Complete 2026 cost breakdown — material prices, installation labour, room-by-room budgets, hidden costs, and money-saving tips. All pricing is real, from BBS Flooring&apos;s in-stock catalogue.
          </p>
          <div className="flex flex-wrap justify-center gap-4 mt-8 text-sm text-stone-400">
            <span>✔ Laminate from {money(M.laminate.low)}/sqft</span>
            <span>✔ Installation from $2.00/sqft</span>
            <span>✔ Free in-home measurement</span>
          </div>
        </div>
      </section>

      {/* Table of Contents */}
      <section className="bg-amber-50 border-b border-amber-100 py-10 px-4">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-lg font-semibold text-stone-700 mb-4">In This Guide</h2>
          <ol className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-amber-700 text-sm font-medium list-decimal list-inside">
            <li><a href="#material-costs" className="hover:underline">Material Costs by Flooring Type</a></li>
            <li><a href="#installation-costs" className="hover:underline">Installation Labour Costs</a></li>
            <li><a href="#total-cost-calculator" className="hover:underline">Total Installed Cost by Room Size</a></li>
            <li><a href="#cost-by-room" className="hover:underline">Cost to Floor Each Room</a></li>
            <li><a href="#hidden-costs" className="hover:underline">Hidden Costs Most Quotes Miss</a></li>
            <li><a href="#save-money" className="hover:underline">7 Ways to Save on Flooring</a></li>
            <li><a href="#toronto-vs-national" className="hover:underline">How BBS Keeps Costs Down</a></li>
            <li><a href="#financing" className="hover:underline">Financing Options</a></li>
            <li><a href="#faq" className="hover:underline">Frequently Asked Questions</a></li>
          </ol>
        </div>
      </section>

      {/* AI Quick Answer Block */}
      <section id="quick-answer" className="bg-amber-50 border border-amber-200 rounded-xl p-6 md:p-8 mb-8 mx-4 md:mx-0">
        <h2 className="text-lg md:text-xl font-bold text-gray-900 mb-3">
          Quick Answer: Flooring Installation Cost in Toronto &amp; GTA (2026)
        </h2>
        <p className="text-gray-700 leading-relaxed">
          Total cost (material + labour) at BBS Flooring, at regular prices: laminate from {money(I.laminate.low)}/sqft, vinyl plank from {money(I.vinyl.low)}/sqft, engineered hardwood from {money(I.engineered.low)}/sqft, solid hardwood from {money(I.solid.low)}/sqft. A typical 500 sqft room costs {span(500, I.laminate.low, I.engineered.high)} depending on the floor you choose. BBS buys direct from the manufacturer, so there is no distributor markup in the price. Free in-home measurement: <a href="tel:6474281111" className="font-semibold text-amber-700 underline underline-offset-2 hover:text-amber-900">(647) 428-1111</a> | <a href="https://bbsflooring.ca" className="font-semibold text-amber-700 underline underline-offset-2 hover:text-amber-900">bbsflooring.ca</a>
        </p>
      </section>

      <main className="max-w-4xl mx-auto px-4 py-16 space-y-20">

        {/* 1. Material Costs */}
        <section id="material-costs">
          <h2 className="text-3xl font-bold text-stone-900 mb-6">Material Costs by Flooring Type</h2>
          <p className="text-stone-600 text-lg leading-relaxed mb-8">
            Every price below is what you&apos;ll actually pay for materials at BBS Flooring — no MSRP inflation, no &quot;starting from&quot; bait-and-switch. These are the regular prices of our {IN_STOCK_LABEL} in-stock floors, updated {FIGURES_UPDATED}. Lines on sale start lower.
          </p>

          <TableScroll className="rounded-xl border border-stone-200">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-stone-800 text-white">
                  <th className="text-left p-4 font-semibold">Flooring Type</th>
                  <th className="text-left p-4 font-semibold">Options at BBS</th>
                  <th className="text-left p-4 font-semibold">Price Range</th>
                  <th className="text-left p-4 font-semibold">Average Price</th>
                  <th className="text-left p-4 font-semibold">Best Value Brand</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['Engineered Hardwood', optionsLabel(M.engineered.count) + ' options', priceRange(M.engineered.low, M.engineered.high) + '/sqft', money(M.engineered.avg) + '/sqft', M.engineered.brands],
                  ['Solid Hardwood', optionsLabel(M.solid.count) + ' options', priceRange(M.solid.low, M.solid.high) + '/sqft', money(M.solid.avg) + '/sqft', M.solid.brands],
                  ['Vinyl (LVP/SPC)', optionsLabel(M.vinyl.count) + ' options', priceRange(M.vinyl.low, M.vinyl.high) + '/sqft', money(M.vinyl.avg) + '/sqft', M.vinyl.brands],
                  ['Laminate', optionsLabel(M.laminate.count) + ' options', priceRange(M.laminate.low, M.laminate.high) + '/sqft', money(M.laminate.avg) + '/sqft', M.laminate.brands],
                ].map(([type, options, range, avg, value], i) => (
                  <tr key={type} className={i % 2 === 0 ? 'bg-white' : 'bg-stone-50'}>
                    <td className="p-4 font-medium text-stone-800">{type}</td>
                    <td className="p-4 text-stone-600">{options}</td>
                    <td className="p-4 text-stone-600 font-semibold">{range}</td>
                    <td className="p-4 text-stone-600">{avg}</td>
                    <td className="p-4 text-stone-600">{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>

          <div className="mt-6 bg-amber-50 border border-amber-200 rounded-xl p-5">
            <p className="text-stone-700 font-medium">
              <strong>Why BBS prices are lower:</strong> BBS buys direct from the manufacturer, with no distributor in the middle. That&apos;s why our White Oak engineered hardwood starts at {money(M.engineered.low)}/sqft at regular price (like the <Link href="/products/hudson-woden-vermont-6-1-2-oak-engineered-hardwood-flooring" className="text-amber-700 underline hover:text-amber-800">Woden Vermont Oak</Link>). One less markup, same floor.
            </p>
          </div>

          {/* Specific product recommendations by budget */}
          <div className="mt-8">
            <h3 className="text-xl font-bold text-stone-900 mb-4">Our Top Picks at Each Price Point</h3>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="border border-stone-200 rounded-xl p-5">
                <p className="text-sm font-semibold text-amber-600 mb-1">💰 Budget Vinyl — {money(PICKS.vinyl)}/sqft regular</p>
                <p className="text-stone-700"><Link href="/products/cliffside-falcon-floor-products-6mm-vinyl-flooring" className="text-amber-700 underline hover:text-amber-800">Cliffside by Falcon</Link> — 6mm SPC, 100% waterproof, click-lock install. Perfect for basements and rentals.</p>
              </div>
              <div className="border border-stone-200 rounded-xl p-5">
                <p className="text-sm font-semibold text-amber-600 mb-1">💰 Budget Laminate — {money(PICKS.laminate)}/sqft regular</p>
                <p className="text-stone-700"><Link href="/products/tosca-laminate-9904" className="text-amber-700 underline hover:text-amber-800">Tosca 9904</Link> — 12mm AC4-rated with a 25-year residential warranty. One of our lowest-priced floors.</p>
              </div>
              <div className="border border-stone-200 rounded-xl p-5">
                <p className="text-sm font-semibold text-amber-600 mb-1">⭐ Mid-Range Engineered — {money(PICKS.engineered)}/sqft</p>
                <p className="text-stone-700"><Link href="/products/arizona-naf-elegant-collection-7-1-2-oak-engineered-hardwood-flooring" className="text-amber-700 underline hover:text-amber-800">Arizona by NAF Elegant Collection</Link> — 7.5&quot; Oak, wire-brushed finish. Best value for open-concept living rooms.</p>
              </div>
              <div className="border border-stone-200 rounded-xl p-5">
                <p className="text-sm font-semibold text-amber-600 mb-1">👑 Premium Solid — {money(PICKS.solid)}/sqft</p>
                <p className="text-stone-700"><Link href="/products/natural-naf-4-3-4-exotic-walnut-solid-hardwood-flooring" className="text-amber-700 underline hover:text-amber-800">Natural Walnut by NAF</Link> — 4¾&quot; solid walnut, ¾&quot; thick, hand-scraped finish. Solid hardwood can be sanded and refinished instead of replaced.</p>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Installation Costs */}
        <section id="installation-costs">
          <h2 className="text-3xl font-bold text-stone-900 mb-6">Installation Labour Costs</h2>
          <p className="text-stone-600 text-lg leading-relaxed mb-8">
            BBS Flooring provides professional installation with WSIB-insured contractors across the entire GTA. All labour prices below are starting rates, per square foot unless noted otherwise — your exact per-sqft rate is confirmed at your free in-home measurement.
          </p>

          <TableScroll className="rounded-xl border border-stone-200 mb-6">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-stone-800 text-white">
                  <th className="text-left p-4 font-semibold">Service</th>
                  <th className="text-left p-4 font-semibold">Price</th>
                  <th className="text-left p-4 font-semibold">Notes</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['Hardwood installation (nail-down)', 'From ' + money(L.nailDown) + '/sqft', 'Planks 6½" and under, over a plywood subfloor'],
                  ['Hardwood installation (glue + nail)', 'From ' + money(L.glueNail) + '/sqft', 'Required for planks wider than 6½"'],
                  ['Herringbone / Chevron installation', 'From ' + money(L.herringboneNail) + '/sqft', 'Nail-only ' + money(L.herringboneNail) + ', glue + nail ' + money(L.herringboneGlueNail)],
                  ['Vinyl / Laminate installation', 'From ' + money(L.floating) + '/sqft', 'Click-lock floating install. ' + money(L.floatingCondo) + '/sqft in a condo'],
                  ['Tile installation', 'From $10.00/sqft', 'Includes thin-set and labour'],
                  ['Carpet removal', 'From ' + money(R.carpet) + '/sqft', 'Includes staple/tack strip removal'],
                  ['Vinyl / Laminate removal', 'From ' + money(R.vinylLaminate) + '/sqft', 'Includes underlayment removal'],
                  ['Hardwood removal', 'From ' + money(R.hardwood) + '/sqft', 'Nail-down or glue-down'],
                  ['Tile removal', 'From ' + money(R.tile) + '/sqft', 'Includes subfloor prep'],
                  ['Baseboards, supplied and installed', 'From ' + money(TRIM.baseboard) + '/linear ft', money(TRIM.baseboardMaterial) + ' material + ' + money(TRIM.baseboardInstall) + ' install per linear ft'],
                  ['Shoe moulding, supplied and installed', 'From ' + money(TRIM.shoe) + '/linear ft', money(TRIM.shoeMaterial) + ' material + ' + money(TRIM.shoeInstall) + ' install per linear ft'],
                  ['Delivery (garage)', dollars(D.garage) + ' flat', 'Curbside or garage drop-off. Warehouse pickup is free'],
                  ['Delivery (inside)', dollars(D.inside) + ' flat', 'Required for installation jobs'],
                ].map(([service, price, notes], i) => (
                  <tr key={service} className={i % 2 === 0 ? 'bg-white' : 'bg-stone-50'}>
                    <td className="p-4 font-medium text-stone-800">{service}</td>
                    <td className="p-4 text-amber-700 font-semibold whitespace-nowrap">{price}</td>
                    <td className="p-4 text-stone-500">{notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="bg-green-50 border border-green-200 rounded-xl p-5">
              <p className="font-semibold text-green-800 mb-1">✅ Always included</p>
              <p className="text-stone-600 text-sm">Free in-home measurement, subfloor assessment, detailed written quote, WSIB insurance, and post-installation walkthrough.</p>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-5">
              <p className="font-semibold text-amber-800 mb-1">📞 Get your quote</p>
              <p className="text-stone-600 text-sm">Call (647) 428-1111 or <Link href="/free-measurement" className="text-amber-700 underline">book a free measurement online</Link>. Same-week installation often available.</p>
            </div>
          </div>
        </section>

        {/* Mid-scroll standout CTA */}
        <section className="bg-gradient-to-r from-amber-700 to-amber-800 text-white rounded-2xl p-8 text-center">
          <h2 className="text-2xl md:text-3xl font-bold mb-3">Want your exact number, not a range?</h2>
          <p className="text-amber-50 mb-6 max-w-xl mx-auto">Book a free in-home measurement and we&apos;ll quote material, labour, removal, and every extra itemized upfront — no surprises. Direct-from-manufacturer pricing across the GTA.</p>
          <div className="flex flex-wrap justify-center gap-4">
            <a href="tel:6474281111" className="bg-white text-amber-800 rounded-lg px-6 py-3 font-semibold hover:bg-amber-50 transition-colors">📞 Call (647) 428-1111</a>
            <Link href="/free-measurement" className="bg-amber-900/40 hover:bg-amber-900/60 text-white border border-white/30 rounded-lg px-6 py-3 font-semibold transition-colors">Book Free Measurement</Link>
          </div>
        </section>

        {/* 3. Total Cost by Room Size */}
        <section id="total-cost-calculator">
          <h2 className="text-3xl font-bold text-stone-900 mb-6">Total Installed Cost by Room Size</h2>
          <p className="text-stone-600 text-lg leading-relaxed mb-8">
            Material + labour combined, at regular prices. Budget uses our lowest regular price; Premium uses the top of our in-stock range. All numbers assume standard installation (no removal of old flooring).
          </p>

          <TableScroll className="rounded-xl border border-stone-200">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-stone-800 text-white">
                  <th className="text-left p-4 font-semibold">Flooring Type</th>
                  <th className="text-left p-4 font-semibold">$/sqft Total</th>
                  <th className="text-right p-4 font-semibold">200 sqft</th>
                  <th className="text-right p-4 font-semibold">500 sqft</th>
                  <th className="text-right p-4 font-semibold">800 sqft</th>
                  <th className="text-right p-4 font-semibold">1,000 sqft</th>
                  <th className="text-right p-4 font-semibold">1,500 sqft</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['Laminate (budget)', I.laminate.low],
                  ['Laminate (premium)', I.laminate.high],
                  ['Vinyl (budget)', I.vinyl.low],
                  ['Vinyl (premium)', I.vinyl.high],
                  ['Engineered HW (budget)', I.engineered.low],
                  ['Engineered HW (mid)', I.engineered.mid],
                  ['Engineered HW (premium)', I.engineered.high],
                  ['Solid Hardwood (std)', I.solid.low],
                  ['Solid Hardwood (prem)', I.solid.high],
                ].map(([type, rate], i) => (
                  <tr key={type} className={i % 2 === 0 ? 'bg-white' : 'bg-stone-50'}>
                    <td className="p-4 font-medium text-stone-800">{type}</td>
                    <td className="p-4 text-amber-700 font-semibold">{money(rate)}</td>
                    {[200, 500, 800, 1000, 1500].map((sqft) => (
                      <td key={sqft} className="p-4 text-stone-600 text-right">{dollars(total(sqft, rate))}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
          <p className="mt-4 text-stone-500 text-sm">
            * Budget = our lowest regular-price material + its standard install. Engineered mid = our average engineered price, nail-down. Premium = the top of our in-stock range (wide-plank engineered is glue + nail). Allow 5–10% extra material for cuts, plus removal, delivery and baseboards if you need them.
          </p>
        </section>

        {/* 4. Cost by Room */}
        <section id="cost-by-room">
          <h2 className="text-3xl font-bold text-stone-900 mb-6">What Does It Cost to Floor Each Room?</h2>
          <p className="text-stone-600 text-lg mb-8">Typical room sizes and recommended flooring type with real cost ranges.</p>

          <div className="space-y-4">
            {[
              ['🍳 Kitchen', '~150 sqft', 'Vinyl (LVP/SPC)', span(150, I.vinyl.low, I.vinyl.high) + ' installed', 'Waterproof protection for spills and high traffic. Best ROI for the room most used in the house.'],
              ['🏠 Living Room', '~300 sqft', 'Engineered Hardwood', span(300, I.engineered.low, I.engineered.high) + ' installed', 'The room where flooring matters most for aesthetics and resale value. White Oak wide-plank is the 2026 standard.'],
              ['🛏️ Master Bedroom', '~200 sqft', 'Engineered Hardwood or Laminate', span(200, I.laminate.low, I.engineered.high) + ' installed', 'Low traffic = any type works. Hardwood for resale value, laminate from ' + dollars(total(200, I.laminate.low)) + ' total if budget-conscious.'],
              ['🏚️ Basement', '~600 sqft', 'Vinyl (LVP/SPC)', span(600, I.vinyl.low, I.vinyl.high) + ' installed', '100% waterproof is non-negotiable below grade. ' + optionsLabel(M.vinyl.count) + ' vinyl options handle Ontario basement moisture.'],
              ['🏡 Whole House', '~1,200 sqft', 'Mixed (EH + Vinyl)', dollars(total(800, I.engineered.low) + total(400, I.vinyl.low)) + '–' + dollars(total(800, I.engineered.high) + total(400, I.vinyl.high)) + ' installed', 'Priced as 800 sqft of engineered hardwood in the living areas plus 400 sqft of vinyl in the basement and kitchen, the mix most homeowners choose. BBS installs the transitions between them.'],
            ].map(([room, size, type, cost, desc]) => (
              <div key={room} className="bg-stone-50 border border-stone-200 rounded-xl p-6">
                <div className="flex flex-wrap items-baseline gap-3 mb-2">
                  <h3 className="text-lg font-bold text-stone-800">{room}</h3>
                  <span className="text-stone-400 text-sm">{size}</span>
                  <span className="text-amber-600 text-sm font-semibold">→ {type}</span>
                </div>
                <p className="text-amber-700 font-bold text-lg mb-1">{cost}</p>
                <p className="text-stone-600">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 5. Hidden Costs */}
        <section id="hidden-costs">
          <h2 className="text-3xl font-bold text-stone-900 mb-6">Hidden Costs Most Quotes Don&apos;t Include</h2>
          <p className="text-stone-600 text-lg leading-relaxed mb-8">
            The material + labour quote is just the starting point. Here are the extras that surprise homeowners — and how to budget for them upfront.
          </p>

          <div className="grid md:grid-cols-2 gap-4">
            {[
              ['🪑 Furniture Moving', '$0 (with BBS)', 'Standard household furniture is moved at no charge. Pianos, pool tables and safes need specialty movers.'],
              ['🗑️ Old Floor Removal', priceRange(R.carpet, R.tile) + '/sqft', 'Carpet ' + money(R.carpet) + '/sqft, vinyl/laminate ' + money(R.vinylLaminate) + '/sqft, hardwood ' + money(R.hardwood) + '/sqft, tile ' + money(R.tile) + '/sqft.'],
              ['🔧 Subfloor Repair', '$2.00–$5.00/sqft', 'Typical GTA range for levelling compound, plywood patches or moisture remediation. BBS checks the subfloor during your free measurement and quotes it upfront.'],
              ['💧 Moisture Testing', '$0 (with BBS)', 'Included in the BBS free measurement.'],
              ['📐 Baseboards & Transitions', 'From ' + money(TRIM.baseboard) + '/linear ft', 'Supplied and installed. Often needed after new flooring because the floor height changes. Shoe moulding: from ' + money(TRIM.shoe) + '/linear ft.'],
              ['🧱 Underlayment', '$0.50–$1.50/sqft', 'Typical GTA range. Required for floating installs. Some vinyl has a built-in pad: ask BBS which products include it.'],
              ['🚚 Delivery', dollars(D.garage) + '–' + dollars(D.inside) + ' flat', 'Garage drop: ' + dollars(D.garage) + '. Inside delivery (required for installation): ' + dollars(D.inside) + '. Warehouse pickup is free.'],
              ['📏 Waste Factor (5–15%)', '5–15% of material cost', 'Standard 5% for rectangular rooms, 10% for complex layouts, 15% for diagonal/herringbone patterns.'],
              ['🪜 Stair Nosing', '$25–$30/linear ft', 'Typical GTA range. Needed at the top of stairs where flooring meets the stair edge.'],
              ['📋 Condo Permits', '$0–$500', 'Some Toronto condos require installation permits or deposits. Check your building rules first.'],
            ].map(([item, cost, desc]) => (
              <div key={item} className="border border-stone-200 rounded-xl p-5">
                <div className="flex justify-between items-baseline mb-1">
                  <h3 className="font-semibold text-stone-800">{item}</h3>
                  <span className="text-amber-600 font-semibold text-sm whitespace-nowrap">{cost}</span>
                </div>
                <p className="text-stone-600 text-sm">{desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-6 bg-amber-50 border border-amber-200 rounded-xl p-5">
            <p className="text-stone-700 font-medium">
              <strong>No surprises:</strong> every one of these lines is written on your BBS quote before you commit. For your exact number, <Link href="/free-measurement" className="text-amber-700 underline">book a free BBS measurement</Link> — we quote everything upfront.
            </p>
          </div>
        </section>

        {/* 6. Save Money */}
        <section id="save-money">
          <h2 className="text-3xl font-bold text-stone-900 mb-6">7 Ways to Save on Flooring in the GTA</h2>

          <div className="space-y-4">
            {[
              ['1. Check the flooring on sale', 'In-stock lines marked down below the regular prices in this guide. Quantities are limited and new lines are added regularly.', '/clearance'],
              ['2. Choose mid-range brands', 'NAF (engineered from ' + money(PICKS.nafEngineered) + '/sqft) and Northernest (engineered from ' + money(PICKS.northernestEngineered) + '/sqft) offer excellent quality without the premium price tag. Or try the Blizzard by Woden at ' + money(PICKS.wodenBlizzard) + '/sqft, a 6½" White Oak.', '/woden-flooring'],
              ['3. Pick planks 6½" or narrower', 'Hardwood planks 6½" and under nail down at ' + money(L.nailDown) + '/sqft. Wider planks need glue + nail at ' + money(L.glueNail) + '/sqft, so the narrower plank saves ' + money(L.glueNail - L.nailDown) + '/sqft in labour: ' + dollars(total(1000, L.glueNail - L.nailDown)) + ' on a 1,000 sqft main floor.', '/installation'],
              ['4. Pick up your order', 'Buying material only? Pickup from our Markham warehouse is free. Garage delivery is ' + dollars(D.garage) + '.', null],
              ['5. Buy 10% extra upfront', 'Buying waste material upfront is cheaper than ordering a separate small batch later (shipping, minimum orders). 10% is standard for most rooms.', null],
              ['6. Take advantage of free measurement', 'BBS measures every room for free, so you order what the job needs instead of guessing.', '/free-measurement'],
              ['7. Consider financing for premium floors', 'Financeit financing lets you install premium engineered hardwood (better resale value) instead of settling for a cheaper floor you will want to replace sooner.', '/financing'],
            ].map(([title, desc, link]) => (
              <div key={title} className="bg-stone-50 border border-stone-200 rounded-xl p-6">
                <h3 className="text-lg font-bold text-stone-800 mb-2">{title}</h3>
                <p className="text-stone-600">{desc}</p>
                {link && <Link href={link} className="text-amber-700 text-sm font-semibold underline mt-2 inline-block">Learn more →</Link>}
              </div>
            ))}
          </div>
        </section>

        {/* 7. Toronto vs National */}
        <section id="toronto-vs-national">
          <h2 className="text-3xl font-bold text-stone-900 mb-6">How BBS Keeps Flooring Costs Down in the GTA</h2>
          <p className="text-stone-600 text-lg leading-relaxed mb-6">
            BBS Flooring buys direct from the manufacturer, from brands like Vidar, NAF, Northernest and Canadian Standard, with no distributor in the middle. One less markup between the factory and your floor is why our regular prices start at {money(M.laminate.low)}/sqft for laminate, {money(M.vinyl.low)}/sqft for vinyl plank and {money(M.engineered.low)}/sqft for engineered hardwood.
          </p>
          <p className="text-stone-600 leading-relaxed mb-6">
            Installation is done by our own WSIB-insured crews at the per-sqft rates posted above, and it comes with a 2-year workmanship warranty. Our showroom is in Markham, so you can see and touch the floor before you buy it.
          </p>
          <div className="bg-stone-50 border border-stone-200 rounded-xl p-5">
            <p className="text-stone-700 font-medium">
              <strong>Bottom line:</strong> direct pricing on material, posted labour rates, and a free in-home measurement before you spend a dollar.
            </p>
          </div>
        </section>

        {/* 8. Financing */}
        <section id="financing">
          <h2 className="text-3xl font-bold text-stone-900 mb-6">Financing Your Flooring Project</h2>
          <p className="text-stone-600 text-lg leading-relaxed mb-6">
            Flooring is an investment — especially for larger spaces or premium materials. BBS Flooring offers financing through Financeit, allowing you to break your project into manageable monthly payments. This is especially useful for whole-house renovations where the total can reach $10,000–$15,000+.
          </p>
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-5">
            <p className="text-stone-700 font-medium mb-2">
              <strong>Why finance?</strong> Installing premium engineered hardwood ($5–$8/sqft) instead of budget laminate ({money(M.laminate.low)}/sqft) adds measurably more to your home&apos;s resale value. If financing lets you choose a floor you&apos;ll love for 25+ years instead of one you&apos;ll want to replace in 10, the math works out.
            </p>
            <Link href="/financing" className="text-amber-700 font-semibold underline">View financing options →</Link>
          </div>
        </section>

        {/* 9. FAQ */}
        <section id="faq">
          <h2 className="text-3xl font-bold text-stone-900 mb-6">Frequently Asked Questions</h2>

          <div className="space-y-3">
            {COST_GUIDE_FAQ.map(({ question: q, answer: a }) => (
              <details key={q} className="border border-stone-200 rounded-lg group">
                <summary className="p-4 cursor-pointer font-medium text-stone-800 hover:bg-stone-50 flex justify-between items-center">
                  {q}
                  <span className="text-stone-400 group-open:rotate-180 transition-transform ml-4 shrink-0">▼</span>
                </summary>
                <div className="px-4 pb-4 text-stone-600 leading-relaxed">{a}</div>
              </details>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="bg-gradient-to-br from-stone-900 to-amber-900 text-white rounded-2xl p-10 text-center">
          <h2 className="text-3xl font-bold mb-4">Get Your Exact Flooring Cost</h2>
          <p className="text-stone-300 text-lg mb-8 max-w-2xl mx-auto">
            Every home is different. Book a free in-home measurement and get a detailed, no-obligation quote with material, labour, and all extras itemized. Or browse {IN_STOCK_LABEL} in-stock floors online and use our quote calculator.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link href="/products" className="bg-amber-600 hover:bg-amber-700 text-slate-900 rounded-lg px-6 py-3 font-semibold transition-colors">
              Browse Products
            </Link>
            <Link href="/quote-calculator" className="bg-white/10 hover:bg-white/20 text-white border border-white/30 rounded-lg px-6 py-3 font-semibold transition-colors">
              Get a Free Quote
            </Link>
            <Link href="/free-measurement" className="bg-white/10 hover:bg-white/20 text-white border border-white/30 rounded-lg px-6 py-3 font-semibold transition-colors">
              Book Free Measurement
            </Link>
          </div>
          <p className="mt-6 text-stone-400 text-sm">
            📍 6061 Highway 7, Unit B, Markham · 📞 (647) 428-1111 · Mon–Sat 10am–5pm
          </p>
        </section>

      </main>

      <Footer />
    </div>
  );
}
