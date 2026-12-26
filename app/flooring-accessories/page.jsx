import Link from 'next/link';
import SuppliesShopClient from '@/components/SuppliesShopClient';
import { faqSchema, JsonLd, SHOWROOM_PLACE } from '@/lib/schemas';
import { getSuppliesCatalog } from '@/lib/suppliesCatalog';
import { buildCategorySection } from '@/lib/supplyGuides';
import { resolveProPicks, familyUrl, stockInfo } from '@/lib/supplyFamilies';
import { Package } from 'lucide-react';
import TableScroll from '@/components/TableScroll';

export const revalidate = 3600;

export const metadata = {
  // No "| BBS Flooring" here — the root layout's title template appends it
  // (Sep 13 fix: the live tag read "… | BBS Flooring | BBS Flooring").
  title: 'Flooring Accessories & Installation Supplies — Markham',
  description:
    'Underlay (foam, DMX 1-Step, cork), adhesives, primers, subfloor levelling, moisture barriers, floor vents, trim and baseboards to finish your floor. In stock in Markham, priced per unit, add to your order online.',
  alternates: { canonical: '/flooring-accessories' },
};

const EXAMPLE_SQFT = 500;
const UNIT_PLURAL = { gal: 'gal', pail: 'pails', bag: 'bags', roll: 'rolls', tube: 'tubes', each: 'pieces', kit: 'kits', piece: 'pieces' };
function coverageSentence(item) {
  if (!item.coverage_sqft) return null;
  const needed = Math.ceil(EXAMPLE_SQFT / item.coverage_sqft);
  const word = needed === 1 ? item.unit : (UNIT_PLURAL[item.unit] || `${item.unit}s`);
  return `1 ${item.unit} covers ~${item.coverage_sqft} sqft — a ${EXAMPLE_SQFT} sqft floor needs about ${needed} ${word}.`;
}

