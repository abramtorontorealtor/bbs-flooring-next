/**
 * brandPages.js — Content for all brand landing pages.
 * Each export is consumed by BrandLandingClient → AdLandingTemplate.
 *
 * Brand data is driven by real product inventory from BBS Flooring's database.
 * Content is original — written for Markham-area homeowners searching for these brands.
 */

const lc = (s) => (s || '').toLowerCase();
const has = (str, sub) => lc(str).includes(lc(sub));

// ══════════════════════════════════════════════════════════
// NAF FLOORING — 164 products (vinyl 69, EH 63, laminate 32)
// ══════════════════════════════════════════════════════════

export const nafFlooringData = {
  route: 'NafFlooring',
  title: 'NAF Flooring Review & Prices Markham | Canadian Brand, 30-Yr Warranty',
  description: 'Is NAF flooring good? Canadian company, 30-year residential warranty, AC5 laminate, 100% waterproof AquaPlus vinyl. 170+ products from $2.39/sqft at BBS Flooring Markham. Call (647) 428-1111.',
  h1: 'NAF Flooring — Vinyl, Hardwood & Laminate',
  subtitle: 'A Canadian company, backed by a 30-year residential warranty — 170+ NAF products in stock at our Markham showroom. Waterproof AquaPlus vinyl, engineered oak, and AC5-rated laminate. One trusted brand covers every room in your home.',
  parentPage: null,
  schemaType: 'product',
  content: [
    {
      heading: 'Is NAF Flooring Good? Why It\'s Worth It',
      body: `<p>NAF is one of the strongest all-round brands we carry — here's what sets it apart:</p>
<ul>
<li><strong>Canadian company</strong> — a Canadian-owned brand that specs and quality-controls its floors for Canadian climates.</li>
<li><strong>30-year residential warranty</strong> (5-year light commercial) — serious backing across the lineup.</li>
<li><strong>100% waterproof AquaPlus vinyl</strong> — SPC cores rated for basements, kitchens, and bathrooms with zero moisture worry.</li>
<li><strong>AC5 commercial-grade laminate</strong> — the toughest wear rating available, including the 14mm Waterproof PRO with attached underpad.</li>
<li><strong>One brand, every room</strong> — vinyl, engineered hardwood, and laminate under a single warranty contact instead of juggling three manufacturers.</li>
</ul>
<p>That last point matters more than it sounds: consistent quality standards floor to floor, and one number to call if anything ever goes wrong. All of it in stock at BBS Flooring right now.</p>`
    },
    {
      heading: 'NAF Vinyl Plank — 69 Options from $2.99/sqft',
      body: `<p>NAF's vinyl lineup ranges from <strong>5mm entry-level planks to 9mm premium SPC with 2mm cork underpad</strong>. Every option is 100% waterproof — basements, kitchens, bathrooms, no restrictions.</p>
<ul>
<li><strong>5mm w/ 1mm pad:</strong> Budget-friendly, ideal for rentals or quick renovations.</li>
<li><strong>6mm–7mm w/ underpad:</strong> The sweet spot — comfortable underfoot, hides minor subfloor imperfections.</li>
<li><strong>8mm–9mm w/ cork:</strong> Premium feel, sound dampening, condo board approved thickness.</li>
</ul>
<p>Prices run <strong>$2.99 to $4.29/sqft</strong> — significantly below what the big box stores charge for comparable thickness.</p>`
    },
    {
      heading: 'NAF Engineered Hardwood — 63 Options from $5.09/sqft',
      body: `<p>Oak, maple, hickory, and exotic walnut — NAF's engineered hardwood collection hits every aesthetic from modern minimalist to rustic farmhouse. Plank widths range from <strong>5" to 7½"</strong> with real wood wear layers.</p>
<p>Engineered construction means these are <strong>radiant heat compatible</strong> and more dimensionally stable than solid hardwood — critical in GTA homes where humidity swings from 20% in January to 80% in August.</p>`
    },
    {
      heading: 'NAF Laminate — 42 Options from $2.39/sqft',
      body: `<p>NAF's laminate lineup spans three tiers: <strong>Standard 12mm</strong> ($2.39–$2.59/sqft), <strong>12mm Waterproof</strong> ($2.79–$3.09/sqft), and the all-new <strong><a href="/products/horizon-naf-14mm-waterproof-laminate">14mm Waterproof Laminate PRO</a></strong> ($3.19/sqft) — our thickest, quietest laminate with an attached 2mm EVA underpad and AC5 commercial-grade surface.</p>
<p>The 14mm PRO line comes in 10 colours from whitewashed grey to deep espresso walnut, with Välinge 5G drop-lock installation — no glue, no nails, no separate underlay needed. It's the closest a laminate gets to real hardwood feel at a fraction of the price.</p>
<p>Every NAF laminate is 12mm+ thick. We don't carry thin, hollow-sounding laminate. See the full range at our Markham showroom.</p>`
    },
  ],
  faqItems: [
    { question: 'Is NAF Flooring a good brand?', answer: 'Yes — NAF is one of the better all-round brands available. It\'s a Canadian company, carries a 30-year residential warranty, and spans vinyl, engineered hardwood, and laminate all built for Canadian climate conditions. Its AquaPlus vinyl is 100% waterproof and its laminate is AC5-rated (the toughest wear class). BBS Flooring carries 170+ NAF products and installs them regularly across the GTA.' },
    { question: 'How much does NAF vinyl flooring cost?', answer: 'NAF vinyl plank at BBS Flooring ranges from $2.99 to $4.29 per square foot depending on thickness and underpad type. The 7mm options with cork underpad are the most popular for homes. Call (647) 428-1111 for current pricing on specific products.' },
    { question: 'Is NAF vinyl flooring waterproof?', answer: 'Yes. All NAF vinyl plank flooring is 100% waterproof with an SPC (Stone Polymer Composite) core. It can be installed in basements, kitchens, bathrooms, and laundry rooms without moisture concerns.' },
    { question: 'Where can I buy NAF Flooring in Markham?', answer: 'BBS Flooring at 6061 Highway 7, Unit B carries 170+ NAF products in stock — vinyl, engineered hardwood, and laminate including the new 14mm PRO line. Walk-ins welcome Monday–Saturday. We also offer free in-home measurements across the GTA.' },
    { question: 'Does NAF engineered hardwood work with radiant heat?', answer: 'Yes. NAF engineered hardwood is compatible with radiant heating systems. The multi-layer construction provides dimensional stability that solid hardwood cannot match over heated subfloors. Our installers follow manufacturer specifications for all radiant heat installations.' },
    { question: 'What is NAF 14mm Waterproof Laminate PRO?', answer: 'NAF\'s premium laminate tier — 14mm thick with a built-in 2mm EVA underpad (IIC 72dB), AC5 commercial-grade surface, Välinge 5G drop-lock click, and FloorScore certification. Available in 10 colours at $3.19/sqft. No separate underlay needed. See all 10 colours at BBS Flooring in Markham.' },
  ],
  hideBrandFilter: true,
  productFilter: (p) => has(p.brand, 'naf'),
  productSessionKey: 'naf',
  productQueryKey: 'products-naf',
};

// ══════════════════════════════════════════════════════════
// NORTHERNEST — 106 products (EH 70, solid 18, laminate 18)
// ══════════════════════════════════════════════════════════

export const northernestFlooringData = {
  route: 'NorthernestFlooring',
  title: 'Northernest Flooring Review & Prices | Canadian Hardwood Markham',
  description: 'Is Northernest flooring good? Canadian-built hardwood — one of our deepest real-wood selections in oak, maple & hickory, engineered and solid, from $3.19/sqft. BBS Flooring Markham. Call (647) 428-1111.',
  h1: 'Northernest Hardwood & Laminate Flooring',
  subtitle: 'One of our deepest real-hardwood selections — Canadian-built engineered and solid oak, maple, and hickory from $3.19/sqft, plus 12mm European laminate. All in stock at our Markham showroom.',
  parentPage: null,
  schemaType: 'product',
  content: [
    {
      heading: 'Is Northernest Flooring Good? Why It\'s Worth It',
      body: `<p>For anyone shopping real wood, Northernest is one of the strongest values we carry — here's why:</p>
<ul>
<li><strong>Canadian-built and climate-ready</strong> — engineered for Ontario's humidity and temperature swings.</li>
<li><strong>One of our deepest real-hardwood selections</strong> — 70 engineered and 18 solid options in white oak, red oak, maple, and hickory.</li>
<li><strong>Real 7½" wide-plank European oak</strong> from under $5/sqft — genuinely hard to beat for the quality.</li>
<li><strong>Both installation systems</strong> — traditional tongue-and-groove for glue/nail-down, plus click-lock for faster, lower-cost installs.</li>
<li><strong>Solid ¾" options</strong> that sand and refinish for decades — the buy-it-once floor.</li>
</ul>
<p>What really sets Northernest apart is that range: whether you want a fast-installing click floor or a lifetime nail-down solid, you stay in one trusted brand without sacrificing the look or feel of real hardwood.</p>`
    },
    {
      heading: 'Engineered Hardwood — 70 Options from $3.99/sqft',
      body: `<p>The bulk of the Northernest collection is engineered hardwood. <strong>7½" wide-plank European oak</strong> is their flagship, but you'll also find hickory for high-traffic areas, maple for a cleaner aesthetic, and click-system options for DIY-friendly installation.</p>
<p>Prices range from <strong>$3.99 to $7.49/sqft</strong> — the upper end being their premium European oak wide planks with hand-scraped or wire-brushed finishes. The sub-$5 options are genuinely hard to beat for the quality you're getting.</p>`
    },
    {
      heading: 'Solid Hardwood — 18 Options from $5.35/sqft',
      body: `<p>For purists who want ¾" solid hardwood, Northernest offers <strong>red oak, white oak, hickory, and maple</strong>. These are nail-down over plywood subfloor — the classic installation method that's been proven for decades.</p>
<p>Solid hardwood can be sanded and refinished multiple times over its lifetime, making it a genuine buy-it-once investment. It's the right choice for main floors and living areas where you want permanence.</p>`
    },
    {
      heading: '12mm European Laminate — from $3.19/sqft',
      body: `<p>Northernest's laminate line is 12mm European-made — thicker and denser than the typical 8mm options at big box stores. At $3.19/sqft, it's a strong value play for bedrooms, home offices, or rental properties where you want great looks without the hardwood price tag.</p>`
    },
  ],
  faqItems: [
    { question: 'Is Northernest flooring good quality?', answer: 'Yes. Northernest is Canadian-built and designed for Ontario\'s climate, and it offers one of the deepest real-hardwood selections we carry — 70 engineered and 18 solid options in oak, maple, and hickory. Highlights include real 7½" wide-plank European oak from under $5/sqft and both tongue-and-groove and click-lock systems. For real wood at this price, it\'s hard to beat. BBS Flooring carries 106 Northernest products in Markham.' },
    { question: 'Is Northernest a Canadian flooring brand?', answer: 'Northernest is built for Canadian climate conditions. Their engineered hardwood is designed to handle the temperature and humidity swings typical in Ontario homes. BBS Flooring carries 106 Northernest products at our Markham showroom.' },
    { question: 'What species does Northernest hardwood come in?', answer: 'Northernest offers white oak, red oak, European oak, hickory, and maple in both engineered and solid hardwood. Their 7½" wide-plank European oak is the most popular collection. Visit our showroom to see all options in person.' },
    { question: 'How much does Northernest engineered hardwood cost?', answer: 'Northernest engineered hardwood at BBS Flooring ranges from $3.99 to $7.49 per square foot. The price depends on species, plank width, and finish. Call (647) 428-1111 or use our Quote Calculator for an estimate tailored to your project.' },
    { question: 'Does Northernest have click-lock hardwood?', answer: 'Yes. Northernest offers click-lock (click system) options in oak, maple, and hickory. Click-lock engineered hardwood installs faster than traditional glue-down, which reduces labour costs. It is also a viable option for experienced DIYers.' },
    { question: 'Where can I see Northernest flooring samples?', answer: 'BBS Flooring at 6061 Highway 7, Unit B, Markham carries the full Northernest collection. Walk-ins welcome Monday–Saturday. We offer free in-home measurements across the GTA.' },
  ],
  hideBrandFilter: true,
  productFilter: (p) => has(p.brand, 'northernest'),
  productSessionKey: 'northernest',
  productQueryKey: 'products-northernest',
};

