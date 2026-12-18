/**
 * Shared JSON-LD schema generators for BBS Flooring.
 * Used by server-component page wrappers to inject structured data at build time.
 */

import { GOOGLE_REVIEW_COUNT, GOOGLE_RATING } from './service-constants';
import { TRIM } from '../data/flooringCostFigures';

// Keep in sync with components/LocalBusinessJsonLd.jsx (same #business node)
const BBS_SAME_AS = [
  'https://www.facebook.com/bbsflooring',
  'https://www.instagram.com/bbsflooring',
  'https://g.co/kgs/N1qmHvP',
  'https://www.yelp.ca/biz/bbs-flooring-markham',
  'https://homestars.com/companies/2830587-bbs-flooring',
];

// Markham showroom (6061 Highway 7) — matches app/flooring-in/[city]/page.jsx
const BBS_GEO = {
  '@type': 'GeoCoordinates',
  latitude: 43.85905624535496,
  longitude: -79.25622102326802,
};

const BBS_BUSINESS = {
  '@type': 'LocalBusiness',
  '@id': 'https://bbsflooring.ca/#business',
  name: 'BBS Flooring',
  telephone: '(647) 428-1111',
  url: 'https://bbsflooring.ca',
  image: [
    'https://cdn.bbsflooring.ca/storage/v1/object/public/blog-images/bbs-logo-official-v2.png',
    'https://cdn.bbsflooring.ca/storage/v1/object/public/blog-images/gallery/flooring-project-1.webp',
  ],
  address: {
    '@type': 'PostalAddress',
    streetAddress: '6061 Highway 7, Unit B',
    addressLocality: 'Markham',
    addressRegion: 'ON',
    postalCode: 'L3P 3B2',
    addressCountry: 'CA',
  },
  openingHoursSpecification: [
    { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], opens: '10:00', closes: '17:00' },
  ],
  priceRange: '$$',
  aggregateRating: {
    '@type': 'AggregateRating',
    ratingValue: GOOGLE_RATING,
    reviewCount: String(GOOGLE_REVIEW_COUNT),
    bestRating: '5',
  },
};

const GTA_AREAS = [
  { '@type': 'City', name: 'Markham' },
  { '@type': 'City', name: 'Toronto' },
  { '@type': 'City', name: 'Durham' },
  { '@type': 'City', name: 'Richmond Hill' },
  { '@type': 'City', name: 'Vaughan' },
  { '@type': 'City', name: 'Stouffville' },
  { '@type': 'City', name: 'Scarborough' },
  { '@type': 'City', name: 'Pickering' },
  { '@type': 'City', name: 'Ajax' },
  { '@type': 'City', name: 'Whitby' },
];

function unitOffer(name, price, unit, description) {
  const offer = {
    '@type': 'Offer',
    name,
    price: String(price),
    priceCurrency: 'CAD',
    priceSpecification: {
      '@type': 'UnitPriceSpecification',
      price: String(price),
      priceCurrency: 'CAD',
      unitText: unit,
    },
  };
  if (description) offer.description = description;
  return offer;
}

function catalogOffer(name, price, unit) {
  return {
    '@type': 'Offer',
    itemOffered: { '@type': 'Service', name },
    price: String(price),
    priceCurrency: 'CAD',
    priceSpecification: {
      '@type': 'UnitPriceSpecification',
      price: String(price),
      priceCurrency: 'CAD',
      unitText: unit,
    },
  };
}

// ── Installation Service Schema (13 offers + HowTo) ─────────────────────────

