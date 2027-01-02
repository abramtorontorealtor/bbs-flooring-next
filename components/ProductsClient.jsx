'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { entities } from '@/lib/base44-compat';
import CollectionCard from '@/components/CollectionCard';
import { groupByCollection } from '@/lib/collection-groups';
import { CATEGORY_PAGES } from '@/lib/breadcrumbs';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Slider } from '@/components/ui/slider';
import { X, ChevronDown, RotateCcw } from 'lucide-react';
import ProductToolbar from '@/components/ProductToolbar';
import SupplySearchFallback from '@/components/SupplySearchFallback';
import { topSupplySlug } from '@/lib/supplySearch';
import GridPriceMatchBar from '@/components/GridPriceMatchBar';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { useTradePrices } from '@/lib/trade/use-trade-prices';
import { Analytics } from '@/components/analytics';
import { useKeepPlace, NO_ANCHOR } from '@/lib/use-keep-place';
import { PRODUCTS_PARAMS, changedElsewhere, readAddress, syncAddress } from '@/lib/grid-address';
import { WIDTH_BUCKETS, widthBucket, filterOptionsFor, matchesValue, cleanSelection } from '@/lib/filter-values';

// ── Constants ──
const ITEMS_PER_PAGE = 24;

const CATEGORIES = [
  { value: 'all', label: 'All Flooring' },
  { value: 'vinyl', label: 'Vinyl / LVP' },
  { value: 'laminate', label: 'Laminate' },
  { value: 'engineered_hardwood', label: 'Engineered Hardwood' },
  { value: 'solid_hardwood', label: 'Solid Hardwood' },
];

const HARDWOOD_CATEGORIES = ['solid_hardwood', 'engineered_hardwood'];

const DEFAULT_TOP = 50; // 'no upper price' in a saved choice or an address without one

const inCategory = (products, category) => (category === 'all'
  ? products
  : products.filter(p => (p.category || '').toLowerCase().replace(/\s+/g, '_') === category.toLowerCase()));

// The price slider ends at the dearest floor of the category, rounded up to the next dollar and
// never under 5 so it is always usable. (A fixed 0–50 had every floor in the first third.)
function priceCeiling(products, category) {
  if (!products.length) return DEFAULT_TOP; // the floors are still on their way: nothing to cap yet
  let max = 0;
  inCategory(products, category).forEach(p => {
    const price = p.sale_price_per_sqft || p.price_per_sqft || 0;
    if (price > max) max = price;
  });
  return Math.max(5, Math.ceil(max));
}

/** An upper price over the ceiling (the default 50, an old link) is the ceiling. */
function underCeiling(filters, ceiling) {
  const [low, high] = filters.priceRange;
  return high > ceiling ? { ...filters, priceRange: [Math.min(low, ceiling), ceiling] } : filters;
}

/** To another tab: a slider at the top of this one (no upper price) is at the top of that one too. A price under the top stays. */
function toCategory(filters, category, products) {
  const [low, high] = filters.priceRange;
  const top = high >= priceCeiling(products, filters.category);
  return { ...filters, category, priceRange: [low, top ? priceCeiling(products, category) : high] };
}

