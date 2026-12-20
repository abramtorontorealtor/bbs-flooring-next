import { activePromo, promoVariants, formatPromoUntil, variantOptionLabel, variantQuery } from '@/lib/promo-price';
import { brandSchema } from '@/lib/brandAliases';
import { veneerSpecValue } from '@/lib/veneer';

// SEO data and helpers for BBS Flooring Next.js port
// Domain: https://bbsflooring.ca (new domain — no more shop. subdomain)

export const SEO_DATA = {
  home: {
    title: 'BBS Flooring | Markham, Toronto & Durham | Free Quote',
    description: 'Premium flooring in Markham, Toronto & Durham. Hardwood, vinyl, laminate. 1,000+ products, expert installation. Free measurements. Call (647) 428-1111!'
  },
  solidHardwood: {
    title: 'Solid Hardwood Flooring Markham, Toronto & Durham | BBS Flooring',
    description: 'Premium solid hardwood flooring in Markham. Oak, maple, walnut. Expert installation, free measurements. Visit our Highway 7 showroom today!'
  },
  engineeredHardwood: {
    title: 'Engineered Hardwood Markham, Toronto & Durham | BBS Flooring',
    description: 'Engineered hardwood flooring in Markham. Vidar, Triforest brands. Waterproof options, expert installation. Free measurements. Call (647) 428-1111!'
  },
  vinyl: {
    title: 'Vinyl Flooring Markham, Toronto & Durham | Waterproof LVP | BBS',
    description: 'Waterproof vinyl flooring in Markham. LVP, SPC, 6mm-11mm. Perfect for basements & kitchens. Free measurements. Visit our showroom on Highway 7!'
  },
  laminate: {
    title: 'Laminate Flooring Markham, Toronto & Durham | From $2.39/sqft | BBS',
    description: 'Affordable laminate flooring in Markham. Waterproof options from $2.39/sqft. 100+ styles, expert installation. Free measurements. Call today!'
  },
  stairs: {
    title: 'Staircase Renovation Markham, Toronto & Durham | BBS Flooring',
    description: 'Custom staircase renovations in Markham. Hardwood treads, vinyl caps, glass railings. Transform your stairs. Free quotes. Call (647) 428-1111!'
  },
  installation: {
    title: 'Flooring & Carpet Installation Markham, Toronto | From $1/sqft Removal | BBS',
    description: 'Hardwood, vinyl, laminate installation + carpet removal from $1/sqft in Markham, Toronto & Durham. Same-week booking, free in-home measurement. (647) 428-1111'
  },
  freeMeasurement: {
    title: 'Free Flooring Measurement | Markham, Toronto & Durham',
    description: 'Book your free in-home flooring measurement in Markham, Toronto & Durham. No obligation, honest quotes. Call (647) 428-1111 or book online!'
  },
  about: {
    title: 'About BBS Flooring | Family-Owned Since 2012 | Markham',
    description: 'Family-owned flooring contractor in Markham since 2012. 1,000+ products, expert installers, honest pricing. Serving GTA & Durham. Visit our showroom!'
  },
  contact: {
    title: 'Contact BBS Flooring | Markham Showroom | (647) 428-1111',
    description: 'Contact BBS Flooring in Markham. Call (647) 428-1111 or visit 6061 Highway 7. Mon-Sat 10am-5pm. Free measurements in Markham, Toronto & Durham!'
  },
  gallery: {
    title: 'Flooring Gallery | Hardwood, Vinyl & Laminate | Markham',
    description: 'View our flooring installation gallery. Hardwood, vinyl, laminate projects in Markham, Toronto & Durham. Get inspired for your home renovation!'
  },
  location: {
    title: 'BBS Flooring Showroom | 6061 Highway 7, Markham',
    description: 'Visit our Markham showroom at 6061 Highway 7. See 600+ flooring products, get expert advice. Mon-Sat 10am-5pm. Call (647) 428-1111!'
  },
  products: {
    title: 'Shop Flooring Products | Hardwood, Vinyl, Laminate | Markham',
    description: 'Shop 600+ flooring products online. Hardwood, vinyl, laminate, stairs. Vidar, Triforest brands. Free measurements in Markham, Toronto & Durham!'
  },
  quoteCalculator: {
    title: 'Flooring Quote Calculator | Free Estimate | BBS Flooring',
    description: 'Build your flooring project quote online. Hardwood, vinyl, laminate pricing. Free tool from BBS Flooring. Add your contact details to see the itemized total.'
  },
  blog: {
    title: 'Flooring Blog - Expert Tips & Trends | BBS Flooring',
    description: 'Expert flooring advice, installation guides, design trends, and maintenance tips from BBS Flooring.'
  },
  clearance: {
    title: 'Flooring Clearance Sale Markham | Up to 30% Off Hardwood & Vinyl | BBS',
    description: 'Discount hardwood, engineered wood & vinyl flooring on sale in Markham. Clearance from $1.79/sqft — limited stock. Free measurement + installation. (647) 428-1111'
  }
};