export function installationSchemas() {
  const service = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Professional Flooring Installation Services',
    provider: { ...BBS_BUSINESS },
    serviceType: 'Flooring Installation',
    areaServed: GTA_AREAS.slice(0, 5),
    offers: [
      unitOffer('Solid/Engineered Hardwood Installation (Nail Down)', '2.25', 'per square foot'),
      unitOffer('Engineered Hardwood Installation (Glue-Down)', '3.25', 'per square foot'),
      unitOffer('Herringbone Installation (Glue-Down)', '4.25', 'per square foot'),
      unitOffer('Laminate/Vinyl Flooring Installation', '2.00', 'per square foot'),
      unitOffer('Tile Installation', '10.00', 'per square foot'),
      unitOffer('Hardwood Removal', '1.50', 'per square foot'),
      unitOffer('Vinyl/Laminate Removal', '1.25', 'per square foot'),
      unitOffer('Carpet Removal', '1.00', 'per square foot'),
      unitOffer('Tile Removal', '3.00', 'per square foot'),
      unitOffer('Standard Baseboard Installation', TRIM.baseboard.toFixed(2), 'per linear foot'),
      unitOffer('Shoe Moulding Installation', TRIM.shoe.toFixed(2), 'per linear foot'),
      unitOffer('Garage Delivery', '140.00', 'flat rate', 'Flat rate $140'),
      unitOffer('Inside Delivery', '200.00', 'flat rate', 'Required for installation jobs'),
    ],
  };

  const howTo = {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: 'How to Get Professional Flooring Installed by BBS Flooring',
    description: 'Our 6-step flooring installation process from free consultation to final walkthrough, serving Markham, Toronto, and Durham.',
    totalTime: 'P3D',
    estimatedCost: { '@type': 'MonetaryAmount', currency: 'CAD', value: '2.00' },
    step: [
      { '@type': 'HowToStep', position: 1, name: 'Free Consultation', text: 'We discuss your needs, assess your space, and recommend the best flooring options for your home or business.' },
      { '@type': 'HowToStep', position: 2, name: 'Detailed Estimate', text: 'Get a clear, upfront quote with transparent pricing — no surprises or hidden fees.' },
      { '@type': 'HowToStep', position: 3, name: 'Preparation', text: 'We move furniture as needed, remove old flooring, and prepare the subfloor for a perfect installation.' },
      { '@type': 'HowToStep', position: 4, name: 'Expert Installation', text: 'Our experienced team installs your new flooring with precision and care, ensuring perfect results.' },
      { '@type': 'HowToStep', position: 5, name: 'Clean-Up', text: 'We leave your space spotless and ready to enjoy — all debris and materials are removed.' },
      { '@type': 'HowToStep', position: 6, name: 'Final Walkthrough', text: 'We review the finished work with you to ensure complete satisfaction before we leave.' },
    ],
  };

  return [service, howTo];
}

// ── Stairs Service Schema (7 offers via OfferCatalog) ────────────────────────

export function stairsSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Staircase Renovation and Installation Services',
    description: 'Professional staircase refinishing, hardwood stair tread installation, vinyl stair caps, railing installation, and complete staircase renovations in Markham, Toronto, and Durham Region.',
    provider: { ...BBS_BUSINESS },
    serviceType: 'Staircase Renovation and Installation',
    areaServed: GTA_AREAS.slice(0, 6),
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Staircase Services',
      itemListElement: [
        catalogOffer('Stair Tread Refinishing (Sand & Restain)', '125.00', 'per step'),
        catalogOffer('New Straight Stair Treads', '185.00', 'per step'),
        catalogOffer('New Pie / Triangle / Bullnose Steps', '225.00', 'per step'),
        catalogOffer('Sand & Restain Rails', '25.00', 'per foot'),
        catalogOffer('New Iron or Wood Pickets (Installed with Material)', '25.00', 'per piece'),
        catalogOffer('Stair Nosing Refinish (Sand & Restain)', '25.00', 'per foot'),
        catalogOffer('New Stair Nosing', '30.00', 'per foot'),
      ],
    },
  };
}

// ── Free Measurement Service Schema ──────────────────────────────────────────

export function freeMeasurementSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Free In-Home Flooring Measurement',
    description: 'Book a free, no-obligation in-home flooring measurement. Our experts measure your space and provide a detailed quote for hardwood, vinyl, laminate, and tile installation.',
    provider: { ...BBS_BUSINESS },
    serviceType: 'Free Flooring Measurement',
    areaServed: GTA_AREAS.filter(a => ['Markham', 'Toronto', 'Durham', 'Ajax', 'Pickering', 'Whitby', 'Richmond Hill', 'Vaughan'].includes(a.name)),
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'CAD',
      description: 'Free in-home measurement and no-obligation quote',
    },
    isRelatedTo: {
      '@type': 'Service',
      name: 'Professional Flooring Installation',
      url: 'https://bbsflooring.ca/installation',
    },
  };
}

