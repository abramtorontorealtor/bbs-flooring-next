'use client';

import Image from 'next/image';

// AdvancedSearchBar.jsx — Client-Side Search (Next.js port)
// Uses frontend SDK entities.Product.filter() + client-side scoring.
// Backend getAdvancedSearchResults is NOT called.

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, Loader2 } from 'lucide-react';
import { entities } from '@/lib/base44-compat';
import { createPageUrl } from '@/lib/routes';
import { useRouter } from 'next/navigation';
import { track } from '@/lib/track';
import { getBrandAlias } from '@/lib/brandAliases';
import { buildFuzzyRegex, scoreSupply, normalizeSupplyRow } from '@/lib/supplySearch';
import { useTradePrices } from '@/lib/trade/use-trade-prices';
import { tradeFields } from '@/lib/trade/shown-price';

const Product = entities.Product;

let productCache = null;
// Accessories (the `supplies` table, served by /api/supplies/search) are
// indexed alongside flooring (Oct 5 2026). Before this the search bar only
// knew the `products` table, so "underlay" / "vents" / "glue" were dead ends.
let supplyCache = null;
// The one index download in flight, shared by every mounted search bar.
let cachePromise = null;
const CACHE_TTL = 30 * 60 * 1000;
let lastCacheTime = 0;
// How many search dropdowns are open right now (the header mounts two bars).
// While it is above zero <html> carries `bbs-search-open`, and globals.css
// hides the phone's bottom bars so they cannot cover the results.
let openDropdowns = 0;

const SYNONYMS = {
  'lvp': 'vinyl', 'spc': 'vinyl', 'wpc': 'vinyl',
  'luxury vinyl': 'vinyl', 'luxury vinyl plank': 'vinyl',
  'hardwood': 'solid hardwood', 'solid': 'solid hardwood',
  'engineered': 'engineered hardwood', 'eng': 'engineered hardwood',
  'hdf': 'laminate', 'grey': 'gray', 'gray': 'gray',
};

const UNIT_LABEL = { gal: 'gal', pail: 'pail', bag: 'bag', roll: 'roll', tube: 'tube', each: 'ea', kit: 'kit', piece: 'pc' };

function scoreProduct(product, terms) {
  let totalScore = 0;
  let termsMatched = 0;
  for (const term of terms) {
    const rx = buildFuzzyRegex(term);
    let s = 0;
    if (rx.test(product._name)) s += 100;
    if (rx.test(product._brand)) s += 70;
    if (rx.test(product._sku)) s += 60;
    if (rx.test(product._category)) s += 50;
    if (rx.test(product._colour)) s += 40;
    if (rx.test(product._species)) s += 40;
    if (rx.test(product._finish)) s += 40;
    if (rx.test(product._grade)) s += 40;
    if (rx.test(product._dimensions)) s += 35;
    if (rx.test(product._description)) s += 20;
    if (rx.test(product._specs)) s += 15;
    if (s > 0) { termsMatched++; totalScore += s; }
  }
  if (termsMatched === 0) return 0;
  return termsMatched === terms.length ? totalScore * 10 : totalScore * (termsMatched / terms.length);
}

async function fetchSupplyIndex() {
  try {
    const res = await fetch('/api/supplies/search');
    if (!res.ok) return [];
    const rows = await res.json();
    if (!Array.isArray(rows)) return [];
    return rows.filter(function(s) { return s.slug && s.name; }).map(normalizeSupplyRow);
  } catch (err) {
    console.error('[Search] Supply index failed:', err);
    return [];
  }
}

// Resolves true when an index is usable, false when there is none.
//
// Dec 5 2026 (Abram, phone: "search hasn't been working unless I hit enter"):
// the header mounts TWO search bars at once (the desktop one, hidden on phones,
// and the mobile drawer). The old guard made the second caller return straight
// away, so the mobile bar marked the index "ready" while it was still
// downloading. A query typed in that window stuck on "Search loading" and
// nothing re-ran it when the index landed. Every caller now waits on the same
// promise, and the search effect re-runs when it settles.
function buildClientCache() {
  if (cachePromise) return cachePromise;
  var run = loadClientCache();
  cachePromise = run;
  run.then(function() { if (cachePromise === run) cachePromise = null; });
  return run;
}