/**
 * Generate product meta title and description.
 * Returns { title, description, image }
 * When childVariants are provided, generates dynamic description from real variant data.
 */
export function generateProductMetaTags(product, category, childVariants = [], { hidePrice = false } = {}) {
  const categoryLabelMap = {
    solid_hardwood: 'Solid Hardwood',
    engineered_hardwood: 'Engineered Hardwood',
    laminate: 'Laminate',
    vinyl: 'Vinyl'
  };
  const categoryLabel = categoryLabelMap[category] || 'Flooring';

  let constructedTitle = '';
  if (product.brand) constructedTitle += product.brand + ' ';
  if (product.colour && !product.name.toLowerCase().includes(product.colour.toLowerCase())) {
    constructedTitle += product.colour + ' ';
  } else if (product.name) {
    constructedTitle += product.name + ' ';
  }
  if (product.species && (category === 'solid_hardwood' || category === 'engineered_hardwood') && !constructedTitle.toLowerCase().includes(product.species.toLowerCase())) {
    constructedTitle += product.species + ' ';
  }
  if (categoryLabel !== 'Flooring' && !constructedTitle.toLowerCase().includes(categoryLabel.toLowerCase())) {
    constructedTitle += categoryLabel + ' ';
  }
  constructedTitle = constructedTitle.replace(/\s+/g, ' ').trim();

  // Root layout template appends "| BBS Flooring" — don't duplicate it here
  const rawTitle = product.seo_title || `${constructedTitle} | Markham`;
  const title = rawTitle.replace(/\s*\|\s*BBS\s*Flooring\s*$/i, '').trim();

  let constructedDescription = '';
  if (childVariants.length > 0) {
    // Dynamic description from real variant data
    const prices = childVariants.map(v => v.sale_price_per_sqft || v.price_per_sqft).filter(p => p > 0);
    const grades = [...new Set(childVariants.map(v => v.grade).filter(Boolean))];
    const widths = [...new Set(childVariants.map(v => {
      const m = v.dimensions?.match(/^([\d½¼¾⅛⅜⅝⅞./]+(?:[\s-]*[\d½¼¾⅛⅜⅝⅞./]*)?)["″]/);
      return m ? m[1].trim() + '"' : null;
    }).filter(Boolean))];

    constructedDescription = product.brand ? product.brand + ' ' : '';
    constructedDescription += product.name + ' ' + categoryLabel + '. ';
    if (childVariants.length > 1) constructedDescription += `${childVariants.length} options`;
    if (widths.length > 1) constructedDescription += `: ${widths.join(', ')} widths`;
    else if (widths.length === 1) constructedDescription += ` in ${widths[0]} width`;
    if (grades.length > 1) constructedDescription += `, ${grades.join(', ')} grades`;
    else if (grades.length === 1) constructedDescription += `, ${grades[0]} grade`;
    constructedDescription += '. ';
    if (!hidePrice && prices.length) constructedDescription += `From $${Math.min(...prices).toFixed(2)}/sqft. `;
    constructedDescription += hidePrice
      ? 'Available at our Markham showroom. Call (647) 428-1111.'
      : 'Free measurement. (647) 428-1111';
  } else {
    if (product.brand) constructedDescription += product.brand + ' ';
    if (product.colour) constructedDescription += product.colour + ' ';
    else if (product.name) constructedDescription += product.name + ' ';
    if (product.species) constructedDescription += product.species + ' ';
    constructedDescription += `${categoryLabel} flooring in Markham. Professional installation. Free measurement. Call (647) 428-1111!`;
  }
  constructedDescription = constructedDescription.replace(/\s+/g, ' ').trim();

  const description = product.seo_description || constructedDescription;
  const finalDescription = description.length > 160 ? description.substring(0, 157) + '...' : description;

  // Promo-only pricing (hide_price brands): while a supplier promo is live, the price leads
  // the description and closes the title, so the search result itself shows a price.
  const promoList = hidePrice ? promoVariants(product) : [];
  if (promoList.length) {
    const promo = activePromo(product);
    const from = promoList[0].price.toFixed(2);
    const ends = formatPromoUntil(promo.until);
    // Brand + colour first (that is the search: "vidar toffee crunch"), price second so it
    // survives title truncation, species + category last. Reverts by itself when the promo ends.
    const brandShort = String(product.brand || '').replace(/\s+(design\s+)?flooring$/i, '').replace(/\s+design$/i, '').trim();
    // Stored names read "<Colour> - <Brand> <Species> <Category>": keep the colour only, the
    // species + category come back once in the tail.
    const nameStr = String(product.name || '').trim();
    const nameParts = nameStr.split(/\s+-\s+/);
    const restHasBrand = brandShort && nameParts.length > 1
      && nameParts.slice(1).join(' ').toLowerCase().includes(brandShort.toLowerCase());
    const lead = restHasBrand
      ? `${brandShort} ${nameParts[0]}`
      : brandShort && !nameStr.toLowerCase().includes(brandShort.toLowerCase())
        ? `${brandShort} ${nameStr}`
        : (nameStr || constructedTitle);
    const tail = [product.species, categoryLabel].filter(Boolean).join(' ');
    const promoTitle = `${lead} - Promo From $${from}/sqft | ${tail}`.replace(/\s+/g, ' ').trim();
    const promoDescription = `${promo.label || 'Promo'}: from $${from}/sqft${ends ? ` until ${ends}` : ''}. ${description}`.replace(/\s+/g, ' ').trim();
    return {
      title: promoTitle,
      description: promoDescription.length > 160 ? promoDescription.substring(0, 157) + '...' : promoDescription,
      image: product.image_url,
    };
  }

  return { title, description: finalDescription, image: product.image_url };
}

/**
 * Generate collection meta tags for category pages.
 */
export function generateCollectionMetaTags(category) {
  const collections = {
    solid_hardwood: {
      title: 'Solid Hardwood Flooring Markham & Toronto | Premium Selection | BBS Flooring',
      description: 'Shop solid hardwood flooring in Markham & Toronto. Premium brands, competitive pricing. Free measurement. Book your consultation today.'
    },
    engineered_hardwood: {
      title: 'Engineered Hardwood Flooring GTA | Durable & Affordable | BBS Flooring',
      description: 'Find engineered hardwood flooring in Markham, Toronto & Durham. Water-resistant options. Professional installation. Free quote today.'
    },
    laminate: {
      title: 'Laminate Flooring Toronto & Markham | Budget-Friendly Options | BBS Flooring',
      description: 'Durable laminate flooring in Toronto, Markham & GTA. Wood-look designs, easy maintenance. In-stock inventory. Free measurement.'
    },
    vinyl: {
      title: 'Waterproof Vinyl Flooring Markham | Luxury & Durable | BBS Flooring',
      description: 'Waterproof vinyl flooring in Markham, Toronto & Durham. Luxury vinyl plank (LVP) options. Professional installation. Book a free measurement.'
    },
    all: {
      title: 'Flooring Showroom Markham & Toronto | Hardwood, Vinyl, Laminate | BBS Flooring',
      description: 'Premium flooring options in Markham, Toronto & Durham. Hardwood, engineered, laminate & vinyl. Free measurement & installation quotes.'
    }
  };
  return collections[category] || collections.all;
}

// Shared shipping + return policy for all product offers.
// Warehouse pickup is free — shippingRate omitted entirely to avoid
// Google Merchant Listings "value must be positive" warning on $0 values.
// Garage ($140) and in-home ($200) delivery described on PDP UI, not in schema.
const SHIPPING_DETAILS = {
  '@type': 'OfferShippingDetails',
  shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'CA', addressRegion: 'ON' },
  deliveryTime: {
    '@type': 'ShippingDeliveryTime',
    handlingTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 5, unitCode: 'DAY' },
    transitTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 0, unitCode: 'DAY' }
  }
};