// ══════════════════════════════════════════════════════════
// WODEN FLOORING — 62 products (vinyl 38, EH 24)
// ══════════════════════════════════════════════════════════

export const wodenFlooringData = {
  route: 'WodenFlooring',
  title: 'Woden Flooring Review & Prices Markham | Lifetime Waterproof Warranty',
  description: 'Is Woden flooring good? Lifetime residential waterproof warranty, AC4-rated, up to 4mm wear layer — among the thickest SPC vinyl we carry. From $2.59/sqft at BBS Flooring Markham. Call (647) 428-1111.',
  h1: 'Woden Vinyl & Engineered Hardwood Flooring',
  subtitle: 'Backed by a lifetime residential waterproof warranty — Woden vinyl and engineered oak from $2.59/sqft, in stock at our Markham showroom. Home of one of the thickest, most substantial SPC vinyl planks we carry.',
  parentPage: null,
  schemaType: 'product',
  content: [
    {
      heading: 'Is Woden Flooring Good? Why It\'s Worth It',
      body: `<p>Woden keeps its lineup tight and its quality high — here's what stands out:</p>
<ul>
<li><strong>Lifetime residential waterproof warranty</strong> — one of the strongest warranties on any vinyl we carry.</li>
<li><strong>AC4 commercial wear rating</strong> — built for heavy traffic, kids, and pets.</li>
<li><strong>Up to a 4mm wear layer (28mil)</strong> — dramatically thicker than the typical 12–20mil vinyl, which means far better scratch and dent resistance.</li>
<li><strong>Up to 11mm plank thickness</strong> — among the thickest SPC vinyl on the market, with a solid, quiet, hardwood-like feel underfoot.</li>
<li><strong>Real engineered oak too</strong> — white and natural oak so you can run wood in living areas and vinyl in wet areas, all one brand.</li>
</ul>
<p>They don't try to be everything to everyone — they make vinyl and hardwood, and they make them exceptionally well.</p>`
    },
    {
      heading: 'Two Categories, One Consistent Standard',
      body: `<p>Woden focuses on two product lines: <strong>waterproof vinyl plank and engineered oak hardwood</strong>. They don't try to be everything to everyone — they make vinyl and hardwood, and they make them well.</p>
<p>That focus shows in the product. Their vinyl ranges from <strong>6mm to 11mm thick</strong> — the 11mm option is among the thickest SPC vinyl we carry, with a substantial feel underfoot that rivals engineered hardwood at half the price.</p>`
    },
    {
      heading: 'Woden Vinyl — 38 Options from $2.59/sqft',
      body: `<p>Starting at $2.59/sqft, Woden vinyl is one of the best value propositions in our showroom. The range includes:</p>
<ul>
<li><strong>6mm Vinyl:</strong> Entry-level, great for basements, laundry rooms, and rental units.</li>
<li><strong>7mm Vinyl:</strong> Mid-range with integrated underpad. The go-to for main living areas.</li>
<li><strong>9mm Vinyl:</strong> Premium thickness, excellent sound dampening.</li>
<li><strong>11mm Vinyl:</strong> Their flagship — feels like engineered hardwood, priced like vinyl. Ideal for open-concept homes.</li>
</ul>
<p>All options are 100% waterproof and install with a click-lock system.</p>`
    },
    {
      heading: 'Woden Engineered Hardwood — 24 Options from $2.99/sqft',
      body: `<p>Woden's engineered hardwood is exclusively <strong>oak — white oak and natural oak</strong> in 6½" and 7½" plank widths. Prices start at $2.99/sqft, which is unusually competitive for real wood flooring.</p>
<p>If you want the authenticity of hardwood in your main living spaces and vinyl in the wet areas, Woden lets you stay within one brand and maintain a cohesive look throughout your home.</p>`
    },
  ],
  faqItems: [
    { question: 'Is Woden Flooring good quality?', answer: 'Yes. Woden is backed by a lifetime residential waterproof warranty, carries an AC4 commercial wear rating, and offers up to a 4mm (28mil) wear layer — far thicker than typical vinyl, so it resists scratches and dents dramatically better. Its 11mm plank is among the thickest SPC options available, with a solid hardwood-like feel underfoot. BBS Flooring carries 62 Woden products and has installed them across the GTA without issues.' },
    { question: 'How much does Woden vinyl flooring cost?', answer: 'Woden vinyl at BBS Flooring starts at $2.59/sqft for 6mm options and goes up to $4.79/sqft for 11mm premium planks. This includes the integrated underpad. Call (647) 428-1111 for current pricing.' },
    { question: 'Does Woden make waterproof flooring?', answer: 'Yes. All Woden vinyl plank flooring is 100% waterproof with SPC cores. They also offer engineered hardwood, which is moisture-resistant but not waterproof — suitable for main floors but not recommended for bathrooms or basements.' },
    { question: 'What is the thickest Woden vinyl available?', answer: 'Woden offers an 11mm vinyl plank — one of the thickest SPC vinyl options on the market. It provides exceptional sound dampening, durability, and a premium feel underfoot. Available at BBS Flooring\'s Markham showroom.' },
    { question: 'Where can I buy Woden Flooring in Markham?', answer: 'BBS Flooring at 6061 Highway 7, Unit B carries 62 Woden products — both vinyl and engineered hardwood. Walk-ins welcome Monday–Saturday. Free in-home measurements available.' },
  ],
  hideBrandFilter: true,
  productFilter: (p) => has(p.brand, 'woden'),
  productSessionKey: 'woden',
  productQueryKey: 'products-woden',
};

// ══════════════════════════════════════════════════════════
// FALCON FLOORING — 56 products (EH 25, vinyl 19, laminate 12)
// ══════════════════════════════════════════════════════════

export const falconFlooringData = {
  route: 'FalconFlooring',
  title: 'Falcon Flooring Review & Prices Markham | Affordable Hardwood & Vinyl',
  description: 'Is Falcon flooring good value? Real hickory hardwood, 100% waterproof vinyl, condo-approved options from $1.79/sqft — the most affordable quality floors at BBS Flooring Markham. Call (647) 428-1111.',
  h1: 'Falcon Flooring — Hardwood, Vinyl & Laminate',
  subtitle: 'The value pick that doesn\'t feel cheap — real hickory hardwood, 100% waterproof vinyl, and 12mm laminate from $1.79/sqft. 56 Falcon products in stock at our Markham showroom.',
  parentPage: null,
  schemaType: 'product',
  content: [
    {
      heading: 'Is Falcon Flooring Good Value? Why It\'s Worth It',
      body: `<p>Falcon is the brand we recommend when the budget matters but you refuse to compromise on what goes under your feet. Here's why it works:</p>
<ul>
<li><strong>Lowest entry prices in our showroom</strong> — vinyl from $1.79/sqft, laminate from $2.69, engineered hardwood from $3.89, without the usual quality corners.</li>
<li><strong>Real hickory hardwood</strong> — the hardest North American species commercially available, so it stands up to kids, dogs, and heavy traffic.</li>
<li><strong>100% waterproof vinyl</strong> — including condo-approved options with integrated underpad that meet most GTA condo board sound rules.</li>
<li><strong>All three categories</strong> — hardwood, vinyl, and 12mm waterproof laminate, perfect for whole-home renos on one budget.</li>
</ul>
<p>Different flooring for different rooms, one affordable brand, total cost kept manageable — that's the Falcon advantage.</p>`
    },
    {
      heading: 'Falcon Engineered Hardwood — 25 Options from $3.89/sqft',
      body: `<p>Falcon's engineered hardwood line includes <strong>hickory, maple, and red oak</strong> in 6½" plank widths. At $3.89 to $4.49/sqft, you're getting real wood flooring at prices that compete with premium vinyl.</p>
<p>Hickory is worth a special mention — it's the hardest North American wood species commercially available, making it the smart choice for homes with kids, dogs, or heavy foot traffic.</p>`
    },
    {
      heading: 'Falcon Vinyl — 19 Options from $1.79/sqft',
      body: `<p>Starting at <strong>$1.79/sqft</strong>, Falcon vinyl is the most affordable waterproof option in our showroom. Available in 6mm and 7mm thicknesses, including <strong>condo-approved options with integrated underpad</strong>.</p>
<p>The 7mm condo-approved vinyl is particularly popular — it meets the sound transmission requirements that most condo boards mandate, eliminating the need for separate underlay.</p>`
    },
    {
      heading: 'Falcon Waterproof Laminate — 12 Options from $2.69/sqft',
      body: `<p>Falcon's 12mm waterproof laminate bridges the gap between traditional laminate and vinyl. You get the realistic wood grain and feel of laminate with waterproof protection — at $2.69 to $3.19/sqft, it's hard to argue with the value.</p>`
    },
  ],
  faqItems: [
    { question: 'Is Falcon flooring good quality for the price?', answer: 'Yes — Falcon is one of the best value brands at BBS Flooring. Despite the lowest entry prices in our showroom (vinyl from $1.79/sqft, laminate $2.69, engineered hardwood $3.89), quality is consistent: its hardwood includes real hickory (the hardest North American species), and its vinyl is 100% waterproof with condo-approved options. We have installed Falcon across the GTA without complaints.' },
    { question: 'Is Falcon Flooring affordable?', answer: 'Yes. Falcon is one of the most competitively priced brands at BBS Flooring. Vinyl starts at $1.79/sqft, laminate at $2.69/sqft, and engineered hardwood at $3.89/sqft. Despite the low prices, quality is consistent — we have installed Falcon flooring across the GTA without complaints.' },
    { question: 'Does Falcon make condo-approved flooring?', answer: 'Yes. Falcon offers 7mm vinyl plank with integrated condo-approved underpad (5.5mm + 1.5mm) that meets the sound transmission requirements of most condo boards in the GTA. Check with your property management for specific STC/IIC requirements.' },
    { question: 'What hardwood species does Falcon offer?', answer: 'Falcon engineered hardwood comes in hickory, maple, and red oak — all in 6½" plank widths. Hickory is the hardest of the three and best suited for high-traffic areas. Available at BBS Flooring\'s Markham showroom.' },
    { question: 'Is Falcon laminate waterproof?', answer: 'Falcon offers 12mm waterproof laminate. Unlike traditional laminate which swells when exposed to moisture, waterproof laminate uses a water-resistant core that handles spills and splashes. Suitable for kitchens, entryways, and main living areas.' },
    { question: 'Where can I buy Falcon Flooring near me?', answer: 'BBS Flooring at 6061 Highway 7, Unit B, Markham carries 56 Falcon products in stock. Walk-ins welcome Monday–Saturday. We serve Markham, Toronto, Durham Region, and the entire GTA with free in-home measurements.' },
  ],
  hideBrandFilter: true,
  productFilter: (p) => has(p.brand, 'falcon'),
  productSessionKey: 'falcon',
  productQueryKey: 'products-falcon',
};

// ══════════════════════════════════════════════════════════
// CANADIAN STANDARD — 48 products (EH only)
// ══════════════════════════════════════════════════════════