// ── Collapsible Filter Section ──
function FilterSection({ title, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-line last:border-b-0">
      <button
        onClick={() => setOpen(!open)}
        className="flex min-h-tap items-center justify-between w-full py-3 text-note font-semibold text-ink hover:text-ink"
      >
        {title}
        <ChevronDown className={`w-4 h-4 text-second transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="pb-3">{children}</div>}
    </div>
  );
}

// ── Checkbox filter list with counts ──
function CheckboxFilterList({ options, selected, onChange, maxVisible = 6 }) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? options : options.slice(0, maxVisible);
  const hasMore = options.length > maxVisible;

  return (
    <div className="space-y-0">
      {visible.map((opt) => (
        <label key={opt.value} className="flex items-center gap-2 min-h-tap cursor-pointer group">
          <Checkbox
            checked={selected.includes(opt.value)}
            onCheckedChange={(checked) => {
              if (checked) onChange([...selected, opt.value]);
              else onChange(selected.filter(v => v !== opt.value));
            }}
            className="w-4 h-4"
          />
          <span className="text-note text-second group-hover:text-ink flex-1 break-words">{opt.label}</span>
          {opt.count !== undefined && (
            <span className="text-label text-second tabular-nums">{opt.count}</span>
          )}
        </label>
      ))}
      {hasMore && (
        <button onClick={() => setShowAll(!showAll)} className="min-h-tap text-note text-link font-semibold hover:underline">
          {showAll ? 'Show less' : `+${options.length - maxVisible} more`}
        </button>
      )}
    </div>
  );
}


export default function ProductsClient({ initialProducts, children, serverGrid }) {
  const [clientReady, setClientReady] = useState(false);
  const router = useRouter();
  // Toolbar Enter with no flooring hits -> jump to the top accessory match.
  const handleSearchSubmit = useCallback(async (q) => {
    const slug = await topSupplySlug(q);
    if (slug) router.push('/flooring-accessories/' + encodeURIComponent(slug));
  }, [router]);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user: currentUser } = useAuth();
  const trade = useTradePrices(); // trade account: filter and sort by the price its cards print

  const { data: savedItems = [] } = useQuery({
    queryKey: ['saved-items', currentUser?.email],
    queryFn: () => entities.SavedItem.filter({ user_email: currentUser.email }),
    enabled: !!currentUser?.email,
    staleTime: 5 * 60 * 1000,
  });
  const savedProductIds = useMemo(() => new Set(savedItems.map(s => s.product_id)), [savedItems]);

  // ── Load products ──
  const { data: allProducts = [], isLoading } = useQuery({
    queryKey: ['products-grid'],
    queryFn: async () => {
      const res = await fetch('/api/products/grid');
      if (!res.ok) throw new Error(`Products grid API ${res.status}`);
      const data = await res.json();
      if (!data || data.length === 0) throw new Error('EMPTY_CATALOG');
      return data;
    },
    // SSR: server passes initialProducts → skip client fetch on first render
    initialData: initialProducts?.length ? initialProducts : undefined,
    staleTime: 5 * 60 * 1000,
    retry: 4,
    retryDelay: (attempt) => Math.min(1000 * Math.pow(2, attempt), 5000),
    refetchOnWindowFocus: false,
  });

  const products = useMemo(() => allProducts.filter(p => p.image_url && !p.is_archived_variant), [allProducts]);

  // ── URL-derived state ──
  const urlSearchParam = searchParams.get('search') || '';
  const isSearchMode = urlSearchParam.trim().length >= 2;

  // ── Initial filters from URL → sessionStorage → defaults ──
  const getInitialFilters = () => {
    const asked = readAddress(searchParams);
    const p = (k) => asked.get(k) || '';
    const defaults = {
      category: p('category') || 'all',
      search: p('search'),
      priceRange: [
        p('priceMin') ? parseFloat(p('priceMin')) : 0,
        p('priceMax') ? parseFloat(p('priceMax')) : DEFAULT_TOP,
      ],
      isOnSale: asked.get('sale') === 'true',
      isWaterproof: asked.get('waterproof') === 'true',
      isNewArrival: asked.get('new') === 'true',
      isClearance: asked.get('clearance') === 'true',
      brands: p('brand') ? p('brand').split(',') : [],
      species: p('species') ? p('species').split(',') : [],
      widths: p('width') ? p('width').split(',') : [],
      thicknesses: p('thickness') ? p('thickness').split(',') : [],
      finishes: p('finish') ? p('finish').split(',') : [],
      grades: p('grade') ? p('grade').split(',') : [],
      wearLayers: p('wearLayer') ? p('wearLayer').split(',') : [],
      acRatings: p('acRating') ? p('acRating').split(',') : [],
      sortBy: p('sort') || 'recommended',
    };

    const hasUrlFilters = defaults.category !== 'all' || defaults.search || defaults.brands.length ||
      defaults.species.length || defaults.widths.length || defaults.thicknesses.length ||
      defaults.finishes.length || defaults.grades.length || defaults.wearLayers.length ||
      defaults.acRatings.length || defaults.isOnSale || defaults.isWaterproof ||
      defaults.isNewArrival || defaults.isClearance || defaults.sortBy !== 'recommended' ||
      defaults.priceRange[0] !== 0 || defaults.priceRange[1] !== DEFAULT_TOP;

    // The price is put under the ceiling here, not in an effect after the first paint: that was a
    // second change of the filters on every arrival (address written and view_item_list sent twice).
    const ready = (f) => underCeiling(cleanSelection(f, products), priceCeiling(products, f.category));
    if (hasUrlFilters) return ready(defaults);

    if (typeof window !== 'undefined') {
      const saved = sessionStorage.getItem('products_filters_v2');
      if (saved) { try { return ready(JSON.parse(saved)); } catch {} }
    }
    return ready(defaults);
  };

  const [filters, setFilters] = useState(getInitialFilters);
  const [arrivedWith] = useState(filters);
  // The list came after the page (the server had none): read the choices once more against it.
  const [hadProducts, setHadProducts] = useState(products.length > 0);
  if (!hadProducts && products.length) {
    setHadProducts(true);
    setFilters(cleanSelection(filters, products));
  }
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(ITEMS_PER_PAGE);
  const keepPlace = useKeepPlace(visibleCount);
  const [viewMode, setViewMode] = useState('grid');

  // ── Dynamic filter options with counts ──
  const filterOptions = useMemo(() => {
    // Base filtered by category only (so brand counts reflect category filter)
    const categoryFiltered = filters.category === 'all'
      ? products
      : products.filter(p => (p.category || '').toLowerCase().replace(/\s+/g, '_') === filters.category.toLowerCase());

    return {
      brands: filterOptionsFor(categoryFiltered, 'brand'),
      species: filterOptionsFor(categoryFiltered.filter(p => HARDWOOD_CATEGORIES.includes(p.category)), 'species'),
      thicknesses: filterOptionsFor(categoryFiltered, 'thickness'),
      finishes: filterOptionsFor(categoryFiltered, 'finish'),
      grades: filterOptionsFor(categoryFiltered.filter(p => HARDWOOD_CATEGORIES.includes(p.category)), 'grade'),
      wearLayers: filterOptionsFor(categoryFiltered.filter(p => p.category === 'vinyl'), 'wear_layer'),
      acRatings: filterOptionsFor(categoryFiltered, 'ac_rating'), // 37 NAF vinyls are rated AC5 by their maker: the tick returns them, so the count has them
      colours: filterOptionsFor(categoryFiltered, 'colour'),
    };
  }, [products, filters.category]);

  const priceMax = useMemo(() => priceCeiling(products, filters.category), [products, filters.category]);

  // Preset budget bands — mirror the Floor Finder quiz buckets.
  const priceBands = useMemo(() => {
    const bands = [{ label: 'Under C$3', range: [0, 3] }];
    if (priceMax > 5) bands.push({ label: 'C$3–C$5', range: [3, 5] });
    bands.push({ label: priceMax > 5 ? 'C$5+' : 'C$3+', range: [priceMax > 5 ? 5 : 3, priceMax] });
    return bands;
  }, [priceMax]);

  const priceIsActive = filters.priceRange[0] > 0 || filters.priceRange[1] < priceMax;

  // ── Category counts ──
  const categoryCounts = useMemo(() => {
    const counts = { all: products.length };
    products.forEach(p => {
      const cat = (p.category || '').toLowerCase().replace(/\s+/g, '_');
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return counts;
  }, [products]);

  // ── Apply filters ──
  const filteredProducts = useMemo(() => {
    let result = [...products];

    if (filters.category !== 'all') {
      result = result.filter(p => (p.category || '').toLowerCase().replace(/\s+/g, '_') === filters.category.toLowerCase());
    }

    if (filters.search) {
      const q = filters.search.toLowerCase();
      result = result.filter(p =>
        p.name?.toLowerCase().includes(q) ||
        p.sku?.toLowerCase().includes(q) ||
        p.brand?.toLowerCase().includes(q) ||
        p.species?.toLowerCase().includes(q) ||
        p.colour?.toLowerCase().includes(q) ||
        p.finish?.toLowerCase().includes(q) ||
        p.subcategory?.toLowerCase().includes(q)
      );
    }

    if (filters.isOnSale) result = result.filter(p => p.is_on_sale);
    if (filters.isWaterproof) result = result.filter(p => p.is_waterproof);
    if (filters.isNewArrival) result = result.filter(p => p.is_new_arrival);
    if (filters.isClearance) result = result.filter(p => p.is_clearance);
    if (filters.brands.length) result = result.filter(p => filters.brands.includes(p.brand));
    if (filters.species.length) result = result.filter(p => filters.species.includes(p.species));
    if (filters.widths.length) result = result.filter(p => filters.widths.includes(widthBucket(p)));
    if (filters.thicknesses.length) result = result.filter(p => matchesValue(p, 'thickness', filters.thicknesses));
    if (filters.finishes.length) result = result.filter(p => filters.finishes.includes(p.finish));
    if (filters.grades.length) result = result.filter(p => matchesValue(p, 'grade', filters.grades));
    if (filters.wearLayers.length) result = result.filter(p => matchesValue(p, 'wear_layer', filters.wearLayers));
    if (filters.acRatings.length) result = result.filter(p => filters.acRatings.includes(p.ac_rating));

    result = result.filter(p => {
      const price = trade.card(p)?.unit ?? (p.sale_price_per_sqft || p.price_per_sqft || 0);
      return price >= filters.priceRange[0] && price <= filters.priceRange[1];
    });

    // Sort
    if (isSearchMode && filters.sortBy === 'recommended') return result;

    // The price the card prints, sale price included: the first colour in stock leads its card
    // (groupByCollection), so it has to be the cheapest one. A call-for-price floor prints none
    // and keeps the place it had.
    const sortPrice = (p) => trade.pay(p) ?? (p.price_per_sqft || p.sale_price_per_sqft || 0);
    switch (filters.sortBy) {
      case 'recommended': {
        // All Flooring → global `sort_score_all`; a single category tab → per-category `sort_score`.
        const scoreKey = filters.category !== 'all' ? 'sort_score' : 'sort_score_all';
        result.sort((a, b) => (b[scoreKey] || 0) - (a[scoreKey] || 0));
        break;
      }
      case 'price_low':
        result.sort((a, b) => sortPrice(a) - sortPrice(b));
        break;
      case 'price_high':
        result.sort((a, b) => sortPrice(b) - sortPrice(a));
        break;
      case 'newest':
        result.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
        break;
      default:
        result.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    }

    return result;
  }, [products, filters, isSearchMode, trade]);

  // One card per brand+collection (Oct 15 2026) — grouped AFTER filters + sort so a
  // colour filter leaves each card showing only the matching colours. Pagination is
  // in collections, not colours: 1,027 colours -> ~105 cards, ~5 pages instead of 43.
  const collectionGroups = useMemo(() => groupByCollection(filteredProducts), [filteredProducts]);
  const visibleGroups = useMemo(() => collectionGroups.slice(0, visibleCount), [collectionGroups, visibleCount]);
  const hasMore = visibleCount < collectionGroups.length;

  // Reset visible count when filters change
  useEffect(() => { setVisibleCount(ITEMS_PER_PAGE); }, [filters]);

  // A category with a lower ceiling pulls the upper price down with it. Only ever DOWN: a
  // narrower price the shopper set stays.
  useEffect(() => {
    if (filters.priceRange[1] > priceMax) setFilters(f => underCeiling(f, priceMax));
  }, [priceMax]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Active filter tracking ──
  const activeFilters = useMemo(() => {
    const pills = [];
    if (filters.category !== 'all') pills.push({ key: 'category', label: CATEGORIES.find(c => c.value === filters.category)?.label, clear: () => setFilters(f => toCategory(f, 'all', products)) });
    if (filters.search || isSearchMode) pills.push({ key: 'search', label: `"${filters.search || urlSearchParam}"`, clear: () => setFilters(f => ({ ...f, search: '' })) });
    if (filters.isOnSale) pills.push({ key: 'sale', label: 'On Sale', clear: () => setFilters(f => ({ ...f, isOnSale: false })) });
    if (filters.isWaterproof) pills.push({ key: 'waterproof', label: 'Waterproof', clear: () => setFilters(f => ({ ...f, isWaterproof: false })) });
    if (filters.isNewArrival) pills.push({ key: 'new', label: 'New Arrivals', clear: () => setFilters(f => ({ ...f, isNewArrival: false })) });
    if (filters.isClearance) pills.push({ key: 'clearance', label: 'Clearance', clear: () => setFilters(f => ({ ...f, isClearance: false })) });
    filters.brands.forEach(b => pills.push({ key: `brand-${b}`, label: b, clear: () => setFilters(f => ({ ...f, brands: f.brands.filter(x => x !== b) })) }));
    filters.species.forEach(s => pills.push({ key: `species-${s}`, label: s, clear: () => setFilters(f => ({ ...f, species: f.species.filter(x => x !== s) })) }));
    filters.widths.forEach(w => pills.push({ key: `width-${w}`, label: WIDTH_BUCKETS.find(b => b.value === w)?.label || w, clear: () => setFilters(f => ({ ...f, widths: f.widths.filter(x => x !== w) })) }));
    filters.thicknesses.forEach(t => pills.push({ key: `thickness-${t}`, label: t, clear: () => setFilters(f => ({ ...f, thicknesses: f.thicknesses.filter(x => x !== t) })) }));
    filters.finishes.forEach(fi => pills.push({ key: `finish-${fi}`, label: fi, clear: () => setFilters(f => ({ ...f, finishes: f.finishes.filter(x => x !== fi) })) }));
    filters.grades.forEach(g => pills.push({ key: `grade-${g}`, label: g, clear: () => setFilters(f => ({ ...f, grades: f.grades.filter(x => x !== g) })) }));
    filters.wearLayers.forEach(w => pills.push({ key: `wl-${w}`, label: `${w} Wear Layer`, clear: () => setFilters(f => ({ ...f, wearLayers: f.wearLayers.filter(x => x !== w) })) }));
    filters.acRatings.forEach(a => pills.push({ key: `ac-${a}`, label: a, clear: () => setFilters(f => ({ ...f, acRatings: f.acRatings.filter(x => x !== a) })) }));
    if (priceIsActive) pills.push({ key: 'price', label: `C$${filters.priceRange[0]}–C$${Math.min(filters.priceRange[1], priceMax)} /sq ft`, clear: () => setFilters(f => ({ ...f, priceRange: [0, priceMax] })) });
    return pills;
  }, [filters, isSearchMode, urlSearchParam, priceMax, priceIsActive, products]);

  const activeFilterCount = activeFilters.length;

  // ── Clear all filters ──
  const clearAllFilters = useCallback(() => {
    const reset = {
      category: 'all', search: '', priceRange: [0, priceCeiling(products, 'all')], // not the ceiling of the tab it leaves
      isOnSale: false, isWaterproof: false, isNewArrival: false, isClearance: false,
      brands: [], species: [], widths: [], thicknesses: [], finishes: [],
      grades: [], wearLayers: [], acRatings: [], sortBy: 'recommended',
    };
    setFilters(reset);
    sessionStorage.removeItem('products_filters_v2');
  }, [products]);

  // ── Sync URL ↔ filters ──
  useEffect(() => {
    if (!changedElsewhere()) return; // our own write, and the box can be a few letters ahead of it
    const urlSearch = readAddress(searchParams).get('search') || '';
    if (urlSearch && urlSearch !== filters.search) setFilters(prev => ({ ...prev, search: urlSearch }));
    else if (!urlSearch && filters.search) setFilters(prev => ({ ...prev, search: '' }));
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { sessionStorage.setItem('products_filters_v2', JSON.stringify(filters)); }, [filters]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (filters.category !== 'all') params.set('category', filters.category);
    if (filters.search) params.set('search', filters.search);
    if (filters.brands.length) params.set('brand', filters.brands.join(','));
    if (filters.species.length) params.set('species', filters.species.join(','));
    if (filters.isOnSale) params.set('sale', 'true');
    if (filters.isWaterproof) params.set('waterproof', 'true');
    if (filters.isNewArrival) params.set('new', 'true');
    if (filters.isClearance) params.set('clearance', 'true');
    if (filters.widths.length) params.set('width', filters.widths.join(','));
    if (filters.thicknesses.length) params.set('thickness', filters.thicknesses.join(','));
    if (filters.finishes.length) params.set('finish', filters.finishes.join(','));
    if (filters.grades.length) params.set('grade', filters.grades.join(','));
    if (filters.wearLayers.length) params.set('wearLayer', filters.wearLayers.join(','));
    if (filters.acRatings.length) params.set('acRating', filters.acRatings.join(','));
    if (filters.sortBy !== 'recommended') params.set('sort', filters.sortBy);
    if (filters.priceRange[0] !== 0) params.set('priceMin', String(filters.priceRange[0]));
    if (filters.priceRange[1] < priceMax) params.set('priceMax', String(filters.priceRange[1]));

    syncAddress(pathname, PRODUCTS_PARAMS, params.toString(), { products, untouched: filters === arrivedWith });
  }, [filters]); // eslint-disable-line react-hooks/exhaustive-deps

  const getCategoryTitle = () => {
    if (isSearchMode) return `Search results for "${urlSearchParam}"`;
    const cat = CATEGORIES.find(c => c.value === filters.category);
    return cat?.value && cat.value !== 'all' ? cat.label : 'All Products';
  };

  // GA4 view_item_list + select_item (same list name -> position-CTR). Distinct from the
  // category pages' names so /products tabs and /engineered-hardwood etc. can be read apart.
  const gaListName = isSearchMode
    ? `Search: ${urlSearchParam}`
    : (filters.category === 'all' ? 'All Products' : `All Products · ${getCategoryTitle()}`);
  useEffect(() => {
    if (!isLoading && filteredProducts.length > 0) {
      Analytics.trackViewItemList(filteredProducts, gaListName);
    }
  }, [filteredProducts, isLoading]); // eslint-disable-line react-hooks/exhaustive-deps

  // Mark client as ready (hides server-rendered grid)
  useEffect(() => { setClientReady(true); }, []);

  // Restore scroll position
  useEffect(() => {
    const savedScroll = sessionStorage.getItem('products_scroll');
    if (savedScroll) {
      setTimeout(() => { window.scrollTo(0, parseInt(savedScroll)); sessionStorage.removeItem('products_scroll'); }, 100);
    }
  }, []);

  // ── Filter Sidebar ──
  const FilterSidebar = () => (
    <div className="space-y-1">
      {/* Category */}
      <FilterSection title="Category" defaultOpen={true}>
        <div className="space-y-0.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.value}
              onClick={() => setFilters(f => toCategory(f, cat.value, products))}
              className={`flex min-h-tap items-center justify-between w-full text-left px-2.5 py-1.5 rounded-card text-note transition-colors ${
                filters.category === cat.value
                  ? 'bg-band text-link font-medium'
                  : 'text-second hover:bg-band'
              }`}
            >
              <span>{cat.label}</span>
              <span className="text-label text-second tabular-nums">{categoryCounts[cat.value] || 0}</span>
            </button>
          ))}
        </div>
      </FilterSection>

      {/* Price Range */}
      <FilterSection title="Price per sq ft" defaultOpen={true}>
        <div className="px-1">
          {/* Quick budget bands — mirror the Floor Finder quiz buckets */}
          <div className="flex flex-wrap gap-1.5 mb-3">
            {priceBands.map((band) => {
              const active = filters.priceRange[0] === band.range[0] && filters.priceRange[1] === band.range[1];
              return (
                <button
                  key={band.label}
                  onClick={() => setFilters(f => ({
                    ...f,
                    priceRange: active ? [0, priceMax] : [band.range[0], band.range[1]],
                  }))}
                  className={`min-h-tap text-label px-2.5 py-1 rounded-button border font-medium transition-colors ${
                    active
                      ? 'bg-ink text-page border-ink'
                      : 'bg-page text-second border-line hover:border-line hover:bg-band'
                  }`}
                >
                  {band.label}
                </button>
              );
            })}
          </div>
          <Slider
            value={[Math.min(filters.priceRange[0], priceMax), Math.min(filters.priceRange[1], priceMax)]}
            onValueChange={(val) => setFilters(f => ({ ...f, priceRange: val }))}
            min={0}
            max={priceMax}
            step={0.5}
            className="mb-3 [&_[role=slider]]:before:absolute [&_[role=slider]]:before:-inset-3 [&_[role=slider]]:border-ink"
          />
          <div className="flex items-center justify-between text-note">
            <span className="text-second font-medium tabular-nums">C${filters.priceRange[0].toFixed(2)}</span>
            <span className="text-second">—</span>
            <span className="text-second font-medium tabular-nums">C${Math.min(filters.priceRange[1], priceMax).toFixed(2)}{filters.priceRange[1] >= priceMax ? '+' : ''}</span>
          </div>
        </div>
      </FilterSection>

      {/* Features / Quick Filters */}
      <FilterSection title="Quick Filters" defaultOpen={true}>
        <div className="space-y-0">
          {[
            { label: 'On Sale', key: 'isOnSale', count: products.filter(p => p.is_on_sale).length },
            { label: 'Waterproof', key: 'isWaterproof', count: products.filter(p => p.is_waterproof).length },
            { label: 'New Arrivals', key: 'isNewArrival', count: products.filter(p => p.is_new_arrival).length },
            { label: 'Clearance', key: 'isClearance', count: products.filter(p => p.is_clearance).length },
          ].map(({ label, key, count }) => (
            <label key={key} className="flex items-center gap-2 min-h-tap cursor-pointer group">
              <Checkbox
                checked={filters[key]}
                onCheckedChange={(checked) => setFilters(f => ({ ...f, [key]: !!checked }))}
                className="w-4 h-4"
              />
              <span className="text-note text-second group-hover:text-ink flex-1">{label}</span>
              <span className="text-label text-second tabular-nums">{count}</span>
            </label>
          ))}
        </div>
      </FilterSection>

      {/* Brand */}
      {filterOptions.brands.length > 0 && (
        <FilterSection title="Brand" defaultOpen={filters.brands.length > 0}>
          <CheckboxFilterList
            options={filterOptions.brands}
            selected={filters.brands}
            onChange={(val) => setFilters(f => ({ ...f, brands: val }))}
            maxVisible={8}
          />
        </FilterSection>
      )}

      {/* Species — hardwood only */}
      {filterOptions.species.length > 0 && (filters.category === 'all' || HARDWOOD_CATEGORIES.includes(filters.category)) && (
        <FilterSection title="Species" defaultOpen={filters.species.length > 0}>
          <CheckboxFilterList
            options={filterOptions.species}
            selected={filters.species}
            onChange={(val) => setFilters(f => ({ ...f, species: val }))}
          />
        </FilterSection>
      )}

      {/* Width */}
      <FilterSection title="Width" defaultOpen={filters.widths.length > 0}>
        <div className="space-y-0">
          {WIDTH_BUCKETS.map((bucket) => (
            <label key={bucket.value} className="flex items-center gap-2 min-h-tap cursor-pointer group">
              <Checkbox
                checked={filters.widths.includes(bucket.value)}
                onCheckedChange={(checked) => {
                  setFilters(f => ({
                    ...f,
                    widths: checked ? [...f.widths, bucket.value] : f.widths.filter(w => w !== bucket.value),
                  }));
                }}
                className="w-4 h-4"
              />
              <span className="text-note text-second group-hover:text-ink flex-1">{bucket.label}</span>
            </label>
          ))}
        </div>
      </FilterSection>

      {/* Thickness */}
      {filterOptions.thicknesses.length > 0 && (
        <FilterSection title="Thickness" defaultOpen={filters.thicknesses.length > 0}>
          <CheckboxFilterList
            options={filterOptions.thicknesses}
            selected={filters.thicknesses}
            onChange={(val) => setFilters(f => ({ ...f, thicknesses: val }))}
          />
        </FilterSection>
      )}

      {/* Finish */}
      {filterOptions.finishes.length > 0 && (
        <FilterSection title="Finish" defaultOpen={filters.finishes.length > 0}>
          <CheckboxFilterList
            options={filterOptions.finishes}
            selected={filters.finishes}
            onChange={(val) => setFilters(f => ({ ...f, finishes: val }))}
          />
        </FilterSection>
      )}

      {/* Grade — hardwood only */}
      {filterOptions.grades.length > 0 && (filters.category === 'all' || HARDWOOD_CATEGORIES.includes(filters.category)) && (
        <FilterSection title="Grade" defaultOpen={filters.grades.length > 0}>
          <CheckboxFilterList
            options={filterOptions.grades}
            selected={filters.grades}
            onChange={(val) => setFilters(f => ({ ...f, grades: val }))}
          />
        </FilterSection>
      )}

      {/* Wear Layer — vinyl only */}
      {filterOptions.wearLayers.length > 0 && (filters.category === 'all' || filters.category === 'vinyl') && (
        <FilterSection title="Wear Layer" defaultOpen={filters.wearLayers.length > 0}>
          <CheckboxFilterList
            options={filterOptions.wearLayers}
            selected={filters.wearLayers}
            onChange={(val) => setFilters(f => ({ ...f, wearLayers: val }))}
          />
        </FilterSection>
      )}

      {/* AC Rating — not on the hardwood and vinyl tabs */}
      {filterOptions.acRatings.length > 0 && (filters.category === 'all' || filters.category === 'laminate') && (
        <FilterSection title="AC Rating" defaultOpen={filters.acRatings.length > 0}>
          <CheckboxFilterList
            options={filterOptions.acRatings}
            selected={filters.acRatings}
            onChange={(val) => setFilters(f => ({ ...f, acRatings: val }))}
          />
        </FilterSection>
      )}

      {/* Clear All */}
      {activeFilterCount > 0 && (
        <div className="pt-3">
          <Button kind="second" className="w-full gap-1.5" onClick={clearAllFilters}>
            <RotateCcw className="w-3.5 h-3.5" />
            Clear All Filters
          </Button>
        </div>
      )}
    </div>
  );

  // Page shell (max-w/px-4/breadcrumbs/H1 "All Products") is rendered by app/products/page.jsx.
  // This island must NOT repeat it — doing so doubled the side padding on phones and produced 2 H1s + 2 breadcrumbs.
  const contextTitle = getCategoryTitle();

  return (
    <div>
      {/* Dynamic context line only when the grid is narrowed (search / category filter) — the static H1 stays "All Products" */}
      {contextTitle !== 'All Products' && (
        <div className="mb-3 sm:mb-5">
          <h2 className="text-lead sm:text-section font-bold text-ink">{contextTitle}</h2>
        </div>
      )}

      {/* Category chips — horizontal, scrollable */}
      <div className="mb-1 flex gap-2 overflow-x-auto scrollbar-none">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.value}
            onClick={() => setFilters(f => toCategory(f, cat.value, products))}
            className={`min-h-tap shrink-0 whitespace-nowrap rounded-button border px-3 text-note font-semibold transition-colors ${
              filters.category === cat.value
                ? 'bg-ink text-page border-ink'
                : 'bg-page text-second border-line hover:border-line hover:bg-band'
            }`}
          >
            {cat.label}
            <span className="ml-1.5 text-label">{categoryCounts[cat.value] || 0}</span>
          </button>
        ))}
      </div>

      <div className="flex gap-6">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-64 flex-shrink-0">
          <div className="sticky top-[calc(var(--header-h)+1rem)] max-h-[calc(100vh-10rem)] overflow-y-auto overscroll-contain rounded-info border border-line bg-page px-4 scrollbar-thin">
            {FilterSidebar() /* called, not a component: see ProductToolbar */}
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex-1 min-w-0">
          <ProductToolbar
            filters={filters}
            onFilterChange={setFilters}
            onSortChange={(value) => setFilters(f => ({ ...f, sortBy: value }))}
            filterSheetOpen={filterSheetOpen}
            onFilterSheetOpenChange={setFilterSheetOpen}
            FilterSidebar={FilterSidebar}
            activeFilterCount={activeFilterCount}
            resultCount={filteredProducts.length}
            collectionCount={collectionGroups.length}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onSearchSubmit={handleSearchSubmit}
          />

          {/* Active filter pills */}
          {activeFilters.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-4">
              {activeFilters.map((pill) => (
                <button
                  key={pill.key}
                  onClick={pill.clear}
                  className="inline-flex min-h-tap items-center gap-1 bg-band text-link pl-2.5 pr-1.5 py-1 rounded-button text-label font-medium hover:bg-band transition-colors group"
                >
                  {pill.label}
                  <X className="w-3 h-3 text-link group-hover:text-link" />
                </button>
              ))}
              {activeFilters.length > 1 && (
                <button onClick={clearAllFilters} className="min-h-tap text-label text-second hover:text-ink font-medium px-2 py-1">
                  Clear all
                </button>
              )}
            </div>
          )}

          {/* Product Grid */}
          {!clientReady && (children || serverGrid) ? (
            children || serverGrid
          ) : isLoading && !(children || serverGrid) ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-3 sm:gap-4">
              {[...Array(12)].map((_, i) => (
                <div key={i} className="bg-page rounded-button overflow-hidden border border-line animate-pulse">
                  <div className="aspect-[4/3] bg-band" />
                  <div className="p-3 space-y-2">
                    <div className="h-2.5 bg-band rounded w-1/3" />
                    <div className="h-3.5 bg-band rounded w-3/4" />
                    <div className="h-5 bg-band rounded w-1/2" />
                    <div className="flex gap-1.5 pt-1">
                      <div className="h-5 bg-band rounded-button w-14" />
                      <div className="h-5 bg-band rounded-button w-12" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="text-center py-20">
              <div className="text-5xl mb-3">🔍</div>
              <h3 className="text-card-title font-semibold text-ink mb-1">No products match your filters</h3>
              <p className="text-note text-second mb-4">Try removing some filters or search for something else</p>
              <SupplySearchFallback query={filters.search} />
              {(filters.search || urlSearchParam) && (
                <p className="text-note text-second mb-4">
                  Looking for underlay, trim, adhesive or installer tools?{' '}
                  <Link href="/flooring-accessories" className="text-link hover:text-link font-medium underline underline-offset-2">Browse accessories &amp; supplies &rarr;</Link>
                </p>
              )}
              <Button kind="second" onClick={clearAllFilters} className="gap-1.5">
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Filters
              </Button>
            </div>
          ) : (
            <>
              <div className={
                viewMode === 'grid'
                  ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-3 sm:gap-4'
                  : 'grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4'
              }>
                {visibleGroups.map((group, index) => (
                  <CollectionCard key={group.key} group={group} index={index} listName={gaListName} isSaved={savedProductIds.has(group.hero.id)} user={currentUser} />
                ))}
              </div>

              {/* Load More */}
              {hasMore && (
                <div className="text-center mt-8" style={NO_ANCHOR}>
                  <Button
                    kind="second"
                    onClick={() => { keepPlace(); setVisibleCount(prev => prev + ITEMS_PER_PAGE); }}
                    className="max-w-full !whitespace-normal"
                  >
                    Load More Collections
                    <span className="text-label text-second">
                      ({Math.min(visibleCount, collectionGroups.length)} of {collectionGroups.length})
                    </span>
                  </Button>
                </div>
              )}
            </>
          )}

          {/* Store-wide negotiation bar — below the grid (Sep 15 2026 audit: strips above the grid trimmed) */}
          <GridPriceMatchBar className="mt-8" />

          {/* Brand Authority SEO Section */}
          {filters.brands.length === 1 && (
            <div className="mt-12 bg-white rounded-xl border border-slate-200 shadow-sm p-6">
              {filters.brands[0] === 'Vidar Design Flooring' || filters.brands[0] === 'Vidar' ? (
                <>
                  <h2 className="text-xl font-bold text-slate-800 mb-3">Why Markham Homeowners Choose Vidar Wide Plank</h2>
                  <p className="text-slate-600 leading-relaxed text-sm">Vidar&apos;s UV-cured oil finish and dry-sawn wear layer (3mm on many colours) offer superior stability for Southern Ontario&apos;s humid summers and dry winters. Visit our showroom at 6061 Highway 7 to see the full collection.</p>
                </>
              ) : filters.brands[0] === 'Twelve Oaks' ? (
                <>
                  <h2 className="text-xl font-bold text-slate-800 mb-3">The Twelve Oaks Durability Standard</h2>
                  <p className="text-slate-600 leading-relaxed text-sm">With FloorScore certification and commercial-grade wear layers, Twelve Oaks is the preferred choice for high-traffic GTA homes.</p>
                </>
              ) : (
                <>
                  <h2 className="text-xl font-bold text-slate-800 mb-3">{filters.brands[0]} Flooring in Markham</h2>
                  <p className="text-slate-600 leading-relaxed text-sm">Discover our curated selection of {filters.brands[0]} flooring, handpicked for quality and performance in the Greater Toronto Area. Visit our showroom to see these products in person.</p>
                </>
              )}
            </div>
          )}

          {/* General SEO Content Block */}
          {!filters.brands.length && filters.category === 'all' && !isSearchMode && (
            <div className="mt-12 bg-white rounded-xl border border-slate-200 shadow-sm p-6">
              <h2 className="text-xl font-bold text-slate-800 mb-3">Premium Flooring in Markham &amp; the GTA</h2>
              <div className="space-y-2 text-slate-600 leading-relaxed text-sm">
                <p>
                  BBS Flooring stocks over 1,000 products across <a href="/solid-hardwood" className="text-amber-600 hover:underline">solid hardwood</a>, <a href="/engineered-hardwood" className="text-amber-600 hover:underline">engineered hardwood</a>, <a href="/vinyl" className="text-amber-600 hover:underline">luxury vinyl plank</a>, <a href="/laminate" className="text-amber-600 hover:underline">laminate</a>, and <a href="/waterproof-flooring" className="text-amber-600 hover:underline">waterproof flooring</a> — all available from our showroom at 6061 Highway 7, Unit B, Markham.
                </p>
                <p>
                  Every product includes transparent per-sqft pricing and a built-in cost calculator. <a href="/free-measurement" className="text-amber-600 hover:underline">Book a free in-home measurement</a> and our team will recommend the best option for your space, budget, and lifestyle.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
