'use client';

import React, { useState, useCallback, useLayoutEffect, useRef } from 'react';
import { ArrowRight, ArrowLeft, Loader, Home, Droplets, Palette, DollarSign, Dog, CheckCircle, Phone, Star, ShoppingCart, MessageCircle, FileText, Ruler } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import useBusinessHours from '@/components/useBusinessHours';
import { track } from '@/lib/track';
import { readAnswers, relaxedNote, writeAnswers } from '@/lib/floor-finder-answers';
import TradeCardPrice from '@/components/TradeCardPrice';

// The site promises '3 real matches' (homepage, finder CTA, meta description). The API
// returns up to 6: show the best 3, keep the rest behind one tap.
const FIRST_MATCHES = 3;

// Result lists already fetched in this visit, by answers: Back from a product page shows the same
// floors at once (and at the same scroll position) instead of an empty page while it asks again.
const seenResults = new Map();

// ── Quiz Steps ──────────────────────────────────────────────────
const STEPS = [
  {
    id: 'room',
    question: "What room is the flooring for?",
    subtitle: "Different rooms need different flooring characteristics.",
    icon: Home,
    options: [
      { value: 'living_room', label: 'Living Room', emoji: '🛋️', desc: 'High traffic, style matters' },
      { value: 'bedroom', label: 'Bedroom', emoji: '🛏️', desc: 'Comfort and warmth' },
      { value: 'kitchen', label: 'Kitchen', emoji: '🍳', desc: 'Spill-resistant, easy to clean' },
      { value: 'bathroom', label: 'Bathroom', emoji: '🚿', desc: 'Waterproof is a must' },
      { value: 'basement', label: 'Basement', emoji: '🏠', desc: 'Moisture-resistant' },
      { value: 'commercial', label: 'Commercial / Office', emoji: '🏢', desc: 'Heavy-duty, professional look' },
    ],
  },
  {
    id: 'priority',
    question: "What matters most to you?",
    subtitle: "We'll prioritize your top concern.",
    icon: Star,
    options: [
      { value: 'durability', label: 'Durability', emoji: '💪', desc: 'Built to last decades' },
      { value: 'style', label: 'Style & Look', emoji: '✨', desc: 'Beautiful, designer finish' },
      { value: 'budget', label: 'Best Value', emoji: '💰', desc: 'Maximum quality per dollar' },
      { value: 'waterproof', label: 'Waterproof', emoji: '💧', desc: 'Protection from spills & moisture' },
      { value: 'low_maintenance', label: 'Low Maintenance', emoji: '🧹', desc: 'Easy to clean, no fuss' },
    ],
  },
  {
    id: 'budget',
    question: "What's your budget per square foot?",
    subtitle: "This helps us match the right product range.",
    icon: DollarSign,
    options: [
      { value: 'budget', label: '$1 – $3/sqft', emoji: '💵', desc: 'Great options in vinyl & laminate' },
      { value: 'mid', label: '$3 – $5/sqft', emoji: '💵💵', desc: 'Most popular range' },
      { value: 'premium', label: '$5+/sqft', emoji: '💵💵💵', desc: 'Premium hardwood & luxury vinyl' },
      { value: 'unsure', label: "I'm flexible", emoji: '🤷', desc: 'Show me the best options' },
    ],
  },
  {
    id: 'style',
    question: 'What look are you going for?',
    subtitle: 'Pick the style that matches your home.',
    icon: Palette,
    options: [
      { value: 'modern_light', label: 'Modern & Light', emoji: '☀️', desc: 'White oak, blonde, natural tones' },
      { value: 'classic_warm', label: 'Classic & Warm', emoji: '🌅', desc: 'Honey, walnut, golden hues' },
      { value: 'dark_rich', label: 'Dark & Rich', emoji: '🌙', desc: 'Espresso, charcoal, deep browns' },
      { value: 'no_preference', label: 'No Preference', emoji: '🎨', desc: 'Show me everything' },
    ],
  },
  {
    id: 'lifestyle',
    question: 'Do you have pets or young kids?',
    subtitle: 'This affects our scratch & spill resistance recommendations.',
    icon: Dog,
    options: [
      { value: 'pets_kids', label: 'Yes — Pets and/or Kids', emoji: '🐾', desc: 'Need tougher, easy-clean floors' },
      { value: 'no', label: 'No', emoji: '✅', desc: 'Standard wear is fine' },
    ],
  },
];