export const canadianStandardFlooringData = {
  route: 'CanadianStandardFlooring',
  title: 'Canadian Standard Flooring Markham | Engineered Hardwood',
  description: 'Shop Canadian Standard engineered hardwood in Markham — 48 products from $4.99/sqft. Oak, hickory, maple, walnut in 6½" and 7½" planks. Call (647) 428-1111.',
  h1: 'Canadian Standard Engineered Hardwood',
  subtitle: '48 engineered hardwood options from $4.99/sqft. Oak, hickory, maple, and walnut in 6½" and 7½" wide planks — all in stock at our Markham showroom.',
  parentPage: { label: 'Engineered Hardwood', route: 'EngineeredHardwood' },
  schemaType: 'product',
  content: [
    {
      heading: 'Pure Hardwood, No Distractions',
      body: `<p>Canadian Standard does one thing: <strong>engineered hardwood</strong>. No vinyl, no laminate — just real wood flooring in the species and widths that GTA homeowners actually want.</p>
<p>That single-category focus means every dollar of their R&D goes into perfecting engineered hardwood construction. The result is a collection of <strong>48 options across five species</strong> with consistent plank quality from box to box.</p>`
    },
    {
      heading: 'Five Species, Two Widths',
      body: `<ul>
<li><strong>White Oak / European Oak:</strong> The modern standard — clean grain, takes stain beautifully, works in any design style.</li>
<li><strong>American Oak:</strong> Warmer tones, slightly more pronounced grain. Classic and versatile.</li>
<li><strong>Hickory:</strong> The durability champion. Dramatic grain variation — every plank is unique.</li>
<li><strong>Maple:</strong> Light, uniform, contemporary. The cleanest look in the lineup.</li>
<li><strong>American Walnut:</strong> Rich chocolate tones, luxury aesthetic. The premium choice.</li>
</ul>
<p>Available in <strong>6½" and 7½" plank widths</strong>. The wider 7½" planks are the more popular choice for open-concept living spaces — fewer seams, more visual impact.</p>`
    },
    {
      heading: 'Pricing: $4.99–$6.99/sqft',
      body: `<p>Canadian Standard sits in the mid-range for engineered hardwood — <strong>above the entry-level brands but below the premium European imports</strong>. At $4.99 to $6.99/sqft, you're getting genuine multi-ply engineered construction with real wood wear layers.</p>
<p>Walnut commands the top of the range. Oak and hickory fall in the middle. If you're working within a budget, the 6½" American oak options offer the best value per square foot.</p>`
    },
  ],
  faqItems: [
    { question: 'Is Canadian Standard engineered hardwood good?', answer: 'Canadian Standard is a dedicated engineered hardwood manufacturer with a focused product line of 48 options across oak, hickory, maple, and walnut. They are well-regarded for consistent quality and are carried by BBS Flooring at our Markham showroom.' },
    { question: 'What species does Canadian Standard offer?', answer: 'Canadian Standard offers white oak, European oak, American oak, American hickory, maple, and American walnut. All are available in engineered hardwood with 6½" or 7½" plank widths.' },
    { question: 'How much does Canadian Standard flooring cost?', answer: 'Canadian Standard engineered hardwood at BBS Flooring ranges from $4.99 to $6.99 per square foot. Oak and hickory are mid-range, while walnut is at the premium end. Call (647) 428-1111 for current pricing on specific products.' },
    { question: 'Can Canadian Standard hardwood be installed over radiant heat?', answer: 'Yes. Engineered hardwood is compatible with radiant heating systems due to its multi-layer construction, which provides dimensional stability. Our installers follow manufacturer specifications for temperature limits and moisture barriers.' },
    { question: 'Where can I see Canadian Standard flooring samples?', answer: 'BBS Flooring at 6061 Highway 7, Unit B, Markham carries the full Canadian Standard collection. Walk-ins welcome Monday–Saturday. Free in-home measurements available across the GTA.' },
  ],
  hideBrandFilter: true,
  productFilter: (p) => has(p.brand, 'canadian standard'),
  productSessionKey: 'canadian-standard',
  productQueryKey: 'products-canadian-standard',
};

// ══════════════════════════════════════════════════════════
// TRIFOREST / TOUCAN FLOORING — 130 live products (vinyl 83, laminate 35, engineered 12)
// Triforest Inc. = manufacturer; Toucan Flooring = its consumer brand (same planks,
// same warranty). Counts/prices verified against Supabase Sep 28, 2026.
// ══════════════════════════════════════════════════════════

export const triforestFlooringData = {
  route: 'TriforestFlooring',
  title: 'Triforest Flooring (Toucan) Markham | SPC Vinyl & Laminate In Stock',
  description: 'Toucan Flooring is Triforest\'s brand — same planks, same warranty. 130 SPC vinyl, waterproof laminate & engineered oak options from $2.29/sqft, in stock at BBS Flooring Markham. (647) 428-1111.',
  h1: 'Triforest Flooring (Toucan) — Vinyl, Laminate & Engineered Oak',
  subtitle: 'Toucan Flooring and Triforest are the same company: Triforest Inc. makes the planks, Toucan is the name on the sample board. BBS Flooring stocks 130 Triforest / Toucan options in Markham — 100% waterproof SPC vinyl from $2.29/sqft, 72–120 hour waterproof laminate from $2.29/sqft, and 3/4" engineered oak from $4.79/sqft.',
  parentPage: null,
  schemaType: 'product',
  content: [
    {
      heading: 'Toucan vs Triforest — Same Floor, Two Names',
      body: `<p><strong>Toucan Flooring is a brand owned by Triforest Inc.</strong>, a Toronto-based manufacturer of laminate, SPC luxury vinyl and MDF panels. Triforest has produced laminate just outside Toronto since 2023 and opened Canada's first SPC vinyl plant in Ajax, Ontario in 2025. Sample boards, boxes and spec sheets may say either name — the product, the codes (TF SPC 707, TF 8005, TF CET 1001…) and the 25-year residential warranty are identical.</p>
<p>On bbsflooring.ca every Toucan product is listed under <strong>Triforest</strong> with its Toucan colour name — so "Toucan Cali Bluffs" is our <a href="/products/triforest-tfspc510-triforest-vinyl-6mm-flooring">TF SPC 510 — Cali Bluffs</a>, and "Toucan Terracotta" is <a href="/products/tf-8005-triforest-laminate-flooring">TF 8005 — Terracotta</a>. Bring the code or the colour name and we'll match it on the spot.</p>`
    },
    {
      heading: 'Is Triforest / Toucan Flooring Good? Why It Earns Shelf Space Here',
      body: `<p>Triforest punches well above its price band — here's what you're actually getting:</p>
<ul>
<li><strong>Waterproof SPC core on every vinyl plank</strong> — stone-plastic composite doesn't swell, so it's safe for basements, kitchens, bathrooms and laundry rooms.</li>
<li><strong>20 mil wear layer on most SPC series</strong> — the commercial-grade spec, not the 6–12 mil found on box-store vinyl.</li>
<li><strong>Waterproof laminate</strong> — the TF66, TF80 and TF83 series carry 72–120 hour spill ratings, and the TF80 series is AC4-rated for heavy residential and light commercial traffic.</li>
<li><strong>Attached underpad on the condo-friendly series</strong> — SPC4, SPC6, SPC86, SPC9 and CET10 ship with 1.5–2 mm pad for sound reduction.</li>
<li><strong>25-year residential warranty</strong> on the current SPC, waterproof laminate and engineered collections.</li>
<li><strong>Made by the manufacturer, sold by the dealer</strong> — no importer markup in the middle, which is why the price band is so tight.</li>
</ul>
<p>If you want genuine waterproof performance without paying a premium-brand name tax, Triforest / Toucan is the value pick in our showroom.</p>`
    },
    {
      heading: 'Triforest / Toucan SPC Vinyl Plank — 83 Colours, $2.29–$3.99/sqft',
      body: `<p>Vinyl is Triforest's core business, and the series ladder is simple — thicker plank and attached pad as you move up:</p>
<ul>
<li><strong>SPC3 Series — 4.2mm (3.2mm + 1mm pad), $2.29/sqft:</strong> thinnest profile for low-clearance jobs (over existing floors, tight door thresholds). 6 colours.</li>
<li><strong>SPC5 Series — 6mm, 20 mil wear layer, $2.55/sqft:</strong> 1520 × 230 mm wide planks, 12 colours including Cali Bluffs, French Grey and Golden Hour. Our best-value mid-weight plank.</li>
<li><strong>SPC2 Series — 6.5mm, 20 mil, $2.65/sqft:</strong> 1220 × 183 mm classic plank format.</li>
<li><strong>SPC86 Series — 8mm (6mm + 2mm pad), $2.69/sqft:</strong> 10 Canadian-inspired colours (Morning Mist, Northern Linen, Driftwood Shore…).</li>
<li><strong>SPC4 Series — 7mm with 1.5mm condo pad, $2.75–$3.19/sqft:</strong> 1520 × 228 mm long planks in 6 colours (Lemon Pepper, Winter Air, River Rock…); the go-to for GTA condos with sound requirements.</li>
<li><strong>SPC7 Series — 8mm, 6" × 48", $2.79/sqft:</strong> 10 New England colours (Cape Elizabeth, Camden, Bar Harbor…). Our best-selling Triforest series.</li>
<li><strong>SPC6 Series — 8mm (5.5mm + 1.5mm pad), $3.09/sqft:</strong> 12 European-city colours (Barcelona, Vienna, Amsterdam…).</li>
<li><strong>SPC9 Series — 9mm (7mm + 2mm pad), $3.59/sqft:</strong> narrower 180 × 1520 mm plank, 12 oak tones (Century Oak, Smoked Oak, Sawn Oak…).</li>
<li><strong>CET10 Series — 10mm (8mm + 2mm pad), $3.99/sqft:</strong> the flagship — thickest plank, 12 designer colours (Archon, Lumina, Terra…).</li>
</ul>
<p>All SPC series click-lock together and can be installed over most existing hard floors. Add <a href="/flooring-accessories">matching T-moulding, reducers and stair nosing</a> from the accessories page.</p>`
    },
    {
      heading: 'Triforest / Toucan Laminate — 35 Colours, $2.29–$2.69/sqft',
      body: `<ul>
<li><strong>TF83 Series — 12.3mm, 120-hour waterproof, $2.69/sqft:</strong> extra-wide 238 × 1520 mm planks, 12 Canadian-wildlife colours (Arctic Hare, Beaver, Caribou, Lynx…). Newest series.</li>
<li><strong>TF66 Series — 12.3mm, 72-hour waterproof, $2.59/sqft:</strong> 196 × 1218 mm, 12 Southwest colours (Santa Fe, Taos, Mesilla, Silver City…).</li>
<li><strong>TF80 Series — 12.3mm, AC4, 72-hour waterproof, $2.59/sqft:</strong> 7.7" × 72" six-foot planks with Uniclic joints, 7 colours in stock including Terracotta, Arctic Fox and Summer Hare.</li>
<li><strong>Matt / Hand Scraped Collection — 12.3mm, AC4, $2.29/sqft:</strong> the entry laminate — narrow 126 mm planks in Nature Classic, Hickory Classic, Nature Lite and Titan Oak. Not rated waterproof; best for bedrooms, hallways and offices.</li>
</ul>`
    },
    {
      heading: 'Triforest Engineered Oak — Studio & Towne Collections, $4.79–$6.29/sqft',
      body: `<p>Less known than the vinyl, Triforest also makes two 3/4" (18mm) engineered hardwood lines with a light wire-brushed, character-grade oak face:</p>
<ul>
<li><strong>Studio Collection — $4.79/sqft:</strong> 2mm white oak top layer, 165 mm wide, 6 colours (Oyster, Tusk, Sable, Woodland, Sky, Shadow).</li>
<li><strong>Towne Collection — $6.29/sqft:</strong> 3mm European oak top layer, 190 mm wide, 6 colours (Silk, Shell, Satin, Hazelnut, Cashmere, Solitude).</li>
</ul>
<p>Both carry the 25-year residential warranty and can be refinished thanks to the real-wood wear layer.</p>`
    },
  ],
  faqItems: [
    { question: 'Is Toucan Flooring the same as Triforest?', answer: 'Yes. Toucan Flooring is the consumer brand of Triforest Inc., the Toronto-based manufacturer. The planks, product codes (e.g. TF SPC 707, TF 8005) and 25-year residential warranty are identical — only the name on the box differs. BBS Flooring lists every Toucan product under Triforest with its Toucan colour name.' },
    { question: 'Where can I buy Toucan flooring in Toronto or Markham?', answer: 'BBS Flooring at 6061 Highway 7, Unit B, Markham stocks 130 Triforest / Toucan products — SPC vinyl, waterproof laminate and engineered oak — with samples in the showroom. Walk-ins welcome Monday–Saturday; free in-home measurements across the GTA. Call (647) 428-1111 to check a specific colour.' },
    { question: 'Is Triforest flooring good quality?', answer: 'Yes — Triforest is strong value. Its SPC vinyl uses a waterproof stone-plastic composite core with a 20 mil wear layer on most series, its TF66/TF80/TF83 laminates carry 72–120 hour waterproof ratings (TF80 is AC4-rated), and current collections are backed by a 25-year residential warranty, all at one of the tightest price bands in our showroom.' },
    { question: 'Is Triforest / Toucan vinyl plank waterproof?', answer: 'Yes. Every Triforest vinyl series uses an SPC (stone-plastic composite) core that does not swell or warp when wet, so it can be installed in basements, kitchens, bathrooms and laundry rooms. The TF66, TF80 and TF83 laminate series are also waterproof-rated (72–120 hours); the Matt/Hand Scraped laminate is not.' },
    { question: 'Which Triforest vinyl is condo-approved?', answer: 'The SPC4 Series (7mm with a 1.5mm attached condo pad) is the usual pick, and the SPC6, SPC86, SPC9 and CET10 series also ship with 1.5–2mm attached underpad. Always confirm your building\'s specific IIC/STC requirement with property management — we can supply the acoustic spec sheet for the series you choose.' },
    { question: 'How much does Triforest / Toucan flooring cost?', answer: 'At BBS Flooring, Triforest SPC vinyl runs $2.29–$3.99/sqft depending on thickness and attached pad, waterproof laminate $2.29–$2.69/sqft, and Studio/Towne engineered oak $4.79–$6.29/sqft. Prices are for material; installation is quoted during your free in-home measurement.' },
    { question: 'Is Triforest flooring made in Canada?', answer: 'Triforest Inc. is a Toronto-based company that has manufactured laminate just outside Toronto since 2023 and opened Canada\'s first SPC vinyl plant in Ajax, Ontario in July 2025; some lines are still produced at its overseas factories. Ask us about the specific series you are considering and we will confirm its origin from the manufacturer spec sheet.' },
    { question: 'I have a Toucan sample with a code on it — how do I find it on your site?', answer: 'Search the code (for example "SPC 510" or "TF 8005") or the colour name ("Cali Bluffs", "Terracotta") in our product search, or browse the grid below. Every Triforest / Toucan product page shows the code and the Toucan colour name together. If it is not listed, call (647) 428-1111 — we can usually order it.' },
  ],
  hideBrandFilter: true,
  productFilter: (p) => has(p.brand, 'triforest'),
  productSessionKey: 'triforest',
  productQueryKey: 'products-triforest',
};