// ── Carpet Removal Service + FAQ Schema ──────────────────────────────────────

export function carpetRemovalSchemas() {
  const service = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Carpet Removal Service',
    description: 'Professional carpet rip-out, haul-away, and subfloor preparation in Markham, Toronto, and Durham Region.',
    provider: { ...BBS_BUSINESS },
    serviceType: 'Carpet Removal',
    areaServed: GTA_AREAS.filter(a => ['Markham', 'Toronto', 'Durham', 'Ajax', 'Pickering', 'Whitby', 'Stouffville', 'Richmond Hill'].includes(a.name)),
    offers: {
      '@type': 'Offer',
      priceCurrency: 'CAD',
      price: '1.00',
      priceSpecification: {
        '@type': 'UnitPriceSpecification',
        price: '1.00',
        priceCurrency: 'CAD',
        unitText: 'square foot',
        referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'FTK' },
      },
      description: '$1.00 per square foot for carpet removal. $75 flat fee for haul-away and disposal. Stairs require custom quote.',
    },
  };

  const faq = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      { '@type': 'Question', name: 'How much does carpet removal cost in Markham and Toronto?', acceptedAnswer: { '@type': 'Answer', text: 'We charge a flat transparent rate of $1.00 per square foot for carpet removal, plus a $75 haul-away and disposal fee.' } },
      { '@type': 'Question', name: 'Do you remove carpet from stairs?', acceptedAnswer: { '@type': 'Answer', text: 'Yes, we remove carpet and tack strips from all types of stairs. Because staircases vary, this requires a custom quote.' } },
      { '@type': 'Question', name: 'Do you prepare the subfloor after removing the carpet?', acceptedAnswer: { '@type': 'Answer', text: 'Yes, our clean slate service ensures all staples, tack strips, and debris are removed so your subfloor is ready for new hardwood, vinyl, or laminate flooring.' } },
    ],
  };

  return [service, faq];
}

// ── Stair Refinishing Service Schema ──────────────────────────────────────

export function stairRefinishingServiceSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Staircase Refinishing & Renovation',
    description: 'Professional staircase refinishing including sanding, custom staining, recapping with new hardwood treads, and full stair renovations in Markham, Toronto, and the GTA.',
    provider: { ...BBS_BUSINESS },
    serviceType: 'Staircase Refinishing',
    areaServed: GTA_AREAS.slice(0, 6),
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Stair Refinishing Services',
      itemListElement: [
        catalogOffer('Stair Recapping (New Hardwood Treads)', '185.00', 'per step'),
        catalogOffer('Stair Refinishing (Sand & Restain)', '125.00', 'per step'),
        catalogOffer('Full Carpet-to-Hardwood Conversion', '200.00', 'per step'),
        catalogOffer('Railing & Spindle Replacement', '1500.00', 'per project'),
      ],
    },
  };
}

// ── Carpet-to-Hardwood Stairs Service Schema ─────────────────────────────

export function carpetToHardwoodStairsServiceSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Carpet to Hardwood Stair Conversion',
    description: 'Professional carpet removal and hardwood stair installation. Includes assessment, new treads, custom staining, and polyurethane finish. Serving Markham, Toronto, and the GTA.',
    provider: { ...BBS_BUSINESS },
    serviceType: 'Stair Conversion',
    areaServed: GTA_AREAS.slice(0, 6),
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Stair Conversion Services',
      itemListElement: [
        catalogOffer('Full Carpet-to-Hardwood Conversion', '200.00', 'per step'),
        catalogOffer('Stair Recapping (Over Existing Structure)', '185.00', 'per step'),
        catalogOffer('Iron Picket Installation', '25.00', 'per piece'),
      ],
    },
  };
}

