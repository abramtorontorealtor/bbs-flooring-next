'use client';

import { Button } from '@/components/ui/button';
import { Heading } from '@/components/ui/storefront';
import GridIntro from '@/components/GridIntro';
import { gridFrame } from '@/components/GridFrame';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createPageUrl } from '@/lib/routes';
import { entities } from '@/lib/base44-compat';
import CollectionCard from '@/components/CollectionCard';
import { groupByCollection, getProductPrice } from '@/lib/collection-groups';
import ProductToolbar from '@/components/ProductToolbar';
import SupplySearchFallback from '@/components/SupplySearchFallback';
import { topSupplySlug } from '@/lib/supplySearch';
import StaticFAQ from '@/components/StaticFAQ';
import SpokeLinks from '@/components/SpokeLinks';
import FinancingBanner from '@/components/FinancingBanner';
import Breadcrumbs from '@/components/Breadcrumbs';
import { Loader2, Tag, SlidersHorizontal, X } from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';

const CLEARANCE_FAQS = [
  {
    question: 'Is clearance flooring lower quality?',
    answer:
      'No. Our clearance products are first-quality, brand-new flooring. They\'re discounted because they\'re overstock, discontinued colours, or end-of-lot quantities from premium brands. Same warranty, same quality — just a better price.',
  },
  {
    question: 'Can I get clearance flooring installed?',
    answer:
      'Absolutely. We offer full professional installation for all clearance products. Material + installation bundles give you the best overall price. Call (647) 428-1111 to discuss your project.',
  },
  {
    question: 'How often does clearance inventory change?',
    answer:
      'Weekly. New products are added as we receive overstock shipments and clear seasonal inventory. When it\'s gone, it\'s gone — quantities are limited by definition.',
  },
  {
    question: 'Can I reserve clearance flooring?',
    answer:
      'Yes. A 50% deposit holds your flooring until your pickup, delivery or installation date. Call (647) 428-1111 or visit our Markham showroom. We do not hold items without a deposit.',
  },
  {
    question: 'What brands and categories are on sale?',
    answer:
      'Our sale and clearance section includes engineered hardwood (Northernest, Woden, Wickham), luxury vinyl plank (SPC), and 12mm laminate. Brands and deals change regularly — visit in store or call (647) 428-1111 for current stock.',
  },
];

const CLEARANCE_SPOKE_LINKS = [
  {
    route: 'EngineeredHardwood',
    label: 'Engineered Hardwood',
    description: 'Full collection — Vidar, Wickham, wide-plank European oak.',
  },
  {
    route: 'Vinyl',
    label: 'Vinyl & LVP',
    description: '100% waterproof SPC vinyl — kitchens, basements, rentals.',
  },
  {
    route: 'Laminate',
    label: 'Laminate Flooring',
    description: '12mm premium laminate from C$1.49 /sq ft.',
  },
  {
    route: 'FlooringClearanceSale',
    label: 'Clearance Sale Info',
    description: 'Learn about our clearance pricing and what\'s available now.',
  },
  {
    route: 'FlooringInstallationCost',
    label: 'Installation Pricing',
    description: 'Transparent GTA pricing — install from C$2.00 /sq ft.',
  },
  {
    route: 'ContractorFlooring',
    label: 'Contractor Pricing',
    description: 'Trade accounts with volume discounts on all products.',
  },
];

const CATEGORIES = ['All', 'Engineered Hardwood', 'Solid Hardwood', 'Vinyl', 'Laminate'];
const SORT_OPTIONS = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'price_low', label: 'Price: Low to High' },
  { value: 'price_high', label: 'Price: High to Low' },
  { value: 'newest', label: 'Newest First' },
  { value: 'name', label: 'Name A–Z' },
];

function getProductBrand(product) {
  return product.brand || '';
}


function isClearance(product) {
  const hasClearanceFlag = product.is_clearance === true;
  const hasSaleFlag = product.is_on_sale === true;
  const tags = (product.tags || '').toLowerCase();
  const hasClearanceTag = tags.includes('clearance') || tags.includes('sale');
  const hasDiscount =
    product.sale_price_per_sqft &&
    product.price_per_sqft &&
    parseFloat(product.sale_price_per_sqft) < parseFloat(product.price_per_sqft);
  return hasClearanceFlag || hasSaleFlag || hasClearanceTag || hasDiscount;
}