// ══════════════════════════════════════════════════════════
// SIMBA FLOORING — 27 products (vinyl only)
// ══════════════════════════════════════════════════════════

export const simbaFlooringData = {
  route: 'SimbaFlooring',
  title: 'Simba Flooring Review & Prices Markham | Vinyl, Hardwood & Laminate',
  description: 'Is Simba flooring good? 100% waterproof SPC vinyl, AC4-rated, up to 4mm wear layer, plus real engineered oak and herringbone. 100+ products from $2.29/sqft at BBS Flooring Markham. Call (647) 428-1111.',
  h1: 'Simba Flooring — Vinyl, Engineered Hardwood & Laminate',
  subtitle: '100% waterproof SPC vinyl, AC4-rated with up to a 4mm wear layer — plus real engineered oak and on-trend herringbone. 100+ Simba products from $2.29/sqft, in stock at our Markham showroom.',
  parentPage: { label: 'Shop', route: 'Shop' },
  schemaType: 'product',
  content: [
    {
      heading: 'Is Simba Flooring Good? Why It\'s Worth It',
      body: `<p>Simba is one of the most versatile brands we carry, and it doesn't cut corners to get there:</p>
<ul>
<li><strong>100% waterproof SPC vinyl</strong> — safe in every wet area of the home.</li>
<li><strong>AC4 commercial wear rating with up to a 4mm wear layer</strong> — serious durability for high-traffic homes.</li>
<li><strong>Real engineered hardwood</strong> — Oak, Hickory, Birch, Maple, Sapele, and Black Walnut, in widths up to 9.5".</li>
<li><strong>On-trend herringbone</strong> — one of the few brands offering true herringbone at this price, in easy click-lock.</li>
<li><strong>Every category under one brand</strong> — vinyl for the basement, engineered oak for the main floor, laminate for the budget rooms.</li>
</ul>
<p>Whether you're doing a basement in vinyl, a main floor in engineered Oak, or a budget renovation in laminate — Simba has a genuinely good product for it.</p>`
    },
    {
      heading: 'A Full Flooring Lineup Under One Brand',
      body: `<p>Simba Flooring covers three product categories: <strong>SPC vinyl plank</strong> (including herringbone), <strong>engineered hardwood</strong>, and <strong>waterproof laminate</strong>. Whether you're doing a basement in vinyl, a main floor in engineered Oak, or a budget renovation with laminate — Simba has a product for it.</p>
<p>BBS Flooring carries the complete Simba lineup in Markham, including exclusive showroom-only options not available online.</p>`
    },
    {
      heading: 'Engineered Hardwood — Oak & Hickory from $3.49/sqft',
      body: `<p>Simba's engineered hardwood collection is the largest part of their lineup — <strong>45 products in Oak, Hickory, Birch, Maple, Sapele, and Black Walnut</strong>. Available in 3/4", 5/8", 3/5", and 1/2" thicknesses, with wire-brushed finishes across most colours.</p>
<ul>
<li>Species: Oak (most common), Hickory, Birch, Maple, Sapele, Black Walnut</li>
<li>Plank widths: 4" standard, 6.5" wide-plank, 9.5" extra-wide</li>
<li>AB grade = the clean, uniform look. Rustic grades available too.</li>
<li>Price range: $3.49–$8.99/sqft depending on species and thickness</li>
</ul>`
    },
    {
      heading: 'SPC Vinyl — 6.5–7mm from $2.29/sqft',
      body: `<p>Simba's vinyl lineup includes standard plank and their signature <strong>herringbone pattern vinyl</strong> — one of the few brands offering herringbone at this price point. All vinyl is 100% waterproof SPC with integrated underpad.</p>
<ul>
<li>Universe & Galaxy collections: 6.5mm SPC, integrated 1.5mm IXPE underpad, 12–20mil wear layer</li>
<li>Venus Herringbone: 7mm, 12mil wear layer, click-lock installation</li>
<li>Galaxy Pressed U-Groove: 8mm premium plank, $3.39/sqft</li>
<li>Planet Tile Visual: realistic tile-look SPC, $2.99/sqft</li>
</ul>`
    },
    {
      heading: 'Waterproof Laminate — Rocky Mountain & Danube from $2.69/sqft',
      body: `<p>Simba's waterproof laminate comes in two collections. <strong>Rocky Mountain</strong> is a premium 14mm plank (60"×9") — one of the thickest laminates on the market. <strong>Danube</strong> offers a range of widths and lengths at a more accessible price point. Both are AC4 rated for heavy residential use.</p>
<ul>
<li>Rocky Mountain: 14mm, 60"×9", AC4 — $2.69/sqft</li>
<li>Danube: 48"×7", 60"×9", 72"×9" options — $2.79–$2.89/sqft</li>
<li>Waterproof core: safe for kitchens and laundry rooms</li>
</ul>`
    },
  ],
  faqItems: [
    { question: 'Is Simba flooring good quality?', answer: 'Yes. Simba\'s vinyl uses a 100% waterproof SPC core, carries an AC4 commercial wear rating, and offers up to a 4mm wear layer for strong scratch and dent resistance. Beyond vinyl, Simba makes real engineered hardwood in six species and true click-lock herringbone — a rare feature at this price. It\'s one of the most versatile, best-value brands at BBS Flooring in Markham.' },
    { question: 'Does Simba Flooring offer engineered hardwood?', answer: 'Yes. Simba has 45 engineered hardwood products in Oak, Hickory, Birch, Maple, Sapele, and Black Walnut. Available in 3/4", 5/8", 3/5", and 1/2" thicknesses from $3.49/sqft at BBS Flooring in Markham.' },
    { question: 'Does Simba Flooring offer herringbone vinyl?', answer: 'Yes. Simba offers 7mm herringbone vinyl plank (Venus collection) with 1.5mm integrated underpad. Click-lock installation — no specialized herringbone skills required. Available from $3.59/sqft at BBS Flooring.' },
    { question: 'Is Simba vinyl flooring waterproof?', answer: 'Yes. All Simba SPC vinyl is 100% waterproof with Stone Polymer Composite cores. Safe for basements, kitchens, bathrooms, and laundry rooms.' },
    { question: 'What is the thickest Simba laminate?', answer: 'Simba Rocky Mountain is 14mm thick — one of the thickest laminates available. It\'s 60"×9" wide plank, AC4 rated, and waterproof. Available at $2.69/sqft at BBS Flooring Markham.' },
    { question: 'Where can I buy Simba Flooring in Markham?', answer: 'BBS Flooring at 6061 Highway 7, Unit B, Markham carries 103 Simba products across vinyl, engineered hardwood, and laminate. Walk-ins welcome Monday–Saturday 10am–5pm. Call (647) 428-1111.' },
  ],
  hideBrandFilter: true,
  productFilter: (p) => has(p.brand, 'simba'),
  productSessionKey: 'simba',
  productQueryKey: 'products-simba',
};

// ══════════════════════════════════════════════════════════
// BBS RESERVE — house brand (ex-Lee Flooring, Sep 21 2026): 18 engineered hardwood + 10 vinyl
// ══════════════════════════════════════════════════════════

export const bbsReserveData = {
  route: 'BbsReserve',
  title: 'BBS Reserve | Our Own Engineered Oak & 7mm Vinyl — Markham',
  description: 'BBS Reserve is BBS Flooring\'s own line — 6½" Select & Better engineered oak and 7mm vinyl with 2mm condo-approved underpad. Sourced direct, backed by us, in stock in Markham. Call (647) 428-1111.',
  h1: 'BBS Reserve — Our Own Engineered Oak & 7mm Vinyl',
  subtitle: 'The line we put our own name on: 6½" Select & Better engineered American and European oak (plus one American walnut) and 7mm vinyl with 2mm condo-approved underpad. First-quality, in stock in Markham, reorderable anytime — and because it\'s ours, the price is ours too.',
  parentPage: null,
  schemaType: 'product',
  content: [
    {
      heading: 'Why We Put Our Name On It',
      body: `<p>Most of the flooring we sell carries a manufacturer's brand. BBS Reserve is different — <strong>we source it direct from the mill and sell it under our own label</strong>, which cuts out the distributor layer that inflates most flooring prices in the GTA. That's the whole reason it exists: real engineered oak and a well-spec'd vinyl at a price we control, not one set for us.</p>
<p>It's a focused range — <strong>18 engineered hardwood colours and 10 vinyl colours</strong>, every one a current running line you can reorder to patch a repair or finish the next room. No discontinued lots, no "while supplies last". And since it's our name on the box, we're the ones who stand behind it — one call to (647) 428-1111, no manufacturer runaround.</p>`
    },
    {
      heading: 'BBS Reserve Engineered Hardwood — 18 Real Oak Options',
      body: `<p>The hardwood side is <strong>6½" wide Select &amp; Better engineered oak</strong> — American oak in warm and natural tones, European oak in the greyer, Scandinavian looks — plus one American walnut. Engineered construction means it's stable over concrete and compatible with in-floor radiant heat, and the wide plank suits open-concept GTA layouts.</p>
<p>Colours are named after the neighbourhoods and towns we install in most — Unionville, Thornhill, Bloor West, Leaside, Deer Park, Baby Point. These options compete with premium vinyl on cost but you're getting real wood. For homeowners who wanted hardwood and assumed it was out of budget, this is the line that changes the math.</p>`
    },
    {
      heading: 'BBS Reserve Vinyl — 10 Colours, 22mil Wear Layer, Condo-Approved Underpad',
      body: `<p>One vinyl spec, done properly: <strong>7mm total thickness, 22mil wear layer, 2mm attached underpad</strong>. The 2mm pad beats the industry-standard 1.5mm, which means better sound dampening (the number condo boards ask about) and a warmer, quieter feel underfoot. 100% waterproof and click-lock, so it floats over most existing subfloors.</p>
<p>Ten colours from light driftwood greys to deep walnut browns — Bala, Creemore, Goderich, Huntsville, Uxbridge and more. Straightforward pricing, in stock in Markham, and the same line every time you reorder.</p>`
    },
  ],
  faqItems: [
    { question: 'What is BBS Reserve?', answer: 'BBS Reserve is BBS Flooring\'s own house brand — engineered oak hardwood and 7mm vinyl that we source direct from the mill and sell under our own name. Because there is no distributor or national-brand markup in the chain, it is one of the best dollar-for-dollar flooring values in our Markham showroom, and because it carries our name, we stand behind it directly.' },
    { question: 'Is BBS Reserve real hardwood?', answer: 'Yes. The BBS Reserve hardwood line is genuine 6½" Select & Better engineered oak — American oak and European oak — plus one American walnut, with a real wood veneer over an engineered core. Engineered construction gives dimensional stability and radiant-heat compatibility that solid hardwood cannot match.' },
    { question: 'Is BBS Reserve vinyl condo approved?', answer: 'BBS Reserve vinyl is 7mm with a 2mm attached underpad — thicker than the typical 1.5mm pad — which meets most condo board sound requirements. Always verify your specific building\'s STC/IIC requirements with property management before ordering.' },
    { question: 'Who backs the BBS Reserve warranty?', answer: 'We do. BBS Reserve is sold under our own name, so any product concern is handled directly by BBS Flooring in Markham — one call to (647) 428-1111, no manufacturer runaround. Ask in store for the current written warranty terms for the hardwood and vinyl lines.' },
    { question: 'Can I reorder BBS Reserve later for a repair or another room?', answer: 'Yes — BBS Reserve is a current running line, not a closeout lot. Every colour is reorderable, so you can patch a repair or finish the next room in the same colour months or years later.' },
    { question: 'Where can I buy BBS Reserve flooring?', answer: 'Only at BBS Flooring, 6061 Highway 7, Unit B, Markham — it is our exclusive house brand. Walk-ins welcome Monday–Saturday, samples in store, and free in-home measurements across the GTA. Call (647) 428-1111 for pricing and stock.' },
  ],
  hideBrandFilter: true,
  productFilter: (p) => has(p.brand, 'bbs reserve'),
  productSessionKey: 'bbs-reserve',
  productQueryKey: 'products-bbs-reserve',
};

