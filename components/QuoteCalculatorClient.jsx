'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import StepBar from '@/components/install/StepBar';
import { FloorSummary, getQuotePrice } from '@/components/install/FloorSummary';
import { entities } from '@/lib/base44-compat';
import { getMonthlyPayment, FINANCEIT_LINKS, FINANCEIT_RATE } from '@/lib/financing';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem } from '@/components/ui/command';
import { Check, ChevronsUpDown } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent } from '@/components/ui/card';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CheckCircle2, Info, Lock, ArrowRight, ArrowLeft, BookmarkCheck, ClipboardList, Phone, Mail, Tag, Calculator, CreditCard, Footprints, Layers, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { createPageUrl } from '@/lib/routes';
import { quoteBookingHref } from '@/lib/quote-handoff';
import { optionTag, quotedOption } from '@/lib/quote-option';
import { useAuth } from '@/lib/auth-context';
import { useTradePrices } from '@/lib/trade/use-trade-prices';
import { TradePriceNote } from '@/components/TradeCardPrice';

import { Analytics } from '@/components/analytics';
import { validatePhone } from '@/lib/validations';
import { track } from '@/lib/track';
import { stepLogger } from '@/lib/calculator-steps';
import { isPatternFloor, hardwoodMethodFor } from '@/lib/installMethods';
import { TRIM, money } from '@/data/flooringCostFigures';
import StairCalculatorWidget from '@/components/StairCalculatorWidget';
import RemovalEstimator from '@/components/RemovalEstimator';

export { getQuotePrice };

// ─── Intent modes (site-wide "Instant Quote" can land on any of these) ───
const INTENT_OPTIONS = [
  { key: 'flooring', label: 'New Flooring', icon: Layers },
  { key: 'stairs', label: 'Stairs', icon: Footprints },
  { key: 'removal', label: 'Floor Removal', icon: Trash2 },
];

// Removal types — rates mirror the standalone removal pages exactly (data/removalPages.js
// + CarpetRemovalEstimator). Submits to /api/contact via the shared RemovalEstimator.
const REMOVAL_INTENT_TYPES = [
  { key: 'carpet', ratePerSqft: 1.0, removalType: 'Carpet Removal', source: 'quote-calculator-carpet-removal' },
  { key: 'hardwood', ratePerSqft: 1.5, removalType: 'Hardwood Removal', source: 'quote-calculator-hardwood-removal' },
  { key: 'vinyl-laminate', ratePerSqft: 1.5, removalType: 'Vinyl/Laminate Removal', source: 'quote-calculator-vinyl-laminate-removal' },
  { key: 'tile', ratePerSqft: 3.0, removalType: 'Tile Removal', source: 'quote-calculator-tile-removal' },
];

