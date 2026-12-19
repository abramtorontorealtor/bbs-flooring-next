'use client';

import { activePromo, variantPromoPrice, promoFromPrice, formatPromoUntil, variantOptionLabel } from '@/lib/promo-price';
import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { entities } from '@/lib/base44-compat';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ShoppingCart, ArrowLeft, Package, Check, Phone, Star, Clock, CheckCircle2, ChevronDown, ChevronUp, Ruler, Wrench, Sparkles } from 'lucide-react';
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
import PriceNegotiationNote from '@/components/PriceNegotiationNote';
import AccessoryBox from '@/components/AccessoryBox';
import InstallKit from '@/components/InstallKit';
import SqftCalculator from '@/components/SqftCalculator';
import ProductImageGallery from '@/components/ProductImageGallery';
import RequestQuoteBox from '@/components/RequestQuoteBox';
import SampleTrapModal from '@/components/SampleTrapModal';
import TrustStrip from '@/components/TrustStrip';
import CollectionSiblings from '@/components/CollectionSiblings';
import ColourAcrossCollections from '@/components/ColourAcrossCollections';
import DocumentsDownloads from '@/components/DocumentsDownloads';
import { useAuth } from '@/lib/auth-context';
import { track } from '@/lib/track';
import { getMonthlyPayment, FINANCEIT_LINKS } from '@/lib/financing';
import { hasRealImage } from '@/lib/imagePlaceholder';
import { getBrandAlias, brandDisplayLabel, brandSpecValue } from '@/lib/brandAliases';
import { lotLabel } from '@/lib/lot';
import { PHONE_DISPLAY, callUrl } from '@/lib/contact';
import { veneerSpecValue, is3mmPlus, VENEER_CHIP } from '@/lib/veneer';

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
  const [selectedJsonVariant, setSelectedJsonVariant] = useState(null);
  const [buyMode, setBuyMode] = useState('material');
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
  const [showAllSpecs, setShowAllSpecs] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [selectionSummary, setSelectionSummary] = useState('');
  // S1 (Sep 11 2026): the full accessory + transition boxes are collapsed by
  // default — the compact InstallKit under the buy box is the primary attach
  // path. "More styles & options" expands them and scrolls down.
  const [showAllAccessories, setShowAllAccessories] = useState(false);

  const PLACEHOLDER = '/images/product-placeholder.svg';
  const buyBoxRef = useRef(null);
  const quoteBoxRef = useRef(null);
  const accessoryBoxRef = useRef(null);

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

  const breadcrumbItems = useMemo(() => getProductBreadcrumbs(product), [product]);

  /* ── Analytics ── */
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
      toast.success('Added to cart!');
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

  const visibleSpecs = showAllSpecs ? specItems : specItems.slice(0, 4);

  /* ── Financing teaser (static, under price) ── */
  const financingTeaser = useMemo(() => {
    if (isOutOfStock || !displayPrice) return null;
    const sampleTotal = Math.round((parseFloat(displayPrice) || 0) * 500 * 1.13);
    const monthly = getMonthlyPayment(sampleTotal);
    return monthly ? `From ~$${monthly}/mo for 500 sqft` : null;
  }, [displayPrice, isOutOfStock]);

  /* ── Financing — dynamic based on actual calculation ── */
  const dynamicFinancing = useMemo(() => {
    if (!calculation || calculation.lineTotal < 1000) return null;
    const withTax = Math.round(calculation.lineTotal * 1.13);
    const monthly = getMonthlyPayment(withTax);
    return monthly ? { monthly, total: withTax } : null;
  }, [calculation]);

  /* ── Product description ── */
  const description = product?.product_description || product?.description || '';
  const productDetails = product?.product_details || '';
  const shouldTruncateDesc = description.length > 300;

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

  return (
    <div className="max-w-7xl mx-auto px-4 pb-24 lg:pb-16">
      {/* Product JSON-LD schema is in app/products/[slug]/page.jsx (server component) */}

      {/* ── Breadcrumbs + Back ── */}
      <div className="pt-4 pb-2">
        {breadcrumbItems.length > 0 && <Breadcrumbs items={breadcrumbItems} />}
      </div>

      {/* ═══════════════════════════════════════════════════
          SECTION 1: HERO — Image Gallery + Buy Box
          Two-column on desktop, stacked on mobile.
          Gallery is sticky so buy box scrolls alongside.
      ═══════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_minmax(380px,480px)] gap-8 lg:gap-12">

        {/* ── Left: Image Gallery ── */}
        <div className="animate-fade-in-up">
          <ProductImageGallery
            images={imageGallery}
            activeIdx={activeImageIdx}
            onActiveIdxChange={setActiveImageIdx}
            badges={[
              lotLeft && <Badge key="lot" className="bg-amber-500 text-slate-900 border-0 text-sm font-bold px-3 py-1">{lotLeft} left</Badge>,
              product.is_new_arrival && <Badge key="new" className="bg-emerald-500 text-white border-0">New Arrival</Badge>,
              promo && promoFromPrice(product) != null && <Badge key="promo" className="bg-red-500 text-white border-0 text-sm font-bold px-3 py-1">{promo.label || 'Promo'} · ends {formatPromoUntil(promo.until)}</Badge>,
              product.is_canadian && <Badge key="canada" className="bg-red-600 text-white border-0 text-sm font-bold px-3 py-1">🇨🇦 Canadian Made</Badge>,
              !hidePrice && (product.is_on_sale || product.is_clearance) && (() => {
                const pct = product.price_per_sqft > 0 && product.sale_price_per_sqft
                  ? Math.round((1 - product.sale_price_per_sqft / product.price_per_sqft) * 100) : 0;
                return <Badge key="deal" className="bg-red-500 text-white border-0 text-sm font-bold px-3 py-1">{pct > 0 ? `-${pct}%` : 'SALE'}</Badge>;
              })(),
            ].filter(Boolean)}
          />
        </div>

        {/* ── Right: Product Info + Buy Box ── */}
        <div className="animate-fade-in-up min-w-0" style={{ animationDelay: '0.1s' }}>

          {/* ── Collection siblings — other colours in this brand+collection (SSR, real links).
              Oct 15 2026: FIRST thing in the buy box = directly under the photo on mobile,
              top of the buy box on desktop. Swatch links navigate with scroll={false} so
              comparing colours never bounces the page back to the top (Abram). ── */}
          {initialSiblings?.length >= 2 && (
            <CollectionSiblings siblings={initialSiblings} current={product} hidePrice={hidePrice} />
          )}

          {/* ── Same colour, other collections/widths (Nov 30 2026): Tosca-style brands
              sell one colour in 2–4 widths as separate indexed PDPs. Real links. ── */}
          {initialColourMatches?.length > 0 && (
            <ColourAcrossCollections matches={initialColourMatches} current={product} hidePrice={hidePrice} />
          )}

          {/* Brand */}
          {product.brand && (
            <p className="text-sm font-medium text-slate-500 uppercase tracking-wider mb-1">{brandDisplayLabel(product.brand)}</p>
          )}

          {/* Title */}
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-tight mb-3">
            {product.name}
            {/* Admin-only internal price reference */}
            {hidePrice && isAdmin && product.price_per_sqft > 0 && (
              <span className="ml-2 text-xs font-normal text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                [Internal: C${parseFloat(product.price_per_sqft).toFixed(2)}/sqft]
              </span>
            )}
          </h1>

          {/* 3mm+ veneer chip: follows the chosen option (currentPricing.wear_layer), engineered only */}
          {product.category === 'engineered_hardwood' && is3mmPlus(currentPricing.wear_layer) && (
            <div className="mb-3">
              <span className="inline-flex items-center rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold">{VENEER_CHIP}</span>
            </div>
          )}

          {/* Reviews: product-level if present, otherwise the store-level Google
              rating (A5/A13 — every PDP now carries the GOOGLE_RATING★ Google trust badge
              instead of showing nothing on the ~all products with no product reviews). */}
          {product.review_count > 0 ? (
            <div className="flex items-center gap-2 mb-3">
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
              className="inline-flex items-center gap-2 mb-3 group"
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

          {/* ── Price Block ── */}
          {!product.has_variants && !hidePrice && (
            <div className="mb-4">
              {isOutOfStock ? (
                <Badge className="bg-slate-700 text-white border-0 text-base px-3 py-1.5">Out of Stock</Badge>
              ) : product.price_per_sqft ? (
                <div>
                  {lotLeft && (
                    <div className="mb-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 px-3 py-1 text-sm font-semibold">⏳ {lotLabel(lotLeft, lotSqftPerBox)}</span>
                    </div>
                  )}
                  {/* Urgency pill for sale/clearance — shows discount, not the word "clearance" (Aug 20 rule) */}
                  {!hidePrice && (product.is_on_sale || product.is_clearance) && (
                    <div className="flex items-center gap-2 mb-2">
                      <span className="inline-flex items-center gap-1.5 bg-red-100 text-red-700 text-xs font-bold px-3 py-1 rounded-full border border-red-300">
                        🏷️ On Sale — Save {currentPricing.price_per_sqft > 0 ? Math.round((1 - currentPricing.sale_price_per_sqft / currentPricing.price_per_sqft) * 100) : 0}%
                      </span>
                    </div>
                  )}
                  <div className="flex items-baseline gap-2">
                    {hasDiscount ? (
                      <>
                        <span className="text-3xl font-bold text-red-600">C${parseFloat(displayPrice).toFixed(2)}</span>
                        <span className="text-lg text-slate-400 line-through">C${parseFloat(currentPricing.price_per_sqft).toFixed(2)}</span>
                      </>
                    ) : (
                      <span className="text-3xl font-bold text-slate-900">C${parseFloat(displayPrice).toFixed(2)}</span>
                    )}
                    <span className="text-sm text-slate-500">/sq.ft</span>
                  </div>
                  {/* Financing teaser — one subtle line */}
                  {financingTeaser && (
                    <Link href="/financing" className="text-xs text-slate-500 hover:text-amber-600 transition-colors mt-1 block">
                      💳 {financingTeaser} · <span className="underline">Financing options</span>
                    </Link>
                  )}
                  {/* Negotiation door — phone-first, thumb-visible under price */}
                  {!isOutOfStock && <PriceNegotiationNote />}
                </div>
              ) : (
                <span className="text-lg text-slate-500">Contact for Price</span>
              )}
            </div>
          )}

          {/* ── Stock + Save row ── */}
          <div className="flex items-center gap-3 mb-5">
            {isOutOfStock ? (
              <span className="flex items-center gap-1.5 text-sm text-slate-500">
                <span className="w-2 h-2 rounded-full bg-slate-400" />Out of Stock
              </span>
            ) : isFastPickup ? (
              <span className="flex items-center gap-1.5 text-sm text-emerald-700 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />Fast Pickup · In Stock
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-sm text-emerald-700 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />In Stock
              </span>
            )}
            <div className="w-px h-4 bg-slate-200" />
            <SaveButton product={product} user={currentUser} />
          </div>

          {/* ── Variant Selector (chip-based for has_variants) ── */}
          {product.has_variants && (
            <div className="mb-5">
              <VariantSelector product={product} onVariantChange={setSelectedJsonVariant} hidePrice={hidePrice} onSelectionSummary={setSelectionSummary} />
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

          {/* ── Key Specs (compact grid — max 4 visible, expand for more) ── */}
          {specItems.length > 0 && (
            <div className="mb-5">
              <div className="grid grid-cols-2 gap-2">
                {visibleSpecs.map(spec => (
                  <div key={spec.label} className="flex items-center gap-2 px-3 py-2 bg-slate-50 rounded-lg">
                    <span className="text-xs text-slate-500 whitespace-nowrap">{spec.label}</span>
                    {spec.href ? (
                      <Link href={spec.href} className="text-xs font-semibold text-amber-700 hover:text-amber-900 underline underline-offset-2 decoration-amber-400 truncate ml-auto" title={`See all ${spec.value} flooring`}>{spec.value}</Link>
                    ) : (
                      <span className="text-xs font-semibold text-slate-800 truncate ml-auto">{spec.value}</span>
                    )}
                  </div>
                ))}
              </div>
              {specItems.length > 4 && (
                <button onClick={() => setShowAllSpecs(!showAllSpecs)}
                  className="flex items-center gap-1 text-xs text-amber-700 hover:text-amber-800 font-medium mt-2 transition-colors">
                  {showAllSpecs ? <><ChevronUp className="w-3.5 h-3.5" /> Show less</> : <><ChevronDown className="w-3.5 h-3.5" /> +{specItems.length - 4} more specs</>}
                </button>
              )}
            </div>
          )}

          {/* ═══════════════════════════════════════
              BUY BOX or REQUEST QUOTE BOX
          ═══════════════════════════════════════ */}
          {quoteOnly ? (
            <div ref={(el) => { buyBoxRef.current = el; quoteBoxRef.current = el; }}>
              <RequestQuoteBox product={product} selectedVariant={selectedJsonVariant} pricePerSqft={isMadeToOrder && !hidePrice ? currentPricing?.price_per_sqft : null} promo={promoForQuote} />
            </div>
          ) : (
          <div ref={buyBoxRef} className="border-2 border-amber-200 rounded-2xl bg-gradient-to-b from-amber-50/80 to-white p-5 space-y-4">

            {/* Material / Installation toggle. Not on promo options: the quote calculator and the
                planner do not carry call-for-price colours. */}
            {!canBuyPromo && (
            <div className="flex rounded-lg overflow-hidden border border-amber-300">
              <button onClick={() => setBuyMode('material')}
                className={`flex-1 py-2 text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 ${buyMode === 'material' ? 'bg-amber-500 text-slate-900' : 'bg-white text-slate-600 hover:bg-amber-50'}`}>
                <Package className="w-3.5 h-3.5" />Material Only
              </button>
              <button onClick={() => setBuyMode('installation')}
                className={`flex-1 py-2 text-sm font-semibold transition-colors flex items-center justify-center gap-1.5 ${buyMode === 'installation' ? 'bg-amber-500 text-slate-900' : 'bg-white text-slate-600 hover:bg-amber-50'}`}>
                <Wrench className="w-3.5 h-3.5" />+ Installation
              </button>
            </div>
            )}

            {(canBuyPromo || buyMode === 'material') ? (
              <div className="space-y-3">
                {/* ── 1. HERO: the sqft field is the one thing to do on this page (Oct 15 2026) ── */}
                <SqftCalculator
                  variants={product.has_variants ? ((() => { try { const s = JSON.parse(product.specifications); return s.variants || []; } catch { return []; } })()) : []}
                  currentVariant={selectedJsonVariant}
                  onSqftChange={setSqftNeeded}
                  currentSqft={sqftNeeded}
                />
                {!canBuyPromo && <Link
                  href={`/planner?product=${encodeURIComponent(product.slug || slug || '')}${parseFloat(sqftNeeded) > 0 ? `&sqft=${encodeURIComponent(sqftNeeded)}` : ''}`}
                  className="block text-xs font-semibold text-amber-700 hover:text-amber-800 hover:underline"
                >Flooring more than one room? Plan the whole project →</Link>}

                {/* ── 2. Common sizes — secondary shortcut, fills the hero field ── */}
                {(!hidePrice || canBuyPromo) && !isOutOfStock && currentPricing.price_per_sqft > 0 && (
                  <div>
                    <p className="text-[11px] text-slate-500 mb-1">Or tap a common size:</p>
                    <div className="grid grid-cols-3 gap-1.5">
                    {[100, 200, 500].map((sqft) => {
                      const sqftPerBox = currentPricing.sqft_per_box || 20;
                      const boxes = Math.ceil(sqft / sqftPerBox);
                      const actualSqft = boxes * sqftPerBox;
                      const pricePerSqft = currentPricing.sale_price_per_sqft && currentPricing.sale_price_per_sqft < currentPricing.price_per_sqft
                        ? currentPricing.sale_price_per_sqft
                        : currentPricing.price_per_sqft;
                      const total = actualSqft * pricePerSqft;
                      const active = String(sqft) === String(sqftNeeded);
                      const overLotChip = !!lotLeft && sqft > lotMaxSqft;
                      return (
                        <button
                          key={sqft}
                          type="button"
                          onClick={() => setSqftNeeded(String(sqft))}
                          disabled={(product.has_variants && !selectedJsonVariant) || overLotChip}
                          title={overLotChip ? 'More than this lot' : undefined}
                          className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${active ? 'bg-amber-500 border-amber-500 text-slate-900' : 'bg-white border-slate-300 text-slate-700 hover:border-amber-400 hover:text-amber-800'}`}
                        >
                          {sqft} sqft <span className={active ? 'text-slate-800' : 'text-slate-400'}>· C${total.toFixed(0)}</span>
                        </button>
                      );
                    })}
                    </div>
                  </div>
                )}

                {/* Live calculation result */}
                {calculation && (
                  <div className={`rounded-xl border p-3 space-y-1.5 animate-fade-in-up ${calculation.hasUserSqft ? 'bg-white border-amber-300 shadow-sm' : 'bg-slate-50 border-slate-200'}`}>
                    {calculation.overLot ? (
                      <div className="text-sm text-amber-900 font-medium">
                        ⚠️ This lot covers up to {lotMaxSqft} sqft ({lotLeft} {lotLeft === 1 ? 'box' : 'boxes'}). Added the maximum. Need more? Call{' '}
                        <a href={callUrl()} className="underline font-semibold">{PHONE_DISPLAY}</a>
                      </div>
                    ) : calculation.hasUserSqft ? (
                      <div className="text-sm text-slate-700 font-medium">
                        ✓ {calculation.boxesRequired} {calculation.boxesRequired === 1 ? 'box' : 'boxes'} ({calculation.actualSqft.toFixed(1)} sqft) covers your {Number(calculation.sqftNeeded).toLocaleString()} sqft
                      </div>
                    ) : (
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-600">1 box · {calculation.sqftPerBox} sqft</span>
                        <span className="text-slate-500">C${calculation.pricePerSqft.toFixed(2)}/sqft</span>
                      </div>
                    )}
                    {calculation.hasUserSqft && calculation.extraSqft > 0 && (
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Rounded up to full boxes</span>
                        <span className="text-slate-400">+{calculation.extraSqft.toFixed(1)} sqft</span>
                      </div>
                    )}
                    {/* Dec 19 2026: the line above used to read 'Includes extra for cuts & waste', but the
                        extra is only the remainder of the last box (450 sqft could mean +1.0). Say so when
                        the spare is under 5% of the area entered. */}
                    {calculation.hasUserSqft && !calculation.overLot && calculation.extraSqft < calculation.sqftNeeded * 0.05 && (
                      <p className="text-xs text-slate-500">Is that your bare room size? Add 5 to 10% for cuts and waste.</p>
                    )}
                    <div className="flex justify-between items-baseline pt-1.5 border-t border-slate-100">
                      <span className="text-sm font-semibold text-slate-800">{calculation.hasUserSqft ? 'Your price' : 'Per box'}</span>
                      <span className="text-right">
                        {hasDiscount && (
                          <span className="block text-[11px] font-semibold text-red-600">
                            You save C${((parseFloat(currentPricing.price_per_sqft) - calculation.pricePerSqft) * calculation.actualSqft).toFixed(2)}
                          </span>
                        )}
                        <span className="text-xl font-bold text-slate-900">C${calculation.lineTotal.toFixed(2)}</span>
                      </span>
                    </div>
                    {!calculation.hasUserSqft && (
                      <p className="text-[11px] text-slate-500 pt-0.5">Enter your sq ft above for your exact total — or add a box now and adjust in the cart.</p>
                    )}
                    {/* Dynamic financing — only when total qualifies */}
                    {dynamicFinancing && (
                      <Link href="/financing" className="flex items-center justify-between pt-1.5 border-t border-dashed border-slate-200 group">
                        <span className="text-xs text-slate-500 group-hover:text-amber-600 transition-colors">💳 Or ~<strong className="text-slate-700 group-hover:text-amber-700">C${dynamicFinancing.monthly}/mo</strong> with financing</span>
                        <span className="text-[10px] text-amber-600 underline">Details</span>
                      </Link>
                    )}
                  </div>
                )}

                {/* Sale urgency note — avoids the word "clearance" unless truly discontinued (Aug 20 rule) */}
                {!hidePrice && (product.is_on_sale || product.is_clearance) && !isOutOfStock && (
                  <div className="flex items-center gap-2 py-2 px-3 bg-red-50 border border-red-200 rounded-lg">
                    <span className="text-base">🏷️</span>
                    <p className="text-xs font-semibold text-red-800">
                      {lotLeft
                        ? `End of lot — when these ${lotLeft} boxes are gone, this colour is gone.`
                        : 'Sale price — limited stock at this price'}
                    </p>
                  </div>
                )}
                {canBuyPromo && (
                  <p className="text-xs font-semibold text-red-700">🏷️ {promo.label || 'Promo'} price · ends {formatPromoUntil(promo.until)}</p>
                )}
                {/* Primary CTA: Add to Cart */}
                <Button
                  className={`w-full h-12 text-base font-bold rounded-xl transition-all ${
                    (calculation && !(product.has_variants && !selectedJsonVariant) && !isOutOfStock)
                      ? 'bg-amber-500 hover:bg-amber-600 text-slate-900 shadow-md hover:shadow-lg'
                      : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  }`}
                  onClick={handleAddToCart}
                  disabled={isAddingToCart || isOutOfStock || !calculation || (product.has_variants && !selectedJsonVariant)}
                >
                  <ShoppingCart className="w-5 h-5 mr-2" />
                  {isAddingToCart ? 'Adding...' : isOutOfStock ? (isVariantOutOfStock ? 'Special Order — Contact Us' : 'Out of Stock') : (product.has_variants && !selectedJsonVariant) ? 'Select an option' : calculation ? (calculation.hasUserSqft ? `Add to Cart · C$${calculation.lineTotal.toFixed(2)}` : `Add 1 Box · C$${calculation.lineTotal.toFixed(2)}`) : 'Add to Cart'}
                </Button>
                {/* The old "+ Add underlay, quarter round & trim →" scroll link was
                   retired Sep 11 2026 — the InstallKit now sits directly below
                   this box, so the attach is in view instead of 1000px away. */}
              </div>
            ) : (
              /* Installation mode → route to quote calculator */
              <div className="space-y-3">
                <div className="text-center py-4">
                  <div className="w-12 h-12 rounded-full bg-amber-100 flex items-center justify-center mx-auto mb-3">
                    <Ruler className="w-6 h-6 text-amber-600" />
                  </div>
                  <p className="text-sm font-semibold text-slate-800 mb-1">Get a full project quote</p>
                  <p className="text-xs text-slate-500">Materials + labour + delivery — instant estimate</p>
                </div>
                <Link href={buildInstallQuoteUrl()} className="block">
                  <Button className="w-full h-12 text-base font-bold bg-amber-500 hover:bg-amber-600 text-slate-900 rounded-xl shadow-md">
                    Get Installation Quote
                  </Button>
                </Link>
                <Link href={product?.name ? `/free-measurement?product=${encodeURIComponent(product.name)}` : '/free-measurement'} className="block">
                  <Button variant="outline" className="w-full h-10 text-sm font-semibold rounded-xl border-amber-300 text-amber-700 hover:bg-amber-50">
                    Book Free Measurement
                  </Button>
                </Link>
                {/* Financing callout — especially relevant for full project quotes */}
                <Link href="/financing" className="flex items-center gap-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200 hover:border-amber-300 transition-colors group">
                  <span className="text-lg">💳</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-slate-700 group-hover:text-amber-700">Finance your full project</p>
                    <p className="text-[10px] text-slate-500">From $68/mo · Instant approval · No prepayment penalty</p>
                  </div>
                </Link>
              </div>
            )}

            {/* Canadian-Made trust callout — is_canadian is a strong local-trust + AEO selling point;
               surfaced on the PDP buy box, not just the grid card (Abram, Aug 20). */}
            {product.is_canadian && (
              <div className="flex items-center gap-2.5 p-3 mb-3 bg-red-50 rounded-xl border border-red-200">
                <span className="text-xl leading-none">🇨🇦</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-slate-800">Canadian-Made Flooring</p>
                  <p className="text-[11px] text-slate-600 leading-snug">Built for Canadian climates — domestic manufacturing you can stand behind.</p>
                </div>
              </div>
            )}

            {/* Trust / risk-reversal strip — Stripe-secured, 14-day returns, price match, real phone */}
            <TrustStrip variant="compact" />
          </div>
          )}

          {/* Promo option on a call-for-price colour: the Reserve / quote box stays on the page,
              right under the cart. The lead still records the promo price the shopper saw. */}
          {canBuyPromo && !quoteOnly && (
            <div ref={quoteBoxRef} className="mt-4">
              <RequestQuoteBox product={product} selectedVariant={selectedJsonVariant} pricePerSqft={null} promo={promoForQuote} />
            </div>
          )}

          {/* ── S1 INSTALL KIT — ≤4 pre-checked accessories sized from the sqft
              above, one-tap add. Hidden when the floor itself is out of stock
              (no floor → no install). Shown for hide_price / MTO floors too:
              trim + baseboard are still a sale. memory/ACCESSORY-ATTACH-PLAN.md */}
          {!isOutOfStock && (
            <InstallKit
              product={product}
              floorSqft={calculation?.hasUserSqft ? calculation.sqftNeeded : addedSqft}
              onBrowseAll={scrollToAccessories}
              className="mt-4"
              suppliesCatalog={suppliesCatalog}
              openSignal={kitOpenSignal}
            />
          )}

          {/* ── Phase F: Book Free Measurement — product carried into the booking form (?product=) ── */}
          <Link
            href={product?.name ? `/free-measurement?product=${encodeURIComponent(product.name)}` : '/free-measurement'}
            className="mt-4 flex items-center justify-center gap-2 p-3 bg-white rounded-xl border border-amber-300 text-amber-700 text-sm font-semibold hover:bg-amber-50 transition-colors"
          >
            <Ruler className="w-4 h-4" />
            Book a Free In-Home Measurement
          </Link>

          {/* ── See a Sample (in-person trap — no mailing) ── */}
          <button
            type="button"
            onClick={() => setSampleModalOpen(true)}
            className="mt-3 w-full flex items-center justify-center gap-2 p-3 bg-white rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold hover:border-amber-300 hover:text-amber-700 transition-colors"
          >
            <Package className="w-4 h-4" />
            See a Sample In Person
          </button>

          {/* ── Quick Contact (below buy box, not competing with it) ── */}
          <div className="mt-4 flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
            <div className="w-9 h-9 rounded-full bg-slate-800 flex items-center justify-center flex-shrink-0">
              <Phone className="w-4 h-4 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-800">Questions? Talk to an expert</p>
              <a href="tel:6474281111" className="text-sm text-amber-600 font-medium hover:underline">(647) 428-1111</a>
            </div>
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════
          SECTION 2: BELOW THE FOLD — Description, Specs, Services
          Full-width, stacked sections with visual rhythm.
      ═══════════════════════════════════════════════════ */}

      {/* ── Description + Details ── */}
      {(description || productDetails) && (
        <section className="mt-16 max-w-3xl">
          <h2 className="text-xl font-bold text-slate-900 mb-4">About This Product</h2>
          {description && (
            <div className="relative">
              <div
                className={`prose prose-slate prose-sm max-w-none [&_p]:text-slate-600 [&_p]:leading-relaxed [&_ul]:text-slate-600 [&_li]:text-slate-600 [&_a]:text-amber-600 [&_a:hover]:text-amber-700 ${!descExpanded && shouldTruncateDesc ? 'max-h-[6.5rem] overflow-hidden' : ''}`}
                dangerouslySetInnerHTML={{ __html: description }}
              />
              {shouldTruncateDesc && !descExpanded && (
                <div className="absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-white to-transparent" />
              )}
              {shouldTruncateDesc && (
                <button onClick={() => setDescExpanded(!descExpanded)}
                  className="text-amber-600 hover:text-amber-700 text-sm font-medium mt-2 transition-colors relative z-10">
                  {descExpanded ? 'Show less' : 'Read more'}
                </button>
              )}
            </div>
          )}
          {productDetails && (
            <div
              className="mt-4 prose prose-slate prose-sm max-w-none [&_p]:text-slate-600 [&_ul]:text-slate-600 [&_li]:text-slate-600 [&_li]:leading-relaxed [&_b]:text-slate-800 [&_strong]:text-slate-800 [&_a]:text-amber-600"
              dangerouslySetInnerHTML={{ __html: productDetails }}
            />
          )}
        </section>
      )}

      {/* ── Full Specifications Table ── */}
      {specItems.length > 0 && (
        <section className="mt-12 max-w-3xl">
          <h2 className="text-xl font-bold text-slate-900 mb-4">Specifications</h2>
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            {specItems.map((spec, i) => (
              <div key={spec.label} className={`flex justify-between items-center px-4 py-3 text-sm ${i % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                <span className="text-slate-600">{spec.label}</span>
                {spec.href ? (
                  <Link href={spec.href} className="font-medium text-amber-700 hover:text-amber-900 underline underline-offset-2 decoration-amber-400">{spec.value} — see all →</Link>
                ) : (
                  <span className="font-medium text-slate-900">{spec.value}</span>
                )}
              </div>
            ))}
            {product.brand && (
              <div className={`flex justify-between items-center px-4 py-3 text-sm ${specItems.length % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                <span className="text-slate-600">Brand</span>
                <span className="font-medium text-slate-900">{brandSpecValue(product.brand)}</span>
              </div>
            )}
            {product.category && (
              <div className={`flex justify-between items-center px-4 py-3 text-sm ${(specItems.length + 1) % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                <span className="text-slate-600">Category</span>
                <span className="font-medium text-slate-900">{product.category.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}</span>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── Documents & Downloads (Docs P3, Sep 14 2026) — manufacturer warranty /
          install / care / TDS / SDS PDFs for this brand + collection, served from
          /docs/. Server-fetched in page.jsx; pure markup so it SSRs with real links. */}
      {documents?.length > 0 && (
        <DocumentsDownloads
          documents={documents}
          brand={product.brand}
          subject={product.collection || null}
          productSlug={slug}
          productName={product.name}
        />
      )}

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
            className="w-full flex items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/40 px-5 py-4 text-left hover:bg-amber-50 hover:border-amber-400 transition-colors"
          >
            <div className="min-w-0">
              <div className="font-bold text-slate-900 text-sm">Browse all accessories &amp; trim</div>
              <div className="text-xs text-slate-500 mt-0.5">
                {(product.category === 'vinyl' || product.category === 'laminate')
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
            <AccessoryBox product={product} floorSqft={calculation?.hasUserSqft ? calculation.sqftNeeded : null} />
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

      {/* ── Sample-in-person trap modal ── */}
      <SampleTrapModal open={sampleModalOpen} onOpenChange={setSampleModalOpen} product={product} />
    </div>
  );
}