export const RETURN_POLICY = {
  '@type': 'MerchantReturnPolicy',
  applicableCountry: 'CA',
  returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
  merchantReturnDays: 14,
  returnMethod: 'https://schema.org/ReturnInStore',
  returnFees: 'https://schema.org/ReturnShippingFees',
  returnShippingFeesAmount: {
    '@type': 'MonetaryAmount',
    value: '0',
    currency: 'CAD'
  },
  merchantReturnLink: 'https://bbsflooring.ca/return-policy'
};

const SELLER = { '@type': 'Organization', name: 'BBS Flooring', url: 'https://bbsflooring.ca' };

function buildOffer(product, siteUrl) {
  const price = product.sale_price_per_sqft || product.price_per_sqft || 0;
  // Google flags price "0.00" as "value must be positive" — skip the offer entirely
  if (price <= 0) return null;
  const offer = {
    '@type': 'Offer',
    url: `${siteUrl}/products/${product.slug}`,
    priceCurrency: 'CAD',
    price: price.toFixed(2),
    priceValidUntil: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().split('T')[0],
    availability: product.in_stock !== false ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    shippingDetails: SHIPPING_DETAILS,
    hasMerchantReturnPolicy: RETURN_POLICY,
    seller: SELLER
  };
  // End-of-lot: exact remaining boxes (counted lots only)
  if (Number.isInteger(product.lot_boxes_left) && product.lot_boxes_left > 0) {
    offer.inventoryLevel = { '@type': 'QuantitativeValue', value: product.lot_boxes_left, unitText: 'boxes' };
  }
  return offer;
}

