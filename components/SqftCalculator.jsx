'use client';

import React, { useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { Calculator, ChevronDown, ChevronUp } from 'lucide-react';

const WASTE_OPTIONS = [
  { value: 5, label: '5%', desc: 'Simple rectangular room' },
  { value: 10, label: '10%', desc: 'Standard — recommended' },
  { value: 15, label: '15%', desc: 'Complex layout / diagonal install' },
];

// Oct 15 2026 (Abram: "the input bar should be THE primary target — it blends
// in"): the sqft field is now the hero of the buy box — big, bold, with a
// question as its label. The L×W helper is tucked behind a text link instead of
// a competing tab row, so there is exactly one obvious thing to do.
export default function SqftCalculator({ variants = [], currentVariant = null, onSqftChange, currentSqft = '', fieldRef = null, inputId = 'pdp-sqft', plannerHref = null }) {
  const [mode, setMode] = useState('direct'); // 'direct' | 'dimensions'
  const [length, setLength] = useState('');
  const [width, setWidth] = useState('');
  const [wasteFactor, setWasteFactor] = useState(10);
  const [showComparison, setShowComparison] = useState(false);

  const rawSqft = useMemo(() => {
    if (mode === 'dimensions') {
      const l = parseFloat(length);
      const w = parseFloat(width);
      if (l > 0 && w > 0) return l * w;
      return 0;
    }
    return parseFloat(currentSqft) || 0;
  }, [mode, length, width, currentSqft]);

  const totalSqft = useMemo(() => {
    if (rawSqft <= 0) return 0;
    return Math.ceil(rawSqft * (1 + wasteFactor / 100));
  }, [rawSqft, wasteFactor]);

  // Push sqft to parent when dimensions change
  const prevTotalRef = React.useRef(0);
  React.useEffect(() => {
    if (mode === 'dimensions' && totalSqft > 0 && totalSqft !== prevTotalRef.current) {
      prevTotalRef.current = totalSqft;
      onSqftChange(String(totalSqft));
    }
  }, [totalSqft, mode, onSqftChange]);

  // Comparison across all variants
  const comparison = useMemo(() => {
    if (!totalSqft || variants.length < 2) return null;
    return variants.map(v => {
      const price = v.sale_price ?? v.price_per_sqft;
      const sqftBox = v.sqft_box || 20;
      const boxes = Math.ceil(totalSqft / sqftBox);
      const actualSqft = boxes * sqftBox;
      const total = actualSqft * price;
      return {
        label: [v.width, v.grade, v.pattern !== 'Standard' ? v.pattern : null].filter(Boolean).join(' · '),
        price,
        sqftBox,
        boxes,
        actualSqft,
        total,
        isSelected: currentVariant && v.sku === currentVariant.sku,
        sku: v.sku,
      };
    }).sort((a, b) => a.total - b.total);
  }, [totalSqft, variants, currentVariant]);

  const cheapest = comparison?.[0]?.total;
  const mostExpensive = comparison?.[comparison.length - 1]?.total;

  return (
    <div className="space-y-3">
      {mode === 'dimensions' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label className="text-sm font-bold text-ink">Measure your room</label>
            <button
              type="button"
              onClick={() => setMode('direct')}
              className="min-h-tap inline-flex items-center text-xs font-semibold text-link hover:text-link hover:underline"
            >
              I know my sq ft →
            </button>
          </div>
          {/* L × W inputs */}
          <div className="flex gap-3 items-end">
            <div className="flex-1">
              <label className="text-xs text-second mb-1 block">Length (ft)</label>
              <input
                type="number"
                inputMode="decimal"
                ref={fieldRef}
                placeholder="e.g. 20"
                value={length}
                onChange={(e) => setLength(e.target.value)}
                className="w-full px-3 py-3 border border-second bg-page rounded-info text-base font-semibold focus:outline-none focus:ring-2 focus:ring-ink focus:border-ink"
                min="1"
                step="0.5"
              />
            </div>
            <span className="text-second font-bold text-lg pb-2">×</span>
            <div className="flex-1">
              <label className="text-xs text-second mb-1 block">Width (ft)</label>
              <input
                type="number"
                inputMode="decimal"
                placeholder="e.g. 15"
                value={width}
                onChange={(e) => setWidth(e.target.value)}
                className="w-full px-3 py-3 border border-second bg-page rounded-info text-base font-semibold focus:outline-none focus:ring-2 focus:ring-ink focus:border-ink"
                min="1"
                step="0.5"
              />
            </div>
          </div>

          {/* Waste factor chips */}
          <div>
            <label className="text-xs text-second mb-1.5 block">Waste allowance</label>
            <div className="flex gap-2">
              {WASTE_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => setWasteFactor(opt.value)}
                  className={`flex-1 min-h-tap py-2 rounded-button text-xs font-medium transition-all border ${
                    wasteFactor === opt.value
                      ? 'bg-band border-ink text-link'
                      : 'bg-page border-line text-second hover:border-second'
                  }`}
                  title={opt.desc}
                >
                  {opt.label}
                  {wasteFactor === opt.value && (
                    <span className="block text-xs text-link mt-0.5">{opt.desc}</span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Result */}
          {rawSqft > 0 && (
            <div className="bg-band rounded-info p-3 border border-line animate-fade-in-up">
              <div className="flex justify-between items-center text-sm">
                <span className="text-second">Room area:</span>
                <span className="font-medium text-ink">{rawSqft.toFixed(1)} sqft</span>
              </div>
              <div className="flex justify-between items-center text-sm mt-1">
                <span className="text-second">+ {wasteFactor}% waste:</span>
                <span className="font-semibold text-link">{totalSqft?.toFixed(1)} sqft total</span>
              </div>
            </div>
          )}
          {plannerHref && (
            <Link href={plannerHref} className="min-h-tap inline-flex items-center text-xs font-semibold text-link hover:underline">
              More than one room? Plan the whole project →
            </Link>
          )}
        </div>
      ) : (
        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={inputId} className="text-[15px] font-bold text-ink">How many sq ft?</label>
            <button
              type="button"
              onClick={() => setMode('dimensions')}
              className="min-h-tap inline-flex items-center text-xs font-semibold text-link hover:underline whitespace-nowrap"
            >
              Measure by room
            </button>
          </div>
          <div className="relative">
            <input
              ref={fieldRef}
              id={inputId}
              type="number"
              inputMode="decimal"
              placeholder="e.g. 500"
              value={currentSqft}
              onChange={(e) => onSqftChange(e.target.value)}
              className="w-full h-action pl-4 pr-16 border-button border-second bg-page rounded-button text-xl font-bold text-ink placeholder:text-second placeholder:font-normal focus:outline-none focus:ring-4 focus:ring-ink focus:border-ink transition-shadow"
              min="1"
              step="1"
            />
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-link uppercase tracking-wide">sq ft</span>
          </div>
        </div>
      )}

      {/* Variant Comparison Table */}
      {comparison && comparison.length > 1 && (
        <div className="mt-2">
          <button
            onClick={() => setShowComparison(!showComparison)}
            className="flex items-center gap-1.5 min-h-tap text-xs font-semibold text-link hover:text-link transition-colors"
          >
            <Calculator className="w-3.5 h-3.5" />
            Compare all {comparison.length} options for {totalSqft?.toFixed(1)} sqft
            {showComparison ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {showComparison && (
            <div className="mt-2 border border-line rounded-info overflow-x-auto animate-fade-in-up">
              <table className="w-full text-xs min-w-[340px]">
                <thead className="bg-band">
                  <tr>
                    <th className="px-2 sm:px-3 py-2 text-left font-semibold text-second">Option</th>
                    <th className="px-2 sm:px-3 py-2 text-right font-semibold text-second">$/sqft</th>
                    <th className="px-2 sm:px-3 py-2 text-right font-semibold text-second">Boxes</th>
                    <th className="px-2 sm:px-3 py-2 text-right font-semibold text-second">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {comparison.map((row, i) => (
                    <tr
                      key={row.sku}
                      className={`${row.isSelected ? 'bg-band' : 'hover:bg-band'} transition-colors`}
                    >
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          {row.isSelected && (
                            <span className="w-1.5 h-1.5 rounded-full bg-ink shrink-0" />
                          )}
                          <span className={`${row.isSelected ? 'font-semibold text-link' : 'text-ink'}`}>
                            {row.label}
                          </span>
                          {i === 0 && (
                            <span className="ml-1 px-1.5 py-0.5 bg-band text-good rounded text-xs font-semibold">
                              Best value
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium text-ink">
                        C${row.price.toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-second">
                        {row.boxes}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <span className={`font-bold ${row.isSelected ? 'text-link' : 'text-ink'}`}>
                          C${row.total.toFixed(2)}
                        </span>
                        {i > 0 && cheapest && (
                          <span className="block text-xs text-second">
                            +C${(row.total - cheapest).toFixed(2)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
