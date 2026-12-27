'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { Check, ChevronDown } from 'lucide-react';
import WidthComparisonBars from '@/components/WidthComparisonBars';
import CompareGradesTable from '@/components/CompareGradesTable';
import { activePromo, variantPromoPrice, promoVariants, formatPromoUntil, variantOptionLabel, inStockOpening } from '@/lib/promo-price';

function displayPattern(pattern) {
  return pattern === 'Standard' ? 'Standard Plank' : pattern;
}

const GRADE_DESCRIPTIONS = {
  'Character (ABCD)': 'Most natural look — knots, colour variation, mineral streaks. Best value.',
  'Select (ABC)': 'Balanced — some character with a cleaner, more uniform appearance.',
  'Select & Better (AB)': 'Premium — minimal knots, consistent colour and grain. Most refined look.',
};

// Veneer (wear-layer) axis — engineered hardwood offered in more than one top-layer thickness
// on the same colour (e.g. Impressive Contempa 2mm vs 4mm). Keyed by the variant's `veneer` label.
const VENEER_DESCRIPTIONS = {
  '2mm Veneer': 'Standard wear layer — can be screened and recoated. Best value.',
  '4mm Veneer': 'Thick sawn-face wear layer — can be fully sanded and refinished, like solid hardwood. Longest life.',
};