// ══════════════════════════════════════════════════════════
// TOSCA FLOORS — 21 products (laminate only)
// ══════════════════════════════════════════════════════════

export const toscaFlooringData = {
  route: 'ToscaFlooring',
  title: 'Tosca Floors Markham | Engineered Oak, SPC Vinyl & Laminate',
  description: 'Tosca Floors in stock at BBS Flooring Markham: 3/4" engineered European oak from $4.99/sqft, solid Red Oak, waterproof SPC vinyl from $2.49, 12.3mm AC4 laminate from $2.09. Clearance from $1.49.',
  h1: 'Tosca Floors — Engineered Hardwood, Solid Oak, SPC Vinyl & Laminate',
  subtitle: 'Tosca is the quiet value brand in our Markham showroom: 100+ floors across four categories. 3/4" engineered European oak with a 35-year finish warranty from $4.99/sqft, 4 1/4" solid Northern Red Oak from $6.79, waterproof SPC click vinyl from $2.49 and 12.3mm AC4 laminate from $2.09 — plus clearance lots from $1.49/sqft while they last.',
  parentPage: null,
  schemaType: 'product',
  content: [
    {
      heading: 'Why Tosca Costs Less — and Why That Isn\'t a Catch',
      body: `<p>Tosca Floors sells through a short list of dealers and spends nothing on brand advertising, so the price on the box is mostly wood. We pass that through: <strong>every Tosca floor here is priced at a flat $1/sqft over what we pay</strong>, no tiered markups, no "sale price" games. That is why a 3/4" engineered European oak plank with a 2mm wear layer and a 35-year finish warranty lands at <strong>$4.99–$7.19/sqft</strong> when comparable name-brand planks sit at $6–$9.</p>
<p>The flooring itself is conventional and well made: <strong>3/4" thick engineered hardwood</strong> (not the thin 3/8" boards most budget lines use), <strong>SPC vinyl with the underpad already attached</strong>, and <strong>12.3mm AC4 laminate</strong> — the same thickness class as the premium laminate brands on our floor. What you give up is a glossy catalogue, not performance.</p>`
    },
    {
      heading: 'Engineered Hardwood: AB vs ABCD Grade (This Is Where the Price Difference Comes From)',
      body: `<p>All 56 Tosca engineered planks share the same build: <strong>3/4" total thickness, 2mm oak wear layer</strong> (3mm on the <a href="/products/pearlescent-dawn-tosca-aura-collection-7-1-2-engineered-hardwood-flooring">Aura Collection</a>), random lengths up to 75", lightly wire-brushed, water-based low-sheen finish, 4-sided micro bevel, tongue-and-groove nail-down with glue assist, and a <strong>Limited 35-Year Finish Warranty</strong>. The difference between a $4.99 plank and a $7.19 plank is the <em>grade</em> of the oak on top:</p>
<ul>
<li><strong>ABCD "Character" grade — $4.99–$5.19/sqft</strong> (Renaissance, Monarch): European White Oak that may show open knots, mineral streaks and character marks. If you like the rustic, lived-in look, this is the best engineered-hardwood price in our showroom. Start with <a href="/products/roma-tosca-renaissance-collection-7-1-2-engineered-hardwood-flooring">Renaissance Roma</a> or the 7 1/2" <a href="/products/prague-square-tosca-monarch-collection-7-1-2-engineered-hardwood-flooring">Monarch Prague Square</a>.</li>
<li><strong>AB "Select &amp; Better" grade — $5.59–$7.19/sqft</strong> (Prestige 6 1/2", Deluxe 6" and 7 1/2", Bespoke, Glory, Superior, Aura): no open knots, no heavy mineral, a clean and consistent face. The <a href="/products/ivory-tosca-deluxe-collection-6-engineered-hardwood-flooring">Deluxe Collection</a> at $5.79 is the volume seller; Aura adds a thicker 3mm wear layer for $7.19.</li>
</ul>
<p>Widths run 6", 6 1/2" and 7 1/2". Because every collection is 3/4" T&amp;G, it nails down over plywood like solid hardwood and can be refinished at least once.</p>`
    },
    {
      heading: 'Solid Northern Red Oak, SPC Vinyl and Laminate',
      body: `<ul>
<li><strong>Solid hardwood — 4 1/4" Northern Red Oak, $6.79–$6.99/sqft.</strong> 3/4" flat-sawn, Select &amp; Better grade, random lengths 12"–90", semi-gloss water-based finish, 35-year finish warranty. Four pre-finished colours in stock (Butterscotch, Antwerp, Crown Saddle, Cherry Walnut) — a real solid-oak floor for less than most engineered name brands.</li>
<li><strong>SPC vinyl — 33 colours, $2.49–$3.59/sqft, all click-lock, all waterproof.</strong> <a href="/products/3305-tosca-3300-series-5-5mm-spc-vinyl-flooring">3300 Series</a> 5.5mm with 1.5mm IXPE pad ($2.49); <a href="/products/18010-tosca-18000-series-7mm-spc-vinyl-flooring">18000 Series</a> 7mm x 7 1/4" ($2.69); <a href="/products/2610-tosca-2600-series-7mm-9-spc-vinyl-flooring">2600 Series</a> 7mm x 9" wide with a cork underpad ($3.09); <a href="/products/5610-tosca-5600-series-7-5mm-5g-spc-vinyl-flooring">5600 Series</a> 7.5mm with 5G drop-lock and cork pad ($2.99–$3.59). Matching T-moulding, reducers and flush stair nosing are available for every series.</li>
<li><strong>Laminate — 12.3mm AC4, $2.09/sqft.</strong> Embossed wood texture, click installation, 25-year residential warranty. 12.3mm is the thick end of the laminate market — the same class as the premium brands on our floor, at roughly half the price.</li>
</ul>`
    },
    {
      heading: 'Clearance Lots — While They Last',
      body: `<p>Tosca periodically clears discontinued colours and we buy the remaining pallets. Right now that means <strong>laminate from $1.49/sqft</strong> (down from $2.09 — <a href="/products/tosca-laminate-9904">Tosca 9904</a> and 14 more colours) and <strong>SPC vinyl from $1.79/sqft</strong> in the 3300 and 5600 series. These are first-quality boxes, not seconds; the only catch is that when the pallet is gone there is no reorder, so measure before you fall in love with one. Everything on sale is on our <a href="/clearance">clearance page</a>.</p>
<p>Stocked in Markham, with professional installation from $2.00/sqft and free in-home measurement across the GTA. Call <a href="tel:6474281111">(647) 428-1111</a> or stop by the showroom to see the grades side by side.</p>`
    },
  ],
  faqItems: [
    { question: 'What does Tosca engineered hardwood cost?', answer: 'Tosca 3/4" engineered European oak runs $4.99–$7.19/sqft at BBS Flooring in Markham. ABCD character grade (Renaissance, Monarch) is $4.99–$5.19; AB Select & Better grade (Prestige, Deluxe, Bespoke, Glory, Superior) is $5.59–$6.19; the Aura Collection with a 3mm wear layer is $7.19. All carry a Limited 35-Year Finish Warranty.' },
    { question: 'What is the difference between AB and ABCD grade oak?', answer: 'AB (Select & Better) grade has no open knots, heavy mineral streaks or character marks — a clean, consistent face. ABCD (Character) grade is the same European White Oak but may show open knots, mineral and natural marks. The wood, thickness, finish and warranty are identical; grade only changes the look and the price.' },
    { question: 'Is Tosca laminate 12mm?', answer: 'Yes. Tosca laminate is 12.3mm thick with an AC4 wear rating and a 25-year residential warranty. It installs with a click system and is regularly priced at $2.09/sqft, with clearance colours from $1.49/sqft while stock lasts.' },
    { question: 'Is Tosca vinyl waterproof?', answer: 'Yes. All Tosca vinyl is SPC (stone-plastic composite) click flooring with an attached underpad — 5.5mm, 7mm and 7.5mm options from $2.49/sqft. It is suitable for basements, kitchens and bathrooms. Tosca laminate is not waterproof; use vinyl in wet areas.' },
    { question: 'Why is Tosca cheaper than other hardwood brands?', answer: 'Tosca sells through a small dealer network with little marketing overhead, and BBS Flooring prices every Tosca floor at a flat $1/sqft over our cost. The planks themselves are standard 3/4" engineered or solid hardwood with a water-based finish and a 35-year finish warranty.' },
    { question: 'Where can I buy Tosca Floors?', answer: 'BBS Flooring at 6061 Highway 7, Unit B, Markham stocks 100+ Tosca floors — engineered hardwood, solid Red Oak, SPC vinyl and laminate. Walk-ins welcome Monday–Saturday; free in-home measurement and professional installation from $2.00/sqft across the GTA.' },
  ],
  hideBrandFilter: true,
  productFilter: (p) => has(p.brand, 'tosca'),
  productSessionKey: 'tosca',
  productQueryKey: 'products-tosca',
};

// ══════════════════════════════════════════════════════════
// ZINBAHR FLOORING — 21 products (engineered oak only), added Dec 10 2026.
// Facts come from the price sheet + spec pages only: 3/4", multi-ply core, T&G nail down
// with glue assist, lengths, sqft per box, RH 35 to 55%. NOT printed by the maker, so never
// written here: finish type, warranty years, oak origin (white / European), bevel.
// The three $4.49 floors (623, 625, 631) have a veneer under 2 mm: never state a veneer
// figure for them and never say or imply they can be sanded and refinished (Abram, Dec 10).
// ══════════════════════════════════════════════════════════