async function loadClientCache() {
  try {
    // Lean grid API — card-level fields only. Supplies index in parallel;
    // a supplies failure never blocks flooring search.
    const [res, supplies] = await Promise.all([fetch('/api/products/grid'), fetchSupplyIndex()]);
    // A failed load is a failure, not an empty catalogue: it used to cache []
    // and answer "No products found" for the next 30 minutes.
    if (!res.ok) throw new Error('products/grid ' + res.status);
    const all = await res.json();
    if (!Array.isArray(all)) throw new Error('products/grid payload');
    if (supplies.length > 0 || !supplyCache) supplyCache = supplies;

    productCache = all.filter(p => p.name && !p.is_archived_variant && !p.parent_product_id).map(p => {
      return {
        id: p.id,
        slug: p.slug || p.id,
        name: p.name || 'Unnamed Product',
        brand: p.brand || '',
        image_url: p.image_url || p.image || p.thumbnail || null,
        price_per_sqft: (p.sale_price_per_sqft && (!p.price_per_sqft || p.sale_price_per_sqft < p.price_per_sqft))
          ? p.sale_price_per_sqft
          : (p.price_per_sqft ?? 0),
        hide_price: p.hide_price !== false, // default true (hidden) unless explicitly false
        category: p.category || '',
        colour: p.colour || '',
        collection: p.collection || '',
        _trade: tradeFields(p),
        _name: (p.name || '').toLowerCase(),
        // Brand + consumer alias (e.g. Triforest → Toucan) so "toucan" finds the planks
        _brand: ((p.brand || '') + ' ' + (getBrandAlias(p.brand)?.alias || '')).trim().toLowerCase(),
        _sku: (p.sku || '').toLowerCase(),
        _category: (p.category || '').toLowerCase(),
        _colour: (p.colour || '').toLowerCase(),
        _species: (p.species || '').toLowerCase(),
        _finish: (p.finish || '').toLowerCase(),
        _grade: (p.grade || '').toLowerCase(),
        _dimensions: (p.dimensions || '').toLowerCase(),
        _description: (p.product_description || '').toLowerCase(),
        _specs: (p.specifications || '').toLowerCase(),
      };
    });
    lastCacheTime = Date.now();
    return true;
  } catch (err) {
    console.error('[Search] Cache build failed:', err);
    // A refresh that fails keeps the older index: stale results beat none.
    return !!productCache;
  }
}