function buildAdditionalProperties(product) {
  const props = [];
  // Grade is a hardwood spec; on vinyl/laminate the column holds wear-layer/AC values (Abram, Nov 7 2026).
  if (product.grade && !['vinyl', 'vinyl_plank', 'laminate'].includes(product.category)) props.push({ '@type': 'PropertyValue', name: 'Grade', value: product.grade });
  if (product.species) props.push({ '@type': 'PropertyValue', name: 'Species', value: product.species });
  if (product.dimensions) {
    // Extract width from dimensions like "7½\" x RL" or "5\" x 3/4\""
    const widthMatch = product.dimensions?.match(/^([\d½¼¾⅛⅜⅝⅞./]+(?:[\s-]*[\d½¼¾⅛⅜⅝⅞./]*)?)["″]/);
    if (widthMatch) props.push({ '@type': 'PropertyValue', name: 'Plank Width', value: widthMatch[1].trim() + '"', unitCode: 'INH' });
  }
  // Detect pattern from product name
  const nameLower = (product.name || '').toLowerCase();
  if (nameLower.includes('herringbone')) props.push({ '@type': 'PropertyValue', name: 'Pattern', value: 'Herringbone' });
  else if (nameLower.includes('chevron')) props.push({ '@type': 'PropertyValue', name: 'Pattern', value: 'Chevron' });
  if (product.colour) props.push({ '@type': 'PropertyValue', name: 'Color', value: product.colour });
  // Engineered hardwood only: real veneer value at 3mm+, else "Under 3mm" (never a number under 3mm).
  if (product.category === 'engineered_hardwood') props.push({ '@type': 'PropertyValue', name: 'Veneer thickness', value: veneerSpecValue(product.category, product.wear_layer) });
  return props;
}

/**
 * Generate Product or ProductGroup JSON-LD schema object.
 * When childVariants are provided (parent product), outputs ProductGroup + hasVariant + AggregateOffer.
 * Otherwise outputs a single Product schema.
 */
/**
 * schema.org DigitalDocument nodes for Product.subjectOf (AEO: lets Google /
 * AI answer engines attach the warranty + install guide to the product entity).
 */
export function documentsToSchema(documents, siteUrl = 'https://bbsflooring.ca') {
  return (documents || [])
    .filter((d) => d?.href)
    .slice(0, 12)
    .map((d) => ({
      '@type': 'DigitalDocument',
      name: `${d.title}${d.typeLabel && !new RegExp(d.typeLabel, 'i').test(d.title) ? ` (${d.typeLabel})` : ''}`,
      url: `${siteUrl}${d.href}`,
      encodingFormat: d.type === 'video' ? undefined : 'application/pdf',
      inLanguage: d.lang === 'fr' ? 'fr-CA' : d.lang === 'multi' ? ['en-CA', 'fr-CA'] : 'en-CA',
    }))
    .map((n) => Object.fromEntries(Object.entries(n).filter(([, v]) => v !== undefined)));
}

/**
 * Product JSON-LD for a hide_price colour that has options on a live supplier promo
 * (lib/promo-price.js). Only the promo options get an Offer, each with the promo's end
 * date as priceValidUntil. Returns null when there is no live promo, so hide_price pages
 * keep emitting no Product schema at all.
 * No shipping or return policy is declared: these are call / quote orders, not cart orders.
 */
export function generatePromoProductSchema(product, siteUrl = 'https://bbsflooring.ca', { documents = [] } = {}) {
  const promo = activePromo(product);
  const list = promoVariants(product);
  if (!promo || !list.length || !product?.slug) return null;
  const baseUrl = `${siteUrl}/products/${product.slug}`;
  const ends = formatPromoUntil(promo.until);
  const offerFor = ({ variant, price }) => ({
    '@type': 'Offer',
    url: `${baseUrl}?${variantQuery(variant)}`,
    priceCurrency: 'CAD',
    price: price.toFixed(2),
    priceValidUntil: promo.until,
    availability: 'https://schema.org/InStock',
    seller: SELLER,
  });
  const describe = ({ variant, price }) =>
    `${product.name} ${variantOptionLabel(variant)}: C$${price.toFixed(2)} per sq ft${ends ? ` until ${ends}` : ''} at BBS Flooring, Markham.`;
  const subjectOf = documentsToSchema(documents, siteUrl);
  const common = {
    '@context': 'https://schema.org/',
    image: product.image_url,
    brand: brandSchema(product.brand),
    ...(subjectOf.length ? { subjectOf } : {}),
  };

  if (list.length === 1) {
    return {
      ...common,
      '@type': 'Product',
      name: product.name,
      description: describe(list[0]),
      sku: list[0].variant.sku || product.sku,
      offers: offerFor(list[0]),
    };
  }
  return {
    ...common,
    '@type': 'ProductGroup',
    name: product.name,
    description: `${product.name}: ${list.length} options on promo from C$${list[0].price.toFixed(2)} per sq ft${ends ? ` until ${ends}` : ''} at BBS Flooring, Markham.`,
    url: baseUrl,
    productGroupID: product.sku || product.slug || product.id,
    hasVariant: list.map((item) => ({
      '@type': 'Product',
      name: `${product.name} ${variantOptionLabel(item.variant)}`.trim(),
      sku: item.variant.sku,
      image: product.image_url,
      description: describe(item),
      offers: offerFor(item),
    })),
  };
}

export function generateProductSchema(product, siteUrl = 'https://bbsflooring.ca', childVariants = [], { hidePrice = false, siblings = [], documents = [] } = {}) {
  const isParent = product.is_parent_product && childVariants.length > 0;
  // Docs P3: manufacturer PDFs (warranty / install / TDS / SDS) attached to the
  // product entity as DigitalDocument nodes — lets Google + AI answer engines
  // cite OUR hosted copy for "<brand> warranty / install guide" questions.
  const subjectOf = documentsToSchema(documents, siteUrl);

  if (isParent) {
    // --- ProductGroup with hasVariant (Google Merchant / Rich Results) ---
    const prices = childVariants
      .map(v => v.sale_price_per_sqft || v.price_per_sqft)
      .filter(p => p && p > 0);
    const lowPrice = prices.length ? Math.min(...prices) : (product.price_per_sqft || 0);
    const highPrice = prices.length ? Math.max(...prices) : lowPrice;

    const schema = {
      '@context': 'https://schema.org/',
      '@type': 'ProductGroup',
      name: product.name,
      description: product.specifications || `Premium ${product.category?.replace('_', ' ')} flooring — available in ${childVariants.length} options`,
      url: `${siteUrl}/products/${product.slug}`,
      image: product.image_url,
      brand: brandSchema(product.brand),
      productGroupID: product.sku || product.slug || product.id,
      // Properties that vary across variants
      vpiDimensionType: ['width', 'grade'].filter(Boolean),
      hasVariant: childVariants.map(v => {
        const variantSchema = {
          '@type': 'Product',
          name: v.name,
          sku: v.sku,
          image: v.image_url || product.image_url,
          description: v.specifications || `${v.name} — ${v.grade || ''} grade ${v.species || product.species || ''} flooring`.trim(),
          ...(!hidePrice && buildOffer(v, siteUrl) ? { offers: buildOffer(v, siteUrl) } : {}),
        };
        const addlProps = buildAdditionalProperties(v);
        if (addlProps.length) variantSchema.additionalProperty = addlProps;
        return variantSchema;
      }),
      ...(!hidePrice ? {
        offers: {
          '@type': 'AggregateOffer',
          lowPrice: lowPrice.toFixed(2),
          highPrice: highPrice.toFixed(2),
          priceCurrency: 'CAD',
          offerCount: childVariants.length,
          availability: 'https://schema.org/InStock',
          shippingDetails: SHIPPING_DETAILS,
          hasMerchantReturnPolicy: RETURN_POLICY,
        },
      } : {}),
    };

    const parentProps = buildAdditionalProperties(product);
    if (parentProps.length) schema.additionalProperty = parentProps;
    if (subjectOf.length) schema.subjectOf = subjectOf;

    if (product.review_rating && product.review_count > 0) {
      schema.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: product.review_rating,
        ratingCount: product.review_count
      };
    }

    return schema;
  }

  // --- Single Product (non-parent or no child variants) ---
  const schema = {
    '@context': 'https://schema.org/',
    '@type': 'Product',
    name: product.name,
    description: product.specifications || `Premium ${product.category?.replace('_', ' ')} flooring`,
    image: product.image_url,
    brand: brandSchema(product.brand),
    sku: product.sku,
    ...(!hidePrice && buildOffer(product, siteUrl) ? { offers: buildOffer(product, siteUrl) } : {}),
  };

  const addlProps = buildAdditionalProperties(product);
  if (addlProps.length) schema.additionalProperty = addlProps;
  if (subjectOf.length) schema.subjectOf = subjectOf;

  // Colour siblings (same brand + collection): isSimilarTo groups the colour
  // PDPs as one entity family for AEO/knowledge-graph purposes. Cheap, optional
  // per Google; no effect on canonical/robots — every colour stays indexed.
  if (product.colour) schema.color = product.colour;
  const sibs = (siblings || []).filter(s => s && s.slug && s.id !== product.id);
  if (sibs.length) {
    schema.isSimilarTo = sibs.map(s => ({
      '@type': 'Product',
      name: s.name,
      url: `${siteUrl}/products/${s.slug}`,
      ...(s.image_url ? { image: s.image_url } : {}),
      ...(s.colour ? { color: s.colour } : {}),
    }));
  }

  if (product.review_rating && product.review_count > 0) {
    schema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: product.review_rating,
      ratingCount: product.review_count
    };
  }

  return schema;
}

/**
 * Generate FAQ JSON-LD schema object.
 */
export function generateFAQSchema(faqs) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map(faq => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: { '@type': 'Answer', text: faq.answer }
    }))
  };
}

/**
 * Generate BreadcrumbList JSON-LD schema object.
 */
export function generateBreadcrumbSchema(items, currentPath, siteUrl = 'https://bbsflooring.ca') {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => {
      const isLast = index === items.length - 1;
      const url = item.url
        ? `${siteUrl}${item.url}`
        : isLast && currentPath
          ? `${siteUrl}${currentPath}`
          : undefined;
      return {
        '@type': 'ListItem',
        position: index + 1,
        name: item.label,
        ...(url ? { item: url } : {}),
      };
    })
  };
}