export const zinbahrFlooringData = {
  route: 'ZinbahrFlooring',
  title: 'Zinbahr Flooring Markham | 3/4" Engineered Oak Hardwood',
  description: 'Zinbahr engineered oak hardwood at BBS Flooring Markham: 21 floors, 3/4" thick, 6" and 7 1/2" wide, $4.49 to $6.19/sqft. Select, Character, Rustic and handscraped. Call (647) 428-1111.',
  h1: 'Zinbahr Engineered Oak Hardwood Flooring',
  subtitle: '21 engineered oak floors, all 3/4" thick, in 6" and 7 1/2" widths from $4.49 to $6.19/sqft. Select, Character, Rustic and handscraped, every price on the page, in stock at our Markham showroom.',
  parentPage: { label: 'Engineered Hardwood', route: 'EngineeredHardwood' },
  schemaType: 'product',
  content: [
    {
      heading: 'One Build, 21 Looks',
      body: `<p>Every Zinbahr floor we carry is built the same way: <strong>3/4" thick engineered oak</strong>, a real oak surface over a multi-ply core, tongue and groove, made for a nail down install. What changes from floor to floor is the width, the colour, the grade of the oak and the surface.</p>
<p>That makes the line easy to shop. Pick a width, decide how much character you want in the wood, then pick a colour. Prices run <strong>$4.49 to $6.19/sqft</strong>, and every one is on its product page.</p>`
    },
    {
      heading: 'Two Widths: 7 1/2" and 6"',
      body: `<ul>
<li><strong>7 1/2" wide: 15 floors, $4.49 to $6.19/sqft.</strong> Random lengths from 2 to 6.5 feet, and between half and all of the planks in an order are full length. Boxes cover 23.31 to 23.95 sqft. One floor, <a href="/products/macaron-character-full-length-zinbahr-7-5-oak-engineered-hardwood-641">Macaron Character Full Length</a>, is all 6.2-foot planks with no short boards mixed in.</li>
<li><strong>6" wide: 6 floors, $5.16 to $5.59/sqft.</strong> Random lengths up to 6 feet, and between a third and a half of the planks are full length. Each box covers 18.60 sqft. The narrower plank suits smaller rooms and traditional layouts.</li>
</ul>`
    },
    {
      heading: 'Select, Character, Rustic or Handscraped: What the Grade Changes',
      body: `<p>The grade is how much is going on in the wood. Same oak, same build, a different look:</p>
<ul>
<li><strong>Select</strong> is the calm one: soft tone shifts, light grain movement and small tight knots. See <a href="/products/toffee-select-zinbahr-7-5-oak-engineered-hardwood-628">Toffee Select</a> (7 1/2", $6.19) or <a href="/products/natural-select-zinbahr-6-oak-engineered-hardwood-651">Natural Select</a> (6", $5.59).</li>
<li><strong>Character</strong> has more tone movement from plank to plank, with sound knots and filled natural markings. $5.16 in 6", $5.41 in 7 1/2". See <a href="/products/whiskey-character-zinbahr-7-5-oak-engineered-hardwood-649">Whiskey Character</a>.</li>
<li><strong>Rustic</strong> has the most going on: prominent filled knots, fine grain splits, dark mineral streaks and wide tone variation. <a href="/products/whiskey-rustic-zinbahr-7-5-oak-engineered-hardwood-648">Whiskey Rustic</a> is $4.71.</li>
<li><strong>Handscraped</strong> is a surface, not a grade: gentle waves sculpted along the grain with light distressing. Three 7 1/2" floors at $5.03: <a href="/products/natural-tone-handscraped-zinbahr-7-5-oak-engineered-hardwood-642">Natural Tone</a>, <a href="/products/smoke-tone-handscraped-zinbahr-7-5-oak-engineered-hardwood-647">Smoke Tone</a> and <a href="/products/whiskey-handscraped-zinbahr-7-5-oak-engineered-hardwood-643">Whiskey</a>.</li>
</ul>
<p>The Whiskey colour comes in all four, so it is the easiest way to see the grades side by side in the showroom. Several colours share one plank photo across grades, so judge the knots from a real sample.</p>`
    },
    {
      heading: 'What You Get for the Price',
      body: `<p>Every Zinbahr floor priced at <strong>$4.71/sqft and up has a 3 mm oak veneer</strong>: all six 6" floors, the three handscraped floors, and the 7 1/2" Rustic, Character and Select floors from Whiskey Rustic to Toffee Select.</p>
<p>Three 7 1/2" Select colours are the entry-priced floors of the line at <strong>$4.49/sqft</strong>: <a href="/products/malibu-select-zinbahr-7-5-oak-engineered-hardwood-623">Malibu</a>, <a href="/products/oyster-white-select-zinbahr-7-5-oak-engineered-hardwood-625">Oyster White</a> and <a href="/products/cashmere-select-zinbahr-7-5-oak-engineered-hardwood-631">Cashmere</a>. Same 3/4" thickness, same 7 1/2" width, real oak on top.</p>`
    },
    {
      heading: 'Installation and Care',
      body: `<p>Zinbahr is tongue and groove for a <strong>nail down install, with glue assist recommended</strong>. Like any real wood floor, it needs indoor humidity kept between 35 and 55 percent all year.</p>
<p>Wood tones shift with the light, so see the planks in person at our Markham showroom before you choose. BBS Flooring installs across the GTA and the measurement is free: <a href="/free-measurement">book a free measurement</a> or call <a href="tel:6474281111">(647) 428-1111</a>.</p>`
    },
  ],
  faqItems: [
    { question: 'How much does Zinbahr flooring cost?', answer: 'Zinbahr engineered oak is $4.49 to $6.19 per square foot at BBS Flooring in Markham. The 6" floors are $5.16 (Character) and $5.59 (Select). The 7 1/2" floors are $4.71 (Rustic), $5.03 (Handscraped), $5.41 to $5.50 (Character) and $6.19 (Select), plus three entry-priced Select colours at $4.49.' },
    { question: 'How thick is Zinbahr engineered hardwood?', answer: 'Every Zinbahr floor we carry is 3/4 inch thick, with a real oak surface over a multi-ply core. The floors priced at $4.71/sqft and up have a 3 mm oak veneer.' },
    { question: 'What is the difference between Zinbahr Select, Character and Rustic?', answer: 'The grade is how much natural marking shows in the oak. Select is the calmest, with soft tone shifts and small tight knots. Character has more tone movement, sound knots and filled natural markings. Rustic has the most: prominent filled knots, fine grain splits, mineral streaks and wide tone variation. The build is the same; grade changes the look and the price.' },
    { question: 'What widths and lengths does Zinbahr come in?', answer: 'Two widths. The 7 1/2" floors come in random lengths from 2 to 6.5 feet, with between half and all of the planks full length; Macaron Character Full Length is all 6.2-foot planks. The 6" floors come in random lengths up to 6 feet, with between a third and a half of the planks full length.' },
    { question: 'How is Zinbahr flooring installed?', answer: 'Zinbahr is a tongue and groove floor made for a nail down install, with glue assist recommended. Keep indoor humidity between 35 and 55 percent all year. BBS Flooring installs across the GTA and offers a free in-home measurement.' },
    { question: 'Is Zinbahr Toffee the same floor as Caramel?', answer: 'Yes. Toffee Select (628) is also sold as Caramel, and Nordic Select (626 in 7 1/2", 644 in 6") is also sold as Scandi. Search by the code to be sure you are comparing the same floor.' },
    { question: 'Where can I buy Zinbahr flooring in the GTA?', answer: 'BBS Flooring at 6061 Highway 7, Unit B, Markham carries 21 Zinbahr engineered oak floors, each with its price per square foot shown online. The showroom is open Monday to Saturday, 10am to 5pm. Call (647) 428-1111.' },
  ],
  hideBrandFilter: true,
  productFilter: (p) => has(p.brand, 'zinbahr'),
  productSessionKey: 'zinbahr',
  productQueryKey: 'products-zinbahr',
};

// ══════════════════════════════════════════════════════════
// APPALACHIAN FLOORING — 18 products (solid hardwood only)
// ══════════════════════════════════════════════════════════

export const appalachianFlooringData = {
  route: 'AppalachianFlooring',
  title: 'Appalachian Flooring Markham | Solid Hardwood',
  description: 'Shop Appalachian solid hardwood in Markham — 18 products from $5.99/sqft. Solid maple and red oak. Canadian-made. Call (647) 428-1111.',
  h1: 'Appalachian Solid Hardwood Flooring',
  subtitle: '18 solid hardwood options in maple and red oak from $5.99/sqft. Real ¾" Canadian hardwood — sand it, refinish it, pass it down.',
  parentPage: { label: 'Solid Hardwood', route: 'SolidHardwood' },
  schemaType: 'product',
  content: [
    {
      heading: 'The Real Thing — ¾" Solid Hardwood',
      body: `<p>Appalachian makes <strong>solid hardwood flooring</strong>. Not engineered, not veneer — full ¾" thick real wood from top to bottom. This is the flooring you install once and refinish for the next fifty years.</p>
<p>Their collection focuses on two of the most proven North American species: <strong>maple and red oak</strong>. Both are abundant, durable, and take stain beautifully. There's nothing exotic or trendy here — just timeless hardwood that outlasts everything else in your home.</p>`
    },
    {
      heading: 'Maple — Clean, Light, Contemporary',
      body: `<p>Appalachian's solid maple is for homeowners who want a <strong>light, uniform floor</strong>. Maple's tight grain pattern creates a clean, modern look that pairs well with contemporary and Scandinavian-inspired interiors.</p>
<p>Maple is also one of the <strong>harder domestic species</strong> — rated 1,450 on the Janka hardness scale — making it highly resistant to denting from furniture and foot traffic.</p>`
    },
    {
      heading: 'Red Oak — Warm, Classic, Timeless',
      body: `<p>Red oak is the <strong>most installed hardwood species in North America</strong>, and for good reason. Its warm tones, prominent grain, and excellent stain absorption make it the most versatile option for any home style.</p>
<p>Appalachian's solid red oak at $5.99 to $6.89/sqft delivers genuine Canadian hardwood at a price that respects your renovation budget.</p>`
    },
  ],
  faqItems: [
    { question: 'Is Appalachian Flooring Canadian-made?', answer: 'Appalachian is a Canadian flooring manufacturer specializing in solid hardwood. Their maple and red oak are sourced and manufactured in North America. BBS Flooring carries 18 Appalachian products at our Markham showroom.' },
    { question: 'How much does Appalachian solid hardwood cost?', answer: 'Appalachian solid hardwood at BBS Flooring ranges from $5.99 to $6.89 per square foot for both maple and red oak. This is competitive pricing for ¾" solid hardwood. Call (647) 428-1111 for current availability.' },
    { question: 'Can solid hardwood be refinished?', answer: 'Yes. Solid hardwood is ¾" thick and can be sanded and refinished multiple times over its lifetime — typically 5-7 refinishing cycles. This makes it a long-term investment that can last 50+ years with proper maintenance.' },
    { question: 'Is solid hardwood better than engineered?', answer: 'Neither is universally better — they suit different situations. Solid hardwood is ideal for main floors with plywood subfloors where you want lifetime refinishability. Engineered is better over concrete, with radiant heat, or below grade. Our team can recommend the right choice for your specific installation.' },
    { question: 'Where can I buy Appalachian Flooring in Markham?', answer: 'BBS Flooring at 6061 Highway 7, Unit B, Markham carries 18 Appalachian solid hardwood products. Walk-ins welcome Monday–Saturday. Free in-home measurements across the GTA.' },
  ],
  hideBrandFilter: true,
  productFilter: (p) => has(p.brand, 'appalachian'),
  productSessionKey: 'appalachian',
  productQueryKey: 'products-appalachian',
};

// ══════════════════════════════════════════════════════════
// EVERGREEN BUILDING MATERIALS — 16 products (laminate only)
// ══════════════════════════════════════════════════════════

export const evergreenFlooringData = {
  route: 'EvergreenFlooring',
  title: 'Evergreen Flooring Markham | 12mm Waterproof Laminate',
  description: 'Shop Evergreen 12mm waterproof laminate in Markham — 16 products from $2.99/sqft. Thick, durable, moisture-resistant. Call (647) 428-1111.',
  h1: 'Evergreen 12mm Waterproof Laminate',
  subtitle: '16 waterproof laminate options from $2.99/sqft. 12mm thick with moisture-resistant cores — the laminate upgrade for kitchens, entryways, and main floors.',
  parentPage: { label: 'Laminate', route: 'Laminate' },
  schemaType: 'product',
  content: [
    {
      heading: 'Laminate, But Make It Waterproof',
      body: `<p>Evergreen's entire lineup is <strong>12mm waterproof laminate</strong>. That combination matters — 12mm gives you the thickness and solidity that cheap laminate lacks, and the waterproof core means you're not panicking when someone spills a glass of water in the kitchen.</p>
<p>Traditional laminate's biggest weakness was moisture. Evergreen eliminates that weakness while keeping the realistic wood-grain looks and click-lock installation that make laminate popular in the first place.</p>`
    },
    {
      heading: 'Why 12mm Matters',
      body: `<ul>
<li><strong>Sound:</strong> Thicker laminate sounds more solid underfoot — less of the hollow echo that gives cheap laminate away.</li>
<li><strong>Feel:</strong> 12mm planks flex less, which means they feel more like real hardwood when you walk on them.</li>
<li><strong>Durability:</strong> Thicker wear layers resist scratching and denting better than 8mm alternatives.</li>
<li><strong>Subfloor tolerance:</strong> 12mm planks bridge minor subfloor imperfections more effectively than thin laminate.</li>
</ul>`
    },
    {
      heading: 'Pricing: $2.99–$3.79/sqft',
      body: `<p>Evergreen waterproof laminate ranges from <strong>$2.99 to $3.79/sqft</strong>. That puts it in the sweet spot between budget laminate (under $2) and premium vinyl ($3-5). You're getting waterproof protection and 12mm thickness at a price that keeps whole-home renovations affordable.</p>
<p>For homeowners who like the idea of laminate but worry about moisture, Evergreen is the answer. For those considering vinyl but preferring the feel of laminate, Evergreen is the compromise that doesn't feel like a compromise.</p>`
    },
  ],
  faqItems: [
    { question: 'Is Evergreen laminate really waterproof?', answer: 'Yes. Evergreen laminate uses a moisture-resistant core that prevents the swelling and warping that traditional laminate suffers when exposed to water. It handles spills, splashes, and everyday moisture. However, it should not be submerged or exposed to standing water for extended periods.' },
    { question: 'How much does Evergreen laminate cost?', answer: 'Evergreen 12mm waterproof laminate at BBS Flooring ranges from $2.99 to $3.79 per square foot. Call (647) 428-1111 for pricing on specific colours and styles.' },
    { question: 'Is 12mm laminate better than 8mm?', answer: '12mm laminate is thicker, more durable, sounds more solid underfoot, and bridges subfloor imperfections better than 8mm. The trade-off is a slightly higher price. For main living areas and high-traffic zones, 12mm is the better investment.' },
    { question: 'Can Evergreen laminate go in kitchens?', answer: 'Yes. Evergreen\'s waterproof core makes it suitable for kitchens and entryways — areas where traditional laminate would be risky. Clean up spills promptly as with any flooring. For bathrooms, we typically recommend vinyl plank instead.' },
    { question: 'Where can I buy Evergreen laminate flooring?', answer: 'BBS Flooring at 6061 Highway 7, Unit B, Markham carries 16 Evergreen waterproof laminate products. Walk-ins welcome Monday–Saturday. Free measurements across the GTA.' },
  ],
  hideBrandFilter: true,
  productFilter: (p) => has(p.brand, 'evergreen'),
  productSessionKey: 'evergreen',
  productQueryKey: 'products-evergreen',
};