// Section definitions: DB `category` → display group. Order = buyer intent
// (underlay/moisture first — highest existing traffic — down to tools).
// 'transition' is intentionally excluded: the live T-Mould/Reducer/Stair
// Nosing box stays PDP-only per the hard constraint in this build's brief.
// Hub shows ≤ SECTION_CAP families per section; `seeAllHref` = the category
// page that carries the full list (sections without one get a client-side
// "Show all" instead).
const SECTION_CAP = 8;
function buildSections(catalog) {
  const sec = ({ seeAllHref, ...def }) => ({ ...buildCategorySection(catalog, def), seeAllHref: seeAllHref || null });
  return [
    sec({
      id: 'underlay',
      title: 'Underlay & Acoustic Mats',
      note: 'Sold per full roll. Underlay is mandatory under floating laminate — foam for most rooms, DMX 1-Step or the 5mm airflow pad over concrete, natural cork when sound is the priority.',
      categories: ['underlay'],
      seeAllHref: '/flooring-accessories/underlay-moisture-barriers',
    }),
    sec({
      id: 'moisture-barriers',
      title: 'Moisture Barriers',
      note: 'Poly film and wax paper laid under the floor to stop moisture wicking up from a slab or subfloor before it can warp or mould your new flooring.',
      categories: ['moisture_barrier'],
      seeAllHref: '/flooring-accessories/underlay-moisture-barriers',
    }),
    sec({
      id: 'adhesives-primers',
      title: 'Adhesives & Primers',
      note: 'Glue-down vinyl and engineered hardwood adhesives, seam sealer, and the primers that make them bond properly to concrete or plywood subfloors.',
      categories: ['adhesive', 'primer'],
      seeAllHref: '/flooring-accessories/adhesives-primers',
    }),
    sec({
      id: 'subfloor-prep',
      title: 'Subfloor Prep',
      note: 'Self-levelling underlayment and patch/skimcoat compounds — flatten a subfloor before any floating or glue-down install so the new floor doesn\u2019t telegraph every dip.',
      categories: ['subfloor_prep'],
      seeAllHref: '/flooring-accessories/subfloor-prep',
    }),
    sec({
      id: 'quarter-round',
      title: 'Shoe Moulding & Quarter Round',
      note: 'Finishes the floor-to-baseboard gap for a clean edge. Sold per full piece.',
      categories: ['trim'],
    }),
    sec({
      id: 'baseboards',
      title: 'Baseboards',
      note: 'Paint-grade MDF, eight profiles. Sold per full 10ft piece.',
      categories: ['baseboard'],
    }),
    sec({
      id: 'floor-vents',
      title: 'Floor Vents',
      note: 'Wood and metal floor registers finished to match your new floor — the easiest whole-room add-on there is.',
      categories: ['floor_vent'],
      seeAllHref: '/flooring-accessories/floor-vents',
    }),
    sec({
      id: 'stairs',
      title: 'Stair Treads & Posts',
      note: 'Unfinished hardwood box treads, returns and posts — stain them to match the floor. Priced per piece; most sizes are order-in.',
      categories: ['stair'],
    }),
    sec({
      id: 'installer-tools',
      title: 'Installer Tools',
      note: 'Pro-grade tapping blocks, pull bars, trowels, spreaders and install kits for DIY installs.',
      categories: ['tools'],
      seeAllHref: '/flooring-accessories/installer-tools',
    }),
    sec({
      id: 'fasteners',
      title: 'Fasteners & Screws',
      note: 'Subfloor and underlayment screws by the box — the fix for a squeaky subfloor before the new floor goes down.',
      categories: ['fasteners'],
    }),
    sec({
      id: 'repair',
      title: 'Repair & Touch-Up',
      note: 'Colour-matched putty and repair kits for chips, gouges and scratches in wood, laminate and vinyl.',
      categories: ['repair'],
    }),
    sec({
      id: 'floor-care',
      title: 'Floor Care & Cleaners',
      note: 'Manufacturer-approved cleaners that keep the finish warranty intact — no vinegar, no steam mops.',
      categories: ['cleaner'],
    }),
    sec({
      id: 'protection',
      title: 'Surface Protection',
      note: 'Temporary floor protection for renovations — keep the new floor new while the trades finish.',
      categories: ['protection'],
    }),
  ];
}

const BASE_FAQ_ITEMS = [
  {
    question: 'Do I need underlay for laminate flooring?',
    answer:
      'Yes. Floating laminate almost always needs a separate underlay unless the plank has a pad already attached to the back. Underlay cushions the floor, quiets footsteps, and — on our 3mm black and 5mm airflow pads — adds a moisture barrier. The only common exception is thick 14mm laminate or any board that lists an attached IXPE/pre-attached pad in its specs. If you are in a Markham condo or a basement over concrete, use the 3mm black or 5mm airflow underlay so you meet condo sound requirements and block subfloor moisture.',
  },
  {
    question: 'What underlay is best for a condo?',
    answer:
      'For condos we recommend the 3mm black acoustic underlay. It is rated IIC 72 / STC 73, which comfortably clears most Toronto condo board sound-transmission requirements, and it includes a built-in moisture barrier. It is a small upgrade over standard 2.5mm white foam but it is the one that keeps you onside with the building.',
  },
  {
    question: 'What underlay do I need over concrete or in a basement?',
    answer:
      'Over concrete or below grade, moisture is the enemy. Use the 5mm airflow bubble underlay — its dimpled air-gap design lets the slab breathe and lifts the floor off any surface moisture, while still soundproofing at IIC 72 / STC 73. The 3mm black is the step-down option if height is tight.',
  },
  {
    question: 'Do I need underlay for vinyl plank flooring?',
    answer:
      'Usually not. Most vinyl (SPC/LVP) sold today comes with a pad already attached to the back, and adding a second pad under it (pad-on-pad) can void the warranty and make the floor feel spongy. Only bare vinyl with no attached pad needs a thin underlay. If you are unsure, check the plank spec or ask us and we will tell you exactly what your SKU needs.',
  },
  {
    question: 'How many pieces of quarter round or baseboard do I need?',
    answer:
      'Estimate the perimeter of the room (roughly 4.5 \u00d7 the square root of the floor area gives a safe number for a not-perfectly-square room), then divide by the length of the piece — quarter round and baseboards come in 10ft sticks. Add a little for cuts and corners. Add your floor to the cart first and our buy box will suggest a starting quantity automatically.',
  },
  {
    question: 'Can I buy accessories without buying flooring?',
    answer:
      'Yes. Everything on this page can be added to your cart and ordered on its own — underlay, adhesive, subfloor prep, quarter round, shoe moulding and baseboards. Pick up free at our Markham showroom.',
  },
];

