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

  const [sqftNeeded, setSqftNeeded] = useState('');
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
  // box is actually on screen. Prevents a brief no-CTA flash on PDP load.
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
    observer.observe(buyBoxRef.current);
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
    return `/quote-calculator?${params.toString()}`;
  };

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

  return (
    <div className="max-w-7xl mx-auto px-4 pb-24 lg:pb-16">
      {/* Product JSON-LD schema is in app/products/[slug]/page.jsx (server component) */}

      {/* ── Breadcrumbs: one line on a phone (scrolls sideways), as before on a wide screen ── */}
      <div className="pt-3 pb-1 [&_nav]:mb-2 lg:[&_nav]:mb-5 max-lg:[&_ol]:flex-nowrap max-lg:[&_ol]:overflow-x-auto max-lg:[&_ol]:whitespace-nowrap max-lg:[&_li]:flex-none max-lg:[&_ol]:[scrollbar-width:none]">
        {breadcrumbItems.length > 0 && <Breadcrumbs items={breadcrumbItems} />}
      </div>

      {/* ═══════════════════════════════════════════════════
          SECTION 1: HERO (Dec 19 2026 redraw)
          Phone order: name + rating, photo, price, facts, colours, buy box, install card.
          Wide screen: photo left (sticky, spans both rows), header + the rest on the right.
      ═══════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_minmax(380px,480px)] lg:grid-rows-[auto_1fr] lg:gap-x-12">

        {/* ── Header (Dec 19 2026 redraw): name, rating and stock come BEFORE the photo on a phone;
            on a wide screen this block is the top of the right column. ── */}
        <div className="min-w-0 lg:col-start-2 lg:row-start-1">
          <div className="flex items-center justify-between gap-3 mb-1">
            {product.brand ? (
              <p className="text-xs sm:text-sm font-medium text-slate-600 uppercase tracking-wider">{brandDisplayLabel(product.brand)}</p>
            ) : <span />}
            <SaveButton product={product} user={currentUser} />
          </div>

          {/* Title */}
          <h1 className="text-xl sm:text-3xl font-bold text-slate-900 leading-tight mb-2">
            {product.name}
            {/* Admin-only internal price reference */}
            {hidePrice && isAdmin && product.price_per_sqft > 0 && (
              <span className="ml-2 text-xs font-normal text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                [Internal: C${parseFloat(product.price_per_sqft).toFixed(2)}/sqft]
              </span>
            )}
          </h1>

          {/* 3mm+ veneer chip: follows the chosen option (currentPricing.wear_layer), engineered only */}
          {/* Click chip (Dec 22 2026): the colour is a click floor, or the chosen option is (Vidar Click System). lib/clickFloor.js */}
          {product.category === 'engineered_hardwood' && (is3mmPlus(currentPricing.wear_layer) || isClickEngineered(product) || optionIsClick(selectedJsonVariant)) && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {is3mmPlus(currentPricing.wear_layer) && (
                <span className="inline-flex items-center rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold">{VENEER_CHIP}</span>
              )}
              {(isClickEngineered(product) || optionIsClick(selectedJsonVariant)) && (
                <span data-click-chip className="inline-flex items-center rounded-full bg-sky-50 text-sky-800 border border-sky-200 px-2.5 py-0.5 text-xs font-semibold">{CLICK_CHIP}</span>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-3">
          {/* Reviews: product-level if present, otherwise the store-level Google
              rating (A5/A13 — every PDP now carries the GOOGLE_RATING★ Google trust badge
              instead of showing nothing on the ~all products with no product reviews). */}
          {product.review_count > 0 ? (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-0.5">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className={`w-4 h-4 ${i < Math.round(product.review_rating) ? 'fill-amber-400 text-amber-400' : 'fill-slate-200 text-slate-200'}`} />
                ))}
              </div>
              <span className="text-sm font-medium text-slate-700">{product.review_rating?.toFixed(1)}</span>
              <span className="text-sm text-slate-400">({product.review_count})</span>
            </div>
          ) : (
            <a
              href={GOOGLE_REVIEW_STATS.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 group"
            >
              <div className="flex items-center gap-0.5">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className={`w-4 h-4 ${i < Math.round(GOOGLE_REVIEW_STATS.averageRating) ? 'fill-amber-400 text-amber-400' : 'fill-slate-200 text-slate-200'}`} />
                ))}
              </div>
              <span className="text-sm font-medium text-slate-700">{GOOGLE_REVIEW_STATS.averageRating.toFixed(1)}</span>
              <span className="text-sm text-slate-400 group-hover:text-amber-600 transition-colors">({GOOGLE_REVIEW_STATS.totalReviews} Google reviews)</span>
            </a>
          )}
            {isOutOfStock ? (
              <span className="flex items-center gap-1.5 text-sm text-slate-600" data-pdp-stock>
                <span className="w-2 h-2 rounded-full bg-slate-400" />Out of Stock
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-sm text-emerald-700 font-semibold" data-pdp-stock>
                <span className="w-2 h-2 rounded-full bg-emerald-500" />{isFastPickup ? 'Fast Pickup · In Stock' : 'In Stock'}
              </span>
            )}
          </div>
        </div>

        {/* ── Left: Image Gallery ── */}
        <div className="animate-fade-in-up min-w-0 mb-3 lg:mb-0 lg:col-start-1 lg:row-start-1 lg:row-span-2">
          <ProductImageGallery
            images={imageGallery}
            activeIdx={activeImageIdx}
            onActiveIdxChange={setActiveImageIdx}
            badges={[
              lotLeft && <Badge key="lot" className="bg-amber-500 text-slate-900 border-0 text-sm font-bold px-3 py-1">{lotLeft} left</Badge>,
              product.is_new_arrival && <Badge key="new" className="bg-emerald-500 text-white border-0">New Arrival</Badge>,
              promo && promoFromPrice(product) != null && <Badge key="promo" className="bg-red-500 text-white border-0 text-sm font-bold px-3 py-1">{promo.label || 'Promo'} · ends {formatPromoUntil(promo.until)}</Badge>,
              product.is_canadian && <Badge key="canada" className="bg-red-600 text-white border-0 text-sm font-bold px-3 py-1">🇨🇦 Canadian Made</Badge>,
            ].filter(Boolean)}
            footer={
              <button
                type="button"
                data-see-in-person="gallery"
                onClick={() => openSeeInPerson('gallery')}
                className="h-11 px-4 inline-flex items-center justify-center gap-2 rounded-lg border-[1.5px] border-slate-900 bg-white text-slate-900 text-sm font-bold hover:bg-slate-50 transition-colors"
              >
                <Store className="w-4 h-4" aria-hidden="true" />
                See it in person
              </button>
            }
          />
        </div>

        {/* ── Price, facts, colours, buy box, install ── */}
        <div className="animate-fade-in-up min-w-0 lg:col-start-2 lg:row-start-2" style={{ animationDelay: '0.1s' }}>

          {/* ── Price Block (Dec 19 2026 redraw): price, was-price, ONE save tag, the box price ── */}
          {!product.has_variants && !hidePrice && (
            <div className="mb-3" data-pdp-price>
              {isOutOfStock ? (
                <Badge className="bg-slate-700 text-white border-0 text-base px-3 py-1.5">Out of Stock</Badge>
              ) : product.price_per_sqft ? (
                <div>
                  {lotLeft && (
                    <div className="mb-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 px-3 py-1 text-sm font-semibold">⏳ {lotLabel(lotLeft, lotSqftPerBox)}</span>
                    </div>
                  )}
                  <div className="flex items-baseline gap-2">
                    <span className={`text-3xl font-extrabold tracking-tight ${hasDiscount ? 'text-red-600' : 'text-slate-900'}`}>C${parseFloat(displayPrice).toFixed(2)}</span>
                    <span className="text-sm text-slate-600">/sq ft</span>
                    {hasDiscount && <span className="text-base text-slate-500 line-through">C${parseFloat(currentPricing.price_per_sqft).toFixed(2)}</span>}
                    {savePct > 0 && <span className="ml-auto rounded-full bg-red-100 text-red-700 text-xs font-bold px-2 py-0.5" data-pdp-save>Save {savePct}%</span>}
                  </div>
                  {boxPrice != null && (
                    <p className="text-sm text-slate-700 mt-0.5" data-pdp-box>
                      <span className="font-semibold text-slate-900">C${boxPrice.toFixed(2)} a box</span> · {Number(currentPricing.sqft_per_box).toFixed(2)} sq ft per box
                    </p>
                  )}
                </div>
              ) : (
                <span className="text-lg text-slate-600">Contact for Price</span>
              )}
            </div>
          )}

          {/* ── Plain facts above the buy area (Dec 19 2026 redraw): what it costs to get it, and the price match.
              Same figures and wording as the cart and checkout ('Warehouse pickup' never names a city). ── */}
          {!isOutOfStock && (
            <dl className="mb-4 rounded-xl border border-slate-200 bg-white text-sm divide-y divide-slate-100" data-pdp-facts>
              <div className="flex justify-between gap-3 px-3 py-2"><dt className="text-slate-600">Warehouse pickup</dt><dd className="font-bold text-emerald-700">Free</dd></div>
              <div className="flex justify-between gap-3 px-3 py-2"><dt className="text-slate-600">Delivery in the GTA</dt><dd className="font-semibold text-slate-900">from $140</dd></div>
              {!hidePrice && (
                <div className="flex justify-between gap-3 px-3 py-2"><dt className="text-slate-600">Found it cheaper?</dt><dd><Link href="/price-match" className="font-semibold text-slate-900 underline underline-offset-2 decoration-amber-400 hover:text-amber-800">Send us the written quote</Link></dd></div>
              )}
              {product.is_canadian && (
                <div className="flex justify-between gap-3 px-3 py-2"><dt className="text-slate-600">🇨🇦 Made in Canada</dt><dd className="font-semibold text-slate-900">Built for our climate</dd></div>
              )}
            </dl>
          )}

          {/* ── Collection siblings — other colours in this brand+collection (SSR, real links).
              Dec 19 2026 redraw: under the price and the facts, above the buy box. Swatch links navigate with scroll={false} so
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
            <div className="mb-5" data-pdp-variants>
              {/* VariantSelector reads the URL (useSearchParams). On this ISR page that hook
                  drops everything inside the nearest Suspense from the server HTML, and the
                  nearest one used to be the page-level boundary, so all 118 variant parents
                  shipped only the shell. Its own boundary keeps the loss to the chips. */}
              <Suspense fallback={<div className="min-h-[13rem]" aria-hidden="true" />}>
                <VariantSelector product={product} onVariantChange={setSelectedJsonVariant} hidePrice={hidePrice} onSelectionSummary={setSelectionSummary} />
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
                          <div className="text-[10px] text-slate-500">/sqft</div>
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
              <RequestQuoteBox product={product} selectedVariant={selectedJsonVariant} pricePerSqft={isMadeToOrder && !hidePrice ? currentPricing?.price_per_sqft : null} promo={promoForQuote} />
            </div>
          ) : (
          <div ref={buyBoxRef} className="border-2 border-amber-300 rounded-2xl bg-white p-4 space-y-3" data-pdp-buy>
            {/* Promo options: the planner does not carry call-for-price colours, so no planner link there. */}
            <SqftCalculator
              variants={product.has_variants ? ((() => { try { const s = JSON.parse(product.specifications); return s.variants || []; } catch { return []; } })()) : []}
              currentVariant={selectedJsonVariant}
              onSqftChange={setSqftNeeded}
              currentSqft={sqftNeeded}
              plannerHref={canBuyPromo ? null : `/planner?product=${encodeURIComponent(product.slug || slug || '')}${parseFloat(sqftNeeded) > 0 ? `&sqft=${encodeURIComponent(sqftNeeded)}` : ''}`}
            />

            {/* The ONE element between the sq ft box and the button: boxes + total. */}
            {calculation && (
              <div data-pdp-result>
                {calculation.overLot && (
                  <p className="text-sm text-amber-900 font-medium mb-1.5">
                    This lot covers up to {lotMaxSqft} sq ft ({lotLeft} {lotLeft === 1 ? 'box' : 'boxes'}), so that is what goes in the cart. Need more? Call{' '}
                    <a href={callUrl()} onClick={() => trackPdpTap('call', 'buy_box')} className="underline font-semibold">{PHONE_DISPLAY}</a>
                  </p>
                )}
                <div className="flex justify-between items-baseline gap-3">
                  <span className="text-sm text-slate-700">
                    {calculation.boxesRequired} {calculation.boxesRequired === 1 ? 'box' : 'boxes'} · {calculation.hasUserSqft ? calculation.actualSqft.toFixed(1) : Number(calculation.actualSqft.toFixed(2))} sq ft
                  </span>
                  <span className="text-[22px] leading-none font-extrabold text-slate-900">C${calculation.lineTotal.toFixed(2)}</span>
                </div>
                {tradeLine && !isOutOfStock && (
                  <div data-trade-line className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-emerald-900">
                    <div className="flex justify-between items-baseline gap-3">
                      <span className="text-sm whitespace-nowrap"><span className="font-semibold">Trade price</span> · C${tradeLine.unit.toFixed(2)}/sq ft</span>
                      <span className="text-base font-extrabold">C${tradeLine.total.toFixed(2)}</span>
                    </div>
                    <p className="text-xs text-emerald-800">Taken off in your cart while you are signed in.</p>
                  </div>
                )}
                {monthlyLine && !isOutOfStock && (
                  <p data-fin-line="pdp_total" className="text-right text-xs text-slate-600 mt-1.5">
                    or about <span className="font-bold text-slate-900">C${monthlyLine.monthly} a month</span> with Pay monthly at checkout
                  </p>
                )}
              </div>
            )}
            {canBuyPromo && (
              <p className="text-xs font-semibold text-red-700">{promo.label || 'Promo'} price · ends {formatPromoUntil(promo.until)}</p>
            )}
            {isOutOfStock && product.has_variants ? (
              <button
                type="button"
                data-pdp-soldout-btn
                aria-expanded={soldOutAsk}
                onClick={() => {
                  track('cta_click', { product_id: product.id, product_slug: slug, product_name: product.name, meta: { cta: 'pdp_soldout_ask', placement: 'buy_box' } });
                  if (soldOutAsk) soldOutAskRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  else setSoldOutAsk(true);
                }}
                className="w-full h-[54px] inline-flex items-center justify-center gap-2 rounded-xl border-2 border-slate-900 bg-white text-slate-900 text-[17px] font-bold hover:bg-slate-50 active:bg-slate-100 transition-colors"
              >
                <MessageSquare className="w-5 h-5" aria-hidden="true" />
                {isVariantOutOfStock ? 'Special Order: Contact Us' : 'Out of Stock: Contact Us'}
              </button>
            ) : (
            <Button
              className={`w-full h-[54px] text-[17px] font-bold rounded-xl transition-all ${
                (calculation && !(product.has_variants && !selectedJsonVariant) && !isOutOfStock)
                  ? 'bg-amber-500 hover:bg-amber-600 text-slate-900 shadow-md hover:shadow-lg'
                  : 'bg-slate-200 text-slate-500 cursor-not-allowed'
              }`}
              onClick={handleAddToCart}
              disabled={isAddingToCart || isOutOfStock || !calculation || (product.has_variants && !selectedJsonVariant)}
            >
              <ShoppingCart className="w-5 h-5 mr-2" />
              {isAddingToCart ? 'Adding...' : isOutOfStock ? 'Out of Stock' : (product.has_variants && !selectedJsonVariant) ? 'Select an option' : (calculation && !calculation.hasUserSqft) ? 'Add 1 Box to Cart' : 'Add to Cart'}
            </Button>
            )}
          </div>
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
              <RequestQuoteBox product={product} selectedVariant={selectedJsonVariant} pricePerSqft={null} promo={promoForQuote} />
            </div>
          )}


          {/* ── Want it installed? (Dec 19 2026 redraw): the install path was the second TAB of the buy box, so
              it showed only after a tap. Now always in view, quiet outline style: the page keeps one amber
              button. 'Installed price' is the quote calculator, which does not carry call-for-price colours.
              Each tap writes a cta_click row (meta.cta pdp_install_quote / pdp_install_measure). ── */}
          <div className="mt-3 rounded-2xl border border-slate-300 bg-white p-4" data-pdp-install>
            <p className="text-[15px] font-bold text-slate-900">Want it installed?</p>
            <p className="text-xs text-slate-600 mt-0.5">Materials + labour in one price. Free measurement at your home.</p>
            <div className="flex gap-2 mt-3">
              {!hidePrice && (
                <Link
                  href={`/quote-calculator?product_id=${encodeURIComponent(product.id)}`}
                  onClick={(e) => {
                    track('cta_click', { product_id: product.id, product_slug: slug, product_name: product.name, meta: { cta: 'pdp_install_quote' } });
                    // The full link carries the sq ft typed above and the saved project choices (read at tap time, not at render).
                    e.preventDefault();
                    router.push(buildInstallQuoteUrl());
                  }}
                  className="flex-1 h-11 inline-flex items-center justify-center rounded-lg border-[1.5px] border-slate-900 bg-white text-slate-900 text-sm font-bold hover:bg-slate-50 transition-colors"
                >Installed price</Link>
              )}
              <Link
                href={product?.name ? `/free-measurement?product=${encodeURIComponent(product.name)}` : '/free-measurement'}
                onClick={() => track('cta_click', { product_id: product.id, product_slug: slug, product_name: product.name, meta: { cta: 'pdp_install_measure' } })}
                className="flex-1 h-11 inline-flex items-center justify-center rounded-lg border-[1.5px] border-slate-900 bg-white text-slate-900 text-sm font-bold hover:bg-slate-50 transition-colors"
              >Free measurement</Link>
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
      <section className="mt-3 lg:mt-12 max-w-3xl rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden" data-pdp-folds>
        {specItems.length > 0 && (
        <details ref={specsFoldRef} className="group">
          <summary className="flex items-center justify-between gap-3 px-4 py-3.5 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <h2 className="text-[15px] font-bold text-slate-900">Specifications</h2>
            <span aria-hidden="true" className="text-slate-500 text-xl leading-none transition-transform group-open:rotate-45">+</span>
          </summary>
          <div className="px-4 pb-4">
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              {specItems.map((spec, i) => (
                <div key={spec.label} className={`flex justify-between items-center gap-3 px-4 py-3 text-sm ${i % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                  <span className="text-slate-600">{spec.label}</span>
                  {spec.href ? (
                    <Link href={spec.href} className="font-medium text-amber-700 hover:text-amber-900 underline underline-offset-2 decoration-amber-400 text-right">{spec.value} — see all →</Link>
                  ) : (
                    <span className="font-medium text-slate-900 text-right">{spec.value}</span>
                  )}
                </div>
              ))}
              {product.brand && (
                <div className={`flex justify-between items-center gap-3 px-4 py-3 text-sm ${specItems.length % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                  <span className="text-slate-600">Brand</span>
                  <span className="font-medium text-slate-900 text-right">{brandSpecValue(product.brand)}</span>
                </div>
              )}
              {product.category && (
                <div className={`flex justify-between items-center gap-3 px-4 py-3 text-sm ${(specItems.length + 1) % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                  <span className="text-slate-600">Category</span>
                  <span className="font-medium text-slate-900 text-right">{product.category.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}</span>
                </div>
              )}
            </div>
          </div>
        </details>
        )}

        {(description || productDetails) && (
        <details ref={aboutFoldRef} className="group">
          <summary className="flex items-center justify-between gap-3 px-4 py-3.5 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <h2 className="text-[15px] font-bold text-slate-900">About this floor</h2>
            <span aria-hidden="true" className="text-slate-500 text-xl leading-none transition-transform group-open:rotate-45">+</span>
          </summary>
          <div className="px-4 pb-4">
            {description && (
              <div
                className="prose prose-slate prose-sm max-w-none [&_p]:text-slate-600 [&_p]:leading-relaxed [&_ul]:text-slate-600 [&_li]:text-slate-600 [&_a]:text-amber-600 [&_a:hover]:text-amber-700"
                dangerouslySetInnerHTML={{ __html: description }}
              />
            )}
            {productDetails && (
              <div
                className="mt-4 prose prose-slate prose-sm max-w-none [&_p]:text-slate-600 [&_ul]:text-slate-600 [&_li]:text-slate-600 [&_li]:leading-relaxed [&_b]:text-slate-800 [&_strong]:text-slate-800 [&_a]:text-amber-600"
                dangerouslySetInnerHTML={{ __html: productDetails }}
              />
            )}
          </div>
        </details>
        )}

        {/* Manufacturer warranty / install / care / TDS / SDS PDFs for this brand + collection (server-fetched, real links). */}
        {documents?.length > 0 && (
        <details className="group">
          <summary className="flex items-center justify-between gap-3 px-4 py-3.5 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <h2 className="text-[15px] font-bold text-slate-900">Warranty and care</h2>
            <span aria-hidden="true" className="text-slate-500 text-xl leading-none transition-transform group-open:rotate-45">+</span>
          </summary>
          <div className="px-4 pb-4 [&>section]:!mt-0">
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

        <button
          type="button"
          data-see-in-person="row"
          onClick={() => openSeeInPerson('fold_row')}
          className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left text-[15px] font-bold text-slate-900 hover:bg-slate-50 transition-colors"
        >
          See it in person
          <ChevronRight className="w-4 h-4 text-slate-500" aria-hidden="true" />
        </button>

        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-[15px] font-bold text-slate-900">Questions? {PHONE_DISPLAY}</span>
          <span className="flex gap-2 flex-none">
            <a href={callUrl()} onClick={() => trackPdpTap('call', 'questions_row')} className="h-9 px-3 inline-flex items-center rounded-lg border-[1.5px] border-slate-900 text-slate-900 text-sm font-bold hover:bg-slate-50">Call</a>
            <a href={smsUrl(product?.name)} onClick={() => trackPdpTap('text', 'questions_row')} className="h-9 px-3 inline-flex items-center rounded-lg border-[1.5px] border-slate-900 text-slate-900 text-sm font-bold hover:bg-slate-50">Text</a>
          </span>
        </div>
      </section>

      {/* Stripe-secured, 14-day returns, price match, real phone: out of the buy box, kept on the page. */}
      <div className="mt-3 max-w-3xl"><TrustStrip variant="compact" /></div>

      {/* ── All accessories & trim (collapsed by default since S1, Sep 11 2026) ──
          The InstallKit under the buy box is the primary attach path. This is the
          deep catalog for choosers: reducer / stair nosing (vinyl+laminate only —
          hardwood excluded per Abram), 6 doorstops, 8 baseboard profiles, all 3
          underpad tiers. Underpad self-gates to floating floors inside AccessoryBox. */}
      <section className="mt-12 scroll-mt-24" ref={accessoryBoxRef}>
        {!showAllAccessories ? (
          <button
            type="button"
            onClick={() => setShowAllAccessories(true)}
            data-accessory-toggle={padLeads ? 'underpad' : 'all'}
            className="w-full flex items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/40 px-5 py-4 text-left hover:bg-amber-50 hover:border-amber-400 transition-colors"
          >
            <div className="min-w-0">
              {/* A floor that floats on underpad (bare laminate, click engineered) says so here:
                  underpadMode() = 'recommend' (lib/installKit.js). Dec 22 2026. */}
              <div className="font-bold text-slate-900 text-sm">{padLeads ? 'Underpad, trim & accessories for this floor' : <>Browse all accessories &amp; trim</>}</div>
              <div className="text-xs text-slate-500 mt-0.5">
                {padLeads
                  ? (product.category === 'laminate'
                      ? 'This floor floats on underpad. 3 underpad options, reducers, stair nosing, doorstops, baseboards'
                      : 'A click floor floats on underpad. 3 underpad options, 6 doorstop profiles, 8 baseboard styles')
                  : (product.category === 'vinyl' || product.category === 'laminate')
                    ? 'Reducers, stair nosing, 6 doorstop profiles, 8 baseboard styles, all underlay tiers'
                    : '6 doorstop profiles, 8 baseboard styles, underlay'}
              </div>
            </div>
            <span className="flex-shrink-0 text-sm font-semibold text-amber-700">Show ↓</span>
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
      <section className="mt-16">
        <h2 className="text-xl font-bold text-slate-900 mb-2">Complete Your Project</h2>
        <p className="text-sm text-slate-600 mb-5">Everything you need for a hassle-free flooring renovation</p>
        <div className="grid sm:grid-cols-3 gap-3">
          <Link href="/installation" className="group flex items-center gap-3 p-4 bg-white rounded-xl border border-slate-200 hover:border-amber-300 hover:shadow-md transition-all">
            <span className="text-2xl">🔨</span>
            <div>
              <h3 className="text-sm font-bold text-slate-800 group-hover:text-amber-600 transition-colors">Professional Installation</h3>
              <p className="text-xs text-slate-500 mt-0.5">Expert installers serving the GTA</p>
            </div>
          </Link>
          <Link href="/carpet-removal" className="group flex items-center gap-3 p-4 bg-white rounded-xl border border-slate-200 hover:border-amber-300 hover:shadow-md transition-all">
            <span className="text-2xl">🧹</span>
            <div>
              <h3 className="text-sm font-bold text-slate-800 group-hover:text-amber-600 transition-colors">Carpet Removal</h3>
              <p className="text-xs text-slate-500 mt-0.5">Tear-out, haul-away & subfloor prep</p>
            </div>
          </Link>
          <Link href="/products?category=baseboards" className="group flex items-center gap-3 p-4 bg-white rounded-xl border border-slate-200 hover:border-amber-300 hover:shadow-md transition-all">
            <span className="text-2xl">📐</span>
            <div>
              <h3 className="text-sm font-bold text-slate-800 group-hover:text-amber-600 transition-colors">Baseboards & Trim</h3>
              <p className="text-xs text-slate-500 mt-0.5">Matching finishing touches</p>
            </div>
          </Link>
          {careGuide && (
            <Link href={careGuide.href} className="group flex items-center gap-3 p-4 bg-white rounded-xl border border-slate-200 hover:border-amber-300 hover:shadow-md transition-all">
              <span className="text-2xl">🧽</span>
              <div>
                <h3 className="text-sm font-bold text-slate-800 group-hover:text-amber-600 transition-colors">Care &amp; Cleaning Guide</h3>
                <p className="text-xs text-slate-500 mt-0.5">Keep this floor looking new</p>
              </div>
            </Link>
          )}
        </div>
      </section>

      {/* ── Related Products ── */}
      {relatedProducts.length > 0 && (
        <section className="mt-16">
          <h2 className="text-xl font-bold text-slate-900 mb-2">You Might Also Like</h2>
          <p className="text-sm text-slate-600 mb-6">Based on style, price, and quality match</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {relatedProducts.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}

      {/* ── Brand Authority ── */}
      {product.brand && (
        <section className="mt-16 bg-slate-50 rounded-2xl p-6 sm:p-8">
          {(product.brand.toLowerCase().includes('vidar')) ? (
            <><h2 className="text-xl font-bold text-slate-900 mb-3">Why Markham Homeowners Choose Vidar Wide Plank</h2><p className="text-sm text-slate-600 leading-relaxed">Vidar&apos;s UV-cured oil finish and {is3mmPlus(currentPricing.wear_layer) ? '3mm dry-sawn wear layer' : 'dry-sawn wear layer'} offer superior stability for Southern Ontario&apos;s humid summers and dry winters. As an authorized Vidar dealer, BBS Flooring carries the full collection with expert installation available across the GTA.</p></>
          ) : (product.brand.toLowerCase().includes('twelve oaks')) ? (
            <><h2 className="text-xl font-bold text-slate-900 mb-3">The Twelve Oaks Durability Standard</h2><p className="text-sm text-slate-600 leading-relaxed">With FloorScore certification and commercial-grade wear layers, Twelve Oaks is the preferred choice for high-traffic GTA homes. Visit our Markham showroom to see the full Twelve Oaks collection.</p></>
          ) : getBrandAlias(product.brand)?.match === 'triforest' ? (
            <><h2 className="text-xl font-bold text-slate-900 mb-3">Triforest Flooring — the Brand Behind Toucan</h2><p className="text-sm text-slate-600 leading-relaxed">Triforest Inc. is the Toronto-area manufacturer that sells its laminate and SPC vinyl under the <strong>Toucan Flooring</strong> name — if your sample board says Toucan, this is the same plank. Triforest has built laminate just outside Toronto since 2023 and opened Canada&apos;s first SPC vinyl plant in Ajax, Ontario in 2025. BBS Flooring stocks the full Triforest / Toucan range in Markham — <a href="/triforest-flooring" className="text-amber-700 font-semibold hover:underline">browse all Triforest flooring series</a> or call (647) 428-1111 to match a colour name or code.</p></>
          ) : (product.brand.toLowerCase().includes('northernest')) ? (
            <><h2 className="text-xl font-bold text-slate-900 mb-3">Northernest — Canadian-Made Quality</h2><p className="text-sm text-slate-600 leading-relaxed">Proudly Canadian-made, Northernest flooring combines European design with domestic manufacturing excellence. Built for Canadian climates and available for fast pickup from our Markham location.</p></>
          ) : (
            <><h2 className="text-xl font-bold text-slate-900 mb-3">Premium {/(flooring|floors)$/i.test((product.brand || '').trim()) ? product.brand : `${product.brand || ''} Flooring`}</h2><p className="text-sm text-slate-600 leading-relaxed">Discover why {product.brand} is a trusted name in flooring, handpicked for quality and performance in the Greater Toronto Area.</p></>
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
        hidePrice={quoteOnly}
        productName={product?.name || ''}
        selectionSummary={selectionSummary}
        onScrollToQuote={quoteOnly ? scrollToQuoteBox : null}
      />

      {/* ── 'See it in person' dialog ── */}
      <SampleTrapModal open={sampleModalOpen} onOpenChange={setSampleModalOpen} product={product} />
    </div>
  );
}
