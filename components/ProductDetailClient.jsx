'use client';

import { activePromo, variantPromoPrice, promoFromPrice, formatPromoUntil, variantOptionLabel, defaultVariant } from '@/lib/promo-price';
import React, { useState, useMemo, useEffect, useRef, useCallback, Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { entities } from '@/lib/base44-compat';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ShoppingCart, Check, Star, ChevronRight, MessageSquare, Store } from 'lucide-react';
import VariantSelector from '@/components/VariantSelector';
import SaveButton from '@/components/SaveButton';
import { toast } from 'sonner';
import ProductCard from '@/components/ProductCard';
import FAQSection from '@/components/FAQSection';
import StickyAddToCart from '@/components/StickyAddToCart';
import Breadcrumbs from '@/components/Breadcrumbs';
import { getProductBreadcrumbs } from '@/lib/breadcrumbs';
import { GOOGLE_REVIEW_STATS } from '@/data/googleReviews';
// Product schema is emitted by the server component (app/products/[slug]/page.jsx)
// to avoid duplicate JSON-LD and to include childVariants data.
import { Analytics } from '@/components/analytics';
import RecentlyViewed, { recordProductView } from '@/components/RecentlyViewed';
import TransitionPieces from '@/components/TransitionPieces';
import AccessoryBox from '@/components/AccessoryBox';
import SqftCalculator from '@/components/SqftCalculator';
import ProductImageGallery from '@/components/ProductImageGallery';
import RequestQuoteBox from '@/components/RequestQuoteBox';
import SampleTrapModal from '@/components/SampleTrapModal';
import TrustStrip from '@/components/TrustStrip';
import CollectionSiblings from '@/components/CollectionSiblings';
import ColourAcrossCollections from '@/components/ColourAcrossCollections';
import DocumentsDownloads from '@/components/DocumentsDownloads';
import { useAuth } from '@/lib/auth-context';
import { priceOrderLine } from '@/lib/order-line-price';
import { track } from '@/lib/track';
import { usePdpProduct, trackPdpTap } from '@/lib/pdp-contact';
import { hasRealImage } from '@/lib/imagePlaceholder';
import { getBrandAlias, brandDisplayLabel, brandSpecValue } from '@/lib/brandAliases';
import { lotLabel } from '@/lib/lot';
import { PHONE_DISPLAY, callUrl, smsUrl } from '@/lib/contact';
import { getMonthlyPayment, PAY_MONTHLY_MIN } from '@/lib/financing';
import { veneerSpecValue, is3mmPlus, VENEER_CHIP } from '@/lib/veneer';
import { isClickEngineered, optionIsClick, CLICK_CHIP } from '@/lib/clickFloor';
import { underpadMode } from '@/lib/installKit';

/* ── FAST_PICKUP_BRANDS — warehouse-stocked brands with quick turnaround ── */
const FAST_PICKUP_BRANDS = ['wickham', 'appalachian', 'northernest', 'sherwood', 'vidar', 'twelve oaks', 'falcon', 'infiniti'];