export default function VariantSelector({ product, onVariantChange, hidePrice = false, onSelectionSummary = null, reservePrice = false }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();

  const variants = useMemo(() => {
    try {
      if (Array.isArray(product.variants_json)) return product.variants_json;
      return JSON.parse(product.variants_json || '[]');
    }
    catch { return []; }
  }, [product.variants_json]);

  // Promo-only pricing (hide_price brands): options on the supplier's current promo show a
  // price, everything else stays "call for pricing". Empty list = no promo = nothing changes.
  const promo = useMemo(() => (hidePrice ? activePromo(product) : null), [hidePrice, product]);
  const promoList = useMemo(() => (promo ? promoVariants(product) : []), [promo, product]);
  // Cheapest promo option inside a pattern (+ width): used so the page opens on a priced option.
  const cheapestPromo = useCallback((pattern, width) => {
    const hit = promoList.find(({ variant: v }) =>
      (!pattern || v.pattern === pattern) && (!width || v.width === width));
    return hit ? hit.variant : null;
  }, [promoList]);
  // An option the shopper tapped in the promo list; the reset effects below honour it once.
  const pendingRef = useRef(null);
  // Set only when the usual opening option is out of stock and another one is not (lib/promo-price.js),
  // and the URL names no option. Null on every other floor: the defaults below run as they always did.
  const [openOn] = useState(() => (
    ['pattern', 'width', 'grade', 'veneer'].some((k) => searchParams.get(k)) ? null : inStockOpening(product)
  ));

  // All unique patterns
  const patternOptions = useMemo(() =>
    [...new Set(variants.map(v => v.pattern).filter(Boolean))],
    [variants]
  );

  // Default to pattern with most variants (or URL param)
  const defaultPattern = useMemo(() => {
    const urlPattern = searchParams.get('pattern');
    if (urlPattern && patternOptions.includes(urlPattern)) return urlPattern;
    if (!patternOptions.length) return '';
    if (openOn?.pattern && patternOptions.includes(openOn.pattern)) return openOn.pattern;
    const promoFirst = cheapestPromo();
    if (promoFirst?.pattern && patternOptions.includes(promoFirst.pattern)) return promoFirst.pattern;
    const counts = {};
    variants.forEach(v => { if (v.pattern) counts[v.pattern] = (counts[v.pattern] || 0) + 1; });
    return patternOptions.reduce((a, b) => (counts[a] >= counts[b] ? a : b));
  }, [patternOptions, variants, searchParams, cheapestPromo, openOn]);

  const [selectedPattern, setSelectedPattern] = useState(openOn?.pattern || '');
  const [selectedWidth, setSelectedWidth] = useState(openOn?.width || '');
  const [selectedGrade, setSelectedGrade] = useState(openOn?.grade || '');
  const [selectedVeneer, setSelectedVeneer] = useState(openOn?.veneer || '');
  const [showGradeTooltip, setShowGradeTooltip] = useState(null);
  // Mobile stepper: which step is expanded (0=pattern, 1=width, 2=grade)
  const [mobileStep, setMobileStep] = useState(0);

  // Init from URL params or defaults
  useEffect(() => {
    if (defaultPattern && !selectedPattern) {
      setSelectedPattern(defaultPattern);
    }
  }, [defaultPattern]); // eslint-disable-line react-hooks/exhaustive-deps

  // Width options for currently selected pattern
  const widthOptions = useMemo(() => {
    const filtered = selectedPattern
      ? variants.filter(v => v.pattern === selectedPattern)
      : variants;
    return [...new Set(filtered.map(v => v.width).filter(Boolean))];
  }, [variants, selectedPattern]);

  // Grade options for selected pattern + width
  const gradeOptions = useMemo(() => {
    let filtered = variants;
    if (selectedPattern) filtered = filtered.filter(v => v.pattern === selectedPattern);
    if (selectedWidth) filtered = filtered.filter(v => v.width === selectedWidth);
    return [...new Set(filtered.map(v => v.grade).filter(Boolean))];
  }, [variants, selectedPattern, selectedWidth]);

  // Veneer options for selected pattern + width + grade
  const veneerOptions = useMemo(() => {
    let filtered = variants;
    if (selectedPattern) filtered = filtered.filter(v => v.pattern === selectedPattern);
    if (selectedWidth) filtered = filtered.filter(v => v.width === selectedWidth);
    if (selectedGrade) filtered = filtered.filter(v => v.grade === selectedGrade);
    return [...new Set(filtered.map(v => v.veneer).filter(Boolean))];
  }, [variants, selectedPattern, selectedWidth, selectedGrade]);

  // True while the choices made so far are the ones openOn was picked for.
  const opens = (pattern, width = openOn?.width, grade = openOn?.grade) => !!openOn &&
    (openOn.pattern || '') === pattern && (openOn.width || '') === (width || '') && (openOn.grade || '') === (grade || '');

  // Reset width/grade when pattern changes (but respect URL params on first load)
  useEffect(() => {
    const urlWidth = searchParams.get('width');
    const pend = pendingRef.current;
    const promoWidth = cheapestPromo(selectedPattern)?.width;
    if (pend && pend.pattern === selectedPattern && widthOptions.includes(pend.width)) {
      setSelectedWidth(pend.width);
    } else if (urlWidth && widthOptions.includes(urlWidth)) {
      setSelectedWidth(urlWidth);
    } else if (opens(selectedPattern) && widthOptions.includes(openOn.width)) {
      setSelectedWidth(openOn.width);
    } else if (promoWidth && widthOptions.includes(promoWidth)) {
      setSelectedWidth(promoWidth);
    } else {
      setSelectedWidth(widthOptions[0] || '');
    }
  }, [selectedPattern]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const urlGrade = searchParams.get('grade');
    const pend = pendingRef.current;
    const promoGrade = cheapestPromo(selectedPattern, selectedWidth)?.grade;
    if (pend && pend.pattern === selectedPattern && pend.width === selectedWidth && gradeOptions.includes(pend.grade)) {
      setSelectedGrade(pend.grade);
    } else if (urlGrade && gradeOptions.includes(urlGrade)) {
      setSelectedGrade(urlGrade);
    } else if (opens(selectedPattern, selectedWidth) && gradeOptions.includes(openOn.grade)) {
      setSelectedGrade(openOn.grade);
    } else if (promoGrade && gradeOptions.includes(promoGrade)) {
      setSelectedGrade(promoGrade);
    } else {
      setSelectedGrade(gradeOptions[0] || '');
    }
  }, [selectedWidth, selectedPattern]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const urlVeneer = searchParams.get('veneer');
    if (urlVeneer && veneerOptions.includes(urlVeneer)) {
      setSelectedVeneer(urlVeneer);
    } else if (opens(selectedPattern, selectedWidth, selectedGrade) && veneerOptions.includes(openOn.veneer)) {
      setSelectedVeneer(openOn.veneer);
    } else {
      setSelectedVeneer(veneerOptions[0] || '');
    }
  }, [selectedGrade, selectedWidth, selectedPattern]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync selections to URL.
  // IMPORTANT: read the CURRENT query string from window.location (not the
  // `searchParams` hook) and only call router.replace when the target string
  // actually differs. Depending on `searchParams` here created a feedback loop:
  // router.replace -> new searchParams reference -> callback recreated ->
  // init effects re-read searchParams -> state churn -> router.replace again,
  // never settling (the "glitches like crazy" infinite re-render). Guarding on a
  // real diff makes the write idempotent and breaks the loop.
  const updateUrl = useCallback((pattern, width, grade, veneer) => {
    if (typeof window === 'undefined') return;
    const current = new URLSearchParams(window.location.search);
    const params = new URLSearchParams(window.location.search);
    if (pattern && patternOptions.length > 1) params.set('pattern', pattern);
    else params.delete('pattern');
    if (width && widthOptions.length > 1) params.set('width', width);
    else params.delete('width');
    if (grade && gradeOptions.length > 1) params.set('grade', grade);
    else params.delete('grade');
    if (veneer && veneerOptions.length > 1) params.set('veneer', veneer);
    else params.delete('veneer');
    const qs = params.toString();
    // No-op if nothing changed — prevents the re-render loop.
    if (qs === current.toString()) return;
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [pathname, router, patternOptions.length, widthOptions.length, gradeOptions.length, veneerOptions.length]);

  useEffect(() => {
    if (selectedPattern || selectedWidth || selectedGrade || selectedVeneer) {
      updateUrl(selectedPattern, selectedWidth, selectedGrade, selectedVeneer);
    }
  }, [selectedPattern, selectedWidth, selectedGrade, selectedVeneer, updateUrl]);

  const selectedVariant = useMemo(() => {
    return variants.find(v =>
      (!selectedPattern || v.pattern === selectedPattern) &&
      (!selectedWidth || v.width === selectedWidth) &&
      (!selectedGrade || v.grade === selectedGrade) &&
      (!selectedVeneer || v.veneer === selectedVeneer)
    ) || variants[0];
  }, [variants, selectedPattern, selectedWidth, selectedGrade, selectedVeneer]);

  useEffect(() => {
    if (selectedVariant) onVariantChange(selectedVariant);
    if (pendingRef.current && selectedVariant?.sku === pendingRef.current.sku) pendingRef.current = null;
  }, [selectedVariant]); // eslint-disable-line react-hooks/exhaustive-deps

  // Promo price of the selected option (null = this option is call-for-pricing).
  const promoPrice = promo ? variantPromoPrice(product, selectedVariant) : null;
  const promoUntil = promo ? formatPromoUntil(promo.until) : '';
  const promoLabel = promo?.label || 'Promo';

  // Jump straight to one promo option (tapped in the list under the selector).
  const selectPromoVariant = (v) => {
    if (!v || v.sku === selectedVariant?.sku) return;
    pendingRef.current = v;
    if (v.pattern) setSelectedPattern(v.pattern);
    if (v.width) setSelectedWidth(v.width);
    if (v.grade) setSelectedGrade(v.grade);
    if (v.veneer) setSelectedVeneer(v.veneer);
  };

  // Promo price per grade for the pattern + width on screen (grade comparison cards).
  const promoByGrade = useMemo(() => {
    const map = {};
    promoList.forEach(({ variant: v, price }) => {
      if ((!selectedPattern || v.pattern === selectedPattern) && (!selectedWidth || v.width === selectedWidth) && v.grade && map[v.grade] == null) {
        map[v.grade] = price;
      }
    });
    return map;
  }, [promoList, selectedPattern, selectedWidth]);

  // Report selection summary to parent for sticky bar
  useEffect(() => {
    if (onSelectionSummary) {
      const parts = [];
      if (selectedPattern && patternOptions.length > 1) parts.push(displayPattern(selectedPattern));
      if (selectedWidth) parts.push(selectedWidth);
      if (selectedGrade) parts.push(selectedGrade);
      if (selectedVeneer && veneerOptions.length > 1) parts.push(selectedVeneer);
      // The promo price rides along so the mobile bar and the pre-filled text/WhatsApp
      // message carry the exact price the shopper saw.
      if (promoPrice != null) parts.push(`${promoLabel} C$${promoPrice.toFixed(2)}/sqft`);
      onSelectionSummary(parts.length > 0 ? parts.join(' · ') : '');
    }
  }, [selectedPattern, selectedWidth, selectedGrade, selectedVeneer]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pricing display values (derived, not hooks)
  const displayPrice = selectedVariant?.sale_price ?? selectedVariant?.price_per_sqft;
  const originalPrice = selectedVariant?.price_per_sqft;
  const showStrikethrough = selectedVariant?.on_sale && originalPrice && originalPrice > displayPrice;

  // Price range across all variants for context
  const allPrices = variants.map(v => v.sale_price ?? v.price_per_sqft).filter(Boolean);
  const minPrice = allPrices.length ? Math.min(...allPrices) : 0;
  const maxPrice = allPrices.length ? Math.max(...allPrices) : 0;
  const showRange = maxPrice - minPrice > 0.5;

  // Build the ordered steps for mobile stepper
  const steps = useMemo(() => {
    const s = [];
    if (patternOptions.length > 1) s.push({ key: 'pattern', label: 'Pattern', value: selectedPattern ? displayPattern(selectedPattern) : null });
    if (widthOptions.length > 1) s.push({ key: 'width', label: 'Width', value: selectedWidth || null });
    if (gradeOptions.length > 1) s.push({ key: 'grade', label: 'Grade', value: selectedGrade || null });
    if (veneerOptions.length > 1) s.push({ key: 'veneer', label: 'Veneer', value: selectedVeneer || null });
    return s;
  }, [patternOptions, widthOptions, gradeOptions, veneerOptions, selectedPattern, selectedWidth, selectedGrade, selectedVeneer]);

  // Auto-advance mobile stepper when a selection is made
  const handleMobileSelect = useCallback((stepKey, value, setter) => {
    setter(value);
    const currentIdx = steps.findIndex(s => s.key === stepKey);
    if (currentIdx < steps.length - 1) {
      setTimeout(() => setMobileStep(currentIdx + 1), 250);
    }
  }, [steps]);

  if (variants.length === 0) return null;

  const ChipGroup = ({ label, options, selected, onSelect, displayFn, descriptions }) => (
    <div>
      <label className="text-xs font-semibold text-second uppercase tracking-wider">{label}</label>
      <div className="flex flex-wrap gap-2 mt-2">
        {options.map(opt => (
          <div key={opt} className="relative">
            <button
              onClick={() => onSelect(opt)}
              onMouseEnter={() => descriptions?.[opt] && setShowGradeTooltip(opt)}
              onMouseLeave={() => setShowGradeTooltip(null)}
              className={`min-h-tap px-4 py-2 rounded-button border-2 text-sm font-medium transition-all ${
                selected === opt
                  ? 'border-ink bg-band text-ink shadow-control'
                  : 'border-line bg-page text-second hover:border-second hover:bg-band'
              }`}
            >
              {displayFn ? displayFn(opt) : opt}
            </button>
            {/* Grade tooltip */}
            {descriptions?.[opt] && showGradeTooltip === opt && (
              <div className="absolute z-10 bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 p-3 bg-ink text-page text-xs rounded-card shadow-panel pointer-events-none">
                <div className="font-semibold mb-1">{opt}</div>
                <div className="text-page">{descriptions[opt]}</div>
                <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 w-2 h-2 bg-ink rotate-45" />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );

  // ── MOBILE STEPPER RENDERING ──
  const renderMobileStepper = () => {
    if (steps.length === 0) return null;

    return (
      <div className="space-y-2">
        {steps.map((step, idx) => {
          const isActive = mobileStep === idx;
          const isCompleted = !!step.value;

          return (
            <div key={step.key} className={`rounded-info border-2 transition-all overflow-hidden ${
              isActive ? 'border-ink bg-page' : isCompleted ? 'border-line bg-band' : 'border-line bg-page'
            }`}>
              {/* Step header — always visible, tappable */}
              <button
                onClick={() => setMobileStep(isActive ? -1 : idx)}
                className="w-full flex items-center justify-between min-h-tap px-3 py-2.5"
              >
                <div className="flex items-center gap-2">
                  {isCompleted && !isActive ? (
                    <span className="w-5 h-5 rounded-full bg-ink flex items-center justify-center flex-shrink-0">
                      <Check className="w-3 h-3 text-page" />
                    </span>
                  ) : (
                    <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                      isActive ? 'bg-ink text-page' : 'bg-line text-second'
                    }`}>{idx + 1}</span>
                  )}
                  <span className={`text-sm font-semibold ${
                    isActive ? 'text-ink' : 'text-ink'
                  }`}>{step.label}</span>
                  {isCompleted && !isActive && (
                    <span className="text-sm text-second font-medium ml-1">— {step.value}</span>
                  )}
                </div>
                <ChevronDown className={`w-4 h-4 text-second transition-transform ${
                  isActive ? 'rotate-180' : ''
                }`} />
              </button>

              {/* Step content — only when active */}
              {isActive && (
                <div className="px-3 pb-3">
                  {step.key === 'pattern' && (
                    <div className="flex flex-wrap gap-2">
                      {patternOptions.map(opt => (
                        <button
                          key={opt}
                          onClick={() => handleMobileSelect('pattern', opt, setSelectedPattern)}
                          className={`min-h-tap min-w-11 px-3 py-1.5 rounded-button border-2 text-sm font-medium transition-all ${
                            selectedPattern === opt
                              ? 'border-ink bg-band text-ink'
                              : 'border-line bg-page text-second'
                          }`}
                        >{displayPattern(opt)}</button>
                      ))}
                    </div>
                  )}
                  {step.key === 'width' && (
                    <div className="flex flex-wrap gap-2">
                      {widthOptions.map(opt => (
                        <button
                          key={opt}
                          onClick={() => handleMobileSelect('width', opt, setSelectedWidth)}
                          className={`min-h-tap min-w-11 px-3 py-1.5 rounded-button border-2 text-sm font-medium transition-all ${
                            selectedWidth === opt
                              ? 'border-ink bg-band text-ink'
                              : 'border-line bg-page text-second'
                          }`}
                        >{opt}</button>
                      ))}
                    </div>
                  )}
                  {step.key === 'grade' && (
                    <div className="space-y-1.5">
                      {gradeOptions.map(g => {
                        const data = GRADE_DESCRIPTIONS[g];
                        return (
                          <button
                            key={g}
                            onClick={() => handleMobileSelect('grade', g, setSelectedGrade)}
                            className={`w-full text-left min-h-tap px-3 py-2 rounded-button border-2 transition-all ${
                              selectedGrade === g
                                ? 'border-ink bg-band'
                                : 'border-line bg-page'
                            }`}
                          >
                            <span className={`text-sm font-semibold ${
                              selectedGrade === g ? 'text-ink' : 'text-ink'
                            }`}>{g}</span>
                            {data && <p className="text-xs text-second mt-0.5">{data}</p>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {step.key === 'veneer' && (
                    <div className="space-y-1.5">
                      {veneerOptions.map(vn => {
                        const data = VENEER_DESCRIPTIONS[vn];
                        return (
                          <button
                            key={vn}
                            onClick={() => handleMobileSelect('veneer', vn, setSelectedVeneer)}
                            className={`w-full text-left min-h-tap px-3 py-2 rounded-button border-2 transition-all ${
                              selectedVeneer === vn
                                ? 'border-ink bg-band'
                                : 'border-line bg-page'
                            }`}
                          >
                            <span className={`text-sm font-semibold ${
                              selectedVeneer === vn ? 'text-ink' : 'text-ink'
                            }`}>{vn}</span>
                            {data && <p className="text-xs text-second mt-0.5">{data}</p>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  // ── DESKTOP RENDERING (unchanged) ──
  const renderDesktop = () => (
    <div className="space-y-5">
      {/* Price range context */}
      {!hidePrice && showRange && (
        <p className="text-xs text-second">
          Prices range from <span className="font-semibold text-ink">C${minPrice.toFixed(2)}</span> to <span className="font-semibold text-ink">C${maxPrice.toFixed(2)}</span>/sqft depending on configuration
        </p>
      )}

      {patternOptions.length > 1 && (
        <ChipGroup
          label="Pattern"
          options={patternOptions}
          selected={selectedPattern}
          onSelect={setSelectedPattern}
          displayFn={displayPattern}
        />
      )}
      {widthOptions.length > 1 && (
        widthOptions.length >= 3 ? (
          <WidthComparisonBars
            widths={widthOptions}
            selectedWidth={selectedWidth}
            onSelect={setSelectedWidth}
          />
        ) : (
          <ChipGroup
            label="Width"
            options={widthOptions}
            selected={selectedWidth}
            onSelect={setSelectedWidth}
          />
        )
      )}
      {gradeOptions.length > 1 && (
        gradeOptions.length >= 2 ? (
          <CompareGradesTable
            grades={gradeOptions}
            variants={variants}
            selectedGrade={selectedGrade}
            onSelect={setSelectedGrade}
            hidePrice={hidePrice}
            promoByGrade={promo ? promoByGrade : null}
          />
        ) : (
          <ChipGroup
            label="Grade"
            options={gradeOptions}
            selected={selectedGrade}
            onSelect={setSelectedGrade}
            descriptions={GRADE_DESCRIPTIONS}
          />
        )
      )}
      {veneerOptions.length > 1 && (
        <ChipGroup
          label="Veneer (wear layer)"
          options={veneerOptions}
          selected={selectedVeneer}
          onSelect={setSelectedVeneer}
          descriptions={VENEER_DESCRIPTIONS}
        />
      )}
    </div>
  );

  return (
    <div className={reservePrice ? "mt-2 lg:contents" : "mt-2"}>
      {/* Mobile: compact stepper (hidden on lg+) */}
      <div className="lg:hidden">
        {renderMobileStepper()}
      </div>
      {/* Desktop: full rich UI (hidden below lg) */}
      <div className="hidden lg:block">
        {renderDesktop()}
      </div>

      {/* Hold the promo slot while the initial chips settle. No duplicate price. */}
      {reservePrice && !selectedVariant && <div aria-hidden="true" className="hidden lg:block lg:order-first lg:h-[204px]" />}
      {/* Selected variant summary — shared between mobile and desktop */}
      {selectedVariant && (
        <div className="bg-band rounded-info p-4 mt-4 lg:order-first lg:my-3">
          {!hidePrice && (
            <div className="flex items-baseline gap-2">
              <span className="text-product-price tabular-nums text-ink">
                C${displayPrice?.toFixed(2)}
              </span>
              <span className="text-sm text-second">/sqft</span>
              {showStrikethrough && (
                <span className="text-base text-second line-through">C${originalPrice?.toFixed(2)}</span>
              )}
            </div>
          )}
          {hidePrice && promoPrice != null && (
            <div>
              <span className="inline-flex items-center gap-1.5 bg-band text-sale text-xs font-bold px-3 py-1 rounded-full border border-second mb-2">
                🏷️ {promoLabel}{promoUntil ? ` · ends ${promoUntil}` : ''}
              </span>
              <div className="flex items-baseline gap-2">
                <span className="text-product-price tabular-nums text-sale">C${promoPrice.toFixed(2)}</span>
                <span className="text-sm text-second">/sqft</span>
              </div>
              {selectedVariant.sqft_box && (
                <div className="text-xs text-second mt-1">
                  C${(promoPrice * selectedVariant.sqft_box).toFixed(2)}/box
                </div>
              )}
            </div>
          )}
          {hidePrice && promo && promoPrice == null && promoList.length > 0 && (
            <p className="text-sm font-semibold text-link">Call for pricing on this option</p>
          )}
          <div className={`${(!hidePrice || promo) ? 'mt-2 ' : ''}text-sm text-second space-y-1`}>
            <div className="flex flex-wrap gap-x-4 gap-y-0.5">
              <span><span className="font-medium text-ink">SKU:</span> {selectedVariant.sku}</span>
              {selectedVariant.dimensions && (
                <span><span className="font-medium text-ink">Dimensions:</span> {selectedVariant.dimensions}</span>
              )}
              {selectedVariant.sqft_box && (
                <span><span className="font-medium text-ink">Coverage:</span> {selectedVariant.sqft_box} sqft/box</span>
              )}
            </div>
            {!hidePrice && selectedVariant.sqft_box && displayPrice && (
              <div className="text-xs text-second mt-1">
                C${(displayPrice * selectedVariant.sqft_box).toFixed(2)}/box
              </div>
            )}
          </div>
          {selectedVariant.made_to_order ? (
            <div className="mt-3 rounded-card border border-line bg-band px-3 py-2 text-xs text-ink space-y-0.5">
              <div className="font-semibold text-sm">Made to order in this width</div>
              <div>Milled to order by the manufacturer in Canada — typically <span className="font-medium">{selectedVariant.lead_time || '~2 weeks'}</span>{selectedVariant.lead_time_max ? ` (up to ${selectedVariant.lead_time_max})` : ''}.</div>
              {selectedVariant.mto_fee ? <div>One-time production fee: <span className="font-medium">C${Number(selectedVariant.mto_fee).toFixed(0)}</span> per order (not per sq ft).</div> : null}
              <div>Custom-width orders are final — no returns or cancellations. Request a quote below and we&apos;ll confirm colour, coverage and lead time before anything is ordered.</div>
            </div>
          ) : !selectedVariant.in_stock && (
            <div className="mt-2 text-sm font-medium text-link">
              ⚠ Special Order — Contact us for availability
            </div>
          )}
        </div>
      )}

      {/* Promo list: every option that has a price right now, cheapest first. Tap = select it. */}
      {promoList.length > 0 && (
        <div className="mt-4 rounded-info border border-line bg-page p-3">
          <p className="text-xs font-bold text-sale uppercase tracking-wider">
            {promoLabel}{promoUntil ? ` · ends ${promoUntil}` : ''}
          </p>
          <p className="text-xs text-second mt-0.5">
            {promoList.length === variants.length
              ? 'Every option in this colour is on promo.'
              : 'These options are on promo. Other widths and grades: call for pricing.'}
          </p>
          <div className="mt-2 flex flex-col gap-1.5">
            {promoList.map(({ variant: v, price }) => {
              const active = v.sku === selectedVariant?.sku;
              return (
                <button
                  key={v.sku}
                  type="button"
                  onClick={() => selectPromoVariant(v)}
                  className={`flex items-center justify-between gap-3 min-h-tap rounded-button border-2 px-3 py-2 text-left text-sm transition-all ${
                    active ? 'border-ink bg-band' : 'border-line bg-page hover:border-ink'
                  }`}
                >
                  <span className="font-medium text-ink">{variantOptionLabel(v) || v.sku}</span>
                  <span className="font-bold text-sale whitespace-nowrap">C${price.toFixed(2)}/sqft</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Variant count + grade guide CTA */}
      <div className="flex items-center justify-between mt-4">
        <p className="text-xs text-second">
          {variants.length} configuration{variants.length !== 1 ? 's' : ''} available
        </p>
        {gradeOptions.length > 1 && (
          <Link href="/grade-guide" className="inline-flex items-center min-h-tap text-xs text-link font-medium transition-colors underline underline-offset-2">
            Not sure which grade? →
          </Link>
        )}
      </div>
    </div>
  );
}