// ══════════════════════════════════════════════════════════
// SHERWOOD FOREST PRODUCTS — 16 products (solid hardwood only)
// ══════════════════════════════════════════════════════════

export const sherwoodFlooringData = {
  route: 'SherwoodFlooring',
  title: 'Sherwood Forest Products Markham | Solid Hardwood',
  description: 'Shop Sherwood Forest Products solid hardwood in Markham — 16 options from $5.69/sqft. Maple and red oak in 3¼" and 4¼" planks. Call (647) 428-1111.',
  h1: 'Sherwood Forest Products — Solid Hardwood',
  subtitle: '16 solid hardwood options in maple and red oak. Traditional 3¼" and 4¼" plank widths from $5.69/sqft — classic hardwood for classic homes.',
  parentPage: { label: 'Solid Hardwood', route: 'SolidHardwood' },
  schemaType: 'product',
  content: [
    {
      heading: 'Traditional Plank Widths, Proven Species',
      body: `<p>Sherwood Forest Products makes <strong>solid maple and red oak hardwood in 3¼" and 4¼" plank widths</strong>. These are the traditional dimensions that have been the standard in North American homes for decades.</p>
<p>If your home already has existing hardwood in these widths and you're extending it into a new room — or replacing a damaged section — Sherwood's dimensions will match seamlessly. They're also the right choice for homeowners who prefer the classic narrow-plank look over the modern wide-plank trend.</p>`
    },
    {
      heading: 'Two Species, Purpose-Built',
      body: `<p><strong>Maple (3¼" and 4¼"):</strong> Tight, uniform grain. Light natural colour. Janka hardness of 1,450 — harder than oak and more resistant to denting. The practical choice for families with kids and pets.</p>
<p><strong>Red Oak (3¼" and 4¼"):</strong> The most popular hardwood species in North America. Warm tones, visible grain character, and excellent stain absorption. Red oak at 1,290 Janka is plenty durable for residential use and takes on completely different personalities depending on the stain colour.</p>`
    },
    {
      heading: 'Pricing: $5.69–$7.00/sqft',
      body: `<p>Sherwood solid hardwood ranges from $5.69 to $7.00/sqft. The 3¼" planks sit at the lower end of the range, and the 4¼" options trend higher. Both are competitive for ¾" solid hardwood — a product category where prices at other retailers often start at $7+.</p>`
    },
  ],
  faqItems: [
    { question: 'What plank widths does Sherwood Forest Products offer?', answer: 'Sherwood offers 3¼" and 4¼" solid hardwood planks in both maple and red oak. These are traditional North American plank widths that match existing hardwood in many homes.' },
    { question: 'Is Sherwood hardwood real solid wood?', answer: 'Yes. Sherwood Forest Products makes ¾" solid hardwood — real wood from top to bottom, not engineered or veneer. It can be sanded and refinished multiple times over its 50+ year lifespan.' },
    { question: 'How much does Sherwood hardwood cost?', answer: 'Sherwood solid hardwood at BBS Flooring ranges from $5.69 to $7.00 per square foot for maple and red oak. Call (647) 428-1111 for current pricing and availability.' },
    { question: 'Can I match Sherwood hardwood to my existing floors?', answer: 'Sherwood\'s 3¼" and 4¼" widths match the most common existing hardwood dimensions in Ontario homes. If you are extending hardwood into a new room, these dimensions will blend with your current floors once stained and finished. Bring a sample to our showroom for colour matching.' },
    { question: 'Where can I see Sherwood hardwood samples?', answer: 'BBS Flooring at 6061 Highway 7, Unit B, Markham carries 16 Sherwood Forest Products options. Walk-ins welcome Monday–Saturday. Free in-home measurements across the GTA.' },
  ],
  hideBrandFilter: true,
  productFilter: (p) => has(p.brand, 'sherwood'),
  productSessionKey: 'sherwood',
  productQueryKey: 'products-sherwood',
};

// ══════════════════════════════════════════════════════════
// GOLDEN CHOICE — 6 products (laminate only)
// ══════════════════════════════════════════════════════════

export const goldenChoiceFlooringData = {
  route: 'GoldenChoiceFlooring',
  title: 'Golden Choice Flooring Markham | 12mm Waterproof Laminate',
  description: 'Shop Golden Choice 12mm waterproof laminate in Markham — 6 curated options at $3.49/sqft. In stock at BBS Flooring. Call (647) 428-1111.',
  h1: 'Golden Choice 12mm Waterproof Laminate',
  subtitle: '6 curated waterproof laminate options at $3.49/sqft. A small, focused collection — every colour handpicked for our showroom.',
  parentPage: { label: 'Laminate', route: 'Laminate' },
  schemaType: 'product',
  content: [
    {
      heading: 'Small Collection, Big Impact',
      body: `<p>Golden Choice takes the opposite approach to most brands — instead of 50 options that overlap, they offer <strong>6 curated waterproof laminate colours at a single price point</strong>. Every option is 12mm thick with a waterproof core.</p>
<p>This works in your favour. Instead of drowning in choices, you pick from six distinct looks that have been selected to cover the most popular aesthetics: light oak, medium walnut, grey wash, and warm chestnut tones.</p>`
    },
    {
      heading: 'One Price: $3.49/sqft',
      body: `<p>No tiers, no option anxiety, no discovering that the colour you like is in the expensive range. Golden Choice is <strong>$3.49/sqft across the board</strong> — 12mm waterproof laminate with click-lock installation.</p>
<p>At this price, you're in the mid-range for laminate and getting waterproof protection plus 12mm thickness. It's a straightforward value proposition.</p>`
    },
  ],
  faqItems: [
    { question: 'Is Golden Choice laminate waterproof?', answer: 'Yes. All Golden Choice laminate is 12mm with a waterproof core. It handles spills, splashes, and everyday moisture. Suitable for kitchens, entryways, and main living areas.' },
    { question: 'How much does Golden Choice laminate cost?', answer: 'Golden Choice laminate is $3.49 per square foot across all 6 colour options at BBS Flooring. One price, no tiers.' },
    { question: 'How many Golden Choice colours are available?', answer: 'BBS Flooring carries 6 Golden Choice laminate colours. The collection is intentionally curated — each colour covers a distinct aesthetic range. Visit our Markham showroom to see all options in person.' },
    { question: 'Where can I buy Golden Choice laminate?', answer: 'BBS Flooring at 6061 Highway 7, Unit B, Markham carries all 6 Golden Choice laminate products. Walk-ins welcome Monday–Saturday.' },
  ],
  hideBrandFilter: true,
  productFilter: (p) => has(p.brand, 'golden choice'),
  productSessionKey: 'golden-choice',
  productQueryKey: 'products-golden-choice',
};

// ══════════════════════════════════════════════════════════
// IMPRESSIVE FLOORING — TEMPORARILY UNAVAILABLE at BBS (all SKUs out of stock as of Oct 15, 2026)
// Page stays live for SEO; copy redirects to in-stock Canadian-made lines
// (Northernest, Sherwood Forest, Wickham) and BBS Reserve.
// ══════════════════════════════════════════════════════════

export const impressiveFlooringData = {
  route: 'ImpressiveFlooring',
  title: 'Impressive Flooring | Temporarily Unavailable at BBS',
  description: 'Impressive Flooring is temporarily unavailable at BBS in Markham. See the in-stock Canadian-made hardwood we carry instead. Call (647) 428-1111.',
  h1: 'Impressive Flooring — Temporarily Unavailable at BBS',
  subtitle: 'We are not taking new Impressive orders at the moment. Canadian-made engineered and solid hardwood from Northernest, Sherwood Forest and Wickham is in stock at our Markham showroom.',
  parentPage: null,
  schemaType: 'product',
  content: [
    {
      heading: 'Impressive is temporarily unavailable at BBS',
      body: `<p><strong>Impressive Flooring is not in stock at BBS Flooring right now, and we are not taking new Impressive orders at the moment.</strong> This page stays up so existing customers and anyone searching for the brand can find us, but nothing on it is available to order today.</p>
<p>If you were looking for Canadian-made hardwood, we stock other Canadian-made lines. See <a href="/canadian-made-flooring-gta">Canadian-made flooring in the GTA</a>, start with <a href="/northernest-flooring">Northernest</a>, or call (647) 428-1111 and we'll match you to something close.</p>`
    },
    {
      heading: 'About Impressive Flooring',
      body: `<p>Impressive's hardwood is Canadian-made — White Oak engineered planks (5", 6½" and wider, wire-brushed and UV-cured finishes) and ¾" solid Red Oak in 3¼" and 4¼" widths, Select and Select &amp; Better grades. The brand also sells imported vinyl plank and laminate.</p>
<p>That's the brand's general range, not a list of what we can supply. If you already have Impressive on your floor and need a repair or matching question answered, call us and we'll tell you what's realistic.</p>`
    },
    {
      heading: 'Canadian-Made Hardwood We Stock Right Now',
      body: `<p><a href="/northernest-flooring">Northernest</a> is our deepest Canadian-made line: <strong>63 engineered hardwood options</strong> in Hickory and White Oak from <strong>$3.49/sqft</strong> to $6.99, <strong>11 solid hardwood options</strong> in Maple, Red Oak and White Oak at $5.35–$5.89/sqft, and 10 laminate options at $2.89/sqft.</p>
<p>For solid, Sherwood Forest Products has <strong>16 Maple and Red Oak options from $5.49 to $6.99/sqft</strong>, and Wickham Hardwood Flooring has <strong>31 Maple and Red Oak options</strong> (call for pricing). In total we have 131 Canadian-made options in stock — see them all on our <a href="/canadian-made-flooring-gta">Canadian-made flooring</a> page.</p>`
    },
    {
      heading: 'BBS Reserve and Engineered Hardwood',
      body: `<p>Want a lower entry price or a different look? <a href="/bbs-reserve">BBS Reserve</a> is our own label — engineered oak from $3.49/sqft (sale) and vinyl plank from $1.79/sqft. You can also browse every in-stock option on our <a href="/engineered-hardwood">engineered hardwood</a> page.</p>
<p>Visit the showroom at 6061 Highway 7, Unit B, Markham to see samples in person. Free in-home measurements across the GTA.</p>`
    },
  ],
  faqItems: [
    { question: 'Is Impressive flooring available at BBS Flooring right now?', answer: 'No. Impressive is temporarily unavailable at BBS Flooring. None of their products are in stock and we are not taking new Impressive orders at the moment. We do stock other Canadian-made hardwood from Northernest, Sherwood Forest and Wickham. Call (647) 428-1111 and we\u2019ll help you find a close match.' },
    { question: 'Is Impressive flooring Canadian-made?', answer: 'Impressive\u2019s hardwood is Canadian-made \u2014 White Oak engineered and Red Oak solid, milled in Canada. Their vinyl and laminate lines are imported. Note that Impressive is temporarily unavailable at BBS.' },
    { question: 'What Canadian-made hardwood does BBS have in stock instead?', answer: 'Northernest has 63 engineered options (Hickory and White Oak) from $3.49 to $6.99 per square foot and 11 solid options (Maple, Red Oak, White Oak) at $5.35\u2013$5.89. Sherwood Forest Products has 16 solid Maple and Red Oak options from $5.60 to $6.60, and Wickham has 31 solid Maple and Red Oak options \u2014 call for pricing.' },
    { question: 'Is there a cheaper engineered hardwood option at BBS?', answer: 'Yes. Northernest Canadian-made engineered hardwood starts at $3.49 per square foot, and our own BBS Reserve label has engineered oak from $3.49/sqft on sale, with vinyl plank from $1.79/sqft. See the engineered hardwood page for everything in stock.' },
    { question: 'Where can I see Canadian-made hardwood in the GTA?', answer: 'BBS Flooring at 6061 Highway 7, Unit B, Markham has Canadian-made hardwood samples on display. Walk-ins welcome Monday\u2013Saturday. We offer free in-home measurements across the GTA.' },
  ],
  hideBrandFilter: true,
  productFilter: (p) => has(p.brand, 'impressive'),
  productSessionKey: 'impressive',
  productQueryKey: 'products-impressive',
};