// `tradeAt` = useTradePrices().at: null for every floor unless the visitor is a trade account.
function clientSearch(query, limit, tradeAt) {
  if (!limit) limit = 8;
  if (!productCache || productCache.length === 0) return { products: [], supplies: [] };
  var rawTerms = query.toLowerCase().trim().split(/\s+/);
  var terms = Array.from(new Set(rawTerms.map(function(t) { return SYNONYMS[t] || t; })));
  var scored = productCache
    .map(function(p) { return Object.assign({}, p, { score: scoreProduct(p, terms) }); })
    .filter(function(p) { return p.score > 0; })
    .map(function(p) {
      var t = p.hide_price ? null : tradeAt(p._trade, p.price_per_sqft);
      return t ? Object.assign(p, { price_per_sqft: t.unit, isTradePrice: true }) : p;
    })
    .sort(function(a, b) { return b.score - a.score; });
  // Nov 30 2026 (Abram): one colour sold in several collections/widths (Tosca
  // "Marble Grey" = Monarch 7½" / Noble 6½" / Royal Oak 6" / Magic 5") used to fill
  // the dropdown with 4 near-identical rows. Collapse same brand + colour + category
  // into ONE row ("Marble Grey · Tosca Floors · 4 options · from C$3.79") placed at
  // its best-scoring member; tapping it opens that member's PDP, where the
  // "also available in" strip lists the rest. Group key needs a real colour value.
  var seen = new Set();
  var groupIndex = {};
  var results = [];
  for (var i = 0; i < scored.length; i++) {
    var p = scored[i];
    if (seen.has(p.slug)) continue;
    seen.add(p.slug);
    var gkey = p.colour && p.brand ? (p._brand + '|' + p._category + '|' + p._colour) : null;
    if (gkey && groupIndex[gkey] !== undefined) {
      var g = results[groupIndex[gkey]];
      g.optionCount += 1;
      g.isMulti = true;
      if (!p.hide_price && p.price_per_sqft) {
        if (g.priceLow == null || p.price_per_sqft < g.priceLow) { g.priceLow = p.price_per_sqft; g.isTradePrice = !!p.isTradePrice; }
        if (g.priceHigh == null || p.price_per_sqft > g.priceHigh) g.priceHigh = p.price_per_sqft;
      }
      continue;
    }
    var clean = {
      id: p.id, slug: p.slug, name: p.name, brand: p.brand, colour: p.colour, collection: p.collection,
      image_url: p.image_url, price_per_sqft: p.price_per_sqft, hide_price: p.hide_price, category: p.category,
      kind: 'product', isMulti: false, optionCount: 1, isTradePrice: !!p.isTradePrice,
      priceLow: (!p.hide_price && p.price_per_sqft) ? p.price_per_sqft : null,
      priceHigh: (!p.hide_price && p.price_per_sqft) ? p.price_per_sqft : null
    };
    if (gkey) groupIndex[gkey] = results.length;
    results.push(clean);
    // Keep scanning past the limit so later members still fold into an existing
    // group; only stop adding NEW rows.
    if (results.length >= limit) {
      for (var k = i + 1; k < scored.length; k++) {
        var q = scored[k];
        if (seen.has(q.slug)) continue;
        var qk = q.colour && q.brand ? (q._brand + '|' + q._category + '|' + q._colour) : null;
        if (qk && groupIndex[qk] !== undefined) {
          seen.add(q.slug);
          var gg = results[groupIndex[qk]];
          gg.optionCount += 1; gg.isMulti = true;
          if (!q.hide_price && q.price_per_sqft) {
            if (gg.priceLow == null || q.price_per_sqft < gg.priceLow) { gg.priceLow = q.price_per_sqft; gg.isTradePrice = !!q.isTradePrice; }
            if (gg.priceHigh == null || q.price_per_sqft > gg.priceHigh) gg.priceHigh = q.price_per_sqft;
          }
        }
      }
      break;
    }
  }

  // Accessories score on the RAW query terms (no flooring synonym expansion —
  // "hardwood" → "solid hardwood" would stop "hardwood cleaner" matching).
  var supplies = [];
  if (supplyCache && supplyCache.length > 0) {
    var rawUnique = Array.from(new Set(rawTerms));
    supplies = supplyCache
      .map(function(s) { return Object.assign({}, s, { score: scoreSupply(s, rawUnique) }); })
      .filter(function(s) { return s.score > 0; })
      .sort(function(a, b) { return b.score - a.score; });
  }

  // Mixed dropdown: flooring first, accessories under their own header.
  // No flooring hit → accessories get the whole list ("underlay", "vents").
  var supplyLimit = results.length === 0 ? limit : 3;
  var shownSupplies = Math.min(supplies.length, supplyLimit);
  var productLimit = Math.max(limit - shownSupplies, 3);
  return {
    products: results.slice(0, productLimit),
    supplies: supplies.slice(0, supplyLimit).map(function(s) {
      return {
        id: s.id, slug: s.slug, name: s.name, brand: s.brand, image_url: s.image_url,
        category: s.category, categoryLabel: s.categoryLabel, priceLow: s.priceLow, priceHigh: s.priceHigh,
        unit: s.unit, isMulti: s.isMulti, optionCount: s.optionCount, kind: 'supply'
      };
    })
  };
}

function supplyPriceLabel(s) {
  if (s.priceLow == null) return null;
  var from = s.isMulti && s.priceLow !== s.priceHigh;
  return (from ? 'from ' : '') + 'C$' + Number(s.priceLow).toFixed(2);
}