// Supply FAQs — every number below is derived from the live coverage_sqft on
// the `supplies` table (via coverageSentence), never hand-typed, so this stays
// correct if a Prosol re-import changes a pack size or price.
function buildSupplyFaq(catalog) {
  const byKey = catalog.byKey || {};
  const henry630 = byKey['AR630-04'];
  const mapei = byKey['prosol_eco983'];
  const ardexK15 = byKey['AR-K-15'];
  const robertsPoly = byKey['Q70115'];
  const waxPaper = byKey['prosol_wax_paper'];

  const items = [];
  if (henry630) {
    items.push({
      question: 'What adhesive do I need for glue-down vinyl flooring?',
      answer: `Full-spread glue-down vinyl (as opposed to click-lock floating vinyl) needs a dedicated vinyl adhesive — we stock Henry 630 PeachPro for standard subfloors and Henry 695 for high-relative-humidity concrete slabs. ${coverageSentence(henry630)} Always prime a bare or porous concrete subfloor first (Ardex P 4 or P 51) so the adhesive bonds properly instead of the vinyl lifting later.`,
    });
  }
  if (mapei) {
    items.push({
      question: 'Do I need glue for engineered hardwood?',
      answer: `Only if it's a glue-down (full-spread) install rather than a floating or nail-down one — check your plank spec. For glue-down engineered hardwood we stock Mapei Ultrabond ECO 983, a moisture-control MS-polymer adhesive. ${coverageSentence(mapei)}`,
    });
  }
  if (ardexK15) {
    items.push({
      question: 'How do I flatten an uneven subfloor before installing new flooring?',
      answer: `Self-levelling underlayment pours over the existing subfloor and cures flat, so dips don't telegraph through the new floor. We stock Ardex K 15 (best for larger low spots) and Custom LevelQuik ES. ${coverageSentence(ardexK15)} Both need a compatible primer first — ask us which one your subfloor needs.`,
    });
  }
  if (robertsPoly) {
    items.push({
      question: 'What is a moisture barrier and do I need one?',
      answer: `A moisture barrier is a poly film or wax paper layer between your subfloor and the new floor that blocks ground/slab moisture from wicking up and warping the wood or mould your new flooring. It's mandatory under nail-down solid hardwood (we use wax paper) and recommended under laminate/engineered floors sitting on concrete (we use Roberts 6-mil poly). ${coverageSentence(robertsPoly)}`,
    });
  }
  if (waxPaper) {
    items.push({
      question: 'What goes under nail-down solid hardwood flooring?',
      answer: `Rosin/wax paper goes down first, stapled to the subfloor, before every nail-down solid hardwood install — it reduces squeaks and blocks moisture wicking from the subfloor. ${coverageSentence(waxPaper)} It's a required line item on every solid hardwood Install Kit on our product pages.`,
    });
  }
  return items;
}