// ══════════════════════════════════════════════════════════
// CANADIAN-MADE FLOORING GTA — AEO/SEO term-owner landing
// Aggregates the in-stock Canadian-made lines (Northernest, Sherwood Forest, Wickham)
// ══════════════════════════════════════════════════════════

export const canadianMadeFlooringData = {
  route: 'CanadianMadeFlooringGta',
  title: 'Canadian-Made Flooring GTA | Domestic Hardwood in Markham',
  description: 'Canadian-made flooring in the GTA: BBS Flooring in Markham stocks engineered hardwood from $3.49/sqft and solid from $5.35/sqft. Call (647) 428-1111.',
  h1: 'Canadian-Made Flooring in the GTA',
  subtitle: 'Real domestic hardwood, in stock in Markham. Canadian-made engineered White Oak and Hickory from $3.49/sqft and solid Maple, Red Oak and White Oak from $5.35/sqft. Free measurements across the GTA.',
  parentPage: null,
  schemaType: 'product',
  content: [
    {
      heading: 'Why Buy Canadian-Made Flooring?',
      body: `<p>Most flooring sold in the GTA is imported — shipped across an ocean, acclimatized to a factory floor thousands of kilometres away, and not necessarily built for Canadian humidity swings. <strong>Canadian-made hardwood is milled here, for homes here.</strong> That means tighter dimensional stability through our dry winters and humid summers, shorter supply chains, and dollars that stay in the domestic economy.</p>
<p>At BBS Flooring in Markham, we carry <strong>131 Canadian-made options</strong> across engineered, solid and laminate — real domestic product you can see and stand on in our showroom before you buy.</p>`
    },
    {
      heading: 'Canadian-Made Engineered Hardwood — from $3.49/sqft',
      body: `<p>Our Canadian-made engineered hardwood comes from <a href="/northernest-flooring">Northernest</a> — <strong>63 options in Hickory and White Oak, from $3.49/sqft to $6.99</strong>. Engineered construction pairs a real wood wear layer with a stable core, so it installs over concrete and in basements where solid hardwood can't go.</p>
<p>Want to compare more engineered options, including our own <a href="/bbs-reserve">BBS Reserve</a> label? Browse the full <a href="/engineered-hardwood">engineered hardwood</a> range.</p>`
    },
    {
      heading: 'Canadian-Made Solid Hardwood — from $5.35/sqft',
      body: `<p>For classic ¾" solid hardwood milled in Canada, Northernest has <strong>11 solid options in Maple, Red Oak and White Oak at $5.35–$5.89/sqft</strong>. Sherwood Forest Products adds <strong>16 Maple and Red Oak options from $5.49 to $6.99/sqft</strong>, and Wickham Hardwood Flooring carries <strong>31 Maple and Red Oak options</strong> (call for pricing). Nail-down solid hardwood is the buy-it-once floor — sandable and refinishable for decades.</p>`
    },
    {
      heading: 'See It in Markham Before You Buy',
      body: `<p>Canadian-made flooring is worth seeing in person — grain, colour, and finish read differently under real light than on a screen. Our Markham showroom at 6061 Highway 7, Unit B carries the domestic-hardwood range, and we offer <a href="/free-measurement">free in-home measurements</a> across the GTA — Markham, Richmond Hill, Vaughan, Scarborough, <a href="/canadian-made-flooring-toronto">Toronto</a>, and Durham.</p>`
    },
  ],
  faqItems: [
    { question: 'Where can I buy Canadian-made flooring in the GTA?', answer: 'BBS Flooring at 6061 Highway 7, Unit B, Markham stocks 131 Canadian-made options \u2014 engineered hardwood and solid hardwood from Northernest, Sherwood Forest Products and Wickham, plus Northernest laminate. Engineered starts at $3.49/sqft and solid at $5.35/sqft. Call (647) 428-1111 or visit the Markham showroom.' },
    { question: 'What flooring brands are Canadian-made?', answer: 'At BBS Flooring, our in-stock Canadian-made brands are Northernest (63 engineered hardwood, 11 solid hardwood and 10 laminate options), Sherwood Forest Products (16 solid hardwood options) and Wickham Hardwood Flooring (31 solid hardwood options).' },
    { question: 'Is Canadian-made hardwood better for Ontario homes?', answer: 'Canadian-made hardwood is milled for Canadian climate conditions, which typically means better dimensional stability through Ontario\u2019s dry winters and humid summers. Because it isn\u2019t shipped across an ocean and acclimatized in a distant factory, it\u2019s built from the start for the conditions it will actually live in.' },
    { question: 'How much does Canadian-made flooring cost in the GTA?', answer: 'At BBS Flooring, Canadian-made engineered hardwood starts at $3.49 per square foot and runs to $6.99 (Northernest). Canadian-made solid hardwood starts at $5.35 per square foot from Northernest, with Sherwood Forest at $5.60\u2013$6.60. Wickham solid is call-for-pricing. Prices are for in-stock inventory at our Markham showroom.' },
    { question: 'Do you deliver Canadian-made flooring across the GTA?', answer: 'Yes. BBS Flooring delivers across the GTA \u2014 warehouse pickup is free, garage delivery is $140, and inside-home delivery is $200. We also offer free in-home measurements throughout Markham, Richmond Hill, Vaughan, Scarborough, Toronto, and Durham.' },
  ],
  hideBrandFilter: true,
  productFilter: (p) => (p.is_canadian === true) || has(p.made_in, 'canada'),
  productSessionKey: 'canadian-made',
  productQueryKey: 'products-canadian-made',
};

// ══════════════════════════════════════════════════════════
// CANADIAN-MADE FLOORING TORONTO — city-term sibling of the GTA page
// Toronto has real search volume; distinct copy (neighbourhoods, Toronto framing)
// to avoid thin-duplicate risk. Same is_canadian aggregation + schema.
// ══════════════════════════════════════════════════════════

export const canadianMadeFlooringTorontoData = {
  route: 'CanadianMadeFlooringToronto',
  title: 'Canadian-Made Flooring Toronto | Domestic Hardwood Delivered',
  description: 'Buy Canadian-made flooring in Toronto — engineered hardwood from $3.49/sqft and solid from $5.35/sqft. In stock in Markham, free measurements across Toronto. (647) 428-1111.',
  h1: 'Canadian-Made Flooring in Toronto',
  subtitle: 'Domestic hardwood — engineered White Oak and Hickory from $3.49/sqft, solid Maple, Red Oak and White Oak from $5.35/sqft — built for Toronto homes. In stock now, with free in-home measurements across the city.',
  parentPage: null,
  schemaType: 'product',
  content: [
    {
      heading: 'Where to Buy Canadian-Made Flooring in Toronto',
      body: `<p>Most flooring on Toronto showroom floors is imported. If you specifically want <strong>Canadian-made hardwood</strong> — milled here, built for our climate — the selection narrows fast. BBS Flooring stocks <strong>131 Canadian-made options</strong> serving Toronto, across engineered and solid hardwood: <a href="/northernest-flooring">Northernest</a>, Sherwood Forest Products and Wickham Hardwood Flooring.</p>
<p>We're a short drive from the city in Markham, and we bring the samples to you — free in-home measurements across <strong>North York, Scarborough, Etobicoke, East York, and downtown Toronto</strong>. See the grain and colour in your own light before you commit.</p>`
    },
    {
      heading: 'Why Canadian-Made Matters for a Toronto Home',
      body: `<p>Toronto's climate is hard on flooring — dry, heated winters and humid summers mean wood expands and contracts all year. <strong>Canadian-made hardwood is milled and acclimatized for exactly these conditions</strong>, so it's more dimensionally stable than product shipped across an ocean and finished in a distant factory. Shorter supply chains, domestic support, and floors built from the start for the home they'll live in.</p>`
    },
    {
      heading: 'Canadian-Made Engineered & Solid — from $3.49/sqft',
      body: `<p>Our Canadian-made engineered hardwood is from <a href="/northernest-flooring">Northernest</a> — <strong>63 options in Hickory and White Oak from $3.49/sqft to $6.99</strong>. Engineered construction installs over concrete and in condos and basements where solid hardwood can't go — a big deal for Toronto's condo and older-home mix.</p>
<p>For classic ¾" solid hardwood milled in Canada, pricing starts at <strong>$5.35/sqft</strong> (Northernest Maple, Red Oak and White Oak), with Sherwood Forest Products from $5.60 and Wickham Hardwood Flooring on call-for-pricing — the buy-it-once floor for main-floor living areas.</p>`
    },
    {
      heading: 'Delivery & Measurement Across Toronto',
      body: `<p>We deliver across Toronto — warehouse pickup is free, garage delivery $140, inside-home $200 — and offer <a href="/free-measurement">free in-home measurements</a> throughout the city and the wider GTA. Prefer to browse first? See the full domestic range at our <a href="/canadian-made-flooring-gta">Canadian-made flooring</a> collection or visit the Markham showroom at 6061 Highway 7, Unit B.</p>`
    },
  ],
  faqItems: [
    { question: 'Where can I buy Canadian-made flooring in Toronto?', answer: 'BBS Flooring stocks 131 Canadian-made options serving Toronto \u2014 hardwood from Northernest, Sherwood Forest Products and Wickham \u2014 from our Markham showroom at 6061 Highway 7, Unit B. Engineered starts at $3.49/sqft, solid at $5.35/sqft. We deliver across Toronto and offer free in-home measurements throughout North York, Scarborough, Etobicoke, and downtown. Call (647) 428-1111.' },
    { question: 'Is Canadian-made hardwood better for Toronto\u2019s climate?', answer: 'Yes \u2014 Canadian-made hardwood is milled and acclimatized for Canadian conditions, so it handles Toronto\u2019s dry heated winters and humid summers with better dimensional stability than imported product finished in a distant factory. It\u2019s built from the start for the climate it will live in.' },
    { question: 'Do you deliver Canadian-made flooring in Toronto?', answer: 'Yes. BBS Flooring delivers across Toronto \u2014 warehouse pickup is free, garage delivery is $140, and inside-home delivery is $200. We also offer free in-home measurements throughout Toronto and the GTA.' },
    { question: 'What Canadian-made flooring is good for a Toronto condo?', answer: 'For condos, Canadian-made engineered hardwood is the strongest choice \u2014 its dimensionally-stable core installs over concrete subfloors that solid hardwood can\u2019t handle. Northernest\u2019s engineered line (Hickory and White Oak) starts at $3.49/sqft. For fully below-grade or moisture-heavy spaces, waterproof vinyl is also worth considering.' },
    { question: 'How much does Canadian-made flooring cost in Toronto?', answer: 'At BBS Flooring, Canadian-made engineered hardwood starts at $3.49 per square foot and runs to $6.99, and Canadian-made solid hardwood starts at $5.35 per square foot. Wickham solid is call-for-pricing. Prices are for in-stock inventory delivered across Toronto.' },
  ],
  hideBrandFilter: true,
  productFilter: (p) => (p.is_canadian === true) || has(p.made_in, 'canada'),
  productSessionKey: 'canadian-made-toronto',
  productQueryKey: 'products-canadian-made-toronto',
};