// ─── Intent Chooser Bar ───
function IntentChooser({ intent, onChange }) {
  return (
    <div data-intents className="mb-4">
      <p className="text-center text-note font-semibold text-second mb-3">What can we quote for you?</p>
      <div className="grid grid-cols-3 gap-2 sm:gap-3 max-w-2xl mx-auto">
        {INTENT_OPTIONS.map(({ key, label, icon: Icon }) => {
          const active = intent === key;
          return (
            <button key={key} type="button" onClick={() => onChange(key)}
              aria-pressed={active}
              className={`flex flex-col items-center justify-center gap-1 rounded-button border-2 px-1 min-h-action py-2 sm:flex-row sm:gap-2 text-note font-semibold transition-all ${
                active
                  ? 'border-ink bg-band text-ink'
                  : 'border-line bg-page text-second hover:border-ink hover:bg-band'
              }`}>
              <Icon className={`w-5 h-5 ${active ? 'text-ink' : 'text-second'}`} />
              <span className="leading-tight text-center">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Removal intent branch (standalone — no flooring product gate) ───
function RemovalIntentPanel() {
  const [removalKey, setRemovalKey] = useState('carpet');
  const cfg = REMOVAL_INTENT_TYPES.find(r => r.key === removalKey) || REMOVAL_INTENT_TYPES[0];
  return (
    <div className="space-y-5">
      <div>
        <Label className="mb-2 block text-label font-semibold text-second uppercase tracking-wider">What are we removing?</Label>
        <div className="flex flex-wrap gap-2">
          {REMOVAL_INTENT_TYPES.map(({ key, removalType }) => (
            <button key={key} type="button" onClick={() => setRemovalKey(key)}
              className={`min-h-tap px-3 py-2 rounded-button text-note font-semibold transition-colors ${
                removalKey === key ? 'bg-ink text-page' : 'bg-band text-ink hover:ring-1 hover:ring-ink'
              }`}>{removalType.replace(' Removal', '')}</button>
          ))}
        </div>
      </div>
      <RemovalEstimator storefront
        key={removalKey}
        ratePerSqft={cfg.ratePerSqft}
        haulAwayFee={75}
        removalType={cfg.removalType}
        source={cfg.source}
        creditLabel="$100 Floor Replacement Credit"
      />
    </div>
  );
}


// ─── Constants ───
const CATEGORY_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'laminate', label: 'Laminate' },
  { key: 'vinyl', label: 'Vinyl' },
  { key: 'engineered_hardwood', label: 'Engineered Hardwood' },
  { key: 'solid_hardwood', label: 'Solid Hardwood' },
];

const REMOVAL_PRICING = {
  none: { label: 'No Removal Needed', price: 0 },
  carpet: { label: 'Carpet Removal', price: 1.00 },
  vinyl: { label: 'Vinyl/Linoleum Removal', price: 1.50 },
  laminate: { label: 'Laminate Removal', price: 1.50 },
  hardwood: { label: 'Hardwood Removal', price: 1.50 },
  parquet: { label: 'Parquet Removal', price: 1.50 },
  tile: { label: 'Tile Removal', price: 2.50 },
};

const MINIMUM_QUOTE = 500;

const STEPS = [
  { id: 1, label: 'Choose Product' },
  { id: 2, label: 'Room Details' },
  { id: 3, label: 'Add-Ons' },
  { id: 4, label: 'Your Quote' },
];

// ─── Helpers ───
function isHardwood(product) {
  if (!product) return false;
  const cat = product.category?.toLowerCase() || '';
  return cat.includes('hardwood');
}

function isVinylOrLaminate(product) {
  if (!product) return false;
  const cat = product.category?.toLowerCase() || '';
  return cat.includes('vinyl') || cat.includes('laminate');
}

function getImageUrl(url) {
  if (!url) return '/images/product-placeholder.svg';
  return url.split('?')[0];
}

function getCategoryRoute(product) {
  if (!product) return null;
  const cat = product.category?.toLowerCase() || '';
  if (cat.includes('solid_hardwood') || cat === 'solid_hardwood') return { label: 'Solid Hardwood', page: 'SolidHardwood' };
  if (cat.includes('engineered_hardwood') || cat === 'engineered_hardwood' || cat.includes('engineered')) return { label: 'Engineered Hardwood', page: 'EngineeredHardwood' };
  if (cat.includes('laminate')) return { label: 'Laminate', page: 'Laminate' };
  if (cat.includes('vinyl')) return { label: 'Vinyl', page: 'Vinyl' };
  return null;
}

function matchesCategory(product, categoryKey) {
  const cat = product.category?.toLowerCase() || '';
  switch (categoryKey) {
    case 'laminate': return cat.includes('laminate');
    case 'vinyl': return cat.includes('vinyl');
    case 'engineered_hardwood': return cat.includes('engineered');
    case 'solid_hardwood': return cat.includes('solid') || (cat.includes('hardwood') && !cat.includes('engineered'));
    default: return true;
  }
}

// ─── Main Component ───
export default function QuoteCalculatorClient() {
  const searchParams = useSearchParams();
  const preselectedProductId = searchParams.get('product_id');
  const resumeToken = searchParams.get('resume');

  // ─── Intent mode: sticky "Instant Quote" lands here from anywhere; stairs/removal
  //     visitors must NOT be dead-ended at the flooring product gate. ?intent= deep-links.
  const intentParam = searchParams.get('intent');
  const initialIntent = ['stairs', 'removal', 'flooring'].includes(intentParam) ? intentParam : 'flooring';
  const [intent, setIntent] = useState(initialIntent);
  // How the visitor arrived, fixed for the whole visit. The stair calculator on this page logs through it too.
  const [logStep] = useState(() => stepLogger(preselectedProductId ? 'product' : intentParam === 'stairs' ? 'stairs' : 'bare'));

  const changeIntent = (next) => {
    setIntent(next);
    if (typeof window !== 'undefined' && window.gtag) {
      window.gtag('event', 'quote_intent_select', { event_category: 'engagement', event_label: next });
    }
    setTimeout(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const savedProject = (() => {
    if (typeof window === 'undefined') return null;
    try {
      const stored = localStorage.getItem('bbs_quote_project');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.timestamp && Date.now() - parsed.timestamp < 7 * 24 * 60 * 60 * 1000) return parsed;
      }
    } catch {}
    return null;
  })();

  const preselectedSqft = searchParams.get('sqft') || savedProject?.sqft || '';
  const preselectedRemoval = searchParams.get('removal_type') || savedProject?.removal_type || 'none';
  const preselectedBaseboards = searchParams.get('needs_baseboards') === 'true' || savedProject?.needs_baseboards || false;
  const preselectedShoeMoulding = searchParams.get('needs_shoe_moulding') === 'true' || savedProject?.needs_shoe_moulding || false;
  const [resumedQuote, setResumedQuote] = useState(null);

  const [formData, setFormData] = useState({
    square_footage: preselectedSqft,
    product_id: preselectedProductId || '',
    option_sku: searchParams.get('sku') || '', // the width / grade picked on the product page
    removal_type: preselectedRemoval,
    installation_type: 'house',
    hardwood_install_method: 'naildown',
    needs_baseboards: preselectedBaseboards,
    needs_shoe_moulding: preselectedShoeMoulding,
    delivery_preference: 'delivery',
    includes_stairs: false,
    customer_name: '',
    customer_email: '',
    customer_phone: '',
  });

  const [step, setStep] = useState(1);
  const [quote, setQuote] = useState(null);
  const [quoteState, setQuoteState] = useState('idle'); // idle | locked | unlocked
  const [stairTotal, setStairTotal] = useState(0);
  const [leadCaptured, setLeadCaptured] = useState(false);
  const [productSearchOpen, setProductSearchOpen] = useState(false);
  const { user: authUser, isLoadingAuth } = useAuth();
  const { at: tradeAt } = useTradePrices();
  const currentUser = isLoadingAuth ? undefined : (authUser || null);
  const [quoteSavedToAccount, setQuoteSavedToAccount] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const topRef = useRef(null);
  const formRef = useRef(null);
  const calcTrackTimeoutRef = useRef(null);
  // 'Apply to pay monthly' (Dec 2026): the tap tells /api/quotes/financing which saved quote wants
  // financing (note on the quote + Telegram alert), then the link opens Financeit in a new tab.
  // The quote id arrives a moment after unlock; a tap before it does is kept and sent when it lands.
  const savedQuoteIdRef = useRef(null);
  const financingWantedRef = useRef(null);
  const [financingAsked, setFinancingAsked] = useState(false);
  const sendFinancingRequest = (quoteId, amount) => {
    fetch('/api/quotes/financing', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
      body: JSON.stringify({ quoteId, placement: 'quote_calculator', amount }),
    }).catch(() => {});
  };
  const onApplyMonthly = (amount) => {
    setFinancingAsked(true);
    if (savedQuoteIdRef.current) sendFinancingRequest(savedQuoteIdRef.current, amount);
    else financingWantedRef.current = amount;
  };

  useEffect(() => () => clearTimeout(calcTrackTimeoutRef.current), []);

  const { data: products = [], isLoading: productsLoading, error: productsError } = useQuery({
    queryKey: ['calculator-products'],
    queryFn: async () => {
      const res = await fetch('/api/products/calculator');
      if (!res.ok) throw new Error(`Products API ${res.status}`);
      return await res.json();
    },
    staleTime: 5 * 60 * 1000,
    retry: 3,
    retryDelay: 1000,
  });

  const selectedProduct = products.find(p => p.id === formData.product_id);
  const selectedOption = optionTag(quotedOption(selectedProduct, formData.option_sku));

  // ─── Keep the hardwood method valid for the product: herringbone methods only on herringbone floors ───
  useEffect(() => {
    if (!selectedProduct || !isHardwood(selectedProduct)) return;
    const valid = hardwoodMethodFor(selectedProduct, formData.hardwood_install_method);
    if (valid !== formData.hardwood_install_method) setFormData(f => ({ ...f, hardwood_install_method: valid }));
  }, [selectedProduct, formData.hardwood_install_method]);

  // ─── Resume saved quote via magic link ───
  useEffect(() => {
    if (!resumeToken || products.length === 0 || resumedQuote) return;
    fetch(`/api/quotes/resume?token=${encodeURIComponent(resumeToken)}`)
      .then(r => r.json())
      .then(data => {
        if (!data.success || !data.quote) return;
        const q = data.quote;
        setResumedQuote(q);
        const match = products.find(p => p.name === q.product_name);
        setFormData(prev => ({
          ...prev,
          product_id: match?.id || prev.product_id,
          option_sku: match ? (q.option_sku || '') : prev.option_sku,
          square_footage: q.square_footage?.toString() || prev.square_footage,
          removal_type: q.removal_type || prev.removal_type,
          needs_baseboards: q.needs_baseboards ?? prev.needs_baseboards,
          needs_shoe_moulding: q.needs_shoe_moulding ?? prev.needs_shoe_moulding,
        }));
        // Jump to step 2 if product is loaded
        if (match) setStep(2);
        toast.success('Your saved quote has been loaded!');
      })
      .catch(() => {});
  }, [resumeToken, products, resumedQuote]);

  // ─── Auto-set category when product is preselected ───
  useEffect(() => {
    if (selectedProduct && selectedCategory === 'all') {
      const cat = selectedProduct.category?.toLowerCase() || '';
      if (cat.includes('laminate')) setSelectedCategory('laminate');
      else if (cat.includes('vinyl')) setSelectedCategory('vinyl');
      else if (cat.includes('engineered')) setSelectedCategory('engineered_hardwood');
      else if (cat.includes('solid') || cat.includes('hardwood')) setSelectedCategory('solid_hardwood');
    }
  }, [selectedProduct, selectedCategory]);

  // ─── If product is preselected via URL, jump to step 2 ───
  useEffect(() => {
    if (preselectedProductId && products.length > 0 && products.find(p => p.id === preselectedProductId)) {
      setStep(2);
    }
  }, [preselectedProductId, products]);

  // ─── Step events: each step of the flooring wizard, the first time it is on screen ───
  const roomShownRef = useRef(false);
  useEffect(() => {
    if (intent !== 'flooring' || (preselectedProductId && productsLoading)) return;
    if (step === 2) roomShownRef.current = true;
    // A floor picked on its product page: the jump to step 2 (just above) has not landed yet.
    if (step === 1 && preselectedProductId && selectedProduct && !roomShownRef.current) return;
    logStep('flooring', step === 4 ? (quoteState === 'unlocked' ? 'quote' : 'contact') : ['product', 'room', 'addons'][step - 1]);
  }, [intent, step, quoteState, preselectedProductId, productsLoading, selectedProduct, logStep]);

  // ─── Product filtering ───
  const filteredProducts = useMemo(() => {
    const base = products.filter(p => !p.name?.toLowerCase().includes('installation') && !p.name?.toLowerCase().includes('removal'));
    if (selectedCategory === 'all') return base;
    return base.filter(p => matchesCategory(p, selectedCategory));
  }, [products, selectedCategory]);

  const groupedProducts = useMemo(() => {
    if (selectedCategory !== 'all') {
      const label = CATEGORY_FILTERS.find(c => c.key === selectedCategory)?.label || 'Products';
      return [[label, filteredProducts]];
    }
    const groups = { 'Laminate': [], 'Vinyl': [], 'Engineered Hardwood': [], 'Solid Hardwood': [], 'Other': [] };
    filteredProducts.forEach(product => {
      const cat = product.category?.toLowerCase() || '';
      if (cat.includes('laminate')) groups['Laminate'].push(product);
      else if (cat.includes('vinyl')) groups['Vinyl'].push(product);
      else if (cat.includes('engineered')) groups['Engineered Hardwood'].push(product);
      else if (cat.includes('solid') || cat.includes('hardwood')) groups['Solid Hardwood'].push(product);
      else groups['Other'].push(product);
    });
    return Object.entries(groups).filter(([, items]) => items.length > 0);
  }, [filteredProducts, selectedCategory]);

  // ─── Install price helper ───
  const getInstallationPrice = (product) => {
    if (isHardwood(product)) {
      const method = hardwoodMethodFor(product, formData.hardwood_install_method);
      if (method === 'naildown') return 2.25;
      if (method === 'naildown_herringbone') return 3.25;
      if (method === 'glue_nail_herringbone') return 4.25;
      return 3.25;
    }
    if (isVinylOrLaminate(product)) return formData.installation_type === 'house' ? 2.00 : 2.25;
    return 2.50;
  };

  // ─── Auto-save for logged-in users ───
  const autoSaveQuote = (quoteData) => {
    if (!currentUser || !selectedProduct) return;
    setQuoteSavedToAccount(false);
    entities.SavedQuote.create({
      user_email: currentUser.email,
      product_id: selectedProduct.id,
      product_slug: selectedProduct.slug || selectedProduct.id,
      product_name: selectedProduct.name,
      sqft: parseFloat(formData.square_footage),
      material_cost: quoteData.flooringCost,
      installation_cost: quoteData.installationCost,
      removal_cost: quoteData.removalCost,
      baseboard_cost: quoteData.baseboardCost,
      shoe_moulding_cost: quoteData.shoeMouldingCost,
      delivery_cost: quoteData.deliveryCost,
      subtotal: quoteData.subtotal,
      tax: quoteData.tax,
      total_estimate: quoteData.total,
      member_price_total: null,
      removal_type: formData.removal_type,
      needs_baseboards: formData.needs_baseboards,
      needs_shoe_moulding: formData.needs_shoe_moulding,
      status: 'active',
    }).then(() => setQuoteSavedToAccount(true)).catch(() => {});
  };

  // ─── Calculate quote & advance to step 4 ───
  const calculateQuote = () => {
    if (!formData.square_footage || !selectedProduct) {
      toast.error('Please select a product and enter square footage');
      return;
    }

    const sqft = parseFloat(formData.square_footage);
    const linearFeet = sqft / 3;
    const { unit: pricePerSqft, regular: regularPricePerSqft } = getQuotePrice(selectedProduct, tradeAt, formData.option_sku);
    const flooringCost = sqft * pricePerSqft;
    const installationRate = getInstallationPrice(selectedProduct);
    const installationCost = sqft * installationRate;
    const removalRate = REMOVAL_PRICING[formData.removal_type].price;
    const removalCost = sqft * removalRate;
    const baseboardCost = formData.needs_baseboards ? linearFeet * TRIM.baseboard : 0;
    const shoeMouldingCost = formData.needs_shoe_moulding ? linearFeet * TRIM.shoe : 0;
    const deliveryCost = 200;
    const subtotal = flooringCost + installationCost + removalCost + baseboardCost + shoeMouldingCost + deliveryCost;
    const tax = subtotal * 0.13;
    const total = subtotal + tax;

    const displayTotal = Math.max(total, MINIMUM_QUOTE);
    const minimumApplied = total < MINIMUM_QUOTE;
    const newQuote = { flooringCost, installationCost, removalCost, baseboardCost, shoeMouldingCost, deliveryCost, linearFeet, subtotal, tax, total, displayTotal, minimumApplied, pricePerSqft, regularPricePerSqft, option: selectedOption, isMember: currentUser?.role === 'trade' }; // isMember = approved trade account (users.role 'trade'), NOT merely logged in
    setQuote(newQuote);

    clearTimeout(calcTrackTimeoutRef.current);
    calcTrackTimeoutRef.current = setTimeout(() => {
      track('calculator', {
        product_id: selectedProduct?.id,
        product_slug: selectedProduct?.slug || selectedProduct?.id,
        product_name: selectedProduct?.name,
        meta: {
          sqft,
          total: displayTotal,
          material_cost: flooringCost,
          installation_cost: installationCost,
          removal_type: formData.removal_type,
          product_name: selectedProduct?.name,
        },
      });
    }, 1500);

    localStorage.setItem('bbs_quote_project', JSON.stringify({
      sqft: formData.square_footage, removal_type: formData.removal_type,
      needs_baseboards: formData.needs_baseboards, needs_shoe_moulding: formData.needs_shoe_moulding,
      installation_type: formData.installation_type, hardwood_install_method: formData.hardwood_install_method,
      last_total: total.toFixed(2), last_product: selectedProduct?.name, timestamp: Date.now(),
    }));

    // A new calculation is a new quote: the financing tap belongs to the one saved next.
    savedQuoteIdRef.current = null;
    financingWantedRef.current = null;
    setFinancingAsked(false);

    if (currentUser) {
      setLeadCaptured(true);
      setQuoteState('unlocked');
      autoSaveQuote(newQuote);
    } else {
      setQuoteState('locked');
    }

    setStep(4);
    setTimeout(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);

    if (typeof window !== 'undefined' && window.gtag) {
      window.gtag('event', 'calculate_quote', { event_category: 'engagement', event_label: selectedProduct?.name || 'unknown', value: newQuote.displayTotal, currency: 'CAD' });
    }
  };

  // The quote as /api/quotes/send takes it: sent at unlock, and handed to the booking page.
  const buildQuoteData = () => ({
    product_id: selectedProduct.id, product_name: selectedProduct.name,
    square_footage: parseFloat(formData.square_footage), price_per_sqft: quote.pricePerSqft,
    is_member: quote.isMember, removal_type: formData.removal_type, removal_cost: quote.removalCost,
    needs_baseboards: formData.needs_baseboards, baseboard_cost: quote.baseboardCost,
    needs_shoe_moulding: formData.needs_shoe_moulding, shoe_moulding_cost: quote.shoeMouldingCost,
    flooring_cost: quote.flooringCost, installation_cost: quote.installationCost,
    install_method: isHardwood(selectedProduct) ? hardwoodMethodFor(selectedProduct, formData.hardwood_install_method)
      : isVinylOrLaminate(selectedProduct) ? (formData.installation_type === 'house' ? 'floating_house' : 'floating_condo') : null,
    delivery_cost: quote.deliveryCost, subtotal: quote.subtotal, tax: quote.tax, total: quote.total,
    customer_name: formData.customer_name, customer_email: formData.customer_email, customer_phone: formData.customer_phone,
    // The width / grade this price is for. A floor without options sends nothing new.
    ...(quote.option && { option_sku: quote.option.sku, option_label: quote.option.label }),
    // Worked out at a trade price: say so. /api/quotes/send checks it before anyone calls it one.
    ...(quote.regularPricePerSqft != null && { trade_price: { unit: quote.pricePerSqft, regular: quote.regularPricePerSqft } }),
  });

  // ─── Save quote (lead capture) ───
  const saveQuote = async () => {
    if (!quote || !formData.customer_name || !formData.customer_phone || !formData.customer_email) {
      toast.error('Please provide your name, phone number, and email address');
      return;
    }
    if (!validatePhone(formData.customer_phone)) {
      toast.error('Please enter a valid phone number (e.g. 647-428-1111)');
      return;
    }

    const quoteData = buildQuoteData();

    // Show the quote instantly (UX), but DO NOT fire conversions yet.
    setLeadCaptured(true);
    setQuoteState('unlocked');
    if (currentUser) autoSaveQuote(quote);

    // The server route saves the Quote row (admin client) and answers with its id.
    // Lead events fire ONLY on that id: one saved row = one submit_quote, no ghost conversions.
    // (Until Dec 2026 this waited on a browser-side insert that never produced a row: anon has
    // INSERT on quotes but no SELECT, and the helper reads the row back. All 9 months of rows
    // came from the server route. So
    // submit_quote, the Ads conversion, Meta Lead and quote_saved were silent from Aug 9 2026.)
    try {
      const res = await fetch('/api/quotes/send', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quote: quoteData, is_member: quoteData.is_member }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || 'Quote send failed');
      if (data.quoteId) {
        savedQuoteIdRef.current = data.quoteId;
        if (financingWantedRef.current) {
          sendFinancingRequest(data.quoteId, financingWantedRef.current);
          financingWantedRef.current = null;
        }
        Analytics.trackQuoteSubmit(selectedProduct?.name || 'unknown', quoteData.total, 'CAD');
        if (typeof window !== 'undefined' && typeof window.fbq === 'function') {
          window.fbq('track', 'Lead', { content_name: selectedProduct?.name || 'unknown', value: quote.displayTotal, currency: 'CAD' });
        }
        track('quote_saved', {
          product_id: selectedProduct?.id,
          product_slug: selectedProduct?.slug || selectedProduct?.id,
          product_name: selectedProduct?.name,
          meta: { total: quote.total, sqft: parseFloat(formData.square_footage) },
        });
        logStep('flooring', 'saved');
      }
      if (data.emailSent === false) toast.success('Quote saved. We\'ll follow up with you.');
      else toast.success('Quote sent! We\'ll follow up with you. Check your email for details.');
    } catch (error) {
      console.error('Error sending quote:', error);
      toast.error('Your quote is on screen, but we could not send it. Call or text (647) 428-1111 and we will.');
    }
  };

  // ─── Navigation helpers ───
  const goNext = () => {
    if (step === 1 && !selectedProduct) { toast.error('Please select a flooring product'); return; }
    if (step === 2 && !formData.square_footage) { toast.error('Please enter your square footage'); return; }
    if (step === 3) { calculateQuote(); return; }
    setStep(s => Math.min(s + 1, 4));
    setTimeout(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  const goBack = () => {
    setStep(s => Math.max(s - 1, 1));
    setTimeout(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const buildCategoryUrl = (product) => {
    const route = getCategoryRoute(product);
    if (!route || !quote) return null;
    const params = new URLSearchParams({ from: 'calculator', total: quote.displayTotal.toFixed(2), sqft: formData.square_footage, product: product.name });
    return createPageUrl(route.page) + '?' + params.toString();
  };

  // The total the shopper sees (stair estimate included when they added one) and its monthly figure.
  // Rendered only inside the unlocked quote: the monthly figure would give the total away.
  const shownTotal = quote ? quote.displayTotal + (formData.includes_stairs ? stairTotal : 0) : 0;
  const monthlyFigure = quote ? getMonthlyPayment(shownTotal) : null;

  // ─── Render ───
  return (
    <div ref={topRef} data-floor-arrival={intent === 'flooring' && ((selectedProduct && step > 1) || (preselectedProductId && productsLoading)) ? '' : undefined}
      className="flex min-w-0 scroll-mt-[calc(var(--header-h)+12px)] flex-col text-ink">

      {/* Resumed quote banner */}
      {resumedQuote && (
        <div className="mb-6 bg-band border border-line rounded-info px-4 py-3 flex items-start gap-3">
          <ClipboardList className="shrink-0 text-ink" aria-hidden />
          <div className="text-note text-link">
            <span className="font-semibold">Welcome back!</span> Your saved quote for <strong>{resumedQuote.product_name}</strong> ({resumedQuote.square_footage} sq ft) has been loaded.
            {' '}Adjust the details and recalculate, or{' '}
            <a href="/free-measurement" className="font-semibold underline underline-offset-2 hover:text-link">book your free measurement →</a>
          </div>
        </div>
      )}

      {/* Intent chooser — turns the site-wide Instant Quote into "quote for anything" */}
      <IntentChooser intent={intent} onChange={changeIntent} />

      {/* ═══════════ STAIRS INTENT ═══════════ */}
      {intent === 'stairs' && (
        <Card className="rounded-info border-line shadow-none max-sm:border-0 text-ink">
          <CardContent className="p-0 sm:p-4">
            <div className="mb-5">
              <h2 className="font-display text-[22px] leading-tight font-bold text-ink mb-1 flex items-center gap-2"><Footprints className="w-5 h-5 text-link" /> Stair Renovation Quote</h2>
              <p className="text-note text-second">Configure your staircase, then add your contact details to see the estimate. No flooring purchase required.</p>
            </div>
            <StairCalculatorWidget storefront logStep={logStep} />
          </CardContent>
        </Card>
      )}

      {/* ═══════════ REMOVAL INTENT ═══════════ */}
      {intent === 'removal' && (
        <Card className="rounded-info border-line shadow-none max-sm:border-0 text-ink">
          <CardContent className="p-0 sm:p-4">
            <div className="mb-5">
              <h2 className="font-display text-[22px] leading-tight font-bold text-ink mb-1 flex items-center gap-2"><Trash2 className="w-5 h-5 text-link" /> Floor Removal Quote</h2>
              <p className="text-note text-second">Get an instant removal estimate — no flooring purchase required.</p>
            </div>
            <RemovalIntentPanel />
          </CardContent>
        </Card>
      )}

      {/* ═══════════ FLOORING INTENT (original 4-step flow, untouched) ═══════════ */}
      {intent === 'flooring' && (<>
      {/* Step indicator */}
      {productsLoading && preselectedProductId ? (
        <div role="status" className="min-h-32 animate-pulse rounded-info bg-band p-4 text-second">Loading products…</div>
      ) : (<>
      <StepBar current={step} labels={STEPS.map(s => s.label)} />
      {selectedProduct && (
        <div className="mb-3">
          <FloorSummary product={selectedProduct} option={(step === 4 && quote ? quote.option : selectedOption)?.label} sqft={formData.square_footage}
            showPrice={step < 4 || quoteState === 'unlocked'}
            price={step === 4 && quote ? { unit: quote.pricePerSqft, regular: quote.regularPricePerSqft } : getQuotePrice(selectedProduct, tradeAt, formData.option_sku)} />
        </div>
      )}

      {/* ═══════════ STEP 1: Choose Product ═══════════ */}
      {step === 1 && (
        <Card className="rounded-info border-line shadow-none max-sm:border-0 text-ink">
          <CardContent className="p-0 sm:p-5 space-y-2.5 sm:space-y-4">
            <div>
              <h2 className="font-display text-[22px] leading-tight font-bold text-ink mb-1">Choose Your Flooring</h2>
              <p className="text-note text-second">Select the product you&apos;re interested in. Not sure? Browse our categories first.</p>
            </div>

            {/* Category Filter Pills */}
            <div>
              <Label className="mb-2 block text-label font-semibold text-second uppercase tracking-wider">Flooring Type</Label>
              <div className="flex flex-wrap gap-2">
                {CATEGORY_FILTERS.map((cat) => (
                  <button key={cat.key} type="button"
                    onClick={() => {
                      setSelectedCategory(cat.key);
                      if (cat.key !== 'all' && selectedProduct && !matchesCategory(selectedProduct, cat.key)) {
                        setFormData(f => ({ ...f, product_id: '', option_sku: '' }));
                      }
                    }}
                    className={`min-h-tap px-3 py-2 rounded-button text-note font-semibold transition-colors ${
                      selectedCategory === cat.key
                        ? 'bg-ink text-page'
                        : 'bg-band text-ink hover:ring-1 hover:ring-ink'
                    }`}
                  >{cat.label}</button>
                ))}
              </div>
            </div>

            {/* Product Picker */}
            <div>
              <Label className="mb-1.5 block">Select Flooring Product *</Label>
              <Popover open={productSearchOpen} onOpenChange={setProductSearchOpen}>
                <PopoverTrigger asChild>
                  <Button kind="second" role="combobox" aria-expanded={productSearchOpen} className="w-full !justify-between !whitespace-normal !h-auto min-h-action py-2">
                    <span className="block min-w-0 text-left">
                      {formData.product_id
                        ? products.find(p => p.id === formData.product_id)?.name
                        : productsLoading ? 'Loading products…' : productsError ? 'Error loading products' : 'Search or browse products…'}
                    </span>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-32px)] flex flex-col overflow-hidden p-0" align="start"
                  style={{ maxHeight: 'min(60vh, var(--radix-popover-content-available-height))' }}>
                  {/* The search field keeps its height, the results take what is left and scroll. */}
                  <Command className="min-h-0">
                    <CommandInput className="min-h-action text-base" placeholder="Search products…" />
                    <CommandEmpty>{productsLoading ? 'Loading…' : productsError ? 'Failed to load products.' : 'No product found.'}</CommandEmpty>
                    <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
                      {groupedProducts.map(([groupName, groupProducts]) => (
                        <CommandGroup key={groupName} heading={groupName}>
                          {groupProducts.map(product => {
                            const price = getQuotePrice(product, tradeAt);
                            return (
                            <CommandItem key={product.id} value={product.name}
                              onSelect={() => { setFormData(f => ({ ...f, product_id: product.id, option_sku: '' })); setProductSearchOpen(false); }}>
                              <Check className={`mr-2 h-4 w-4 ${formData.product_id === product.id ? 'opacity-100' : 'opacity-0'}`} />
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                {product.image_url && (
                                  <div className="w-8 h-8 rounded overflow-hidden flex-shrink-0 bg-band">
                                    <img src={getImageUrl(product.image_url)} alt="" className="w-full h-full object-cover" loading="lazy" />
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="font-medium break-words">{product.name}</div>
                                  <div className="text-label text-second">C${price.unit.toFixed(2)}/sqft{product.brand && ` · ${product.brand}`}</div>
                                  {price.regular != null && <TradePriceNote regular={price.regular} />}
                                </div>
                              </div>
                            </CommandItem>
                            );
                          })}
                        </CommandGroup>
                      ))}
                    </div>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            {/* Next button */}
            <Button kind="purchase" onClick={goNext} disabled={!selectedProduct} className="w-full max-sm:!px-2 !whitespace-normal !h-auto min-h-action py-2">
              Continue to Room Details <ArrowRight className="w-4 h-4" />
            </Button>
          </CardContent>
        </Card>
      )}

      {/* ═══════════ STEP 2: Room Details ═══════════ */}
      {step === 2 && (
        <Card className="rounded-info border-line shadow-none max-sm:border-0 text-ink">
          <CardContent className="p-0 sm:p-5 space-y-2.5 sm:space-y-4">
            <div>
              <h2 className="font-display text-[22px] leading-tight font-bold text-ink mb-1">Room Details</h2>
              <p className="text-note text-second">Tell us the size and how you&apos;d like it installed.</p>
            </div>

            {/* Square Footage */}
            <div>
              <Label htmlFor="quote-sqft" className="mb-1.5 block">Square Footage *</Label>
              {/* Quick-estimate presets — most flooring jobs cluster around these common room/home sizes.
                  Reduces the #1 friction point (guessing sqft); a tap prefills, then they can fine-tune. */}
              <div className="grid grid-cols-5 gap-1 mb-2 sm:gap-2">
                {[250, 500, 750, 1000, 1500].map((sf) => {
                  const active = String(formData.square_footage) === String(sf);
                  return (
                    <button key={sf} type="button"
                      onClick={() => {
                        setFormData(f => ({ ...f, square_footage: String(sf) }));
                        if (typeof window !== 'undefined' && window.gtag) {
                          window.gtag('event', 'sqft_quick_select', { event_category: 'engagement', event_label: String(sf) });
                        }
                      }}
                      aria-pressed={active}
                      className={`min-h-tap rounded-button px-1 text-label font-semibold transition-colors sm:text-note ${
                        active
                          ? 'bg-ink text-page'
                          : 'bg-band text-ink hover:ring-1 hover:ring-ink'
                      }`}>
                      {sf.toLocaleString()} sqft
                    </button>
                  );
                })}
              </div>
              <Input type="number" placeholder="or enter exact — e.g. 500" id="quote-sqft" className="h-action rounded-button border-second text-base md:text-base"
                value={formData.square_footage} min="1" max="50000"
                onChange={(e) => setFormData(f => ({ ...f, square_footage: e.target.value }))} />
            </div>

            {/* Installation Type — Vinyl/Laminate */}
            {selectedProduct && isVinylOrLaminate(selectedProduct) && (
              <div>
                <Label className="mb-1.5 block">Installation Location</Label>
                <Select value={formData.installation_type} onValueChange={(v) => setFormData(f => ({ ...f, installation_type: v }))}>
                  <SelectTrigger className="min-h-action h-auto rounded-button border-second whitespace-normal text-left text-base [&>span]:line-clamp-none"><SelectValue /></SelectTrigger>
                  <SelectContent className="max-w-[calc(100vw-32px)]">
                    <SelectItem className="min-h-tap" value="house">House (C$2.00/sqft)</SelectItem>
                    <SelectItem className="min-h-tap" value="condo">Condo (C$2.25/sqft)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Installation Method — Hardwood */}
            {selectedProduct && isHardwood(selectedProduct) && (
              <div>
                <Label className="mb-1.5 block">Installation Method</Label>
                <Select value={hardwoodMethodFor(selectedProduct, formData.hardwood_install_method)} onValueChange={(v) => setFormData(f => ({ ...f, hardwood_install_method: v }))}>
                  <SelectTrigger className="min-h-action h-auto rounded-button border-second whitespace-normal text-left text-base [&>span]:line-clamp-none"><SelectValue /></SelectTrigger>
                  <SelectContent className="max-w-[calc(100vw-32px)]">
                    {isPatternFloor(selectedProduct) ? (
                      <>
                        <SelectItem className="min-h-tap" value="naildown_herringbone">Herringbone — Nail Only (C$3.25/sqft — 6½″ & under)</SelectItem>
                        <SelectItem className="min-h-tap" value="glue_nail_herringbone">Glue + Nail — Herringbone (C$4.25/sqft)</SelectItem>
                      </>
                    ) : (
                      <>
                        <SelectItem className="min-h-tap" value="naildown">Nail Down (C$2.25/sqft — 6½″ & under)</SelectItem>
                        <SelectItem className="min-h-tap" value="glue_nail">Glue + Nail (C$3.25/sqft)</SelectItem>
                      </>
                    )}
                  </SelectContent>
                </Select>
                {selectedProduct.name?.toLowerCase().includes('engineered') && (
                  <p className="text-label text-link mt-2"><strong>Note:</strong> Nail-down for planks 6½″ and under. Wider planks require Glue + Nail.</p>
                )}
              </div>
            )}

            {/* Nav buttons */}
            <div className="flex flex-wrap gap-2 sm:pt-1">
              <Button kind="second" onClick={goBack} className="max-sm:!px-2"><ArrowLeft className="w-4 h-4" /> Back</Button>
              <Button kind="purchase" onClick={goNext} disabled={!formData.square_footage} className="flex-1 max-sm:!px-2 !whitespace-normal !h-auto min-h-action py-2">
                Continue to Add-Ons <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
            <div>
              <p className="text-label text-second"><Link href="/planner" className="inline-flex min-h-tap items-center font-semibold text-link hover:underline">Several rooms? Use the Project Planner →</Link></p>
              <p className="text-label text-second">Not sure? Tap a size above, or multiply room length × width in feet. We&apos;ll measure for free!</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ═══════════ STEP 3: Add-Ons ═══════════ */}
      {step === 3 && (
        <Card className="rounded-info border-line shadow-none max-sm:border-0 text-ink">
          <CardContent className="p-0 sm:p-5 space-y-2.5 sm:space-y-4">
            <div>
              <h2 className="font-display text-[22px] leading-tight font-bold text-ink mb-1">Add-Ons & Extras</h2>
              <p className="text-label sm:text-note text-second">Customize your project — removal, baseboards, and more.</p>
            </div>

            {/* Removal Type */}
            <div>
              <Label className="mb-1.5 block">Existing Flooring Removal</Label>
              <Select value={formData.removal_type} onValueChange={(v) => setFormData(f => ({ ...f, removal_type: v }))}>
                <SelectTrigger className="min-h-action h-auto rounded-button border-second whitespace-normal text-left text-base [&>span]:line-clamp-none"><SelectValue /></SelectTrigger>
                <SelectContent className="max-w-[calc(100vw-32px)]">
                  {Object.entries(REMOVAL_PRICING).map(([key, { label, price }]) => (
                    <SelectItem className="min-h-tap" key={key} value={key}>{label}{price > 0 && ` (+C$${price.toFixed(2)}/sqft)`}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Baseboards */}
            <div className="flex items-start space-x-3">
              <Checkbox className="mt-1 size-6 rounded-card border-ink data-[state=checked]:bg-ink" id="baseboards" checked={formData.needs_baseboards}
                onCheckedChange={(checked) => setFormData(f => ({ ...f, needs_baseboards: checked }))} />
              <div className="relative grid min-h-tap gap-1 leading-none">
                <label htmlFor="baseboards" className="text-note font-semibold cursor-pointer after:absolute after:inset-0">Add Baseboards</label>
                <p className="text-label text-second">5&quot; standard baseboard — C{money(TRIM.baseboard)}/linear foot (material + install)</p>
                <p className="text-label text-second italic">Style upgrades available upon consultation</p>
              </div>
            </div>

            {/* Shoe Moulding */}
            <div className="flex items-start space-x-3">
              <Checkbox className="mt-1 size-6 rounded-card border-ink data-[state=checked]:bg-ink" id="moulding" checked={formData.needs_shoe_moulding}
                onCheckedChange={(checked) => setFormData(f => ({ ...f, needs_shoe_moulding: checked }))} />
              <div className="relative grid min-h-tap gap-1 leading-none">
                <label htmlFor="moulding" className="text-note font-semibold cursor-pointer after:absolute after:inset-0">Add Shoe Moulding</label>
                <p className="text-label text-second">Standard shoe moulding — C{money(TRIM.shoe)}/linear foot (material + install)</p>
              </div>
            </div>

            {/* Stairs checkbox */}
            <div className="space-y-3">
              <div className="flex items-start space-x-3">
                <Checkbox className="mt-1 size-6 rounded-card border-ink data-[state=checked]:bg-ink" id="stairs" checked={formData.includes_stairs}
                  onCheckedChange={(checked) => setFormData(f => ({ ...f, includes_stairs: checked }))} />
                <div className="relative grid min-h-tap gap-1 leading-none">
                  <label htmlFor="stairs" className="text-note font-semibold cursor-pointer after:absolute after:inset-0 flex items-center gap-1.5">
                    <Footprints className="w-4 h-4 text-second" /> My project includes stairs
                  </label>
                  <p className="text-label text-second">Configure your staircase below</p>
                </div>
              </div>
              {formData.includes_stairs && (
                <div className="border border-line rounded-info overflow-hidden">
                  <div className="bg-band px-4 py-2 border-b border-line">
                    <p className="text-label font-semibold text-link"><Calculator className="inline size-4" aria-hidden /> Stair Cost Estimator — configure your staircase below</p>
                  </div>
                  <div className="p-1 sm:p-4">
                    <StairCalculatorWidget storefront logStep={logStep} embedded={true} onTotalChange={setStairTotal} />
                  </div>
                </div>
              )}
            </div>

            {/* Delivery Note */}
            <div className="bg-band border border-line rounded-card p-2 sm:p-4">
              <div className="flex items-start gap-2">
                <Info className="w-5 h-5 text-link flex-shrink-0 mt-0.5" />
                <div className="text-note text-ink">
                  <p className="font-medium mb-0.5">Delivery: C$200</p>
                  <p className="text-label text-second">Materials delivered inside your home 48 hours prior to installation.</p>
                </div>
              </div>
            </div>

            {/* Nav buttons */}
            <div className="flex flex-wrap gap-2 sm:pt-1">
              <Button kind="second" onClick={goBack} className="max-sm:!px-2"><ArrowLeft className="w-4 h-4" /> Back</Button>
              <Button kind="purchase" onClick={goNext} className="flex-1 max-sm:!px-2 !whitespace-normal !h-auto min-h-action py-2">
                {leadCaptured ? 'Recalculate' : 'Get My Free Quote'} <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ═══════════ STEP 4: Quote Display ═══════════ */}
      {step === 4 && quote && (
        <div className="space-y-6">
          {/* ─── Locked state: lead capture ─── */}
          {quoteState === 'locked' && (
            <Card className="rounded-info border-line shadow-none max-sm:border-0 text-ink overflow-hidden">
              <CardContent className="p-0 sm:p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-6 h-6 text-good" />
                  <div>
                    <h2 className="font-display text-[22px] leading-tight font-bold text-ink">Your Quote is Ready!</h2>
                  </div>
                </div>

                {/* Blurred price preview */}
                <div className="relative rounded-card border border-line overflow-hidden">
                  <div className="p-2 space-y-1 blur-sm select-none pointer-events-none">
                    <div className="flex justify-between text-note"><span className="text-second">Flooring Material</span><span className="font-medium">C$████</span></div>
                    <div className="flex justify-between text-note"><span className="text-second">Installation</span><span className="font-medium">C$████</span></div>
                    <div className="flex justify-between text-note font-semibold border-t pt-1"><span>Total (incl. HST)</span><span className="text-link text-xl">C$██████</span></div>
                  </div>
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-page/70 backdrop-blur-[2px]">
                    <Lock className="w-5 h-5 text-ink mb-1" />
                    <p className="text-note font-semibold text-ink">Enter your info to unlock</p>
                  </div>
                </div>

                {/* Unlock form */}
                <div className="space-y-3">
                  <p className="text-note font-medium text-ink">We&apos;ll email you the full breakdown:</p>
                  <Input aria-label="Your Name *" className="h-action rounded-button border-second md:text-base" placeholder="Your Name *" value={formData.customer_name} onChange={(e) => setFormData(f => ({ ...f, customer_name: e.target.value }))} />
                  <Input type="tel" aria-label="Phone Number *" className="h-action rounded-button border-second md:text-base" placeholder="Phone Number *" value={formData.customer_phone} onChange={(e) => setFormData(f => ({ ...f, customer_phone: e.target.value }))} />
                  <Input type="email" aria-label="Email Address *" className="h-action rounded-button border-second md:text-base" placeholder="Email Address *" value={formData.customer_email} onChange={(e) => setFormData(f => ({ ...f, customer_email: e.target.value }))} />
                  <Button kind="purchase" onClick={saveQuote}
                    disabled={!formData.customer_name || !formData.customer_phone || !formData.customer_email}
                    className="w-full">
                    <Lock className="w-4 h-4 mr-2" /> Unlock My Quote
                  </Button>
                  <p className="text-label text-second text-center">No spam. We&apos;ll only contact you about your quote.</p>
                </div>

                <Button kind="second" onClick={() => setStep(3)} className="w-full">
                  <ArrowLeft className="w-4 h-4 mr-2" /> Adjust Details
                </Button>
              </CardContent>
            </Card>
          )}

          {/* ─── Unlocked state: full quote ─── */}
          {quoteState === 'unlocked' && (
            <Card className="rounded-info border-line shadow-none text-ink overflow-hidden">
              <div className="bg-band border-b border-line p-5 md:px-8 md:py-6">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-good flex-shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <h2 className="font-display text-[22px] leading-tight font-bold text-ink">Your Estimated Quote</h2>
                  </div>
                </div>
              </div>
              <CardContent className="p-3 sm:p-5 space-y-4 tabular-nums">
                {/* Cost breakdown */}
                <div className="space-y-2">
                  <div className="flex justify-between gap-2 text-note"><span className="text-second">Material Cost</span><span className="font-medium">C${quote.flooringCost.toFixed(2)}</span></div>
                  <div className="flex justify-between gap-2 text-note"><span className="text-second">Installation</span><span className="font-medium">C${quote.installationCost.toFixed(2)}</span></div>
                  {quote.removalCost > 0 && <div className="flex justify-between gap-2 text-note"><span className="text-second">Flooring Removal</span><span className="font-medium">C${quote.removalCost.toFixed(2)}</span></div>}
                  {quote.baseboardCost > 0 && <div className="flex justify-between gap-2 text-note"><span className="text-second">Baseboards ({quote.linearFeet.toFixed(0)} lin ft)</span><span className="font-medium">C${quote.baseboardCost.toFixed(2)}</span></div>}
                  {quote.shoeMouldingCost > 0 && <div className="flex justify-between gap-2 text-note"><span className="text-second">Shoe Moulding ({quote.linearFeet.toFixed(0)} lin ft)</span><span className="font-medium">C${quote.shoeMouldingCost.toFixed(2)}</span></div>}
                  <div className="flex justify-between gap-2 text-note"><span className="text-second">Delivery</span><span className="font-medium">C${quote.deliveryCost.toFixed(2)}</span></div>
                  {formData.includes_stairs && stairTotal > 0 && (
                    <div className="flex justify-between gap-2 text-note"><span className="text-second flex items-center gap-1"><Footprints className="w-3.5 h-3.5" /> Stair Renovation (est.)</span><span className="font-medium">~C${stairTotal.toLocaleString()}</span></div>
                  )}
                  <div className="flex justify-between gap-2 text-note text-second"><span>HST (13%)</span><span>C${quote.tax.toFixed(2)}</span></div>
                </div>

                {/* Total */}
                <div className="border-t-2 border-line pt-3">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <span className="text-base font-bold text-ink">Estimated Total</span>
                    <span className="text-2xl font-bold text-ink">C${shownTotal.toLocaleString('en-CA', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
                  </div>
                  {monthlyFigure && (
                    <p data-fin-line="quote_total" className="text-right text-note text-second mt-0.5">
                      or about <span className="font-bold text-link">C${monthlyFigure} a month</span> with financing
                    </p>
                  )}
                  {quote.minimumApplied && (
                    <p className="text-label text-second mt-1">* $500 minimum project charge applies</p>
                  )}
                  {/* Negotiation closer: push the call before they book, so it stays above the CTAs */}
                  <div className="mt-3 rounded-card border border-line bg-band px-3 py-2.5">
                    <p className="text-note font-semibold text-ink leading-snug">
                      <Tag className="inline size-4" aria-hidden /> This is our everyday price. Have a written quote on a job this size? Call us. We work hard to beat it.
                    </p>
                    <a href="tel:6474281111" className="mt-2 inline-flex min-h-action items-center gap-1.5 rounded-button border-button border-ink bg-page px-2 text-note font-bold text-ink hover:bg-band">
                      <Phone className="inline size-4" aria-hidden /> Call (647) 428-1111 for your rate
                    </a>
                  </div>

                  {/* CTAs */}
                  <div className="flex flex-col-reverse sm:flex-row gap-2 pt-3">
                    <Button kind="second" className="sm:flex-1" onClick={() => setStep(1)}>Start Over</Button>
                    <Button kind="purchase" className="!whitespace-normal min-h-action !h-auto py-2 sm:flex-1"
                      onClick={() => {
                        // The trade price is already in this total: the booking page posts the quote on to
                        // /api/quotes/send, which checks it and tells the shop. No is_member: that check
                        // reads the session. Contact details never go in the address (lib/quote-handoff.js).
                        window.location.href = quoteBookingHref(createPageUrl('QuoteBooking'), {
                          quote: { ...buildQuoteData(), is_member: undefined }, quoteId: savedQuoteIdRef.current, estimate: quote.displayTotal,
                        });
                      }}>
                      Book Free Measurement <ArrowRight className="w-4 h-4 ml-1" />
                    </Button>
                  </div>
                </div>

                {/* Stairs note */}
                {formData.includes_stairs && stairTotal > 0 && (
                  <div className="bg-band border border-line rounded-card px-4 py-3 text-note text-link flex items-start gap-2">
                    <Footprints className="w-4 h-4 mt-0.5 flex-shrink-0" />
                    <span><strong>Stair estimate:</strong> ~C${stairTotal.toLocaleString()} added from your stair calculator configuration. Final price confirmed at free in-home measurement.</span>
                  </div>
                )}

                {/* Financing */}
                {monthlyFigure && (
                  <div data-fin-box="quote_calculator" className="bg-band border border-line rounded-info p-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div>
                        <p className="text-label font-semibold text-link mb-0.5"><CreditCard className="inline size-4" aria-hidden /> Pay monthly instead</p>
                        <p className="text-2xl font-extrabold text-link">About C${monthlyFigure}<span className="text-note font-semibold text-second">/mo</span></p>
                        <p className="text-label text-link mt-0.5">With Financeit, on approved credit</p>
                      </div>
                      <a href={FINANCEIT_LINKS.freeProgram} data-fin-placement="quote_calculator" data-fin-amount={shownTotal.toFixed(2)} target="_blank" rel="noopener noreferrer"
                        onClick={() => onApplyMonthly(shownTotal)}
                        className="shrink-0 text-center bg-ink hover:bg-ink text-page text-note font-bold px-4 py-3 rounded-card transition-colors whitespace-nowrap">
                        Apply to pay monthly →
                      </a>
                    </div>
                    {financingAsked ? (
                      <p data-fin-asked="1" className="text-label font-medium text-link mt-3">
                        The Financeit application opened in a new tab. Stuck on it? Call or text (647) 428-1111 and we&apos;ll walk you through it.
                      </p>
                    ) : (
                      <p className="text-label leading-snug text-link mt-3">
                        The monthly figure uses {(FINANCEIT_RATE * 100).toFixed(2)}% over the longest amortization Financeit offers, admin fee included. Financeit sets your rate when you apply. Open loan: pay it off any time with no penalty.
                      </p>
                    )}
                  </div>
                )}

                {/* Browse category */}
                {getCategoryRoute(selectedProduct) && (
                  <Link href={buildCategoryUrl(selectedProduct)}
                    onClick={() => { if (typeof window !== 'undefined' && window.gtag) { window.gtag('event', 'browse_category', { event_category: 'engagement', event_label: getCategoryRoute(selectedProduct).label, quote_total: quote.displayTotal.toFixed(2), square_footage: formData.square_footage }); } }}
                    className="block">
                    <Button kind="second" className="w-full !h-auto min-h-action !whitespace-normal py-2">
                      Browse {getCategoryRoute(selectedProduct).label} Flooring <ArrowRight className="w-4 h-4" />
                    </Button>
                  </Link>
                )}

                {/* Saved to account */}
                {currentUser && quoteSavedToAccount && (
                  <div className="flex items-center gap-2 text-good bg-band border border-line rounded-card px-3 py-2 text-note">
                    <BookmarkCheck className="w-4 h-4 flex-shrink-0" />
                    <span>Quote saved to your <Link href="/account" className="font-semibold underline underline-offset-2 hover:text-good">account</Link>.</span>
                  </div>
                )}

                {/* Guest sign-up */}
                {!currentUser && (
                  <div className="bg-band border border-line rounded-card px-4 py-3 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                    <div className="flex-1 text-note text-second"><span className="font-semibold text-ink">Create a free account</span> to save this quote and pick up right where you left off.</div>
                    <a href="/verify-email"
                      onClick={(e) => {
                        e.preventDefault();
                        localStorage.setItem('bbs_pending_quote', JSON.stringify({
                          product_id: selectedProduct?.id, product_slug: selectedProduct?.slug || selectedProduct?.id,
                          product_name: selectedProduct?.name, sqft: parseFloat(formData.square_footage),
                          material_cost: quote.flooringCost, installation_cost: quote.installationCost,
                          removal_cost: quote.removalCost, baseboard_cost: quote.baseboardCost,
                          shoe_moulding_cost: quote.shoeMouldingCost, delivery_cost: quote.deliveryCost,
                          subtotal: quote.subtotal, tax: quote.tax, total_estimate: quote.total,
                          removal_type: formData.removal_type, needs_baseboards: formData.needs_baseboards, needs_shoe_moulding: formData.needs_shoe_moulding,
                        }));
                        window.location.href = '/verify-email';
                      }}
                      className="min-h-tap flex-shrink-0 bg-ink hover:bg-ink text-page text-note font-semibold px-4 py-2 rounded-card transition-colors">
                      Sign Up Free
                    </a>
                  </div>
                )}

                {/* Email confirmation */}
                {!currentUser && formData.customer_email && (
                  <div className="flex items-center text-label text-second pt-1">
                    <span><Mail className="inline size-4" aria-hidden /> A copy has been sent to <strong>{formData.customer_email}</strong></span>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Adjust Details button (always visible on step 4) */}
          {quoteState === 'unlocked' && (
            <Button kind="second" onClick={() => setStep(3)} className="w-full">
              <ArrowLeft className="w-4 h-4 mr-2" /> Adjust Details & Recalculate
            </Button>
          )}
        </div>
      )}
      </>)}
      </>)}

    </div>
  );
}