// "Foam vs DMX vs cork" — the GEO/AEO block Abram asked for (Sep 13). Every
// price is read live from the catalogue (per-sqft = retail / coverage_sqft) so
// a Prosol re-import or price change never leaves a stale number in the copy.
// A row only renders when its family is ACTIVE, so this stays truthful while
// DMX / cork are hidden.
const UNDERLAY_COMPARE = [
  { key: 'underpad_2_5_white', label: 'Foam (2.5–3mm)', best: 'Most laminate rooms above grade', moisture: '3mm black adds a barrier', sound: 'IIC 52–72', feel: 'Standard' },
  { key: 'DMX1-STEP2', label: 'DMX 1-Step 2.0', best: 'Basements & concrete slabs', moisture: 'Air-gap + vapour barrier', sound: 'Sound + thermal break', feel: 'Firm, warm' },
  { key: 'underpad_5_airflow', label: '5mm airflow bubble', best: 'Concrete when height allows', moisture: 'Air-gap dimples', sound: 'IIC 72', feel: 'Cushioned' },
  { key: 'CRZR-3', label: 'Natural cork (3–6mm)', best: 'Condos with a strict sound spec', moisture: 'Needs a poly barrier over concrete', sound: 'Best of the four', feel: 'Warm, eco' },
];
function buildUnderlayCompare(catalog) {
  const byKey = catalog.byKey || {};
  return UNDERLAY_COMPARE.map((row) => {
    const item = byKey[row.key];
    if (!item || item.price == null || !item.coverage_sqft) return null;
    return { ...row, perSqft: item.price / item.coverage_sqft, price: item.price, unit: item.unit, coverage: item.coverage_sqft };
  }).filter(Boolean);
}
function UnderlayCompare({ rows }) {
  if (rows.length < 2) return null;
  return (
    <TableScroll className="mt-6">
      <h3 className="font-semibold text-slate-900">Foam vs DMX vs cork — which underlay?</h3>
      <table className="mt-3 w-full text-sm text-left border-separate border-spacing-0">
        <thead>
          <tr className="text-xs uppercase tracking-wide text-slate-500">
            <th className="py-2 pr-3 font-semibold">Underlay</th>
            <th className="py-2 pr-3 font-semibold">Best for</th>
            <th className="py-2 pr-3 font-semibold">Moisture</th>
            <th className="py-2 pr-3 font-semibold">Sound</th>
            <th className="py-2 pr-3 font-semibold whitespace-nowrap">Price / sqft</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-slate-200 align-top">
              <td className="py-2.5 pr-3 font-semibold text-slate-900 whitespace-nowrap">{r.label}</td>
              <td className="py-2.5 pr-3 text-slate-600">{r.best}</td>
              <td className="py-2.5 pr-3 text-slate-600">{r.moisture}</td>
              <td className="py-2.5 pr-3 text-slate-600">{r.sound}</td>
              <td className="py-2.5 pr-3 text-slate-900 whitespace-nowrap">
                ${r.perSqft.toFixed(2)}
                <span className="block text-[11px] text-slate-500">${r.price.toFixed(2)} / {r.coverage} sqft {r.unit}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  );
}