export default function ProductDetailClient({ slug, initialProduct = null, initialSiblings = [], initialColourMatches = [], suppliesCatalog = null, documents = [] }) {
  const router = useRouter();
  const { user: currentUser, isLoadingAuth } = useAuth();
  const authResolved = !isLoadingAuth;

  // Restore after hydration only. Never share a room size across floors or visits.
  const sqftKey = `bbs_pdp_sqft:${slug}`;
  const [sqftNeeded, setSqft] = useState('');
  const [readySlug, setReadySlug] = useState(null);
  useEffect(() => {
    try { setSqft(sessionStorage.getItem(sqftKey) || ''); } catch { setSqft(''); }
    setReadySlug(slug);
  }, [slug, sqftKey]);
  const setSqftNeeded = useCallback((value) => {
    setSqft(value);
    try {
      if (value) sessionStorage.setItem(sqftKey, value);
      else sessionStorage.removeItem(sqftKey);
    } catch { /* Storage blocked: the field still works. */ }
  }, [sqftKey]);
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [sampleModalOpen, setSampleModalOpen] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState(null);
  // Starts on the option VariantSelector settles on with no URL params, so the server HTML
  // (where the selector itself cannot render) already shows that option's price and buy box.
  const [selectedJsonVariant, setSelectedJsonVariant] = useState(() => (initialProduct?.has_variants ? defaultVariant(initialProduct) : null));
  // Oct 15 2026 — post-add upsell: the Install Kit stays collapsed until the
  // floor is in the cart (one decision at a time), then opens sized to the sqft
  // that was just added. kitOpenSignal bumps once per successful add.
  const [kitOpenSignal, setKitOpenSignal] = useState(0);
  const [addedSqft, setAddedSqft] = useState(null);
  // Start visible: on mobile the buy/quote box loads below the fold, so the sticky
  // CTA should be present from first paint. The observer then hides it only while the
  // purchase button is actually on screen. Prevents a brief no-CTA flash on PDP load.
  const [stickyCartVisible, setStickyCartVisible] = useState(true);
  // variantSort removed Apr 15 — was only used by dead variant table block
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectionSummary, setSelectionSummary] = useState('');
  // S1 (Sep 11 2026): the full accessory + transition boxes are collapsed by
  // default — the compact InstallKit under the buy box is the primary attach
  // path. "More styles & options" expands them and scrolls down.
  const [showAllAccessories, setShowAllAccessories] = useState(false);

  const PLACEHOLDER = '/images/product-placeholder.svg';
  const buyBoxRef = useRef(null);
  // Empty sticky Add is a jump to the mounted calculator, not a purchase.
  // A callback ref follows the direct / measure-by-room input swap.
  const [sqftField, setSqftField] = useState(null);
  const quoteBoxRef = useRef(null);
  // Sold-out floor with options: the button in the buy box opens the page's own request form under it.
  const [soldOutAsk, setSoldOutAsk] = useState(false);
  const soldOutAskRef = useRef(null);
  useEffect(() => {
    if (!soldOutAsk || !soldOutAskRef.current) return;
    soldOutAskRef.current.focus({ preventScroll: true });
    soldOutAskRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [soldOutAsk]);
  const accessoryBoxRef = useRef(null);
  // Dec 19 2026 redraw: Specifications / About fold on a phone, open on a wide screen.
  const specsFoldRef = useRef(null);
  const aboutFoldRef = useRef(null);

  // 'See it in person': the row under the folds, and the button under the photo on a computer.
  const openSeeInPerson = (placement) => {
    track('cta_click', { product_id: product.id, product_slug: slug, product_name: product.name, meta: { cta: 'pdp_see_in_person', placement } });
    setSampleModalOpen(true);
  };

  const scrollToAccessories = () => {
    setShowAllAccessories(true);
    // Wait one frame so the expanded boxes exist before we scroll to them.
    requestAnimationFrame(() => {
      accessoryBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const scrollToQuoteBox = useCallback(() => {
    quoteBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  /* ── Data fetching ── */
  const { data: product, isLoading } = useQuery({
    queryKey: ['product', slug],
    queryFn: async () => {
      const results = await entities.Product.filter({ slug });
      if (results.length > 0) return results;
      const lcResults = await entities.Product.filter({ slug: slug.toLowerCase() });
      if (lcResults.length > 0) return lcResults;
      throw new Error('PRODUCT_NOT_FOUND');
    },
    select: (data) => data[0],
    enabled: !!slug && authResolved,
    retry: 4,
    retryDelay: (attempt) => Math.min(1000 * Math.pow(2, attempt), 5000),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    // ISR serves this page for up to 1h; initialData renders instantly, then one
    // fresh Supabase read corrects price/stock so a flipped in_stock is never
    // sold off a cached page (Oct 16 2026 OOS add-to-cart fix).
    refetchOnMount: 'always',
    ...(initialProduct ? { initialData: [initialProduct], placeholderData: [initialProduct] } : {}),
  });

  const { data: productVariants = [] } = useQuery({
    queryKey: ['product-variants', product?.id],
    queryFn: () => entities.Product.filter({ parent_product_id: product.id }),
    enabled: !!product?.is_parent_product,
  });

  /* ── Image gallery ── */
  const imageGallery = useMemo(() => {
    const images = [];
    const seen = new Set();
    const add = (url, alt, sku = null) => {
      if (!url || seen.has(url)) return;
      seen.add(url);
      images.push({ url, alt, sku });
    };
    add(product?.image_url, product?.image_alt_text || product?.name);
    if (Array.isArray(product?.additional_images)) {
      product.additional_images.forEach((url, i) => add(url, `${product?.name} - image ${i + 2}`));
    }
    if (product?.is_parent_product && productVariants?.length) {
      for (const v of productVariants) add(v.image_url, v.image_alt_text || v.name, v.sku);
    }
    if (images.length === 0) images.push({ url: PLACEHOLDER, alt: product?.name || '', sku: null });
    return images;
  }, [product, productVariants]);

  // Jump to variant image when selected
  useEffect(() => {
    if (selectedVariantId && productVariants?.length) {
      const v = productVariants.find(p => p.id === selectedVariantId);
      if (v?.image_url) {
        const idx = imageGallery.findIndex(i => i.url === v.image_url);
        if (idx >= 0) setActiveImageIdx(idx);
      }
    }
  }, [selectedVariantId, productVariants, imageGallery]);

  // Jump to the matching per-variant photo when a variants_json option (VariantSelector chips) is picked.
  // variants_json rows carry sku/width/grade/dimensions but no image_url — resolve via the variant DB rows.
  useEffect(() => {
    if (!selectedJsonVariant || !productVariants?.length) return;
    const jv = selectedJsonVariant;
    const norm = (s) => String(s || '').replace(/["”]/g, '').trim().toLowerCase();
    let row = jv.sku ? productVariants.find(p => p.sku && p.sku === jv.sku) : null;
    if (!row) {
      const grade = norm(jv.grade || jv.label);
      const dims = norm(jv.dimensions);
      const width = norm(jv.width);
      row = productVariants.find(p => {
        const g = norm(p.variant_grade);
        return (!grade || g.startsWith(grade))
          && (!dims || g.includes(dims))
          && (!width || norm(p.variant_width) === width);
      });
    }
    if (row?.image_url) {
      const idx = imageGallery.findIndex(i => i.url === row.image_url);
      if (idx >= 0) setActiveImageIdx(idx);
    }
  }, [selectedJsonVariant, productVariants, imageGallery]);

  // Parse spec-based variants
  const variants = useMemo(() => {
    if (!product?.specifications) return null;
    try {
      const specs = JSON.parse(product.specifications);
      return specs.variants || null;
    } catch { return null; }
  }, [product?.specifications]);

  useEffect(() => {
    if (variants && !selectedVariant) setSelectedVariant(variants[0]);
  }, [variants, selectedVariant]);

  /* ── Pricing logic ── */
  const resolvePrice = (p) => p?.price_per_sqft || null;

  const currentPricing = useMemo(() => {
    const base = {
      price_per_sqft: resolvePrice(product),
      sale_price_per_sqft: product?.sale_price_per_sqft,
      sqft_per_box: product?.sqft_per_box,
      dimensions: product?.dimensions,
      grade: product?.grade,
      species: product?.species,
      thickness: product?.thickness,
      colour: product?.colour,
      finish: product?.finish,
      wear_layer: product?.wear_layer,
      ac_rating: product?.ac_rating,
    };
    if (product?.has_variants && selectedJsonVariant) {
      // Call-for-price colour with a live supplier promo on this option: the promo price is the
      // only price on the page (no regular / struck-through figure). Null for every other product.
      const promoUnit = variantPromoPrice(product, selectedJsonVariant);
      return {
        ...base,
        price_per_sqft: promoUnit != null ? promoUnit : selectedJsonVariant.price_per_sqft,
        sale_price_per_sqft: promoUnit != null ? null : (selectedJsonVariant.on_sale ? selectedJsonVariant.sale_price : null),
        sqft_per_box: selectedJsonVariant.sqft_box,
        dimensions: selectedJsonVariant.dimensions || base.dimensions,
        grade: selectedJsonVariant.grade || base.grade,
        thickness: selectedJsonVariant.thickness || base.thickness,
        wear_layer: selectedJsonVariant.wear_layer || base.wear_layer,
      };
    }
    if (product?.is_parent_product && selectedVariantId) {
      const variant = productVariants.find(v => v.id === selectedVariantId);
      if (variant) {
        return {
          ...base,
          price_per_sqft: resolvePrice(variant),
          sale_price_per_sqft: variant.sale_price_per_sqft,
          sqft_per_box: variant.sqft_per_box || base.sqft_per_box,
          dimensions: variant.dimensions || base.dimensions,
          grade: variant.grade || base.grade,
          species: variant.species || base.species,
          thickness: variant.thickness || base.thickness,
          colour: variant.colour || base.colour,
          finish: variant.finish || base.finish,
          wear_layer: variant.wear_layer || base.wear_layer,
          ac_rating: variant.ac_rating || base.ac_rating,
        };
      }
    }
    if (selectedVariant) {
      return {
        ...base,
        price_per_sqft: resolvePrice(selectedVariant),
        sale_price_per_sqft: selectedVariant.sale_price_per_sqft,
        sqft_per_box: selectedVariant.sqft_per_box || base.sqft_per_box,
        dimensions: selectedVariant.dimensions || base.dimensions,
        grade: selectedVariant.grade || base.grade,
        species: selectedVariant.species || base.species,
      };
    }
    return base;
  }, [selectedJsonVariant, selectedVariant, selectedVariantId, product, productVariants]);

  /* ── Related products ── */
  const { data: allRelatedProducts = [] } = useQuery({
    queryKey: ['relatedProducts', product?.category],
    queryFn: () => entities.Product.filter({ category: product.category }, { limit: 30, order: '-created_date' }),
    enabled: !!product?.category,
  });

  const relatedProducts = useMemo(() => {
    if (!product || allRelatedProducts.length === 0) return [];
    // Placeholder "coming soon" art never earns a related slot — dead click on a real product's page.
    const candidates = allRelatedProducts.filter(p => hasRealImage(p) && p.id !== product.id);
    if (candidates.length === 0) return [];
    const basePrice = product.sale_price_per_sqft || product.price_per_sqft || 0;
    const scored = candidates.map(p => {
      let score = 0;
      if (product.species && p.species && p.species.toLowerCase() === product.species.toLowerCase()) score += 3;
      if (product.brand && p.brand && p.brand.toLowerCase() === product.brand.toLowerCase()) score += 2;
      const pPrice = p.sale_price_per_sqft || p.price_per_sqft || 0;
      if (basePrice > 0 && pPrice > 0) {
        const diff = Math.abs(pPrice - basePrice) / basePrice;
        if (diff <= 0.15) score += 2;
        else if (diff <= 0.30) score += 1;
      }
      if (product.subcategory && p.subcategory && p.subcategory === product.subcategory) score += 1;
      if (p.image_url && pPrice > 0) score += 1;
      return { ...p, _score: score };
    });
    scored.sort((a, b) => b._score - a._score);
    return scored.slice(0, 4);
  }, [product, allRelatedProducts]);

  /* ── Side effects ── */
  useEffect(() => { if (product?.id) recordProductView(product); }, [product?.id]);

  // The folds are plain <details> (text stays in the HTML). Wide screens have the room: open them there.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia('(min-width: 1024px)').matches) return;
    if (specsFoldRef.current) specsFoldRef.current.open = true;
    if (aboutFoldRef.current) aboutFoldRef.current.open = true;
  }, [product?.id]);

  useEffect(() => {
    if (!buyBoxRef.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => setStickyCartVisible(!entry.isIntersecting),
      { threshold: 0 }
    );
    // A calculator edge is not a decision. Keep the bar until the actual
    // decision enters the viewport; fall back to the box for non-buyable states.
    observer.observe(buyBoxRef.current.querySelector('[data-purchase]') || buyBoxRef.current);
    return () => observer.disconnect();
    // selectedJsonVariant: the box under buyBoxRef swaps (quote box <-> buy box) per option.
  }, [product, selectedJsonVariant]);

  /* ── Calculation ── */
  // A1 fix: never hard-gate Add-to-Cart behind sqft entry. If the shopper hasn't
  // entered footage yet, default to the honest minimum (1 box) so they can add to
  // cart and adjust box qty in the Cart (which already supports +/-). Entering a
  // real sqft still drives the exact box math as before.
  // End-of-lot (exact-quantity clearance): NULL/<=0/out-of-stock = not a counted lot, behave as before.
  const lotLeft = product?.in_stock !== false && Number.isInteger(product?.lot_boxes_left) && product.lot_boxes_left > 0 ? product.lot_boxes_left : null;
  const lotSqftPerBox = currentPricing?.sqft_per_box || product?.sqft_per_box || 0;
  const lotMaxSqft = lotLeft ? Math.floor(lotLeft * lotSqftPerBox) : null;

  const calculation = useMemo(() => {
    if (!currentPricing) return null;
    const sqftPerBox = currentPricing.sqft_per_box || 20;
    const hasUserSqft = !!sqftNeeded && parseFloat(sqftNeeded) > 0;
    const sqft = hasUserSqft ? parseFloat(sqftNeeded) : sqftPerBox; // 1-box default
    let boxesRequired = Math.ceil(sqft / sqftPerBox);
    const overLot = !!lotLeft && boxesRequired > lotLeft;
    if (overLot) boxesRequired = lotLeft; // clamp: never let the cart exceed the lot
    const actualSqft = boxesRequired * sqftPerBox;
    const pricePerSqft = (currentPricing.sale_price_per_sqft && currentPricing.sale_price_per_sqft < currentPricing.price_per_sqft)
      ? currentPricing.sale_price_per_sqft
      : currentPricing.price_per_sqft;
    const lineTotal = actualSqft * pricePerSqft;
    return { sqftNeeded: sqft, sqftPerBox, boxesRequired, actualSqft, pricePerSqft, lineTotal, extraSqft: actualSqft - sqft, hasUserSqft, overLot, ...(overLot ? { lotMax: lotLeft } : {}) };
  }, [currentPricing, sqftNeeded, lotLeft]);

  // Trade price (Dec 25 2026): an approved trade account sees its price under the total. Worked
  // out by the call the order route makes (priceOrderLine with the trade flag) on the row and the
  // option Add to Cart would write, and shown only when its regular price is the price this page
  // shows, so the line can never disagree with the price above it. The cart row is still saved at
  // the regular price; the cart and checkout take the trade price off for a signed-in trade account.
  const tradeLine = useMemo(() => {
    if (currentUser?.role !== 'trade' || !product || !calculation) return null;
    let row = product;
    let sku = product.sku;
    if (product.has_variants && selectedJsonVariant) sku = selectedJsonVariant.sku;
    else if (product.is_parent_product && selectedVariantId) {
      const v = productVariants.find((x) => x.id === selectedVariantId);
      if (!v) return null;
      row = v; sku = v.sku;
    }
    const lp = priceOrderLine(row, { sku }, new Date(), { trade: true });
    if (lp.source !== 'trade') return null;
    if (Math.abs(lp.trade.regular - Number(calculation.pricePerSqft)) > 0.004) return null;
    return { unit: lp.unit, regular: lp.trade.regular, total: Math.round(lp.unit * calculation.actualSqft * 100) / 100 };
  }, [currentUser, product, calculation, selectedJsonVariant, selectedVariantId, productVariants]);

  // Monthly line under the buy-box total (financing step 2, Dec 2026). Figured on the total with HST,
  // the amount checkout would finance before delivery, and shown only from PAY_MONTHLY_MIN: that is
  // where checkout offers 'Pay monthly', so the line never names a way to pay the shopper will not find.
  const monthlyLine = useMemo(() => {
    if (!calculation) return null;
    const withTax = calculation.lineTotal * 1.13; // Ontario HST, as in cart and checkout
    if (withTax < PAY_MONTHLY_MIN) return null; // unrounded, as checkout compares it
    const amount = Math.round(withTax);
    const monthly = getMonthlyPayment(amount);
    return monthly ? { monthly, amount } : null;
  }, [calculation]);

  // One site_events row per product page where the line was on screen for 1.5 s (typing 2500 passes
  // through 250 first; the wait keeps the settled amount). The count of shoppers who sized a job this big.
  const monthlyLineSent = useRef(false);
  useEffect(() => {
    if (!monthlyLine || monthlyLineSent.current) return;
    const t = setTimeout(() => {
      if (monthlyLineSent.current) return;
      monthlyLineSent.current = true;
      try { track('financing_line', { product_slug: slug, meta: { placement: 'pdp', amount: monthlyLine.amount, monthly: monthlyLine.monthly } }); } catch { /* tracking must never break the page */ }
    }, 1500);
    return () => clearTimeout(t);
  }, [monthlyLine, slug]);

  const breadcrumbItems = useMemo(() => getProductBreadcrumbs(product), [product]);

  /* ── Analytics ── */
  usePdpProduct(product, slug); // names the floor on every call / text / WhatsApp tap on this page
  useEffect(() => {
    if (!product) return;
    const displayedPrice = resolvePrice(product) || 0;
    Analytics.trackProductView(product.name);
    Analytics.trackViewItem(product, displayedPrice);
    track('pdp_view', {
      product_id: product.id,
      product_slug: slug,
      product_name: product.name,
      meta: { brand: product.brand, price_per_sqft: product.price_per_sqft, category: product.category, collection: product.collection },
    });
    if (typeof window !== 'undefined' && typeof window.fbq === 'function') {
      window.fbq('track', 'ViewContent', {
        content_name: product.name, content_category: product.category,
        content_ids: [product.sku || product.id], content_type: 'product',
        value: displayedPrice, currency: 'CAD'
      });
    }
  }, [product]);

  /* ── Add to cart ── */
  const handleAddToCart = async () => {
    if (product.has_variants && !selectedJsonVariant) {
      toast.error('Please select a variant option');
      return;
    }
    if (product.in_stock === false || (product.has_variants && selectedJsonVariant && !selectedJsonVariant.made_to_order && selectedJsonVariant.in_stock === false)) {
      toast.error('This option is currently out of stock.');
      return;
    }
    // Call-for-price colours sell online only on an option with a live supplier promo.
    // The order route enforces the same rule (lib/order-line-price.js).
    const promoUnit = product.hide_price === true ? variantPromoPrice(product, selectedJsonVariant) : null;
    if (product.hide_price === true && promoUnit == null) {
      toast.error('Please call us for pricing on this option.');
      return;
    }
    // A1: calculation now defaults to 1 box when no sqft entered, so this only
    // blocks the genuinely-uncalculable case (no pricing loaded).
    if (!calculation) {
      toast.error('Pricing not available for this product yet');
      return;
    }
    setIsAddingToCart(true);
    try {
      let sessionId = localStorage.getItem('bbs_session_id');
      if (!sessionId) {
        sessionId = 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        localStorage.setItem('bbs_session_id', sessionId);
      }
      if (product.has_variants && selectedJsonVariant) {
        await entities.CartItem.create({
          session_id: sessionId, product_id: product.id, product_name: product.name,
          variant_label: (promoUnit != null ? variantOptionLabel(selectedJsonVariant) : selectedJsonVariant.label) || null, sku: selectedJsonVariant.sku,
          sqft_needed: calculation.sqftNeeded, sqft_per_box: selectedJsonVariant.sqft_box,
          boxes_required: calculation.boxesRequired, actual_sqft: calculation.actualSqft,
          price_per_sqft: promoUnit != null ? promoUnit : (selectedJsonVariant.on_sale ? selectedJsonVariant.sale_price : selectedJsonVariant.price_per_sqft),
          line_total: calculation.lineTotal, image_url: product.image_url,
        });
      } else {
        let productToAdd = product;
        if (product.is_parent_product && selectedVariantId) {
          productToAdd = productVariants.find(v => v.id === selectedVariantId);
          if (!productToAdd) { toast.error('Selected variant not found'); setIsAddingToCart(false); return; }
        }
        await entities.CartItem.create({
          session_id: sessionId, product_id: productToAdd.id,
          product_name: selectedVariant ? `${product.name} (${selectedVariant.dimensions}, ${selectedVariant.grade})` : productToAdd.name,
          sku: productToAdd.sku, sqft_needed: calculation.sqftNeeded, sqft_per_box: calculation.sqftPerBox,
          boxes_required: calculation.boxesRequired, actual_sqft: calculation.actualSqft,
          price_per_sqft: calculation.pricePerSqft, line_total: calculation.lineTotal,
          image_url: productToAdd.image_url,
        });
      }
      window.dispatchEvent(new Event('cartUpdated'));
      setAddedSqft(calculation.hasUserSqft ? calculation.sqftNeeded : null);
      setKitOpenSignal((n) => n + 1);
      setSqftNeeded('');
      setSelectedVariantId(null);
      const trackProduct = (product.has_variants && selectedJsonVariant) ? product : (product.is_parent_product && selectedVariantId ? productVariants.find(v => v.id === selectedVariantId) || product : product);
      if (window.gtag) window.gtag('event', 'add_to_cart', { currency: 'CAD', value: calculation.lineTotal, items: [{ item_id: trackProduct.id, item_name: trackProduct.name, price: calculation.pricePerSqft, quantity: calculation.actualSqft }] });
      if (typeof window.fbq === 'function') window.fbq('track', 'AddToCart', { content_name: trackProduct.name, content_ids: [trackProduct.sku || trackProduct.id], content_type: 'product', value: calculation.lineTotal, currency: 'CAD' });
      // (Dec 2026) the second GA4 add_to_cart (Analytics.trackAddToCart) is gone: the gtag call above is the one event.
      track('add_to_cart', {
        product_id: trackProduct.id,
        product_slug: slug,
        product_name: trackProduct.name,
        meta: { qty: 1, boxes: calculation.boxesRequired, sqft: calculation.actualSqft, price: calculation.lineTotal, price_per_sqft: calculation.pricePerSqft },
      });
      // PDP redraw screen b: the cart is the next screen, and it shows this line on top as just added.
      try { sessionStorage.setItem('bbs_cart_added', JSON.stringify({ product_id: trackProduct.id, sku: (product.has_variants && selectedJsonVariant) ? selectedJsonVariant.sku : (trackProduct.sku || null), t: Date.now() })); } catch { /* private mode */ }
      router.push('/cart');
    } catch {
      toast.error('Failed to add to cart');
    } finally {
      setIsAddingToCart(false);
    }
  };

  const buildInstallQuoteUrl = () => {
    const params = new URLSearchParams({ product_id: product.id });
    if (sqftNeeded) params.set('sqft', sqftNeeded);
    try {
      const saved = JSON.parse(localStorage.getItem('bbs_quote_project') || '{}');
      if (saved.removal_type && saved.removal_type !== 'none') params.set('removal_type', saved.removal_type);
      if (saved.needs_baseboards) params.set('needs_baseboards', 'true');
      if (saved.needs_shoe_moulding) params.set('needs_shoe_moulding', 'true');
    } catch {}
    // The width / grade on screen: the calculator quotes this option's price.
    if (product.has_variants && selectedJsonVariant?.sku) params.set('sku', selectedJsonVariant.sku);
    return `/quote-calculator?${params.toString()}`;
  };

  // This context is display-only on the measurement page. Keep static links unchanged.
  const measureContext = readySlug === slug && product?.id
    ? `&product_id=${encodeURIComponent(product.id)}${sqftNeeded ? `&sqft=${encodeURIComponent(sqftNeeded)}` : ''}`
    : '';

  /* ── Derived display values ── */
  const hidePrice = product?.hide_price === true;
  // Promo-only pricing (lib/promo-price.js): a hide_price colour can carry a live supplier
  // promo. The price shows on promo options only, and only those options can be added to the
  // cart (canBuyPromo). Every other option stays call / quote.
  const promo = hidePrice ? activePromo(product) : null;
  const promoPrice = (promo && product?.has_variants) ? variantPromoPrice(product, selectedJsonVariant) : null;
  const promoForQuote = promoPrice != null ? { price: promoPrice, until: promo.until, label: promo.label || 'Promo' } : null;
  const canBuyPromo = promoPrice != null;
  /* Phase F: care guide deep-link by category (only categories with a published guide) */
  const careGuide = (() => {
    const cat = (product?.category || '').toLowerCase();
    if (cat.includes('engineered')) return { href: '/how-to-clean-engineered-hardwood', label: 'How to Clean Engineered Hardwood' };
    if (cat.includes('vinyl')) return { href: '/how-to-clean-vinyl-plank-flooring', label: 'How to Clean Vinyl Plank Flooring' };
    if (cat.includes('laminate')) return { href: '/how-to-clean-laminate-flooring', label: 'How to Clean Laminate Flooring' };
    return null;
  })();
  const isAdmin = currentUser?.email === 'info@bbsflooring.ca';
  const hasDiscount = !hidePrice && currentPricing.sale_price_per_sqft && currentPricing.sale_price_per_sqft < currentPricing.price_per_sqft;
  const displayPrice = hasDiscount ? currentPricing.sale_price_per_sqft : currentPricing.price_per_sqft;
  // Dec 19 2026 redraw: the sale is said once (one tag beside the price), and the box price sits under it.
  const savePct = hasDiscount && currentPricing.price_per_sqft > 0 ? Math.round((1 - currentPricing.sale_price_per_sqft / currentPricing.price_per_sqft) * 100) : 0;
  const boxPrice = (!hidePrice && displayPrice && currentPricing.sqft_per_box) ? parseFloat(displayPrice) * currentPricing.sqft_per_box : null;
  // Made-to-order width/veneer (Impressive Canadian lines): never add-to-cart — route to the quote box.
  const isMadeToOrder = !!(product?.has_variants && selectedJsonVariant?.made_to_order);
  // Quote box INSTEAD of the buy box: call-for-price option without a live promo, or made to order.
  const quoteOnly = (hidePrice && !canBuyPromo) || isMadeToOrder;
  // Stock gate (Oct 16 2026): parent flag OR the selected width/grade variant's own
  // in_stock=false (VariantSelector shows "Special Order" for it — the button must
  // agree, not sell it). MTO variants are quote-only, handled separately.
  const isVariantOutOfStock = !!(product?.has_variants && selectedJsonVariant && !isMadeToOrder && selectedJsonVariant.in_stock === false);
  const isOutOfStock = product?.in_stock === false || isVariantOutOfStock;
  const isFastPickup = product && !isOutOfStock && FAST_PICKUP_BRANDS.some(b => (product.brand || '').toLowerCase().includes(b));

  /* ── Spec items (consolidated, no duplication) ── */
  const specItems = useMemo(() => {
    if (!currentPricing) return [];
    const items = [];
    const isVinyl = ['vinyl', 'vinyl_plank', 'laminate'].includes(product?.category);
    if (currentPricing.species && !isVinyl) {
      // Species hub link (white oak / walnut) — internal link from every matching PDP to its species collection.
      const sp = String(currentPricing.species).toLowerCase();
      const href = sp.includes('white oak') ? '/white-oak-flooring' : sp === 'walnut' ? '/walnut-flooring' : null;
      items.push({ label: 'Species', value: currentPricing.species, href });
    }
    if (currentPricing.colour) items.push({ label: 'Colour', value: currentPricing.colour });
    if (currentPricing.dimensions) items.push({ label: 'Dimensions', value: currentPricing.dimensions });
    if (currentPricing.thickness) items.push({ label: 'Thickness', value: currentPricing.thickness });
    if (currentPricing.finish) items.push({ label: 'Finish', value: currentPricing.finish });
    // Grade is a hardwood spec; vinyl rows carry wear-layer/AC values in this column — never render it on vinyl (Abram, Nov 7 2026).
    if (currentPricing.grade && !isVinyl) items.push({ label: 'Grade', value: currentPricing.grade });
    // Engineered hardwood (Dec 18 2026): one veneer rule from lib/veneer: real value at 3mm+, else "Under 3mm", row always shown
    // (DB value kept). Vinyl / laminate wear layers are a different spec and print as stored.
    if (product?.category === 'engineered_hardwood') {
      items.push({ label: 'Veneer Thickness', value: veneerSpecValue(product.category, currentPricing.wear_layer) });
    } else {
      if (currentPricing.wear_layer) items.push({ label: 'Wear Layer', value: currentPricing.wear_layer });
    }
    if (currentPricing.ac_rating) items.push({ label: 'AC Rating', value: currentPricing.ac_rating });
    if (currentPricing.sqft_per_box) items.push({ label: 'Sqft/Box', value: currentPricing.sqft_per_box.toFixed(2) });
    return items;
  }, [currentPricing, product?.category]);

  /* ── Product description ── */
  const description = product?.product_description || product?.description || '';
  const productDetails = product?.product_details || '';

  /* ── Loading state ── */
  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="grid lg:grid-cols-2 gap-8 lg:gap-12">
          <div className="aspect-square bg-slate-100 rounded-2xl animate-pulse" />
          <div className="space-y-4">
            <div className="h-5 bg-slate-100 rounded w-1/4 animate-pulse" />
            <div className="h-10 bg-slate-100 rounded w-3/4 animate-pulse" />
            <div className="h-8 bg-slate-100 rounded w-1/3 animate-pulse" />
            <div className="h-48 bg-slate-100 rounded animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  /* ── Not found ── */
  if (!product) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <div className="text-6xl mb-4">😕</div>
        <h1 className="text-2xl font-bold text-slate-800 mb-4">Product not found</h1>
        <p className="text-slate-600 mb-6">This product may have been removed or the link may be incorrect.</p>
        <Link href="/products"><Button className="bg-amber-500 hover:bg-amber-600 text-slate-900">Browse All Products</Button></Link>
      </div>
    );
  }

  // Product schema rendered by server component — no duplicate here

  // This floor floats on underpad (bare laminate, click engineered): the accessories box says so.
  // A click OPTION counts while it is the chosen one (Vidar White Oak 'Click System').
  const optionFloats = product.category === 'engineered_hardwood' && optionIsClick(selectedJsonVariant);
  const padLeads = optionFloats || underpadMode(product) === 'recommend';

  // Use the same tracked controls once. On a sold-out single floor they
  // are the useful next step, before the (disabled) calculator.
  const earlyContact = isOutOfStock && !product.has_variants;
  const contactActions = (
    <div className={`grid gap-3 rounded-info bg-band p-4 ${earlyContact ? '' : 'lg:col-span-2 lg:grid-cols-[auto_1fr] lg:gap-6'}`}>
        <Button kind="second"
          type="button"
          data-see-in-person="row"
          onClick={() => openSeeInPerson('fold_row')}
          className="w-full"
        >
          See it in person
          <ChevronRight className="w-4 h-4 text-second" aria-hidden="true" />
        </Button>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-card-title text-ink">Questions? {PHONE_DISPLAY}</span>
          <span className={`flex gap-2 max-lg:w-full [&>a]:flex-1 ${earlyContact ? 'w-full' : ''}`}>
            <Button kind="second" asChild><a href={callUrl()} onClick={() => trackPdpTap('call', 'questions_row')}>Call</a></Button>
            <Button kind="second" asChild><a href={smsUrl(product?.name)} onClick={() => trackPdpTap('text', 'questions_row')}>Text</a></Button>
          </span>
        </div>
    </div>
  );

  return (
    <div data-product-page className="bg-page text-ink">
    <div className="max-w-7xl mx-auto px-gutter pb-12 lg:pb-16">
      {/* Product JSON-LD schema is in app/products/[slug]/page.jsx (server component) */}

      {/* ── Breadcrumbs: one line on a phone (scrolls sideways), as before on a wide screen ── */}
      <div className="[&_nav]:!mb-0 lg:[&_nav]:!mb-3 [&_a]:inline-flex [&_a]:items-center [&_a]:min-h-tap [&_a]:min-w-11 [&_a]:!text-second [&_ol]:!text-xs max-lg:[&_ol]:flex-nowrap max-lg:[&_ol]:overflow-x-auto max-lg:[&_ol]:whitespace-nowrap max-lg:[&_li]:flex-none max-lg:[&_ol]:[scrollbar-width:none]">
        {breadcrumbItems.length > 0 && <Breadcrumbs items={breadcrumbItems} />}
      </div>

      {/* ═══════════════════════════════════════════════════
          SECTION 1: HERO (Dec 19 2026 redraw)
          Phone order: name + rating, photo, price, colours, buy box, facts, install card.
          Wide screen: photo left (sticky, spans both rows), header + the rest on the right.
      ═══════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(380px,480px)] lg:grid-rows-[auto_1fr] lg:gap-x-10">

        {/* ── Header (Dec 19 2026 redraw): name, rating and stock come BEFORE the photo on a phone;
            on a wide screen this block is the top of the right column. ── */}
        <div className="min-w-0 lg:col-start-2 lg:row-start-1">
          <div className="flex items-center justify-between gap-3 min-h-6 mb-1">
            {product.brand ? (
              <p className="text-xs font-bold text-second uppercase tracking-widest">{brandDisplayLabel(product.brand)}</p>
            ) : <span />}
            <SaveButton product={product} user={currentUser} className="h-11 w-11 -mr-3 -my-2.5 justify-center !text-second" />
          </div>

          {/* Title */}
          <h1 className="font-display text-product-name tracking-title text-ink mb-1">
            {product.name}
            {/* Admin-only internal price reference */}
            {hidePrice && isAdmin && product.price_per_sqft > 0 && (
              <span className="ml-2 text-xs font-normal text-second bg-band px-2 py-0.5 rounded">
                [Internal: C${parseFloat(product.price_per_sqft).toFixed(2)}/sqft]
              </span>
            )}
          </h1>

          {/* Hold a row on option floors while the selector resolves the current tags. */}
          <div className={product.has_variants && product.category === 'engineered_hardwood' ? 'flow-root min-h-[30px]' : 'contents'}>
            {/* 3mm+ veneer chip: follows the chosen option (currentPricing.wear_layer), engineered only */}
            {/* Click chip (Dec 22 2026): the colour is a click floor, or the chosen option is (Vidar Click System). lib/clickFloor.js */}
            {product.category === 'engineered_hardwood' && (is3mmPlus(currentPricing.wear_layer) || isClickEngineered(product) || optionIsClick(selectedJsonVariant)) && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {is3mmPlus(currentPricing.wear_layer) && (
                  <span className="inline-flex items-center rounded-full bg-band text-ink border border-line px-2.5 py-0.5 text-xs font-semibold">{VENEER_CHIP}</span>
                )}
                {(isClickEngineered(product) || optionIsClick(selectedJsonVariant)) && (
                  <span data-click-chip className="inline-flex items-center rounded-full bg-band text-ink border border-line px-2.5 py-0.5 text-xs font-semibold">{CLICK_CHIP}</span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-1 mb-1 [&>[data-pdp-stock]]:text-xs sm:[&>[data-pdp-stock]]:text-sm max-sm:[&>[data-pdp-stock]]:leading-6">
          {/* Reviews: product-level if present, otherwise the store-level Google
              rating (A5/A13 — every PDP now carries the GOOGLE_RATING★ Google trust badge
              instead of showing nothing on the ~all products with no product reviews). */}
          {product.review_count > 0 ? (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-0.5">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className={`w-4 h-4 ${i < Math.round(product.review_rating) ? 'fill-action text-action' : 'fill-line text-second'}`} />
                ))}
              </div>
              <span className="text-sm font-medium text-ink">{product.review_rating?.toFixed(1)}</span>
              <span className="text-sm text-second">({product.review_count})</span>
            </div>
          ) : (
            <a
              href={GOOGLE_REVIEW_STATS.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center min-h-tap gap-1.5 group [&>span]:text-xs sm:[&>span]:text-sm max-sm:[&_svg]:size-3 max-sm:[&>div]:gap-px"
            >
              <div className="flex items-center gap-0.5">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className={`w-4 h-4 ${i < Math.round(GOOGLE_REVIEW_STATS.averageRating) ? 'fill-action text-action' : 'fill-line text-second'}`} />
                ))}
              </div>
              <span className="text-sm font-medium text-ink">{GOOGLE_REVIEW_STATS.averageRating.toFixed(1)}</span>
              <span className="text-sm text-second group-hover:text-link transition-colors">({GOOGLE_REVIEW_STATS.totalReviews} Google reviews)</span>
            </a>
          )}
            {isOutOfStock ? (
              <span className="flex items-center gap-1.5 text-sm text-second" data-pdp-stock>
                <span className="w-2 h-2 rounded-full bg-second" />Out of Stock
              </span>
            ) : (
              <span className="flex items-center gap-1 text-sm text-good font-semibold" data-pdp-stock>
                <span className="w-2 h-2 rounded-full bg-good" />{isFastPickup ? 'Fast Pickup · In Stock' : 'In Stock'}
              </span>
            )}
          </div>
        </div>

        {/* ── Left: Image Gallery ── */}
        <div className="min-w-0 mb-3 lg:mb-0 lg:col-start-1 lg:row-start-1 lg:row-span-2">
          <ProductImageGallery
            reserveRail={product.is_parent_product}
            images={imageGallery}
            activeIdx={activeImageIdx}
            onActiveIdxChange={setActiveImageIdx}
            badges={[
              lotLeft && <Badge key="lot" className="bg-ink text-page border-0 text-sm font-bold px-3 py-1">{lotLeft} left</Badge>,
              product.is_new_arrival && <Badge key="new" className="bg-good text-page border-0 px-3 py-1">New Arrival</Badge>,
              promo && promoFromPrice(product) != null && <Badge key="promo" className="bg-sale text-page border-0 text-sm font-bold px-3 py-1">{promo.label || 'Promo'} · ends {formatPromoUntil(promo.until)}</Badge>,
              product.is_canadian && <Badge key="canada" className="bg-page text-ink border-0 text-sm font-bold px-3 py-1">🇨🇦 Canadian Made</Badge>,
            ].filter(Boolean)}
            footer={
              <Button kind="second"
                type="button"
                data-see-in-person="gallery"
                onClick={() => openSeeInPerson('gallery')}
              >
                <Store className="w-4 h-4" aria-hidden="true" />
                See it in person
              </Button>
            }
          />
        </div>

        {/* ── Price, facts, colours, buy box, install ── */}
        <div className="min-w-0 lg:col-start-2 lg:row-start-2 lg:flex lg:flex-col">

          {/* On desktop keep the current price (including a selected promo) and
              calculator together before long swatch grids. Phone order stays natural. */}
          {/* ── Price Block (Dec 19 2026 redraw): price, was-price, ONE save tag, the box price ── */}
          {!product.has_variants && !hidePrice && (
            <div className="mb-3 lg:order-first" data-pdp-price>
              {isOutOfStock ? (
                <Badge className="bg-ink text-page border-0 text-base px-3 py-1.5">Out of Stock</Badge>
              ) : product.price_per_sqft ? (
                <div>
                  {lotLeft && (
                    <div className="mb-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-band text-link px-3 py-1 text-sm font-semibold">⏳ {lotLabel(lotLeft, lotSqftPerBox)}</span>
                    </div>
                  )}
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className={`text-product-price tabular-nums tracking-tight ${hasDiscount ? 'text-sale' : 'text-ink'}`}>C${parseFloat(displayPrice).toFixed(2)}</span>
                    <span className="text-sm text-second">/sq ft</span>
                    {hasDiscount && <span className="text-base text-second line-through">C${parseFloat(currentPricing.price_per_sqft).toFixed(2)}</span>}
                    {savePct > 0 && <span className="ml-auto self-center rounded-card bg-sale text-page text-xs font-bold px-2 py-1" data-pdp-save>Save {savePct}%</span>}
                  </div>
                  {boxPrice != null && (
                    <p className="text-sm text-ink mt-0.5" data-pdp-box>
                      <span className="font-semibold text-ink">C${boxPrice.toFixed(2)} a box</span> · {Number(currentPricing.sqft_per_box).toFixed(2)} sq ft per box
                    </p>
                  )}
                </div>
              ) : (
                <span className="text-lg text-second">Contact for Price</span>
              )}
            </div>
          )}

          {earlyContact && <div className="mb-4 lg:order-first">{contactActions}</div>}

          {/* ── Collection siblings — other colours in this brand+collection (SSR, real links).
              Dec 19 2026 redraw: under the price on phones. Swatch links navigate with scroll={false} so
              comparing colours never bounces the page back to the top (Abram). ── */}
          {initialSiblings?.length >= 2 && (
            <CollectionSiblings siblings={initialSiblings} current={product} hidePrice={hidePrice} />
          )}

          {/* ── Same colour, other collections/widths (Nov 30 2026): Tosca-style brands
              sell one colour in 2–4 widths as separate indexed PDPs. Real links. ── */}
          {initialColourMatches?.length > 0 && (
            <ColourAcrossCollections matches={initialColourMatches} current={product} hidePrice={hidePrice} />
          )}

          {/* ── Variant Selector (chip-based for has_variants) ── */}
          {product.has_variants && (
            <div className={canBuyPromo ? "mb-5 lg:contents" : "mb-5"} data-pdp-variants>
              {/* VariantSelector reads the URL (useSearchParams). On this ISR page that hook
                  drops everything inside the nearest Suspense from the server HTML, and the
                  nearest one used to be the page-level boundary, so all 118 variant parents
                  shipped only the shell. Its own boundary keeps the loss to the chips. */}
              <Suspense fallback={<div className={canBuyPromo ? "min-h-[20rem] lg:order-first lg:min-h-[204px]" : "min-h-[18rem]"} aria-hidden="true" />}>
                <VariantSelector reservePrice={canBuyPromo} product={product} onVariantChange={setSelectedJsonVariant} hidePrice={hidePrice} onSelectionSummary={setSelectionSummary} />
              </Suspense>
            </div>
          )}

          {/* Variant Table (parent products without variants_json) — DEAD CODE REMOVED Apr 15, 2026.
               All 45 parent products have has_variants=true (JSON variants). This block never fired. */}

          {/* ── Non-parent spec-based variants (legacy path, kept for safety) ── */}
          {false && product.is_parent_product && !product.has_variants && productVariants.length > 0 && (
            <div className="mb-5 space-y-3">
              <label className="text-sm font-medium text-slate-700">Select Variant</label>
              {/* Mobile: stacked cards */}
              <div className="md:hidden space-y-2">
                {[...productVariants].sort((a, b) => {
                  if (!variantSort.key) return 0;
                  const dir = variantSort.asc ? 1 : -1;
                  if (variantSort.key === 'price') return ((a.sale_price_per_sqft || a.price_per_sqft || 0) - (b.sale_price_per_sqft || b.price_per_sqft || 0)) * dir;
                  const av = (variantSort.key === 'dimensions' ? a.dimensions : a.grade) || '';
                  const bv = (variantSort.key === 'dimensions' ? b.dimensions : b.grade) || '';
                  return av.localeCompare(bv) * dir;
                }).map((variant) => {
                  let patternType = '';
                  if (variant.name?.toLowerCase().includes('herringbone')) patternType = ' Herringbone';
                  else if (variant.name?.toLowerCase().includes('chevron')) patternType = ' Chevron';
                  else if (variant.name?.toLowerCase().includes('click')) patternType = ' Click';
                  const isSelected = selectedVariantId === variant.id;
                  return (
                    <button key={variant.id} onClick={() => setSelectedVariantId(variant.id)}
                      className={`w-full text-left p-3.5 rounded-xl border-2 transition-all ${isSelected ? 'border-amber-500 bg-amber-50 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                      <div className="flex justify-between items-center">
                        <div className="space-y-0.5 min-w-0 flex-1">
                          <div className="font-semibold text-sm text-slate-800">{variant.dimensions || 'N/A'}{patternType}</div>
                          {variant.grade && <div className="text-xs text-slate-500">{variant.grade}</div>}
                        </div>
                        <div className="text-right ml-3 shrink-0">
                          {variant.sale_price_per_sqft ? (
                            <><div className="text-base font-bold text-red-600">C${variant.sale_price_per_sqft.toFixed(2)}</div><div className="text-xs text-slate-400 line-through">C${variant.price_per_sqft.toFixed(2)}</div></>
                          ) : (
                            <div className="text-base font-bold text-slate-800">C${variant.price_per_sqft.toFixed(2)}</div>
                          )}
                          <div className="text-[10px] text-slate-500">/sq ft</div>
                        </div>
                      </div>
                      {isSelected && <div className="mt-1.5 flex items-center gap-1 text-xs text-amber-700 font-semibold"><Check className="w-3.5 h-3.5" /> Selected</div>}
                    </button>
                  );
                })}
              </div>
              {/* Desktop: table */}
              <div className="hidden md:block border rounded-lg overflow-hidden">
                <table className="w-full">
                  <thead className="bg-slate-50">
                    <tr>
                      {[{ key: 'dimensions', label: 'Dimensions' }, { key: 'grade', label: 'Grade' }, { key: 'price', label: 'Price' }].map((col) => (
                        <th key={col.key}
                          className="px-4 py-2.5 text-left text-xs font-semibold text-slate-600 cursor-pointer hover:text-amber-600 transition-colors select-none"
                          onClick={() => setVariantSort(prev => ({ key: col.key, asc: prev.key === col.key ? !prev.asc : true }))}>
                          {col.label}{variantSort.key === col.key && <span className="ml-1">{variantSort.asc ? '↑' : '↓'}</span>}
                        </th>
                      ))}
                      <th className="px-4 py-2.5 text-center text-xs font-semibold text-slate-600">Select</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...productVariants].sort((a, b) => {
                      if (!variantSort.key) return 0;
                      const dir = variantSort.asc ? 1 : -1;
                      if (variantSort.key === 'price') return ((a.sale_price_per_sqft || a.price_per_sqft || 0) - (b.sale_price_per_sqft || b.price_per_sqft || 0)) * dir;
                      const av = (variantSort.key === 'dimensions' ? a.dimensions : a.grade) || '';
                      const bv = (variantSort.key === 'dimensions' ? b.dimensions : b.grade) || '';
                      return av.localeCompare(bv) * dir;
                    }).map((variant) => {
                      let patternType = '';
                      if (variant.name?.toLowerCase().includes('herringbone')) patternType = ' Herringbone';
                      else if (variant.name?.toLowerCase().includes('chevron')) patternType = ' Chevron';
                      else if (variant.name?.toLowerCase().includes('click')) patternType = ' Click';
                      return (
                        <tr key={variant.id} className={`hover:bg-slate-50 transition-colors ${selectedVariantId === variant.id ? 'bg-amber-50' : ''}`}>
                          <td className="px-4 py-2.5 text-sm text-slate-700">{variant.dimensions || 'N/A'}{patternType}</td>
                          <td className="px-4 py-2.5 text-sm text-slate-700">{variant.grade || 'N/A'}</td>
                          <td className="px-4 py-2.5 text-sm font-semibold">
                            {variant.sale_price_per_sqft ? (
                              <><span className="text-red-600">C${variant.sale_price_per_sqft.toFixed(2)}</span><span className="text-slate-400 line-through ml-2 text-xs">C${variant.price_per_sqft.toFixed(2)}</span></>
                            ) : (
                              <span className="text-slate-800">C${variant.price_per_sqft.toFixed(2)}</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <Button size="sm" variant={selectedVariantId === variant.id ? 'default' : 'outline'} onClick={() => setSelectedVariantId(variant.id)} className={selectedVariantId === variant.id ? 'bg-amber-500 hover:bg-amber-600 text-xs text-slate-900' : 'text-xs'}>
                              {selectedVariantId === variant.id ? 'Selected' : 'Select'}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── Non-parent spec-based variants ── */}
          {!product.is_parent_product && variants && variants.length > 1 && (
            <div className="mb-5 space-y-2">
              <label className="text-sm font-medium text-slate-700">Select Variant</label>
              <div className="grid gap-2">
                {variants.map((variant) => (
                  <button key={variant.id} onClick={() => setSelectedVariant(variant)}
                    className={`p-3.5 rounded-xl border-2 text-left transition-all ${selectedVariant?.id === variant.id ? 'border-amber-500 bg-amber-50' : 'border-slate-200 hover:border-slate-300 bg-white'}`}>
                    <div className="flex justify-between items-center">
                      <div className="font-semibold text-sm text-slate-800">{variant.dimensions} · {variant.grade}</div>
                      <div className="text-right">
                        {variant.sale_price_per_sqft && variant.sale_price_per_sqft < variant.price_per_sqft ? (
                          <div className="flex items-baseline gap-2"><span className="text-base font-bold text-red-600">C${variant.sale_price_per_sqft.toFixed(2)}</span><span className="text-xs text-slate-400 line-through">C${variant.price_per_sqft.toFixed(2)}</span></div>
                        ) : (
                          <div className="text-base font-bold text-slate-900">C${variant.price_per_sqft.toFixed(2)}</div>
                        )}
                      </div>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{variant.sqft_per_box} sqft/box</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ═══════════════════════════════════════
              BUY BOX or REQUEST QUOTE BOX
              Dec 19 2026 redraw (Abram: 'way too much going on around the add to cart button'):
              sq ft in, boxes + total out, Add to Cart. Tabs, common sizes, financing line, sale banner
              and trust row are gone from here; the install path is its own card below.
          ═══════════════════════════════════════ */}
          {quoteOnly ? (
            <div ref={(el) => { buyBoxRef.current = el; quoteBoxRef.current = el; }}>
              <RequestQuoteBox product={product} selectedVariant={selectedJsonVariant} pricePerSqft={isMadeToOrder && !hidePrice ? currentPricing?.price_per_sqft : null} promo={promoForQuote} secondary={isOutOfStock} />
            </div>
          ) : (
          <div ref={buyBoxRef} className={`rounded-info border border-line bg-page px-4 pb-4 pt-1 space-y-3 ${!product.has_variants || canBuyPromo ? 'lg:order-first lg:mb-4' : ''}`} data-pdp-buy>
            {/* Promo options: the planner does not carry call-for-price colours, so no planner link there. */}
            <SqftCalculator
              variants={product.has_variants ? ((() => { try { const s = JSON.parse(product.specifications); return s.variants || []; } catch { return []; } })()) : []}
              currentVariant={selectedJsonVariant}
              fieldRef={setSqftField}
              onSqftChange={setSqftNeeded}
              currentSqft={sqftNeeded}
              plannerHref={canBuyPromo ? null : `/planner?product=${encodeURIComponent(product.slug || slug || '')}${parseFloat(sqftNeeded) > 0 ? `&sqft=${encodeURIComponent(sqftNeeded)}` : ''}`}
            />

            {/* The ONE element between the sq ft box and the button: boxes + total. */}
            {calculation && (
              <div data-pdp-result>
                {calculation.overLot && (
                  <p className="text-sm text-link font-medium mb-1.5">
                    This lot covers up to {lotMaxSqft} sq ft ({lotLeft} {lotLeft === 1 ? 'box' : 'boxes'}), so that is what goes in the cart. Need more? Call{' '}
                    <a href={callUrl()} onClick={() => trackPdpTap('call', 'buy_box')} className="underline font-semibold">{PHONE_DISPLAY}</a>
                  </p>
                )}
                <div className="flex justify-between items-baseline gap-3">
                  <span className="text-sm text-ink">
                    {calculation.boxesRequired} {calculation.boxesRequired === 1 ? 'box' : 'boxes'} · {calculation.hasUserSqft ? calculation.actualSqft.toFixed(1) : Number(calculation.actualSqft.toFixed(2))} sq ft
                  </span>
                  <span className="text-[22px] tabular-nums leading-none font-extrabold text-ink">C${calculation.lineTotal.toFixed(2)}</span>
                </div>
                {tradeLine && !isOutOfStock && (
                  <div data-trade-line className="mt-2 rounded-card border border-line bg-band px-2.5 py-1.5 text-good">
                    <div className="flex justify-between items-baseline gap-3">
                      <span className="text-sm whitespace-nowrap"><span className="font-semibold">Trade price</span> · C${tradeLine.unit.toFixed(2)}/sq ft</span>
                      <span className="text-base font-extrabold">C${tradeLine.total.toFixed(2)}</span>
                    </div>
                    <p className="text-xs text-good">Taken off in your cart while you are signed in.</p>
                  </div>
                )}
                {monthlyLine && !isOutOfStock && (
                  <p data-fin-line="pdp_total" className="text-right text-xs text-second mt-1.5">
                    or about <span className="font-bold text-ink">C${monthlyLine.monthly} a month</span> with Pay monthly at checkout
                  </p>
                )}
              </div>
            )}
            {canBuyPromo && (
              <p className="text-xs font-semibold text-sale">{promo.label || 'Promo'} price · ends {formatPromoUntil(promo.until)}</p>
            )}
            {isOutOfStock && product.has_variants ? (
              <Button kind="second"
                type="button"
                data-pdp-soldout-btn
                aria-expanded={soldOutAsk}
                onClick={() => {
                  track('cta_click', { product_id: product.id, product_slug: slug, product_name: product.name, meta: { cta: 'pdp_soldout_ask', placement: 'buy_box' } });
                  if (soldOutAsk) soldOutAskRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  else setSoldOutAsk(true);
                }}
                className="w-full"
              >
                <MessageSquare className="w-5 h-5" aria-hidden="true" />
                {isVariantOutOfStock ? 'Special Order: Contact Us' : 'Out of Stock: Contact Us'}
              </Button>
            ) : (
            <Button
              kind="purchase"
              data-purchase
              className="w-full disabled:bg-line disabled:text-second disabled:!opacity-100"
              onClick={handleAddToCart}
              disabled={isAddingToCart || isOutOfStock || !calculation || (product.has_variants && !selectedJsonVariant)}
            >
              <ShoppingCart className="w-5 h-5" />
              {isAddingToCart ? 'Adding...' : isOutOfStock ? 'Out of Stock' : (product.has_variants && !selectedJsonVariant) ? 'Select an option' : (calculation && !calculation.hasUserSqft) ? 'Add 1 Box to Cart' : 'Add to Cart'}
            </Button>
            )}
          </div>
          )}

          {/* ── Fulfilment below the purchase decision: what it costs to get it, and the price match.
              Same figures and wording as the cart and checkout ('Warehouse pickup' never names a city). ── */}
          {!isOutOfStock && (
            <dl className="mt-4 p-4 rounded-info bg-band text-sm divide-y divide-line [&_dd]:text-right" data-pdp-facts>
              <div className="flex justify-between items-center gap-3 min-h-tap"><dt className="text-second">Warehouse pickup</dt><dd className="font-bold text-good">Free</dd></div>
              <div className="flex justify-between items-center gap-3 min-h-tap"><dt className="text-second">Delivery in the GTA</dt><dd className="font-semibold text-ink">from C$140</dd></div>
              {!hidePrice && (
                <div className="flex justify-between items-center gap-3 min-h-tap"><dt className="text-second">Found it cheaper?</dt><dd><Link href="/price-match" className="inline-flex items-center min-h-tap font-semibold text-link underline underline-offset-2 decoration-link hover:text-link">Send us the written quote</Link></dd></div>
              )}
              {product.is_canadian && (
                <div className="flex justify-between items-center gap-3 min-h-tap"><dt className="text-second">🇨🇦 Made in Canada</dt><dd className="font-semibold text-ink">Built for our climate</dd></div>
              )}
            </dl>
          )}

          {/* The same request form the call-for-price floors use, opened by the sold-out button above. */}
          {soldOutAsk && isOutOfStock && product.has_variants && !quoteOnly && (
            <div ref={soldOutAskRef} tabIndex={-1} className="mt-4 scroll-mt-[calc(var(--header-h)+1.5rem)] outline-none" data-pdp-soldout-ask>
              <RequestQuoteBox product={product} selectedVariant={selectedJsonVariant} pricePerSqft={null} soldOut />
            </div>
          )}

          {/* Promo option on a call-for-price colour: the Reserve / quote box stays on the page,
              right under the cart. The lead still records the promo price the shopper saw. */}
          {canBuyPromo && !quoteOnly && (
            <div ref={quoteBoxRef} className="mt-4">
              <RequestQuoteBox product={product} selectedVariant={selectedJsonVariant} pricePerSqft={null} promo={promoForQuote} secondary />
            </div>
          )}


          {/* ── Want it installed? (Dec 19 2026 redraw): the install path was the second TAB of the buy box, so
              it showed only after a tap. Now always in view, quiet outline style: the page keeps one amber
              button. 'Installed price' is the quote calculator, which does not carry call-for-price colours.
              Each tap writes a cta_click row (meta.cta pdp_install_quote / pdp_install_measure). ── */}
          <div className="mt-3 rounded-info bg-band p-4" data-pdp-install>
            <p className="text-card-title text-ink">Want it installed?</p>
            <p className="text-sm text-second mt-0.5">Materials + labour in one price. Free measurement at your home.</p>
            <div className="flex flex-wrap gap-2 mt-3">
              {!hidePrice && (
                <Button kind="second" asChild className="flex-auto max-sm:!text-sm max-sm:!px-2"><Link
                  href={readySlug === slug ? buildInstallQuoteUrl() : `/quote-calculator?product_id=${encodeURIComponent(product.id)}`}
                  onClick={(e) => {
                    track('cta_click', { product_id: product.id, product_slug: slug, product_name: product.name, meta: { cta: 'pdp_install_quote' } });
                    // Modified clicks use the real href. An ordinary tap still reads the latest project.
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    router.push(buildInstallQuoteUrl());
                  }}
                >Installed price</Link></Button>
              )}
              <Button kind="second" asChild className="flex-auto max-sm:!text-sm max-sm:!px-2"><Link
                href={product?.name ? `/free-measurement?product=${encodeURIComponent(product.name)}${measureContext}` : '/free-measurement'}
                onClick={() => track('cta_click', { product_id: product.id, product_slug: slug, product_name: product.name, meta: { cta: 'pdp_install_measure' } })}
              >Free measurement</Link></Button>
            </div>
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════
          SECTION 2: BELOW THE FOLD — Description, Specs, Services
          Full-width, stacked sections with visual rhythm.
      ═══════════════════════════════════════════════════ */}

      {/* ── Specifications · About · Warranty and care (Dec 19 2026 redraw) ──
          One card of folds right under the buy area on a phone. Plain <details>: the text is in the HTML
          whether a fold is open or not, and the two main folds open by themselves on a wide screen.
          Specs are said ONCE (the chip grid by the price and the bullet repeat are gone). ── */}
      <section className="mt-5 lg:mt-10 rounded-info border border-line bg-page divide-y divide-line lg:grid lg:grid-cols-2 lg:divide-y-0 lg:[&>details]:border-line lg:[&>details]:border-b" data-pdp-folds>
        {specItems.length > 0 && (
        <details ref={specsFoldRef} className="group min-w-0">
          <summary className="flex items-center justify-between gap-3 px-4 py-3.5 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <h2 className="text-card-title text-ink">Specifications</h2>
            <span aria-hidden="true" className="text-second text-xl leading-none transition-transform group-open:rotate-45">+</span>
          </summary>
          <div className="px-4 pb-4">
            <div className="border border-line rounded-info overflow-hidden">
              {specItems.map((spec, i) => (
                <div key={spec.label} className={`flex justify-between items-center gap-3 px-4 py-3 text-sm ${i % 2 === 0 ? 'bg-page' : 'bg-band'}`}>
                  <span className="text-second">{spec.label}</span>
                  {spec.href ? (
                    <Link href={spec.href} className="inline-flex items-center min-h-tap font-medium text-link hover:text-link underline underline-offset-2 decoration-link text-right">{spec.value} — see all →</Link>
                  ) : (
                    <span className="font-medium text-ink text-right">{spec.value}</span>
                  )}
                </div>
              ))}
              {product.brand && (
                <div className={`flex justify-between items-center gap-3 px-4 py-3 text-sm ${specItems.length % 2 === 0 ? 'bg-page' : 'bg-band'}`}>
                  <span className="text-second">Brand</span>
                  <span className="font-medium text-ink text-right">{brandSpecValue(product.brand)}</span>
                </div>
              )}
              {product.category && (
                <div className={`flex justify-between items-center gap-3 px-4 py-3 text-sm ${(specItems.length + 1) % 2 === 0 ? 'bg-page' : 'bg-band'}`}>
                  <span className="text-second">Category</span>
                  <span className="font-medium text-ink text-right">{product.category.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}</span>
                </div>
              )}
            </div>
          </div>
        </details>
        )}

        {(description || productDetails) && (
        <details ref={aboutFoldRef} className="group min-w-0 [&_a]:inline-flex [&_a]:min-h-tap [&_a]:items-center [&_a]:max-w-full [&_a]:break-words">
          <summary className="flex items-center justify-between gap-3 px-4 py-3.5 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <h2 className="text-card-title text-ink">About this floor</h2>
            <span aria-hidden="true" className="text-second text-xl leading-none transition-transform group-open:rotate-45">+</span>
          </summary>
          <div className="px-4 pb-4">
            {description && (
              <div
                className="prose prose-slate prose-sm max-w-none [&_p]:text-second [&_p]:leading-relaxed [&_ul]:text-second [&_li]:text-second [&_a]:text-link [&_a:hover]:text-link"
                dangerouslySetInnerHTML={{ __html: description }}
              />
            )}
            {productDetails && (
              <div
                className="mt-4 prose prose-slate prose-sm max-w-none [&_p]:text-second [&_ul]:text-second [&_li]:text-second [&_li]:leading-relaxed [&_b]:text-ink [&_strong]:text-ink [&_a]:text-link"
                dangerouslySetInnerHTML={{ __html: productDetails }}
              />
            )}
          </div>
        </details>
        )}

        {/* Manufacturer warranty / install / care / TDS / SDS PDFs for this brand + collection (server-fetched, real links). */}
        {documents?.length > 0 && (
        <details className="group lg:col-span-2">
          <summary className="flex items-center justify-between gap-3 px-4 py-3.5 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <h2 className="text-card-title text-ink">Warranty and care</h2>
            <span aria-hidden="true" className="text-second text-xl leading-none transition-transform group-open:rotate-45">+</span>
          </summary>
          <div className="px-4 pb-4 [&>section]:!mt-0 [&_li>span:first-child]:!text-xs [&_a]:min-h-tap [&_a]:min-w-11 [&_a]:!inline-flex [&_a]:items-center [&_a]:!whitespace-normal [&_a[download]]:justify-center [&_summary]:min-h-tap [&_summary]:flex [&_summary]:items-center">
            <DocumentsDownloads
              documents={documents}
              brand={product.brand}
              subject={product.collection || null}
              productSlug={slug}
              productName={product.name}
            />
          </div>
        </details>
        )}

        {!earlyContact && contactActions}
      </section>

      {/* Stripe-secured, 14-day returns, price match, real phone: out of the buy box, kept on the page. */}
      <div className="mt-3"><TrustStrip variant="compact" /></div>

      {/* ── All accessories & trim (collapsed by default since S1, Sep 11 2026) ──
          The InstallKit under the buy box is the primary attach path. This is the
          deep catalog for choosers: reducer / stair nosing (vinyl+laminate only —
          hardwood excluded per Abram), 6 doorstops, 8 baseboard profiles, all 3
          underpad tiers. Underpad self-gates to floating floors inside AccessoryBox. */}
      <section className="mt-5 lg:mt-10 scroll-mt-24" ref={accessoryBoxRef}>
        {!showAllAccessories ? (
          <button
            type="button"
            onClick={() => setShowAllAccessories(true)}
            data-accessory-toggle={padLeads ? 'underpad' : 'all'}
            className="w-full flex items-center justify-between gap-3 rounded-info bg-band px-4 py-4 text-left hover:bg-band hover:border-ink transition-colors"
          >
            <div className="min-w-0">
              {/* A floor that floats on underpad (bare laminate, click engineered) says so here:
                  underpadMode() = 'recommend' (lib/installKit.js). Dec 22 2026. */}
              <div className="font-bold text-ink text-sm">{padLeads ? 'Underpad, trim & accessories for this floor' : <>Browse all accessories &amp; trim</>}</div>
              <div className="text-xs text-second mt-0.5">
                {padLeads
                  ? (product.category === 'laminate'
                      ? 'This floor floats on underpad. 3 underpad options, reducers, stair nosing, doorstops, baseboards'
                      : 'A click floor floats on underpad. 3 underpad options, 6 doorstop profiles, 8 baseboard styles')
                  : (product.category === 'vinyl' || product.category === 'laminate')
                    ? 'Reducers, stair nosing, 6 doorstop profiles, 8 baseboard styles, all underlay tiers'
                    : '6 doorstop profiles, 8 baseboard styles, underlay'}
              </div>
            </div>
            <span className="flex-shrink-0 text-sm font-semibold text-link">Show ↓</span>
          </button>
        ) : (
          <div className="space-y-8">
            {(product.category === 'vinyl' || product.category === 'laminate') && (
              <TransitionPieces product={product} />
            )}
            <AccessoryBox product={product} padRecommended={optionFloats} floorSqft={calculation?.hasUserSqft ? calculation.sqftNeeded : null} />
          </div>
        )}
      </section>

      {/* ── Complete Your Project — Compact service cards ── */}
      <section className="mt-10 lg:mt-16">
        <h2 className="font-display text-section tracking-tight text-ink mb-2">Complete Your Project</h2>
        <p className="text-sm text-second mb-5">Everything you need for a hassle-free flooring renovation</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3">
          <Link href="/installation" className="group flex items-center gap-3 p-4 bg-band rounded-info hover:shadow-control transition-all">
            <span className="text-2xl">🔨</span>
            <div>
              <h3 className="text-sm font-bold text-ink group-hover:text-link transition-colors">Professional Installation</h3>
              <p className="text-xs text-second mt-0.5">Expert installers serving the GTA</p>
            </div>
          </Link>
          <Link href="/carpet-removal" className="group flex items-center gap-3 p-4 bg-band rounded-info hover:shadow-control transition-all">
            <span className="text-2xl">🧹</span>
            <div>
              <h3 className="text-sm font-bold text-ink group-hover:text-link transition-colors">Carpet Removal</h3>
              <p className="text-xs text-second mt-0.5">Tear-out, haul-away & subfloor prep</p>
            </div>
          </Link>
          <Link href="/products?category=baseboards" className="group flex items-center gap-3 p-4 bg-band rounded-info hover:shadow-control transition-all">
            <span className="text-2xl">📐</span>
            <div>
              <h3 className="text-sm font-bold text-ink group-hover:text-link transition-colors">Baseboards & Trim</h3>
              <p className="text-xs text-second mt-0.5">Matching finishing touches</p>
            </div>
          </Link>
          {careGuide && (
            <Link href={careGuide.href} className="group flex items-center gap-3 p-4 bg-band rounded-info hover:shadow-control transition-all">
              <span className="text-2xl">🧽</span>
              <div>
                <h3 className="text-sm font-bold text-ink group-hover:text-link transition-colors">Care &amp; Cleaning Guide</h3>
                <p className="text-xs text-second mt-0.5">Keep this floor looking new</p>
              </div>
            </Link>
          )}
        </div>
      </section>

      {/* ── Related Products ── */}
      {relatedProducts.length > 0 && (
        <section className="mt-10 lg:mt-16">
          <h2 className="font-display text-section tracking-tight text-ink mb-2">You Might Also Like</h2>
          <p className="text-sm text-second mb-6">Based on style, price, and quality match</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {relatedProducts.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}

      {/* ── Brand Authority ── */}
      {product.brand && (
        <section className="mt-10 lg:mt-16 bg-band rounded-info p-4 sm:p-8">
          {(product.brand.toLowerCase().includes('vidar')) ? (
            <><h2 className="font-display text-section tracking-tight text-ink mb-3">Why Markham Homeowners Choose Vidar Wide Plank</h2><p className="text-sm text-second leading-relaxed">Vidar&apos;s UV-cured oil finish and {is3mmPlus(currentPricing.wear_layer) ? '3mm dry-sawn wear layer' : 'dry-sawn wear layer'} offer superior stability for Southern Ontario&apos;s humid summers and dry winters. As an authorized Vidar dealer, BBS Flooring carries the full collection with expert installation available across the GTA.</p></>
          ) : (product.brand.toLowerCase().includes('twelve oaks')) ? (
            <><h2 className="font-display text-section tracking-tight text-ink mb-3">The Twelve Oaks Durability Standard</h2><p className="text-sm text-second leading-relaxed">With FloorScore certification and commercial-grade wear layers, Twelve Oaks is the preferred choice for high-traffic GTA homes. Visit our Markham showroom to see the full Twelve Oaks collection.</p></>
          ) : getBrandAlias(product.brand)?.match === 'triforest' ? (
            <><h2 className="font-display text-section tracking-tight text-ink mb-3">Triforest Flooring — the Brand Behind Toucan</h2><p className="text-sm text-second leading-relaxed">Triforest Inc. is the Toronto-area manufacturer that sells its laminate and SPC vinyl under the <strong>Toucan Flooring</strong> name — if your sample board says Toucan, this is the same plank. Triforest has built laminate just outside Toronto since 2023 and opened Canada&apos;s first SPC vinyl plant in Ajax, Ontario in 2025. BBS Flooring stocks the full Triforest / Toucan range in Markham — <a href="/triforest-flooring" className="text-link font-semibold hover:underline">browse all Triforest flooring series</a> or call (647) 428-1111 to match a colour name or code.</p></>
          ) : (product.brand.toLowerCase().includes('northernest')) ? (
            <><h2 className="font-display text-section tracking-tight text-ink mb-3">Northernest — Canadian-Made Quality</h2><p className="text-sm text-second leading-relaxed">Proudly Canadian-made, Northernest flooring combines European design with domestic manufacturing excellence. Built for Canadian climates and available for fast pickup from our Markham location.</p></>
          ) : (
            <><h2 className="font-display text-section tracking-tight text-ink mb-3">Premium {/(flooring|floors)$/i.test((product.brand || '').trim()) ? product.brand : `${product.brand || ''} Flooring`}</h2><p className="text-sm text-second leading-relaxed">Discover why {product.brand} is a trusted name in flooring, handpicked for quality and performance in the Greater Toronto Area.</p></>
          )}
        </section>
      )}

      {/* ── FAQ ── */}
      {product.category && <FAQSection category={product.category} />}

      {/* ── Recently Viewed ── */}
      <RecentlyViewed excludeProductId={product.id} limit={4} />

      {/* ── Sticky Mobile Cart ── */}
      <StickyAddToCart
        visible={stickyCartVisible}
        price={calculation?.pricePerSqft ?? (displayPrice ? parseFloat(displayPrice) : null)}
        regularPrice={hasDiscount ? parseFloat(currentPricing.price_per_sqft) : null}
        sqftPerBox={currentPricing?.sqft_per_box}
        sqftNeeded={sqftNeeded}
        setSqftNeeded={setSqftNeeded}
        calculation={calculation}
        variantLabel={(canBuyPromo ? variantOptionLabel(selectedJsonVariant) : selectedJsonVariant?.label) || null}
        isOutOfStock={isOutOfStock}
        isAddingToCart={isAddingToCart}
        onAddToCart={handleAddToCart}
        sqftField={sqftField}
        hidePrice={quoteOnly}
        productName={product?.name || ''}
        selectionSummary={selectionSummary}
        onScrollToQuote={quoteOnly ? scrollToQuoteBox : null}
      />

      {/* ── 'See it in person' dialog ── */}
      <SampleTrapModal open={sampleModalOpen} onOpenChange={setSampleModalOpen} product={product} />
    </div>
    </div>
  );
}
