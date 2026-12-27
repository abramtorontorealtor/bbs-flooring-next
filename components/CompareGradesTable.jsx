'use client';

import React, { useMemo } from 'react';
import { Check, X, Star } from 'lucide-react';

const GRADE_DATA = {
  'Character (ABCD)': {
    shortName: 'Character',
    appearance: 'Knots, mineral streaks, colour variation',
    bestFor: 'Living rooms, rustic/modern styles',
    look: 'Natural & varied',
    uniformity: 1,
    value: 3,
    character: 3,
    features: ['Most natural look', 'Widest colour range', 'Best price point', 'Hides wear well'],
  },
  'Select (ABC)': {
    shortName: 'Select',
    appearance: 'Some character, fewer knots, more consistent',
    bestFor: 'Dining rooms, bedrooms, transitional styles',
    look: 'Balanced',
    uniformity: 2,
    value: 2,
    character: 2,
    features: ['Balanced look', 'Moderate knots', 'Versatile style match', 'Mid-range price'],
  },
  'Select & Better (AB)': {
    shortName: 'Select & Better',
    appearance: 'Minimal knots, consistent grain and colour',
    bestFor: 'Formal spaces, modern/minimalist design',
    look: 'Clean & refined',
    uniformity: 3,
    value: 1,
    character: 1,
    features: ['Most refined look', 'Consistent colour', 'Premium finish', 'Designer favourite'],
  },
};

function DotRating({ value, max = 3, color = 'amber' }) {
  return (
    <div className="flex gap-0.5">
      {Array.from({ length: max }).map((_, i) => (
        <div
          key={i}
          className={`w-2 h-2 rounded-full ${
            i < value ? (color === 'emerald' ? 'bg-good' : color === 'amber' ? 'bg-link' : 'bg-ink') : 'bg-line'
          }`}
        />
      ))}
    </div>
  );
}

export default function CompareGradesTable({ grades, variants, selectedGrade, onSelect, hidePrice = false, promoByGrade = null }) {
  const gradeInfo = useMemo(() => {
    return grades
      .map(g => {
        const data = GRADE_DATA[g];
        if (!data) return null;
        // Find price range for this grade across current variants
        const gradeVariants = variants.filter(v => v.grade === g);
        const prices = gradeVariants.map(v => v.sale_price ?? v.price_per_sqft).filter(Boolean);
        const minPrice = prices.length ? Math.min(...prices) : null;
        const maxPrice = prices.length ? Math.max(...prices) : null;
        return { grade: g, ...data, minPrice, maxPrice, variantCount: gradeVariants.length };
      })
      .filter(Boolean);
  }, [grades, variants]);

  if (gradeInfo.length < 2) return null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <label className="text-xs font-semibold text-second uppercase tracking-wider">Compare Grades</label>
        <span className="text-xs text-second">Tap to select</span>
      </div>

      <div className="grid gap-2 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" style={{ '--grade-count': gradeInfo.length }}>
        {gradeInfo.map(info => {
          const isSelected = selectedGrade === info.grade;
          return (
            <button
              key={info.grade}
              onClick={() => onSelect(info.grade)}
              className={`min-w-0 text-left p-2 rounded-button border-2 transition-all ${
                isSelected
                  ? 'border-ink bg-band'
                  : 'border-line bg-page hover:border-second'
              }`}
            >
              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-1 mb-2">
                <span className={`text-sm font-bold ${isSelected ? 'text-link' : 'text-ink'}`}>
                  {info.shortName}
                </span>
                {isSelected && (
                  <span className="w-5 h-5 bg-ink rounded-full flex items-center justify-center">
                    <Check className="w-3 h-3 text-page" />
                  </span>
                )}
              </div>

              {/* Look descriptor */}
              <p className="text-xs text-second mb-3">{info.appearance}</p>

              {/* Ratings */}
              <div className="space-y-1.5 mb-3">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-xs text-second">Character</span>
                  <DotRating value={info.character} color="amber" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-xs text-second">Uniformity</span>
                  <DotRating value={info.uniformity} color="amber" />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-xs text-second">Value</span>
                  <DotRating value={info.value} color="emerald" />
                </div>
              </div>

              {/* Price */}
              {!hidePrice && info.minPrice && (
                <div className={`text-sm font-bold mt-auto ${isSelected ? 'text-link' : 'text-ink'}`}>
                  {info.minPrice === info.maxPrice
                    ? `C$${info.minPrice.toFixed(2)}/sqft`
                    : `C$${info.minPrice.toFixed(2)}–${info.maxPrice.toFixed(2)}/sqft`
                  }
                </div>
              )}

              {/* Promo price (hide_price brands): only grades on the current promo show one */}
              {hidePrice && promoByGrade && promoByGrade[info.grade] != null && (
                <div className="text-sm font-bold mt-auto text-sale">
                  Promo C${promoByGrade[info.grade].toFixed(2)}/sqft
                </div>
              )}

              {/* Best for */}
              <p className="text-xs text-second mt-2">Best for: {info.bestFor}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