// DMX / cork FAQs — rendered only while those families are active, prices live.
function buildUnderlayFaq(catalog) {
  const byKey = catalog.byKey || {};
  const dmx = byKey['DMX1-STEP2'];
  const cork = byKey['CRZR-3'];
  const foam = byKey['underpad_2_5_white'];
  const items = [];
  if (dmx) {
    items.push({
      question: 'What is DMX 1-Step underlay and when should I use it?',
      answer: `DMX 1-Step 2.0 is a dimpled polyethylene underlay for floating laminate, click vinyl and engineered hardwood over concrete. The dimples create an air gap under the floor so slab moisture can evaporate instead of soaking into the planks, and the sheet doubles as a vapour barrier, thermal break and sound layer. Use it in basements, slab-on-grade rooms and any concrete floor without in-floor heat. ${coverageSentence(dmx)} Tape the seams; no separate poly is needed.${foam ? ` It costs about ${(dmx.price / dmx.coverage_sqft / (foam.price / foam.coverage_sqft)).toFixed(0)}× a basic foam pad per square foot, which is the price of not replacing a mouldy basement floor.` : ''}`,
    });
    items.push({
      question: 'DMX vs foam underlay — which is better?',
      answer: 'Above grade over plywood, standard foam is all a laminate floor needs. Over concrete or below grade, DMX 1-Step (or our 5mm airflow bubble pad) wins because the air-gap dimples let moisture escape while a flat foam pad traps it against the slab. If a condo board asks for a sound rating, the 3mm black foam (IIC 72) or natural cork is the better lever than DMX.',
    });
  }
  if (cork) {
    items.push({
      question: 'Is cork underlay worth it?',
      answer: `Yes when sound is the priority. Natural cork is the quietest common underlay and it is what most Toronto condo boards recognise for impact-sound compliance under floating floors. It is warmer underfoot and made from a renewable material. Two caveats: cork is not a moisture barrier, so over concrete lay 6-mil poly first, and it is priced per square foot well above foam. ${coverageSentence(cork)} We sell 3mm and 6mm rolls plus 2 × 3 ft sheets for small rooms.`,
    });
  }
  return items;
}

function breadcrumbSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://bbsflooring.ca/' },
      { '@type': 'ListItem', position: 2, name: 'Flooring Accessories', item: 'https://bbsflooring.ca/flooring-accessories' },
    ],
  };
}

// One Product node per FAMILY (S5). Single-member = plain Offer with gtin;
// multi-member = AggregateOffer (low/high/count). Per-member detail lives on
// the family page's own Product node.
function supplyProductsSchema(sections) {
  const products = [];
  for (const section of sections) {
    for (const fam of section.items) {
      if (fam.priceLow == null) continue;
      const p = fam.primary;
      const offers = fam.isMulti
        ? {
            '@type': 'AggregateOffer',
            lowPrice: String(fam.priceLow),
            highPrice: String(fam.priceHigh),
            priceCurrency: 'CAD',
            offerCount: fam.offerCount,
            availability: stockInfo(fam.bestTier).schema,
            url: `https://bbsflooring.ca${familyUrl(fam)}`,
          }
        : {
            '@type': 'Offer',
            price: String(p.price),
            priceCurrency: 'CAD',
            availability: stockInfo(p.stockTier).schema,
            availableAtOrFrom: SHOWROOM_PLACE,
            url: `https://bbsflooring.ca${familyUrl(fam)}`,
            ...(p.upc ? { gtin: p.upc } : {}),
          };
      products.push({
        '@type': 'Product',
        name: fam.name,
        ...(fam.brand ? { brand: { '@type': 'Brand', name: fam.brand } } : {}),
        ...(fam.image ? { image: fam.image } : {}),
        category: section.title,
        sku: p.code,
        offers,
      });
    }
  }
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Flooring Accessories & Installation Supplies',
    url: 'https://bbsflooring.ca/flooring-accessories',
    numberOfItems: products.length,
    itemListElement: products.map((p, i) => ({ '@type': 'ListItem', position: i + 1, item: p })),
  };
}