// ── Hardwood Refinishing Service Schema ───────────────────────────────────

export function hardwoodRefinishingServiceSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Hardwood Floor Refinishing',
    description: 'Professional hardwood floor refinishing including dust-contained sanding, custom staining, and polyurethane finish. 60-75% cheaper than replacement. Serving Markham, Toronto, and the GTA.',
    provider: { ...BBS_BUSINESS },
    serviceType: 'Hardwood Floor Refinishing',
    areaServed: GTA_AREAS.slice(0, 6),
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Refinishing Services',
      itemListElement: [
        catalogOffer('Sand & Refinish (Natural)', '5.25', 'per square foot'),
        catalogOffer('Sand, Stain & Refinish', '6.25', 'per square foot'),
      ],
    },
  };
}

// ── Flooring Installation Cost Guide Service Schema ──────────────────────

export function installationCostServiceSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Flooring Installation Cost Estimation',
    description: 'Transparent flooring installation pricing for Markham and the GTA. Vinyl from $2.00/sqft, hardwood from $2.25/sqft. Free in-home measurements and detailed quotes.',
    provider: { ...BBS_BUSINESS },
    serviceType: 'Flooring Installation',
    areaServed: GTA_AREAS.slice(0, 6),
    offers: [
      unitOffer('Vinyl/Laminate Installation', '2.00', 'per square foot'),
      unitOffer('Hardwood Installation (Nail-Down)', '2.25', 'per square foot'),
      unitOffer('Hardwood Installation (Glue + Nail, planks wider than 6.5 in)', '3.25', 'per square foot'),
      unitOffer('Herringbone Installation (Nail-Only)', '3.25', 'per square foot'),
      unitOffer('Herringbone Installation (Glue + Nail)', '4.25', 'per square foot'),
    ],
  };
}

// ── Hardwood Removal Service + FAQ Schema ────────────────────────────────

export function hardwoodRemovalSchemas() {
  const service = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Hardwood Floor Removal Service',
    description: 'Professional hardwood floor removal including nail-down and glue-down hardwood, staple and adhesive cleanup, and subfloor preparation in Markham, Toronto, and Durham Region.',
    provider: { ...BBS_BUSINESS },
    serviceType: 'Hardwood Floor Removal',
    areaServed: GTA_AREAS.slice(0, 8),
    offers: {
      '@type': 'Offer',
      priceCurrency: 'CAD',
      price: '1.50',
      priceSpecification: {
        '@type': 'UnitPriceSpecification',
        price: '1.50',
        priceCurrency: 'CAD',
        unitText: 'square foot',
        referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'FTK' },
      },
      description: '$1.50 per square foot for hardwood removal (nail-down & glue-down). $75 flat fee for haul-away and disposal.',
    },
  };

  const faq = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      { '@type': 'Question', name: 'How much does hardwood floor removal cost?', acceptedAnswer: { '@type': 'Answer', text: 'We charge $1.50 per square foot for hardwood removal, plus a $75 flat fee for haul-away and disposal. This covers nail-down, glue-down, and engineered hardwood.' } },
      { '@type': 'Question', name: 'How long does hardwood removal take?', acceptedAnswer: { '@type': 'Answer', text: 'Most rooms are completed in 1 day. Larger projects (full homes, multiple floors) typically take 1-2 days. Glue-down hardwood takes longer due to adhesive cleanup.' } },
      { '@type': 'Question', name: 'Is glue-down hardwood harder to remove?', acceptedAnswer: { '@type': 'Answer', text: 'Yes — glue-down hardwood requires additional adhesive scraping after the planks are removed. Our $1.50/sqft rate includes this extra work.' } },
      { '@type': 'Question', name: 'Do you repair the subfloor after removal?', acceptedAnswer: { '@type': 'Answer', text: 'Our service includes a subfloor assessment after removal. Minor leveling is included. If significant subfloor repairs are needed, we provide a separate quote.' } },
      { '@type': 'Question', name: 'Can I install new flooring the same day?', acceptedAnswer: { '@type': 'Answer', text: 'In most cases, yes. Once removal and cleanup are complete, your subfloor is ready for new flooring.' } },
    ],
  };

  return [service, faq];
}

