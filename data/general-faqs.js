import { GOOGLE_RATING } from '@/lib/service-constants';
/**
 * General FAQ data for the dedicated /faq page.
 * ALL numbers are from the live product database and verified business details.
 * Last updated: May 20, 2026
 *
 * Categories:
 * - Products & Pricing
 * - Installation & Services
 * - Shopping & Ordering
 * - Delivery & Returns
 * - Showroom & Contact
 */

export const GENERAL_FAQ_SECTIONS = [
  {
    title: 'Products & Pricing',
    faqs: [
      {
        question: 'What types of flooring does BBS Flooring carry?',
        answer: 'We carry over 1,000 flooring products across four main categories: engineered hardwood (550+ products from $2.49/sqft), vinyl/LVP (233 products from $1.79/sqft), laminate (145 products from $1.49/sqft), and solid hardwood (75 products from $5.35/sqft). We stock 15 brands including Vidar Design Flooring, NAF Flooring, Northernest, Simba, Woden, Triforest, Falcon, Canadian Standard, and more.',
      },
      {
        question: 'What brands do you carry?',
        answer: 'We carry 15 flooring brands: Vidar Design Flooring, NAF Flooring, Northernest, Simba Flooring, Woden Flooring, Triforest Flooring (sold as Toucan), Falcon Flooring, Canadian Standard, Wickham Hardwood Flooring, BBS Reserve (our house brand), Tosca Floors, Appalachian Flooring, Evergreen Building Materials, Sherwood Forest Products, and Golden Choice. Visit our Markham showroom at 6061 Highway 7, Unit B to see samples from every brand.',
      },
      {
        question: 'How much does flooring cost per square foot?',
        answer: 'Material prices at BBS Flooring: Laminate starts at $1.49/sqft (12mm waterproof from $2.39/sqft). Vinyl/LVP ranges from $1.79 to $3.59/sqft. Engineered hardwood ranges from $2.49 to $8.99/sqft (Vidar premium products are priced by consultation). Solid hardwood ranges from $5.35 to $7.59/sqft. All prices are listed on our website — no hidden fees.',
      },
      {
        question: 'Do you have clearance or sale items?',
        answer: 'Yes — we currently have 33 clearance items priced from $1.99/sqft (originally up to $5.19/sqft), plus 156 products on sale across all categories. Check our Clearance page for the latest deals or visit the showroom to see them in person.',
      },
      {
        question: 'What is the difference between engineered hardwood and solid hardwood?',
        answer: 'Solid hardwood is milled from a single piece of wood (typically ¾" thick) and can be refinished multiple times. Engineered hardwood has a real wood top layer bonded to a plywood or HDF core — it handles humidity and temperature changes better, making it suitable for basements and radiant-heated floors. Both look identical once installed. Solid hardwood at BBS ranges from $5.35-$7.59/sqft; engineered hardwood from $2.49-$8.99/sqft.',
      },
      {
        question: 'Is vinyl flooring really waterproof?',
        answer: 'Yes — all the vinyl/LVP flooring we carry is 100% permanently waterproof throughout the entire plank thickness. This makes it ideal for kitchens, bathrooms, basements, and laundry rooms. It will not swell, buckle, or warp from water exposure. Note: waterproof laminate (which we also carry) has 72-hour waterproof protection on the core — excellent, but different from vinyl\'s permanent waterproofing.',
      },
      {
        question: 'Why are Vidar prices not listed on the website?',
        answer: 'Vidar Design Flooring is our premium European-manufactured line with 237 products. Because Vidar offers extensive customization options (different widths, grades, and finishes for the same colour), pricing requires a personalized consultation. Call us at (647) 428-1111 or visit the showroom to get Vidar pricing for your specific requirements.',
      },
    ],
  },
  {
    title: 'Installation & Services',
    faqs: [
      {
        question: 'How much does flooring installation cost?',
        answer: 'Our installation rates: vinyl and laminate from $2.00/sqft, engineered hardwood nail-down from $2.25/sqft (planks 6½" and under), glue+nail or herringbone nail-down from $3.25/sqft, herringbone glue+nail from $4.25/sqft. These are all-inclusive labour rates with no hidden fees. Furniture moving is included at no extra charge for standard items.',
      },
      {
        question: 'What does your installation service include?',
        answer: 'Our installation includes: free in-home measurement, furniture moving and replacement, old flooring removal (if requested), subfloor preparation, professional installation by our WSIB-insured crew, and cleanup. We handle the entire project so you don\'t have to coordinate multiple contractors.',
      },
      {
        question: 'How much does stair renovation cost?',
        answer: 'Stair tread refinishing (sand and restain existing hardwood) costs $125 per step. New straight stair treads (recapping over existing) are $185 each. Specialty steps (pie, triangle, bullnose) are $225 each. Railings, pickets, posts and nosing are priced per project — build your exact staircase in our online calculator for an itemized quote. A typical 13-step staircase refinish with rails and nosing runs $2,000-$2,500.',
      },
      {
        question: 'Do you offer carpet removal?',
        answer: 'Yes — carpet removal is $1.00 per square foot, plus a $75 haul-away and disposal fee. We can handle the removal as part of your flooring installation project or as a standalone service.',
      },
      {
        question: 'How long does installation take?',
        answer: 'Most residential installations are completed in 1-3 days depending on square footage and flooring type. A standard 500 sqft room takes about one day for laminate or vinyl, and 1-2 days for hardwood. We also handle old flooring removal, subfloor prep, and baseboard installation in the same visit.',
      },
      {
        question: 'What areas do you serve?',
        answer: 'BBS Flooring serves Markham, Toronto, Scarborough, Pickering, Ajax, Whitby, Oshawa, Richmond Hill, Vaughan, Newmarket, Stouffville, and the full Greater Toronto Area and Durham Region for both sales and installation.',
      },
      {
        question: 'Do you offer free measurements?',
        answer: 'Yes — we provide free in-home measurements with no obligation. One of our specialists will visit your home, measure the space, assess the subfloor, and provide a detailed quote. Book online at bbsflooring.ca/free-measurement or call (647) 428-1111.',
      },
    ],
  },
  {
    title: 'Shopping & Ordering',
    faqs: [
      {
        question: 'Is there a minimum order amount?',
        answer: 'Yes — our minimum order is $500. This applies to material purchases and installation projects. For smaller needs, we recommend visiting the showroom to discuss options.',
      },
      {
        question: 'Can I take flooring samples home before buying?',
        answer: 'Yes. Borrow a sample board and see it in your own light. $20 deposit per board, refunded when you bring it back or taken off your invoice. Ask us which floors have a board. Visit our showroom at 6061 Highway 7, Unit B, Markham to see and feel samples from all 15 brands and 1,000+ products. Call (647) 428-1111 to check availability of specific products.',
      },
      {
        question: 'Do you offer financing or payment plans?',
        answer: 'Yes — we offer flexible financing options to help make your flooring project affordable. Visit our Financing page at bbsflooring.ca/financing or call (647) 428-1111 for details on available payment plans.',
      },
      {
        question: 'How do I get a quote?',
        answer: 'Three ways: (1) Use our online Quote Calculator at bbsflooring.ca/quote-calculator for an itemized material estimate. (2) Book a free in-home measurement at bbsflooring.ca/free-measurement for a detailed installation quote. (3) Call (647) 428-1111 or visit our Markham showroom for personalized pricing.',
      },
      {
        question: 'Can I buy flooring online and pick it up?',
        answer: 'Yes — you can browse our full product catalogue at bbsflooring.ca/products, add items to your cart, and check out online. Warehouse pickup is available for free from our Markham location at 6061 Highway 7, Unit B.',
      },
    ],
  },
  {
    title: 'Delivery & Returns',
    faqs: [
      {
        question: 'How much does delivery cost?',
        answer: 'Warehouse pickup is free. Delivery to your garage is $140. Delivery inside your home (to the room of installation) is $200. All deliveries are within our GTA service area.',
      },
      {
        question: 'What is your return policy?',
        answer: 'Returns are accepted within 14 days of purchase and are subject to a 25% restocking fee. Items must be unused, in their original packaging and in original condition; material that has been installed or cut cannot be returned. The customer is responsible for return transport costs. The restocking fee may be waived for a documented manufacturer defect or shipping damage, and custom colour or custom gloss products may not be eligible for return. Full details at bbsflooring.ca/return-policy.',
      },
      {
        question: 'What warranty do you offer?',
        answer: 'All our flooring products come with a 25+ year warranty. Specific warranty terms vary by brand and product — details are listed on each product page. Our installation workmanship is also guaranteed.',
      },
    ],
  },
  {
    title: 'Showroom & Contact',
    faqs: [
      {
        question: 'Where is your showroom located?',
        answer: 'Our showroom is at 6061 Highway 7, Unit B, Markham, ON L3P 3B2. We\'re on Highway 7 between 9th Line and Markham Road, with free parking right at the door.',
      },
      {
        question: 'What are your showroom hours?',
        answer: 'We\'re open Monday to Saturday. Call (647) 428-1111 to confirm hours or to book an appointment — we recommend calling ahead so we can give you dedicated time with a flooring specialist.',
      },
      {
        question: 'How do I contact BBS Flooring?',
        answer: 'Phone: (647) 428-1111 (call or text). Email: info@bbsflooring.ca. Visit: 6061 Highway 7, Unit B, Markham, ON. Online: bbsflooring.ca/contact.',
      },
      {
        question: 'Do you have reviews I can read?',
        answer: `Yes — BBS Flooring has a ${GOOGLE_RATING}-star Google rating from verified customers. You can read our reviews on our Google Business Profile or visit our showroom to see photos of completed projects.`,
      },
    ],
  },
];

// Flat array of ALL FAQs for schema generation
export const ALL_GENERAL_FAQS = GENERAL_FAQ_SECTIONS.flatMap(section => section.faqs);