// "Shop by your floor" — the hub's first job is to answer "what do I need for
// MY floor" with one pro's pick + the why, before the buyer scrolls 13 categories.
function ProPicks({ picks }) {
  if (picks.length === 0) return null;
  return (
    <section className="mt-12" id="shop-by-floor">
      <h2 className="text-2xl font-bold text-slate-900">Shop by your floor</h2>
      <p className="mt-1 text-slate-600 max-w-2xl">
        One pro&apos;s pick per floor type — the product our own installers reach for first, and why. See every option in the categories below.
      </p>
      <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {picks.map((pick) => {
          const fam = pick.family;
          const tier = stockInfo(fam.bestTier);
          const price = fam.priceLow == null ? null : fam.isMulti && fam.priceLow !== fam.priceHigh ? `from $${fam.priceLow.toFixed(2)}` : `$${fam.priceLow.toFixed(2)}`;
          return (
            <div key={pick.id} className="rounded-2xl border border-slate-200 bg-white p-4 flex gap-4">
              <Link href={familyUrl(fam)} className="flex-none w-24 h-24 rounded-xl bg-slate-50 border border-slate-100 overflow-hidden flex items-center justify-center">
                {fam.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={fam.image} alt={fam.name} className="w-full h-full object-cover" loading="lazy" />
                ) : (
                  <Package className="w-8 h-8 text-slate-300" />
                )}
              </Link>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">{pick.title}</div>
                <Link href={familyUrl(fam)} className="mt-0.5 block font-semibold text-slate-900 leading-snug hover:text-amber-700 hover:underline">
                  {fam.name}
                </Link>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed line-clamp-3">{pick.why}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  {price && <span className="font-bold text-slate-900">{price}</span>}
                  <span className="text-slate-500">{tier.short}</span>
                  <Link href={pick.floorUrl} className="text-amber-700 underline">shop {pick.title.toLowerCase().replace(/ \(.*\)$/, '')}</Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default async function FlooringAccessoriesPage() {
  const catalog = await getSuppliesCatalog();
  const sections = buildSections(catalog);
  const picks = resolveProPicks(catalog);
  const underlayCompare = buildUnderlayCompare(catalog);
  const faqItems = [...BASE_FAQ_ITEMS, ...buildUnderlayFaq(catalog), ...buildSupplyFaq(catalog)];

  return (
    <>
      <JsonLd data={[supplyProductsSchema(sections), breadcrumbSchema(), faqSchema(faqItems)]} />

      <div className="max-w-6xl mx-auto px-4 py-12">
        {/* Breadcrumb */}
        <nav className="text-sm text-slate-500 mb-4" aria-label="Breadcrumb">
          <Link href="/" className="hover:text-amber-600">Home</Link>
          <span className="mx-2">/</span>
          <span className="text-slate-700">Flooring Accessories</span>
        </nav>

        {/* Hero */}
        <header className="max-w-3xl">
          <h1 className="text-3xl sm:text-4xl font-bold text-slate-900">Flooring Accessories & Installation Supplies</h1>
          {/* Mobile: one line, so the first product is on screen 1 (Sep 13). */}
          <p className="mt-2 text-slate-600 sm:hidden">
            Underlay, adhesives, subfloor prep, trim and vents — Markham pickup, priced per unit.
          </p>
          <p className="mt-3 text-lg text-slate-600 hidden sm:block">
            Everything you need to finish the job — underlay, adhesives, primers, subfloor levelling,
            moisture barriers, floor vents, trim and baseboards. In stock at our Markham showroom,
            priced per unit, and easy to add to your flooring order online.
          </p>
          <div className="mt-4 sm:mt-5 flex flex-wrap gap-2 sm:gap-3">
            <Link href="#shop-by-floor" className="rounded-lg bg-amber-600 px-4 py-2 text-slate-900 text-sm font-semibold hover:bg-amber-700">Shop by your floor</Link>
            <Link href="#underlay" className="rounded-lg border border-slate-300 px-4 py-2 text-slate-700 text-sm font-semibold hover:border-amber-400">Underlay</Link>
            <Link href="#adhesives-primers" className="rounded-lg border border-slate-300 px-4 py-2 text-slate-700 text-sm font-semibold hover:border-amber-400">Adhesives & primers</Link>
            <Link href="/products" className="hidden sm:inline-flex rounded-lg border border-slate-300 px-4 py-2 text-slate-700 text-sm font-semibold hover:border-amber-400">Browse flooring</Link>
            <Link href="/contact" className="hidden sm:inline-flex rounded-lg border border-slate-300 px-4 py-2 text-slate-700 text-sm font-semibold hover:border-amber-400">Ask about your project</Link>
          </div>
        </header>

        <ProPicks picks={picks} />

        {/* The underlay story — the AI-citable / GEO block */}
        <section className="mt-12 rounded-2xl bg-slate-50 border border-slate-200 p-6 sm:p-8">
          <h2 className="text-2xl font-bold text-slate-900">Do you need underlay for your floor?</h2>
          <p className="mt-2 text-slate-600 max-w-3xl">
            Underlay is the layer between your subfloor and a floating floor. Get it right and the
            floor is quieter, warmer underfoot, and protected from moisture. Get it wrong and you can
            void a warranty or fail a condo sound inspection. Here is the short version.
          </p>
          <div className="mt-6 grid sm:grid-cols-3 gap-5">
            <div className="rounded-xl bg-white border border-slate-200 p-5">
              <h3 className="font-semibold text-slate-900">Laminate</h3>
              <p className="mt-1 text-sm text-slate-600">
                Almost always needs underlay — unless it is thick 14mm or has an attached pad. In a
                condo or over concrete, step up to the 3mm black (moisture barrier + condo-grade
                quiet) or 5mm airflow.
              </p>
            </div>
            <div className="rounded-xl bg-white border border-slate-200 p-5">
              <h3 className="font-semibold text-slate-900">Vinyl (SPC/LVP)</h3>
              <p className="mt-1 text-sm text-slate-600">
                Usually already has a pad attached — do not add a second one. Glue-down vinyl doesn&apos;t
                take underlay at all — it needs adhesive instead (see Adhesives & Primers below).
              </p>
            </div>
            <div className="rounded-xl bg-white border border-slate-200 p-5">
              <h3 className="font-semibold text-slate-900">Basement / concrete</h3>
              <p className="mt-1 text-sm text-slate-600">
                Moisture is the risk. Use a dimpled air-gap pad — DMX 1-Step or our 5mm airflow bubble —
                so the slab can breathe and the floor sits above any surface moisture.
              </p>
            </div>
          </div>
          <UnderlayCompare rows={underlayCompare} />
          <p className="mt-5 text-sm text-slate-500">
            Still unsure? Tell us your floor and where it is going — <Link href="/contact" className="text-amber-700 underline">we will tell you the exact underlay</Link> your SKU needs, no guessing.
          </p>
        </section>

        {/* The shop grid */}
        <div className="mt-14">
          <SuppliesShopClient sections={sections} cap={SECTION_CAP} />
        </div>

        {/* Cross-links */}
        <section className="mt-14 rounded-2xl border border-slate-200 p-6 sm:p-8">
          <h2 className="text-xl font-bold text-slate-900">Buying flooring too?</h2>
          <p className="mt-2 text-slate-600">
            Add your floor first and the Install Kit on the product page sizes the right underlay,
            adhesive or trim for you automatically — no math required.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/laminate" className="rounded-lg border border-slate-300 px-4 py-2 text-slate-700 text-sm font-semibold hover:border-amber-400">Laminate flooring</Link>
            <Link href="/vinyl" className="rounded-lg border border-slate-300 px-4 py-2 text-slate-700 text-sm font-semibold hover:border-amber-400">Vinyl flooring</Link>
            <Link href="/engineered-hardwood" className="rounded-lg border border-slate-300 px-4 py-2 text-slate-700 text-sm font-semibold hover:border-amber-400">Engineered hardwood</Link>
            <Link href="/installation" className="rounded-lg border border-slate-300 px-4 py-2 text-slate-700 text-sm font-semibold hover:border-amber-400">Professional installation</Link>
          </div>
        </section>

        {/* FAQ (visible + matches JSON-LD) */}
        <section className="mt-14 max-w-3xl">
          <h2 className="text-2xl font-bold text-slate-900">Flooring accessory & supply FAQ</h2>
          <div className="mt-6 space-y-6">
            {faqItems.map((f) => (
              <div key={f.question}>
                <h3 className="font-semibold text-slate-900">{f.question}</h3>
                <p className="mt-1 text-slate-600 text-sm leading-relaxed">{f.answer}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