function FilterSidebarContent({ filters, onChange, brands, maxPriceInStock }) {
  const handleCategoryChange = (cat) => {
    onChange({ ...filters, category: cat });
  };
  const handleBrandToggle = (brand) => {
    const current = filters.brands || [];
    const updated = current.includes(brand)
      ? current.filter((b) => b !== brand)
      : [...current, brand];
    onChange({ ...filters, brands: updated });
  };
  const handlePriceChange = ([min, max]) => {
    onChange({ ...filters, priceMin: min, priceMax: max });
  };

  return (
    <div className="space-y-6">
      {/* Category */}
      <div>
        <h3 className="font-semibold text-ink mb-3 text-note uppercase tracking-wide">
          Category
        </h3>
        <div className="space-y-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => handleCategoryChange(cat)}
              className={`min-h-tap w-full text-left px-3 py-2 rounded-card text-note transition-colors ${
                filters.category === cat
                  ? 'bg-ink text-page font-semibold'
                  : 'hover:bg-band text-ink'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Price Range */}
      <div>
        <h3 className="font-semibold text-ink mb-3 text-note uppercase tracking-wide">
          Price Range
        </h3>
        <div className="px-1">
          <Slider
            min={0}
            max={maxPriceInStock || 20}
            step={0.5}
            value={[filters.priceMin || 0, filters.priceMax || maxPriceInStock || 20]}
            onValueChange={handlePriceChange}
            className="mb-3 [&_[role=slider]]:before:absolute [&_[role=slider]]:before:-inset-3 [&_[role=slider]]:border-ink"
          />
          <div className="flex justify-between text-note text-second">
            <span>C${(filters.priceMin || 0).toFixed(2)} /sq ft</span>
            {/* Label only: priceMax starts at 20, above the dearest row, so cap what is shown (the filter is untouched). */}
            <span>C${Math.min(filters.priceMax || Infinity, maxPriceInStock || 20).toFixed(2)} /sq ft</span>
          </div>
        </div>
      </div>

      {/* Brands */}
      {brands.length > 0 && (
        <div>
          <h3 className="font-semibold text-ink mb-3 text-note uppercase tracking-wide">
            Brand
          </h3>
          <div className="space-y-1">
            {brands.map((brand) => (
              <label key={brand} className="flex min-h-tap items-center gap-2 cursor-pointer">
                <Checkbox
                  checked={(filters.brands || []).includes(brand)}
                  onCheckedChange={() => handleBrandToggle(brand)}
                />
                <span className="text-note text-ink">{brand}</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ClearanceClient({ initialProducts = [] } = {}) {
  const router = useRouter();
  // Toolbar Enter with no flooring hits -> jump to the top accessory match.
  const handleSearchSubmit = useCallback(async (q) => {
    const slug = await topSupplySlug(q);
    if (slug) router.push('/flooring-accessories/' + encodeURIComponent(slug));
  }, [router]);
  const [allProducts, setAllProducts] = useState(initialProducts);
  // The intro says 'up to 30% off'. When an in-stock end-of-lot row is marked down further (same maths as the card's -N% tag), say so.
  const deeperLots = allProducts.some((p) => {
    const reg = parseFloat(p.price_per_sqft), sale = parseFloat(p.sale_price_per_sqft);
    return p.in_stock !== false && !p.hide_price && reg > 0 && sale > 0 && sale < reg && Math.round((1 - sale / reg) * 100) > 30;
  });
  const [isLoading, setIsLoading] = useState(initialProducts.length === 0);
  const [filters, setFilters] = useState({
    search: '',
    category: 'All',
    brands: [],
    priceMin: 0,
    priceMax: 20,
    sortBy: 'recommended',
  });
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  useEffect(() => {
    // Products already seeded server-side — skip the client fetch (no empty flash).
    if (initialProducts.length > 0) return;
    const loadProducts = async () => {
      try {
        const res = await fetch('/api/products/grid?clearance=true');
        if (!res.ok) throw new Error(`Grid API ${res.status}`);
        const data = await res.json();
        setAllProducts(data || []);
      } catch (err) {
        console.error('Error loading products:', err);
      } finally {
        setIsLoading(false);
      }
    };
    loadProducts();
  }, []);

  // Derive clearance products
  const clearanceProducts = useMemo(
    () => allProducts.filter((p) => isClearance(p)),
    [allProducts]
  );

  // BBS Reserve (house brand) clearance spotlight metrics
  const reserveStats = useMemo(() => {
    const reserve = clearanceProducts.filter((p) =>
      (p.brand || '').toLowerCase().includes('bbs reserve')
    );
    if (!reserve.length) return null;
    const prices = reserve.map((p) => getProductPrice(p)).filter((n) => n > 0);
    return {
      count: reserve.length,
      minPrice: prices.length ? Math.min(...prices) : null,
    };
  }, [clearanceProducts]);

  // Derive brand list
  const brands = useMemo(() => {
    const set = new Set(clearanceProducts.map((p) => getProductBrand(p)).filter(Boolean));
    return Array.from(set).sort();
  }, [clearanceProducts]);

  // Max price
  const maxPriceInStock = useMemo(() => {
    if (!clearanceProducts.length) return 20;
    return Math.ceil(Math.max(...clearanceProducts.map((p) => getProductPrice(p))));
  }, [clearanceProducts]);

  // Filtered + sorted products
  const displayedProducts = useMemo(() => {
    let results = [...clearanceProducts];

    // Search
    if (filters.search.trim()) {
      const q = filters.search.toLowerCase();
      results = results.filter(
        (p) =>
          (p.name || '').toLowerCase().includes(q) ||
          (p.product_description || '').toLowerCase().includes(q) ||
          (p.brand || '').toLowerCase().includes(q)
      );
    }

    // Category
    if (filters.category && filters.category !== 'All') {
      // Labels have spaces ('Engineered Hardwood'), database values underscores ('engineered_hardwood').
      const toKey = (s) => (s || '').toLowerCase().replace(/\s+/g, '_');
      const catKey = toKey(filters.category);
      results = results.filter((p) => toKey(p.category).includes(catKey));
    }

    // Brands
    if (filters.brands && filters.brands.length > 0) {
      results = results.filter((p) => filters.brands.includes(getProductBrand(p)));
    }

    // Price
    results = results.filter((p) => {
      const price = getProductPrice(p);
      return price >= (filters.priceMin || 0) && price <= (filters.priceMax || 9999);
    });

    // Sort
    switch (filters.sortBy) {
      case 'price_low':
        results.sort((a, b) => getProductPrice(a) - getProductPrice(b));
        break;
      case 'price_high':
        results.sort((a, b) => getProductPrice(b) - getProductPrice(a));
        break;
      case 'newest':
        results.sort(
          (a, b) =>
            new Date(b.created_at || 0).getTime() -
            new Date(a.created_at || 0).getTime()
        );
        break;
      case 'name':
        results.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        break;
      default:
        // recommended — keep server order (sort_score desc from getClearanceProducts / grid API)
        break;
    }

    return results;
  }, [clearanceProducts, filters]);

  // One card per brand+collection — the PDP's CollectionSiblings shows the rest.
  const collectionGroups = useMemo(() => groupByCollection(displayedProducts), [displayedProducts]);

  // End-of-lot (exact-quantity) lines — fewest boxes first. They also stay in the main grid below.
  const lotProducts = useMemo(
    () =>
      displayedProducts
        .filter((p) => p.in_stock !== false && Number.isInteger(p.lot_boxes_left) && p.lot_boxes_left > 0)
        .sort((a, b) => a.lot_boxes_left - b.lot_boxes_left),
    [displayedProducts]
  );
  const lotCollectionGroups = useMemo(() => groupByCollection(lotProducts), [lotProducts]);

  const handleFilterChange = (newFilters) => setFilters(newFilters);
  const handleSortChange = (sortBy) => setFilters((prev) => ({ ...prev, sortBy }));

  const activeFilterCount = [
    filters.category !== 'All' ? 1 : 0,
    (filters.brands || []).length,
    filters.priceMin > 0 ? 1 : 0,
  ].reduce((a, b) => a + b, 0);

  return (
    <div className={`${gridFrame} pb-8`}>
      <Breadcrumbs
        items={[
          { label: 'Home', url: '/' },
          { label: 'Clearance', url: '/clearance' },
        ]}
      />

      {/* Header */}
      <div className="mb-2">
        <div className="inline-flex items-center gap-2 bg-sale text-page text-label font-bold px-2 py-1 rounded-card mb-1 uppercase tracking-wider">
          <Tag className="w-3.5 h-3.5" />
          Limited Time Clearance
        </div>
        <Heading page className="md:text-section">
          Flooring Sale &amp; Clearance
        </Heading>
        <GridIntro>
          Hardwood sale, vinyl flooring clearance and laminate deals — overstock, discontinued colours and
          limited-quantity lots up to 30% off{deeperLots ? ', with end-of-lot boxes marked down further' : ''}. First-quality products — same warranty, better price.
        </GridIntro>
      </div>

      <div className="flex flex-col">
        {isLoading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-link" />
          </div>
        ) : (
          <div className="flex gap-6">
            {/* Desktop Filter Sidebar */}
            <aside className="hidden lg:block w-60 flex-shrink-0">
              <div className="sticky top-36 max-h-[calc(100vh-10rem)] overflow-y-auto overscroll-contain bg-page border border-line rounded-info p-4">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-bold text-ink flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4" />
                    Filters
                    {activeFilterCount > 0 && (
                      <Badge variant="secondary" className="ml-1 text-label">
                        {activeFilterCount}
                      </Badge>
                    )}
                  </h2>
                  {activeFilterCount > 0 && (
                    <Button kind="text"
                      onClick={() =>
                        setFilters({
                          search: '',
                          category: 'All',
                          brands: [],
                          priceMin: 0,
                          priceMax: maxPriceInStock,
                          sortBy: 'recommended',
                        })
                      }
                      className="min-h-tap text-label text-second hover:text-ink flex items-center gap-1"
                    >
                      <X className="w-3 h-3" />
                      Clear
                    </Button>
                  )}
                </div>
                <FilterSidebarContent
                  filters={filters}
                  onChange={handleFilterChange}
                  brands={brands}
                  maxPriceInStock={maxPriceInStock}
                />
              </div>
            </aside>

            {/* Main Content */}
            <div className="flex-1 min-w-0">
              {/* Toolbar */}
              <ProductToolbar
                filters={filters}
                onFilterChange={handleFilterChange}
                onSortChange={handleSortChange}
                filterSheetOpen={filterSheetOpen}
                onFilterSheetOpenChange={setFilterSheetOpen}
                FilterSidebar={() => (
                  <FilterSidebarContent
                    filters={filters}
                    onChange={handleFilterChange}
                    brands={brands}
                    maxPriceInStock={maxPriceInStock}
                  />
                )}
                activeFilterCount={activeFilterCount}
                resultCount={displayedProducts.length}
                phoneCount={{ collections: collectionGroups.length, colours: displayedProducts.length, note: 'on clearance' }}
                onSearchSubmit={handleSearchSubmit}
              />

              {/* Results count — a phone has it in the toolbar */}
              <div className="flex flex-wrap items-center justify-between sm:mb-2">
                <p className="text-note text-second max-sm:hidden">
                  {collectionGroups.length} collection{collectionGroups.length !== 1 ? 's' : ''} ·{' '}
                  {displayedProducts.length} colour{displayedProducts.length !== 1 ? 's' : ''} on clearance
                </p>
                {filters.category !== 'All' && (
                  <button
                    onClick={() => setFilters((prev) => ({ ...prev, category: 'All' }))}
                    className="min-h-tap text-label text-link hover:underline flex items-center gap-1 max-sm:mb-2"
                  >
                    <X className="w-3 h-3" />
                    Clear category filter
                  </button>
                )}
              </div>

              {/* End of lot — exact quantities */}
              {lotProducts.length > 0 && (
                <section id="end-of-lot" className="mb-10">
                  <h2 className="font-display text-section text-ink mb-1">End of lot — exact quantities</h2>
                  <p className="text-note text-second mb-2">
                    The last boxes of each line, counted. When they’re gone, they’re gone — the price reflects it.
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                    {lotCollectionGroups.map((group, i) => (
                      <CollectionCard key={group.key} group={group} index={i} listName="clearance_end_of_lot" />
                    ))}
                  </div>
                </section>
              )}

              {/* Product Grid */}
              {displayedProducts.length === 0 ? (
                <div className="text-center py-20">
                  <div className="text-5xl mb-4">🔍</div>
                  <h3 className="text-lead font-bold text-ink mb-2">
                    No clearance products match your filters
                  </h3>
                  <p className="text-second mb-4">
                    Try adjusting your filters or check back next week — inventory changes often.
                  </p>
                  <SupplySearchFallback query={filters.search} />
                  <Button kind="second"
                    onClick={() =>
                      setFilters({
                        search: '',
                        category: 'All',
                        brands: [],
                        priceMin: 0,
                        priceMax: maxPriceInStock,
                        sortBy: 'recommended',
                      })
                    }
                  >
                    Reset Filters
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                  {collectionGroups.map((group, i) => (
                    <CollectionCard key={group.key} group={group} index={i} listName="clearance_collections" />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* These two sit after the floors in the HTML too: a browser paints a page while it still
            arrives, and with order-last they showed at the top first and then jumped away. */}
        {/* Info Banner */}
        <div className="mt-6 bg-band rounded-info p-4 flex flex-col sm:flex-row gap-4 items-start sm:items-center">
          <div className="text-lead flex-shrink-0">🏷️</div>
          <div className="flex-1">
            <h2 className="font-bold text-ink mb-1">What Is BBS Clearance Flooring?</h2>
            <p className="text-ink text-note">
              These are <strong>brand-new, first-quality products</strong> — not seconds or defects.
              Sale and clearance items include promotional pricing, overstock shipments, discontinued lines,
              and end-of-lot quantities from premium brands. Inventory and pricing change regularly.
            </p>
          </div>
          <div className="flex-shrink-0">
            <Button kind="second" className="max-w-full !whitespace-normal" asChild>
              <a href="tel:+16474281111">Check Stock: (647) 428-1111</a>
            </Button>
          </div>
        </div>

        {/* Featured: BBS Reserve (house brand) spotlight */}
        {reserveStats && (
          <div className="my-6 rounded-info border border-line bg-page">
            <div className="flex flex-col md:flex-row md:items-center gap-5 p-4">
              <div className="flex-1">
                <div className="inline-flex items-center gap-2 bg-ink text-page text-label font-bold px-3 py-1 rounded-button mb-3 uppercase tracking-wider">
                  <Tag className="w-3.5 h-3.5" />
                  Featured Deal
                </div>
                <h2 className="font-display text-section text-ink mb-2">
                  BBS Reserve — Our Own Line, Our Own Price
                </h2>
                <p className="text-ink text-body max-w-2xl">
                  Real engineered American oak from <strong className="text-sale">C$3.59 /sq ft</strong> and
                  22mil waterproof vinyl from <strong className="text-sale">C$1.89 /sq ft</strong>.
                  Sourced direct from the mill and sold under our own name — {reserveStats.count} colours,
                  in stock, reorderable anytime, and backed by BBS.
                </p>
              </div>
              <div className="flex flex-col gap-2 flex-shrink-0 w-full md:w-auto">
                <Button kind="second" className="max-w-full !whitespace-normal" asChild>
                  <Link href={createPageUrl('BbsReserve')}>Shop BBS Reserve →</Link>
                </Button>
                <Button kind="second" className="max-w-full !whitespace-normal" asChild>
                  <a href="tel:+16474281111">Check Stock: (647) 428-1111</a>
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      <FinancingBanner monthlyFrom={68} />

      <StaticFAQ
        faqItems={CLEARANCE_FAQS}
        title="Clearance Flooring FAQ"
        subtitle="Common questions about our clearance inventory"
      />

      <SpokeLinks
        title="Explore Our Full Flooring Collection"
        links={CLEARANCE_SPOKE_LINKS}
      />
    </div>
  );
}