// ── Tile Removal Service + FAQ Schema ─────────────────────────────────────

export function tileRemovalSchemas() {
  const service = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Tile Removal Service',
    description: 'Professional tile removal including ceramic, porcelain, and natural stone demolition, thinset and mortar grinding, and subfloor preparation in Markham, Toronto, and Durham Region.',
    provider: { ...BBS_BUSINESS },
    serviceType: 'Tile Removal',
    areaServed: GTA_AREAS.slice(0, 8),
    offers: {
      '@type': 'Offer',
      priceCurrency: 'CAD',
      price: '3.00',
      priceSpecification: {
        '@type': 'UnitPriceSpecification',
        price: '3.00',
        priceCurrency: 'CAD',
        unitText: 'square foot',
        referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'FTK' },
      },
      description: '$3.00 per square foot for tile removal including thinset grinding. $75 flat fee for haul-away and disposal.',
    },
  };

  const faq = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      { '@type': 'Question', name: 'How much does tile removal cost?', acceptedAnswer: { '@type': 'Answer', text: 'Tile removal is $3.00 per square foot, plus a $75 flat fee for haul-away and disposal. This includes thinset and mortar grinding.' } },
      { '@type': 'Question', name: 'Why is tile removal more expensive than carpet or hardwood?', acceptedAnswer: { '@type': 'Answer', text: 'Tile is adhered with thinset or mortar that must be ground off the subfloor after the tiles are broken out. The process requires specialized equipment, generates significant dust, and takes longer per square foot.' } },
      { '@type': 'Question', name: 'How long does tile removal take?', acceptedAnswer: { '@type': 'Answer', text: 'A typical bathroom (50-80 sqft) takes half a day. A kitchen or large area (200-500 sqft) takes 1-2 days. Full-home tile removal can take 2-3 days.' } },
      { '@type': 'Question', name: 'Do you remove tile from walls or backsplashes?', acceptedAnswer: { '@type': 'Answer', text: 'Our flat-rate pricing covers floor tile removal. Wall tile and backsplash removal requires a custom quote due to drywall and substrate considerations.' } },
      { '@type': 'Question', name: 'Is the subfloor usable after tile removal?', acceptedAnswer: { '@type': 'Answer', text: 'Yes. We grind and scrape all thinset and mortar, then assess the subfloor for levelness. Minor leveling is included.' } },
    ],
  };

  return [service, faq];
}

// ── Vinyl & Laminate Removal Service + FAQ Schema ─────────────────────────

export function vinylLaminateRemovalSchemas() {
  const service = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Vinyl & Laminate Floor Removal Service',
    description: 'Professional vinyl and laminate floor removal including click-lock and glue-down flooring, underpad disposal, and subfloor preparation in Markham, Toronto, and Durham Region.',
    provider: { ...BBS_BUSINESS },
    serviceType: 'Vinyl and Laminate Removal',
    areaServed: GTA_AREAS.slice(0, 8),
    offers: {
      '@type': 'Offer',
      priceCurrency: 'CAD',
      price: '1.50',
      priceSpecification: {
        '@type': 'UnitPriceSpecification',
        price: '1.50',
        priceCurrency: 'CAD',
        unitText: 'square foot',
        referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'FTK' },
      },
      description: '$1.50 per square foot for vinyl or laminate removal. Includes underpad disposal. $75 flat fee for haul-away.',
    },
  };

  const faq = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      { '@type': 'Question', name: 'How much does vinyl or laminate removal cost?', acceptedAnswer: { '@type': 'Answer', text: 'Both vinyl and laminate removal are $1.50 per square foot, plus a $75 flat fee for haul-away and disposal. Glue-down vinyl is included at the same rate.' } },
      { '@type': 'Question', name: 'Is glue-down vinyl harder to remove?', acceptedAnswer: { '@type': 'Answer', text: 'Click-lock vinyl and laminate pull up cleanly in minutes. Glue-down vinyl requires additional scraping to remove adhesive residue. Our $1.50/sqft rate covers both methods.' } },
      { '@type': 'Question', name: 'How long does vinyl/laminate removal take?', acceptedAnswer: { '@type': 'Answer', text: 'Most single-floor removals are completed in one day. Click-lock floors are the fastest — a typical 500 sqft room takes 2-3 hours.' } },
      { '@type': 'Question', name: 'Do you remove the underpad too?', acceptedAnswer: { '@type': 'Answer', text: 'Yes. Our service includes removal and disposal of all underlayment, underpad, and vapor barriers beneath your vinyl or laminate flooring.' } },
      { '@type': 'Question', name: 'Can I reuse my existing underpad?', acceptedAnswer: { '@type': 'Answer', text: 'We don\'t recommend it. Underpad compresses over time and loses its cushioning and moisture-barrier properties. New flooring performs best on fresh underlayment.' } },
    ],
  };

  return [service, faq];
}