export default function AdvancedSearchBar({ onClose }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [supplyResults, setSupplyResults] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [cacheReady, setCacheReady] = useState(!!productCache);
  const [cacheFailed, setCacheFailed] = useState(false);

  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);
  const debounceRef = useRef(null);
  // True when the last change of the highlighted row came from the arrow keys.
  const keyNavRef = useRef(false);
  // Height the dropdown may take, in px. null = not measured yet (CSS 70vh applies).
  const [maxHeight, setMaxHeight] = useState(null);
  const router = useRouter();
  const { at: tradeAt } = useTradePrices();

  // One flat list for keyboard navigation: flooring rows then accessory rows.
  const allRows = results.concat(supplyResults);

  const loadIndex = useCallback(function() {
    setCacheFailed(false);
    buildClientCache().then(function(ok) {
      setCacheReady(!!productCache);
      setCacheFailed(!ok);
    });
  }, []);

  useEffect(function() {
    if (!productCache || (Date.now() - lastCacheTime > CACHE_TTL)) loadIndex();
  }, [loadIndex]);

  // Index still downloading: the dropdown says so instead of showing an error.
  const indexPending = !cacheReady && !cacheFailed;

  const handleFocus = useCallback(function() {
    if (results.length > 0 || supplyResults.length > 0) setShowDropdown(true);
  }, [results.length, supplyResults.length]);

  useEffect(function() {
    clearTimeout(debounceRef.current);
    var trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSupplyResults([]);
      setShowDropdown(false);
      setHasError(false);
      setIsLoading(false);
      return;
    }
    if (!productCache) {
      // No index yet. Keep the dropdown open on a loading line (or the failure
      // line); cacheReady / cacheFailed change when the download settles and
      // re-run this effect, so the results show up without another keystroke.
      setResults([]);
      setSupplyResults([]);
      setHasError(cacheFailed);
      setIsLoading(!cacheFailed);
      setShowDropdown(true);
      return;
    }
    setIsLoading(true);
    setHasError(false);
    debounceRef.current = setTimeout(function() {
      try {
        var found = clientSearch(trimmed, 8, tradeAt);
        setResults(found.products);
        setSupplyResults(found.supplies);
        setShowDropdown(true);
      } catch (err) {
        setResults([]);
        setSupplyResults([]);
        setHasError(true);
        setShowDropdown(true);
      } finally {
        setIsLoading(false);
      }
    }, 150);
    return function() { clearTimeout(debounceRef.current); };
  }, [query, cacheReady, cacheFailed, tradeAt]);

  useEffect(function() {
    function onClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) setShowDropdown(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    return function() { document.removeEventListener('mousedown', onClickOutside); };
  }, []);

  // Dec 5 2026 (Abram, iPhone: "the results list cannot scroll"): the header is
  // fixed, so a list longer than the screen ran off the bottom where page
  // scroll could not reach it, under the keyboard and the sticky cart bar.
  // The dropdown now ends 8px above the bottom of the visible screen (the
  // keyboard counts as not visible) and its rows scroll inside it.
  useEffect(function() {
    if (!showDropdown) return undefined;
    var root = document.documentElement;
    openDropdowns += 1;
    root.classList.add('bbs-search-open');

    var vv = window.visualViewport || null;
    var frame = 0;
    function fit() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(function() {
        var el = dropdownRef.current;
        if (!el) return;
        var top = el.getBoundingClientRect().top;
        var bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
        setMaxHeight(Math.max(160, Math.floor(bottom - top - 8)));
      });
    }
    fit();
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', fit);
    if (vv) {
      vv.addEventListener('resize', fit);
      vv.addEventListener('scroll', fit);
    }
    return function() {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', fit);
      window.removeEventListener('orientationchange', fit);
      if (vv) {
        vv.removeEventListener('resize', fit);
        vv.removeEventListener('scroll', fit);
      }
      openDropdowns = Math.max(0, openDropdowns - 1);
      if (openDropdowns === 0) root.classList.remove('bbs-search-open');
    };
  }, [showDropdown]);

  // Arrow keys: keep the highlighted row inside the scrolling list.
  useEffect(function() {
    if (!keyNavRef.current) return;
    keyNavRef.current = false;
    var el = dropdownRef.current;
    if (!el || activeIndex < 0) return;
    var row = el.querySelector('[data-search-row="' + activeIndex + '"]');
    if (row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const navigateToProduct = useCallback(function(row) {
    var slug = typeof row === 'string' ? row : row.slug;
    var isSupply = !!(row && typeof row === 'object' && row.kind === 'supply');
    if (isSupply) {
      var q = query.trim();
      if (q.length >= 3) track('search', { meta: { query: q, kind: 'accessory', slug: slug } });
      router.push('/flooring-accessories/' + encodeURIComponent(slug));
    } else {
      router.push(createPageUrl('ProductDetail?slug=' + slug));
    }
    setQuery('');
    setResults([]);
    setSupplyResults([]);
    setShowDropdown(false);
    if (onClose) onClose();
  }, [router, onClose, query]);

  const navigateToAll = useCallback(function() {
    const submittedQuery = query.trim();
    if (submittedQuery.length >= 3) {
      track('search', { meta: { query: submittedQuery } });
    }
    router.push(createPageUrl('Products') + '?search=' + encodeURIComponent(query));
    setQuery('');
    setResults([]);
    setSupplyResults([]);
    setShowDropdown(false);
    if (onClose) onClose();
  }, [router, query, onClose]);

  const navigateToAccessories = useCallback(function() {
    const submittedQuery = query.trim();
    if (submittedQuery.length >= 3) {
      track('search', { meta: { query: submittedQuery, kind: 'accessory_hub' } });
    }
    router.push('/flooring-accessories');
    setQuery('');
    setResults([]);
    setSupplyResults([]);
    setShowDropdown(false);
    if (onClose) onClose();
  }, [router, query, onClose]);

  const handleKeyDown = function(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      keyNavRef.current = true;
      setActiveIndex(function(prev) { return Math.min(prev + 1, allRows.length - 1); });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      keyNavRef.current = true;
      setActiveIndex(function(prev) { return Math.max(prev - 1, -1); });
    } else if (e.key === 'Enter') {
      if (activeIndex >= 0 && allRows[activeIndex]) {
        navigateToProduct(allRows[activeIndex]);
      } else if (results.length === 0 && supplyResults.length > 0 && query.trim()) {
        // Accessory-only query: Enter opens the top accessory, not an empty flooring grid
        navigateToProduct(supplyResults[0]);
      } else if (query.trim()) {
        navigateToAll();
      }
    } else if (e.key === 'Escape') {
      setShowDropdown(false);
      setQuery('');
      setActiveIndex(-1);
    }
  };

  useEffect(function() { setActiveIndex(-1); }, [results, supplyResults]);

  return (
    <div className="relative w-full" ref={containerRef}>
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={function(e) {
            setQuery(e.target.value);
            // The index download failed earlier: each new keystroke tries it again.
            if (!productCache && cacheFailed) loadIndex();
          }}
          onFocus={handleFocus}
          onKeyDown={handleKeyDown}
          placeholder="Search products, brands, species\u2026"
          className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 placeholder-slate-400 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100 transition-all"
          autoComplete="off"
          role="combobox"
        />
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
          {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
        </span>
      </div>
      {showDropdown && (
        <div
          ref={dropdownRef}
          data-search-dropdown
          className="absolute left-0 right-0 top-full mt-2 bg-white border border-slate-200 rounded-xl shadow-2xl z-[200] overflow-hidden flex flex-col max-h-[70vh]"
          style={maxHeight ? { maxHeight: maxHeight + 'px' } : undefined}
        >
          {/* Rows scroll here; the "View all" footer below stays in view. */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain" data-search-scroll>
          {indexPending && (
            <div className="px-4 py-6 text-center text-sm text-slate-500 flex items-center justify-center gap-2" role="status">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading products…
            </div>
          )}
          {hasError && !indexPending && (
            <div className="px-4 py-6 text-center text-sm text-slate-500">
              Suggestions could not load. Tap below to see all results.
            </div>
          )}
          {!hasError && results.length === 0 && supplyResults.length === 0 && !isLoading && (
            <div className="px-4 py-6 text-center text-sm text-slate-500">
              No products found for &ldquo;<span className="font-medium text-slate-700">{query}</span>&rdquo;
            </div>
          )}
          {!hasError && results.length > 0 && (
            <ul className="divide-y divide-slate-100">
              {results.map(function(product, idx) {
                return (
                  <li key={product.id}>
                    <button
                      data-search-row={idx}
                      className={"w-full flex items-center gap-3 px-4 py-3 transition-colors text-left group " + (idx === activeIndex ? "bg-amber-50" : "hover:bg-amber-50")}
                      onClick={function() { navigateToProduct(product); }}
                      onMouseEnter={function() { setActiveIndex(idx); }}
                    >
                      <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-100 flex-shrink-0 border border-slate-200">
                        {product.image_url ? (
                          <Image src={product.image_url.split('?')[0]} alt="" className="w-full h-full object-cover" width={48} height={48} quality={60} unoptimized />
                        ) : (
                          <div className="w-full h-full bg-slate-200" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-800 truncate group-hover:text-amber-700">
                          {product.isMulti ? product.colour : product.name}
                        </p>
                        {product.brand && (
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {product.brand}{product.isMulti ? " \u00b7 " + product.optionCount + " widths/collections" : ""}
                          </p>
                        )}
                      </div>
                      <div className="flex-shrink-0 text-right">
                        {product.isMulti && product.priceLow != null ? (
                          <>
                            <span className="text-sm font-bold text-amber-600">{(product.priceLow !== product.priceHigh ? "from " : "") + "C$" + Number(product.priceLow).toFixed(2)}</span>
                            <span className="block text-xs text-slate-400">/sq.ft</span>
                          </>
                        ) : product.hide_price ? (
                          <span className="text-xs font-medium text-amber-600">Call for Pricing</span>
                        ) : (
                          <>
                            <span className="text-sm font-bold text-amber-600">{"C$" + (product.price_per_sqft || 0).toFixed(2)}</span>
                            <span className="block text-xs text-slate-400">/sq.ft</span>
                          </>
                        )}
                        {product.isTradePrice && <span className="block text-[11px] font-medium text-emerald-700" data-trade-line>Trade price</span>}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {!hasError && supplyResults.length > 0 && (
            <div className={results.length > 0 ? "border-t border-slate-200" : ""}>
              <div className="px-4 pt-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 bg-slate-50/70">
                Accessories &amp; supplies
              </div>
              <ul className="divide-y divide-slate-100" data-search-group="accessories">
                {supplyResults.map(function(s, j) {
                  var idx = results.length + j;
                  var price = supplyPriceLabel(s);
                  return (
                    <li key={s.id}>
                      <button
                        data-search-row={idx}
                        className={"w-full flex items-center gap-3 px-4 py-3 transition-colors text-left group " + (idx === activeIndex ? "bg-amber-50" : "hover:bg-amber-50")}
                        onClick={function() { navigateToProduct(s); }}
                        onMouseEnter={function() { setActiveIndex(idx); }}
                      >
                        <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-100 flex-shrink-0 border border-slate-200 flex items-center justify-center">
                          {s.image_url ? (
                            <Image src={s.image_url.split('?')[0]} alt="" className="w-full h-full object-contain" width={48} height={48} quality={60} unoptimized />
                          ) : (
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-slate-800 truncate group-hover:text-amber-700">{s.name}</p>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {s.categoryLabel}{s.isMulti ? " \u00b7 " + s.optionCount + " options" : ""}
                          </p>
                        </div>
                        <div className="flex-shrink-0 text-right">
                          {price ? (
                            <>
                              <span className="text-sm font-bold text-amber-600">{price}</span>
                              {s.unit && !s.isMulti && <span className="block text-xs text-slate-400">{"/" + (UNIT_LABEL[s.unit] || s.unit)}</span>}
                            </>
                          ) : (
                            <span className="text-xs font-medium text-amber-600">Call for Pricing</span>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          </div>
          {query.trim().length >= 2 && (
            <div className="flex-shrink-0 border-t border-slate-100 bg-slate-50">
              {results.length > 0 && (
                <button
                  onClick={navigateToAll}
                  className="w-full px-4 py-3 text-sm text-amber-600 hover:text-amber-700 font-medium hover:bg-amber-50 transition-colors flex items-center justify-center gap-2"
                >
                  <Search className="w-3.5 h-3.5" />
                  {" View all results for \u201C" + query + "\u201D"}
                </button>
              )}
              {supplyResults.length > 0 && (
                <button
                  onClick={navigateToAccessories}
                  className={"w-full px-4 py-2.5 text-xs text-slate-600 hover:text-amber-700 font-medium hover:bg-amber-50 transition-colors flex items-center justify-center gap-2" + (results.length > 0 ? " border-t border-slate-100" : "")}
                >
                  {"Shop all accessories & supplies \u2192"}
                </button>
              )}
              {results.length === 0 && supplyResults.length === 0 && (
                <button
                  onClick={navigateToAll}
                  className="w-full px-4 py-3 text-sm text-amber-600 hover:text-amber-700 font-medium hover:bg-amber-50 transition-colors flex items-center justify-center gap-2"
                >
                  <Search className="w-3.5 h-3.5" />
                  {" View all results for \u201C" + query + "\u201D"}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