const CATEGORY_LABELS = {
  engineered_hardwood: 'Engineered Hardwood',
  solid_hardwood: 'Solid Hardwood',
  vinyl: 'Vinyl / SPC',
  laminate: 'Laminate',
};

// ── Main Component ──────────────────────────────────────────────
export default function FloorFinderQuiz() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({});
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const { open, nextOpen } = useBusinessHours();

  const currentStep = STEPS[step];
  const progress = ((step) / STEPS.length) * 100;
  const isComplete = step >= STEPS.length;

  const wanted = useRef(null); // the answers whose results the screen is waiting for

  // Leave the current question with its answers in the address, then open the next one as a new
  // history entry, so the phone's Back button walks the quiz. `finder` counts our own entries.
  const goTo = useCallback((nextAnswers, fromStep, nextStep) => {
    const base = window.location.pathname + window.location.search;
    const depth = window.history.state?.finder || 0;
    window.history.replaceState({ finder: depth }, '', base + writeAnswers(nextAnswers, fromStep));
    window.history.pushState({ finder: depth + 1 }, '', base + writeAnswers(nextAnswers, nextStep));
  }, []);

  // `fresh` = the shopper just answered the last question. Back, refresh and a shared address show
  // the results too, but they are not a new finish: no finder_results row.
  const loadResults = useCallback(async (forAnswers, fresh) => {
    const key = writeAnswers(forAnswers, STEPS.length);
    wanted.current = key;
    if (!fresh && seenResults.has(key)) {
      setResults(seenResults.get(key));
      setLoading(false);
      return;
    }
    setResults(null);
    setLoading(true);
    let data;
    try {
      const res = await fetch('/api/floor-finder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(forAnswers),
      });
      data = await res.json();
      if (!data.error) seenResults.set(key, data);
    } catch (err) {
      console.error('Floor finder error:', err);
      data = { products: [], error: true };
    }
    if (wanted.current !== key) return; // went Back, or changed an answer, while it was loading
    setResults(data);
    setLoading(false);
    if (fresh && !data.error) {
      track('finder_results', {
        meta: { ...forAnswers, products: data.products.map((p) => p.id), relaxed: data.relaxed || [], exact: data.exact ?? null },
      });
    }
  }, []);

  // The address is the memory: read it on arrival (refresh, Back from a product page) and on every
  // Back / Forward. A layout effect, so a restored screen is there before the first paint.
  useLayoutEffect(() => {
    const path = window.location.pathname;
    const sync = () => {
      if (window.location.pathname !== path) return; // Back left the quiz
      const saved = readAnswers(window.location.hash);
      const blank = Object.keys(saved.answers).length === 0;
      setAnswers((known) => (blank ? {} : { ...known, ...saved.answers }));
      setStep(saved.step);
      setShowAll(saved.more);
      if (saved.step === STEPS.length) loadResults(saved.answers, false);
      else wanted.current = null;
    };
    if (window.location.hash) sync();
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      wanted.current = null;
    };
  }, [loadResults]);

  const selectOption = useCallback((value) => {
    const newAnswers = { ...answers, [currentStep.id]: value };
    setAnswers(newAnswers);
    track('finder_step', { meta: { step: currentStep.id, n: step + 1, answer: value } });
    goTo(newAnswers, step, step + 1);
    setStep(step + 1); // the step after the last question is the results screen

    if (step === STEPS.length - 1) {
      setShowAll(false);

      // Track quiz completion
      if (typeof window.gtag === 'function') {
        window.gtag('event', 'quiz_complete', {
          event_category: 'Floor Finder',
          event_label: JSON.stringify(newAnswers),
        });
      }
      if (typeof window.fbq === 'function') {
        window.fbq('trackCustom', 'FloorFinderComplete', newAnswers);
      }
      loadResults(newAnswers, true);
    }
  }, [answers, step, currentStep, goTo, loadResults]);

  const goBack = () => {
    if (window.history.state?.finder > 0) {
      window.history.back(); // same as the phone's Back: the popstate handler above does the rest
      return;
    }
    // Opened part-way (a shared address): there is no earlier entry of ours to go back to.
    window.history.replaceState({ finder: 0 }, '', window.location.pathname + window.location.search + writeAnswers(answers, step - 1));
    setStep(step - 1);
  };

  const restart = () => {
    window.history.pushState({ finder: (window.history.state?.finder || 0) + 1 }, '', window.location.pathname + window.location.search);
    wanted.current = null;
    setStep(0);
    setAnswers({});
    setResults(null);
    setShowAll(false);
  };

  const trackPick = (product, position) => {
    track('finder_pick', {
      product_id: product.id,
      product_slug: product.slug,
      product_name: product.name,
      meta: { ...answers, position, category: product.category },
    });
  };

  // Time-aware escalation click tracking (replaces the old dead-end email capture).
  const trackEscalate = (target) => {
    if (typeof window.gtag === 'function') {
      window.gtag('event', 'finder_escalate', {
        target,
        hours: open ? 'open' : 'closed',
      });
    }
    track('cta_click', { meta: { cta: `finder_${target}` } });
  };

  const showMore = () => {
    setShowAll(true);
    window.history.replaceState({ finder: window.history.state?.finder || 0 }, '', window.location.pathname + window.location.search + writeAnswers(answers, STEPS.length, true));
    if (typeof window.gtag === 'function') window.gtag('event', 'finder_show_more');
    track('cta_click', { meta: { cta: 'finder_show_more' } });
  };

  // While useBusinessHours hasn't mounted yet (open === null), render the
  // open-hours variant so server and first client paint always agree.
  const showOpenVariant = open === null || open === true;

  // ── Results Screen ──
  if (isComplete) {
    const labels = Object.fromEntries(STEPS.map((q) => [q.id, q.options.find((o) => o.value === answers[q.id])?.label]));
    const note = results?.products?.length > 0 ? relaxedNote(results, labels) : null;
    return (
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle className="w-8 h-8 text-green-600" />
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-2">
            Your Personalized Recommendations
          </h2>
          <p className="text-slate-600 max-w-md mx-auto">
            {note || 'Based on your answers, here are the best flooring options for you.'}
          </p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-16">
            <Loader className="w-10 h-10 text-amber-500 animate-spin mb-4" />
            <p className="text-slate-600 font-medium">Finding your perfect floors...</p>
          </div>
        ) : results?.products?.length > 0 ? (
          <>
            {/* Product Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 mb-6">
              {(showAll ? results.products : results.products.slice(0, FIRST_MATCHES)).map((product, idx) => (
                <Link
                  key={product.id}
                  href={`/products/${product.slug}`}
                  onClick={() => trackPick(product, idx + 1)}
                  className="group bg-white rounded-2xl border border-slate-200 hover:border-amber-300 hover:shadow-lg transition-all duration-200 overflow-hidden"
                >
                  {/* Image */}
                  <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                    {product.image_url ? (
                      <Image
                        src={product.image_url}
                        alt={product.name}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                        className="object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-300">
                        <ShoppingCart className="w-10 h-10" />
                      </div>
                    )}
                    {/* Badges */}
                    <div className="absolute top-2 left-2 flex flex-wrap gap-1.5">
                      {idx === 0 && (
                        <span className="px-2.5 py-1 bg-amber-500 text-slate-900 text-xs font-bold rounded-full shadow">
                          Best Match
                        </span>
                      )}
                      {product.is_on_sale && (
                        <span className="px-2.5 py-1 bg-red-500 text-white text-xs font-bold rounded-full shadow">
                          Sale
                        </span>
                      )}
                      {product.is_waterproof && (
                        <span className="px-2 py-1 bg-blue-500 text-white text-xs font-semibold rounded-full shadow flex items-center gap-1">
                          <Droplets className="w-3 h-3" /> Waterproof
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Details */}
                  <div className="p-4">
                    <p className="text-xs text-slate-500 font-medium uppercase tracking-wider mb-1">
                      {product.brand} · {CATEGORY_LABELS[product.category] || product.category}
                    </p>
                    <h3 className="font-bold text-slate-900 group-hover:text-amber-600 transition-colors line-clamp-2 mb-2 text-sm sm:text-base">
                      {product.name}
                    </h3>
                    <TradeCardPrice product={product} shown={product.sale_price_per_sqft || product.price_per_sqft}>
                      <div className="flex items-baseline gap-2">
                        {product.sale_price_per_sqft ? (
                          <>
                            <span className="text-lg font-bold text-red-600">
                              ${Number(product.sale_price_per_sqft).toFixed(2)}
                            </span>
                            <span className="text-sm text-slate-400 line-through">
                              ${Number(product.price_per_sqft).toFixed(2)}
                            </span>
                            <span className="text-xs text-slate-500">/sqft</span>
                          </>
                        ) : (
                          <>
                            <span className="text-lg font-bold text-slate-900">
                              ${Number(product.price_per_sqft).toFixed(2)}
                            </span>
                            <span className="text-xs text-slate-500">/sqft</span>
                          </>
                        )}
                      </div>
                    </TradeCardPrice>
                  </div>
                </Link>
              ))}
            </div>
            {!showAll && results.products.length > FIRST_MATCHES ? (
              <div className="flex justify-center mb-10">
                <button
                  type="button"
                  onClick={showMore}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 border-2 border-slate-200 hover:border-amber-400 text-slate-700 text-sm font-semibold rounded-xl transition-colors"
                >
                  Show {results.products.length - FIRST_MATCHES} more {results.products.length - FIRST_MATCHES === 1 ? 'match' : 'matches'}
                </button>
              </div>
            ) : (
              <div className="h-4" aria-hidden="true" />
            )}

            {/* Next step CTA — time-aware escalation (replaces the old dead-end email capture) */}
            <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-2xl p-6 sm:p-8 text-center mb-6">
              <h3 className="text-xl sm:text-2xl font-bold text-white mb-2">
                Like what you see?
              </h3>
              <p className="text-slate-300 mb-6 text-sm sm:text-base">
                Here&apos;s the fastest way to move forward with your matches.
              </p>

              {showOpenVariant ? (
                <div className="flex flex-col items-center gap-4 min-w-0">
                  <div className="w-full sm:w-auto min-w-0">
                    <a
                      href="tel:6474281111"
                      onClick={() => trackEscalate('call')}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold rounded-xl transition-colors shadow-lg shadow-amber-500/20 min-w-0"
                    >
                      <Phone className="w-5 h-5 flex-shrink-0" />
                      <span className="truncate">Call now — (647) 428-1111</span>
                    </a>
                    <p className="text-xs text-slate-400 mt-2">Talk to a real person about these floors</p>
                  </div>
                  <div className="w-full sm:w-auto flex flex-col sm:flex-row gap-3 min-w-0">
                    <Link
                      href="/free-measurement"
                      onClick={() => trackEscalate('measure')}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 border-2 border-slate-600 hover:border-amber-400 text-white font-semibold rounded-xl transition-colors min-w-0"
                    >
                      <Ruler className="w-5 h-5 flex-shrink-0" />
                      Book a free in-home measure
                    </Link>
                    <Link
                      href="/quote-calculator"
                      onClick={() => trackEscalate('quote')}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 border-2 border-slate-600 hover:border-amber-400 text-white font-semibold rounded-xl transition-colors min-w-0"
                    >
                      <FileText className="w-5 h-5 flex-shrink-0" />
                      Get a free quote
                    </Link>
                  </div>
                  <a
                    href="https://wa.me/message/CQQRGZKI3U2VH1"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackEscalate('whatsapp')}
                    className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-green-400 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 flex-shrink-0" />
                    Ask on WhatsApp
                  </a>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-4 min-w-0">
                  <div className="w-full sm:w-auto min-w-0">
                    <Link
                      href="/free-measurement"
                      onClick={() => trackEscalate('measure')}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold rounded-xl transition-colors shadow-lg shadow-amber-500/20 min-w-0"
                    >
                      <Ruler className="w-5 h-5 flex-shrink-0" />
                      Book a free in-home measure
                    </Link>
                    <p className="text-xs text-slate-400 mt-2">Free, no obligation. Pick a time online</p>
                  </div>
                  <div className="w-full sm:w-auto min-w-0">
                    <Link
                      href="/quote-calculator"
                      onClick={() => trackEscalate('quote')}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 border-2 border-slate-600 hover:border-amber-400 text-white font-semibold rounded-xl transition-colors min-w-0"
                    >
                      <FileText className="w-5 h-5 flex-shrink-0" />
                      Get a free quote
                    </Link>
                    <p className="text-xs text-slate-400 mt-2">About 2 minutes. Your total shows after your contact details.</p>
                  </div>
                  <div className="w-full sm:w-auto min-w-0">
                    <a
                      href="https://wa.me/message/CQQRGZKI3U2VH1"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackEscalate('whatsapp')}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 border-2 border-slate-600 hover:border-green-400 text-white font-semibold rounded-xl transition-colors min-w-0"
                    >
                      <MessageCircle className="w-5 h-5 text-green-400 flex-shrink-0" />
                      Ask about these on WhatsApp
                    </a>
                    <p className="text-xs text-slate-400 mt-2">We reply first thing</p>
                  </div>
                  <a
                    href="tel:6474281111"
                    onClick={() => trackEscalate('call')}
                    className="text-sm text-slate-400 hover:text-amber-400 underline underline-offset-2 transition-colors"
                  >
                    Showroom&apos;s closed — call us from {nextOpen}
                  </a>
                </div>
              )}
            </div>

            {/* Start over */}
            <div className="flex justify-center">
              <button
                onClick={restart}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 border-2 border-slate-200 hover:border-amber-400 text-slate-700 font-semibold rounded-xl transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Start Over
              </button>
            </div>
          </>
        ) : (
          /* No results fallback */
          <div className="text-center py-12">
            <p className="text-slate-600 mb-6">
              {results?.error
                ? "Something went wrong. Please try again."
                : "We couldn't find an exact match, but we have 1,000+ floors to explore!"}
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/products"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold rounded-xl transition-colors"
              >
                Browse All Products
              </Link>
              <button
                onClick={restart}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 border-2 border-slate-200 text-slate-700 font-semibold rounded-xl transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Start Over
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── Quiz Step Screen ──
  return (
    <div className="max-w-2xl mx-auto">
      {/* Progress Bar */}
      <div className="mb-8">
        <div className="flex items-center justify-between text-sm text-slate-500 mb-2">
          <span>Question {step + 1} of {STEPS.length}</span>
          <span>{Math.round(progress)}% complete</span>
        </div>
        <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-amber-400 to-amber-500 rounded-full transition-all duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Back Button */}
      {step > 0 && (
        <button
          onClick={goBack}
          className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 mb-4 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
      )}

      {/* Question */}
      <div className="text-center mb-8">
        <div className="w-14 h-14 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <currentStep.icon className="w-7 h-7 text-amber-600" />
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-2">
          {currentStep.question}
        </h2>
        <p className="text-slate-500">{currentStep.subtitle}</p>
      </div>

      {/* Options */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {currentStep.options.map((option) => (
          <button
            key={option.value}
            onClick={() => selectOption(option.value)}
            className={`
              text-left p-4 sm:p-5 rounded-xl border-2 transition-all duration-200
              hover:border-amber-400 hover:shadow-md hover:scale-[1.02] active:scale-[0.98]
              ${answers[currentStep.id] === option.value
                ? 'border-amber-500 bg-amber-50 shadow-md'
                : 'border-slate-200 bg-white'
              }
            `}
          >
            <div className="flex items-start gap-3">
              <span className="text-2xl flex-shrink-0 mt-0.5">{option.emoji}</span>
              <div>
                <p className="font-semibold text-slate-900">{option.label}</p>
                <p className="text-sm text-slate-500 mt-0.5">{option.desc}</p>
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