// ── Contractor Program Service Schema ─────────────────────────────────────

export function contractorServiceSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Contractor & Trade Flooring Program',
    description: 'Trade accounts for GTA contractors and builders — pricing quoted per job. 1,000+ products in stock, same-day pickup, GTA-wide delivery. No annual fees, no minimum orders.',
    provider: { ...BBS_BUSINESS },
    serviceType: 'Trade Flooring Supply',
    areaServed: GTA_AREAS.slice(0, 8),
  };
}

// ── Showroom Place — shared pickup-oriented `availableAtOrFrom` for every
// supply Offer (hub, category, and detail pages). Single source so the
// physical address never drifts across the supplies module. ──
export const SHOWROOM_PLACE = {
  '@type': 'Place',
  name: 'BBS Flooring Showroom',
  address: {
    '@type': 'PostalAddress',
    streetAddress: '6061 Highway 7, Unit B',
    addressLocality: 'Markham',
    addressRegion: 'ON',
    postalCode: 'L3P 3B2',
    addressCountry: 'CA',
  },
};

// ── FAQ Schema generator (for AdLandingTemplate pages) ───────────────────────

export function faqSchema(faqItems) {
  if (!faqItems || faqItems.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqItems.map(faq => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: { '@type': 'Answer', text: faq.answer },
    })),
  };
}

// ── AggregateOffer schema (for brand/clearance landing pages) ─────────────
// Machine-readable price signal so Google + AI assistants can cite the offer/price.

export function brandAggregateOfferSchema({ name, description, url, lowPrice, highPrice, offerCount, image, brandName = 'BBS Reserve' }) {
  if (!lowPrice || !offerCount) return null;
  const offers = {
    '@type': 'AggregateOffer',
    priceCurrency: 'CAD',
    lowPrice: String(lowPrice),
    availability: 'https://schema.org/InStock',
    offerCount: String(offerCount),
    seller: { '@type': 'Organization', name: 'BBS Flooring', url: 'https://bbsflooring.ca' },
  };
  if (highPrice) offers.highPrice = String(highPrice);
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    description,
    // brandName is opt-out: single-brand pages (e.g. /bbs-reserve) keep a Brand;
    // mixed-brand pages (e.g. /clearance) pass null so we don't misrepresent the catalog (D2).
    ...(brandName ? { brand: { '@type': 'Brand', name: brandName } } : {}),
    category: 'Flooring',
    offers,
    // NOTE: store-level Google rating (GOOGLE_RATING) intentionally NOT included here.
    // Google treats seller reviews inside Product schema as "self-serving" and
    // ignores them (tightened Jul 2026). The store rating lives on LocalBusiness/
    // Organization schema only. Do not re-add aggregateRating to a Product node.
  };
  if (url) schema.url = url;
  if (image) schema.image = image;
  return schema;
}

// ── ItemList schema (enumerable SKU list for brand/collection landing pages) ─────
// Gives Google + AI answer engines a machine-readable, itemized catalog of the actual
// products on the page (name + URL + price each), so they can enumerate/cite specific SKUs
// (e.g. "what Canadian-made White Oak does BBS carry?") instead of only reading prose.
// Pass the same product array the grid renders; cap keeps the payload sane.

export function productItemListSchema({ name, url, products = [], max = 60 }) {
  const list = (products || [])
    .filter((p) => p && p.slug && p.name && !p.is_variant)
    .slice(0, max);
  if (list.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    ...(url ? { url } : {}),
    numberOfItems: list.length,
    itemListElement: list.map((p, i) => {
      const price = p.sale_price_per_sqft || p.price_per_sqft || p.starting_price;
      const item = {
        '@type': 'Product',
        name: p.name,
        url: `https://bbsflooring.ca/products/${p.slug}`,
        ...(p.image_url ? { image: p.image_url } : {}),
        ...(p.brand ? { brand: { '@type': 'Brand', name: p.brand } } : {}),
        ...(p.made_in ? { countryOfOrigin: p.made_in } : {}),
      };
      if (price && !p.hide_price) {
        item.offers = {
          '@type': 'Offer',
          price: String(price),
          priceCurrency: 'CAD',
          availability: p.in_stock === false ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
          priceSpecification: {
            '@type': 'UnitPriceSpecification',
            price: String(price),
            priceCurrency: 'CAD',
            unitText: 'per square foot',
          },
          seller: { '@type': 'Organization', name: 'BBS Flooring' },
        };
      }
      return { '@type': 'ListItem', position: i + 1, item };
    }),
  };
}

// ── LocalBusiness schema (for service/showroom landing pages) ─────────────────

export function organizationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': 'https://bbsflooring.ca/#business',
    name: 'BBS Flooring',
    url: 'https://bbsflooring.ca',
    logo: 'https://cdn.bbsflooring.ca/storage/v1/object/public/blog-images/bbs-logo-official-v2.png',
    description: 'Family-owned flooring company in Markham, Ontario. 794+ products, expert installation, stair renovation, and hardwood refinishing across the GTA.',
    foundingDate: '2012',
    telephone: '(647) 428-1111',
    address: BBS_BUSINESS.address,
    areaServed: GTA_AREAS.map(a => ({ '@type': 'City', name: a.name })),
    aggregateRating: BBS_BUSINESS.aggregateRating,
    sameAs: BBS_SAME_AS,
    numberOfEmployees: { '@type': 'QuantitativeValue', minValue: 5, maxValue: 20 },
    knowsAbout: ['Hardwood Flooring', 'Vinyl Flooring', 'Laminate Flooring', 'Stair Renovation', 'Flooring Installation', 'Hardwood Refinishing'],
  };
}

export function localBusinessSchema() {
  return {
    '@context': 'https://schema.org',
    ...BBS_BUSINESS,
    areaServed: GTA_AREAS.map(a => a.name),
  };
}

// ── LocalBusiness schema for city pages ──────────────────────────────────────

export function cityLocalBusinessSchema(cityName, description) {
  return {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    '@id': 'https://bbsflooring.ca/#business',
    name: 'BBS Flooring',
    description: description || `Professional flooring supply and installation in ${cityName}. Visit our Markham showroom or book a free in-home measurement.`,
    telephone: '(647) 428-1111',
    url: 'https://bbsflooring.ca',
    geo: BBS_GEO,
    sameAs: BBS_SAME_AS,
    address: {
      '@type': 'PostalAddress',
      streetAddress: '6061 Highway 7, Unit B',
      addressLocality: 'Markham',
      addressRegion: 'ON',
      postalCode: 'L3P 3B2',
      addressCountry: 'CA',
    },
    areaServed: { '@type': 'City', name: cityName },
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: GOOGLE_RATING,
      reviewCount: String(GOOGLE_REVIEW_COUNT),
      bestRating: '5',
    },
  };
}

// ── Helper: render JSON-LD scripts ───────────────────────────────────────────

export function JsonLd({ data }) {
  if (!data) return null;
  const items = Array.isArray(data) ? data : [data];
  return (
    <>
      {items.map((item, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(item) }}
        />
      ))}
    </>
  );
}
