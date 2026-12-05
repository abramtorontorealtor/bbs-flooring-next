'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { entities } from '@/lib/base44-compat';
import { getSupabaseBrowserClient } from '@/lib/supabase';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Trash2, ShoppingBag, ArrowRight, Package, AlertCircle, ArrowLeft, Wrench, Zap, Lock, Truck, Phone, Minus, Plus, Tag, X, CheckCircle, CreditCard } from 'lucide-react';
import { getMonthlyPayment, FINANCEIT_LINKS } from '@/lib/financing';
import { toast } from 'sonner';
import TransitionPieces from '@/components/TransitionPieces';
import CompleteInstallStrip from '@/components/CompleteInstallStrip';
import Breadcrumbs from '@/components/Breadcrumbs';
import { getStaticBreadcrumbs } from '@/lib/breadcrumbs';
import { isSuppliesOnlyCart, hasNoFlooringLines } from '@/lib/fulfilment';
import { priceOrderLine } from '@/lib/order-line-price';

export default function CartClient() {
  const queryClient = useQueryClient();
  const [sessionId, setSessionId] = useState(null);
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(() => {
    if (typeof window === 'undefined') return null;
    try { return JSON.parse(localStorage.getItem('bbs_applied_coupon')); } catch { return null; }
  });
  const [couponError, setCouponError] = useState('');
  const { user } = useAuth();
  const isTrade = user?.role === 'trade';

  useEffect(() => {
    setSessionId(localStorage.getItem('bbs_session_id'));
  }, []);

  const { data: cartItems = [], isLoading } = useQuery({
    queryKey: ['cart', sessionId],
    queryFn: () => sessionId ? entities.CartItem.filter({ session_id: sessionId }) : [],
    enabled: !!sessionId,
    // Cart is DB truth — never serve the global 5-min cached copy. Oct 21 2026:
    // "badge says 1, cart is empty" = stale [] cached from an earlier visit.
    staleTime: 0,
    refetchOnMount: 'always',
  });

  // Batch-fetch product slugs for cart item links
  const productIds = useMemo(() => {
    return [...new Set(cartItems.filter(i => i.product_id).map(i => i.product_id))];
  }, [cartItems]);

  // Re-reads slug + LIVE stock for every flooring line on each cart visit.
  // Stock gate (Oct 16 2026): the PDP add button only sees ISR-cached data, so a
  // product can go out of stock AFTER it was added. The cart is the first place
  // we see fresh DB truth — flag OOS lines and block checkout until removed.
  const { data: cartProductMap = {} } = useQuery({
    queryKey: ['cart-products', productIds],
    queryFn: async () => {
      if (!productIds.length) return {};
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return {};
      const { data } = await supabase
        .from('products')
        .select('id, slug, in_stock, collection, brand, lot_boxes_left, hide_price, promo, has_variants, variants_json')
        .in('id', productIds);
      const map = {};
      (data || []).forEach(p => { map[p.id] = p; });
      return map;
    },
    enabled: productIds.length > 0,
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const slugMap = useMemo(() => {
    const m = {};
    Object.values(cartProductMap).forEach(p => { m[p.id] = p.slug; });
    return m;
  }, [cartProductMap]);
  // Call-for-price lines (Vidar promo options, Dec 2026): the order route bills the LIVE promo
  // price on the exact option, or refuses the order (lib/order-line-price.js). Same check here,
  // on fresh rows, so the shopper sees it in the cart: promo ended, option sold out, or the
  // price is no longer the one saved on the line. item.id -> 'ended' | 'sold_out' | 'changed'.
  const promoLineIssues = useMemo(() => {
    const m = new Map();
    cartItems.forEach((item) => {
      if (item.item_type && item.item_type !== 'product') return;
      const p = item.product_id ? cartProductMap[item.product_id] : null;
      if (!p || p.hide_price !== true || p.in_stock === false) return;
      const lp = priceOrderLine(p, item);
      if (lp.refuse) m.set(item.id, lp.refuse === 'OUT_OF_STOCK' ? 'sold_out' : 'ended');
      else if (Math.abs(lp.unit - Number(item.price_per_sqft)) > 0.004) m.set(item.id, 'changed');
    });
    return m;
  }, [cartItems, cartProductMap]);
  // Lines that block checkout until removed: sold out, or a promo line that can no longer be billed as shown.
  const outOfStockItems = useMemo(() => cartItems.filter((item) => {
    if (item.item_type && item.item_type !== 'product') return false;
    if (promoLineIssues.has(item.id)) return true;
    const p = item.product_id ? cartProductMap[item.product_id] : null;
    return !!p && p.in_stock === false;
  }), [cartItems, cartProductMap, promoLineIssues]);
  const promoIssue = (item) => { const k = promoLineIssues.get(item.id); return k && k !== 'sold_out' ? k : null; };
  const hasPromoIssue = outOfStockItems.some((item) => !!promoIssue(item));
  const outOfStockIds = useMemo(() => new Set(outOfStockItems.map(i => i.id)), [outOfStockItems]);
  const hasOutOfStock = outOfStockItems.length > 0;

  // Separate products, transitions, and accessories
  const productItems = cartItems.filter(item => !item.item_type || item.item_type === 'product');
  const transitionItems = cartItems.filter(item => item.item_type === 'transition');
  const accessoryItems = cartItems.filter(item => item.item_type === 'accessory');
  // S4: no flooring line → free showroom pickup default at checkout
  const suppliesOnly = isSuppliesOnlyCart(cartItems);
  const noFlooring = hasNoFlooringLines(cartItems); // cosmetic only (box/sqft blocks)
  
  // Get vinyl and laminate products for transition piece section
  const vinylLaminateProducts = productItems.filter(item => {
    const name = (item.product_name || '').toLowerCase();
    return name.includes('vinyl') || name.includes('laminate');
  });

  const deleteMutation = useMutation({
    mutationFn: (itemId) => entities.CartItem.delete(itemId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      window.dispatchEvent(new Event('cartUpdated'));
      toast.success('Item removed from cart');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ itemId, newSqft, product }) => {
      const sqftPerBox = product.sqft_per_box || 20;
      let boxesRequired = Math.ceil(newSqft / sqftPerBox);
      // End-of-lot: clamp to boxes left (read from the live product row; degrades silently if not loaded)
      const liveRow = product.product_id ? cartProductMap[product.product_id] : null;
      const lotLeft = liveRow && liveRow.in_stock !== false && Number.isInteger(liveRow.lot_boxes_left) && liveRow.lot_boxes_left > 0
        ? liveRow.lot_boxes_left : null;
      if (lotLeft && boxesRequired > lotLeft) {
        boxesRequired = lotLeft;
        newSqft = Math.min(newSqft, lotLeft * sqftPerBox);
        toast.error(`Only ${lotLeft} ${lotLeft === 1 ? 'box' : 'boxes'} left in this lot`);
      }
      const actualSqft = boxesRequired * sqftPerBox;
      const effectivePrice = (product.sale_price_per_sqft && product.sale_price_per_sqft < product.price_per_sqft)
        ? product.sale_price_per_sqft
        : (product.price_per_sqft || 0);
      const lineTotal = actualSqft * effectivePrice;

      return entities.CartItem.update(itemId, {
        sqft_needed: newSqft,
        boxes_required: boxesRequired,
        actual_sqft: actualSqft,
        line_total: lineTotal,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      window.dispatchEvent(new Event('cartUpdated'));
    },
  });

  const updateTransitionMutation = useMutation({
    mutationFn: ({ itemId, newQty, pricePerPiece }) => {
      return entities.CartItem.update(itemId, {
        transition_quantity: newQty,
        line_total: newQty * pricePerPiece,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      window.dispatchEvent(new Event('cartUpdated'));
    },
  });

  const updateAccessoryMutation = useMutation({
    mutationFn: ({ itemId, newQty, pricePerUnit }) => {
      return entities.CartItem.update(itemId, {
        quantity: newQty,
        transition_quantity: newQty,
        line_total: Math.round(newQty * pricePerUnit * 100) / 100,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      window.dispatchEvent(new Event('cartUpdated'));
    },
  });

  const pricingLabel = isTrade ? 'Trade account' : 'Retail Price';

  // Coupon apply handler
  const handleApplyCoupon = () => {
    setCouponError('');
    const code = couponCode.trim().toUpperCase();
    if (!code) return;
    // Hardcoded promo codes — move to Supabase table when scaling
    const PROMO_CODES = {
      'WELCOME10': { type: 'percent', value: 10, label: '10% Off' },
      'SAVE50': { type: 'fixed', value: 50, label: '$50 Off' },
    };
    const promo = PROMO_CODES[code];
    if (promo) {
      const coupon = { code, ...promo };
      setAppliedCoupon(coupon);
      setCouponCode('');
      // Persist coupon so Checkout page can read it
      try { localStorage.setItem('bbs_applied_coupon', JSON.stringify(coupon)); } catch {}
      toast.success(`Coupon "${code}" applied! ${promo.label}`);
    } else {
      setCouponError('Invalid coupon code');
    }
  };

  const totals = useMemo(() => {
    const subtotal = cartItems.reduce((sum, item) => sum + (item.line_total || 0), 0);
    let discount = 0;
    if (appliedCoupon) {
      discount = appliedCoupon.type === 'percent'
        ? subtotal * (appliedCoupon.value / 100)
        : Math.min(appliedCoupon.value, subtotal);
    }
    const discountedSubtotal = subtotal - discount;
    const taxRate = 0.13; // Ontario HST
    const tax = discountedSubtotal * taxRate;
    const total = discountedSubtotal + tax;
    const totalBoxes = productItems.reduce((sum, item) => sum + (item.boxes_required || 0), 0);
    const totalSqft = productItems.reduce((sum, item) => sum + (item.actual_sqft || 0), 0);

    return { subtotal, discount, tax, total, totalBoxes, totalSqft };
  }, [cartItems, productItems, appliedCoupon]);

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="space-y-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="bg-slate-100 rounded-2xl h-32 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!sessionId || cartItems.length === 0) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-20 text-center">
        <div>
          <ShoppingBag className="w-24 h-24 text-slate-300 mx-auto mb-6" />
          <h1 className="text-3xl font-bold text-slate-800 mb-4">Your Cart is Empty</h1>
          <p className="text-slate-600 mb-8">Start shopping to add products to your cart.</p>
          <Link href="/products">
            <Button size="lg" className="bg-amber-500 hover:bg-amber-600">
              Browse Products
              <ArrowRight className="ml-2 w-5 h-5" />
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <Breadcrumbs items={getStaticBreadcrumbs('/cart')} />

      <h1 className="text-4xl font-bold text-slate-800 mb-4">Your Cart</h1>

      {/* Urgency Banner */}
      <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-4 text-sm text-amber-800">
        <Zap className="w-4 h-4 flex-shrink-0 text-amber-600" />
        <span>Items in your cart are <strong>not reserved</strong> — complete your order to secure stock at today&apos;s price.</span>
      </div>

      {/* Trust Bar */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mb-8 text-xs text-slate-500">
        <span className="flex items-center gap-1.5"><Lock className="w-3.5 h-3.5" /> Secure Checkout</span>
        <span className="flex items-center gap-1.5"><Truck className="w-3.5 h-3.5" /> GTA Delivery</span>
        <span className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" /> <a href="tel:6474281111" className="font-medium text-amber-700 underline underline-offset-2 hover:text-amber-900">(647) 428-1111</a></span>
      </div>

      <div className="grid lg:grid-cols-3 gap-8">
        {/* Cart Items */}
        <div className="lg:col-span-2 space-y-6">
          {/* Product Items */}
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-slate-800">Flooring Products</h2>
            {productItems.map((item) => (
              <div key={item.id}>
                <Card>
                  <CardContent className="p-3 sm:p-4 md:p-6">
                    <div className="flex gap-3 md:gap-6">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24 rounded-xl overflow-hidden bg-slate-100 flex-shrink-0">
                        <img
                          src={item.image_url || '/images/product-placeholder.svg'}
                          alt={item.product_name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start gap-2">
                          <div className="flex-1 min-w-0">
                            <Link href={`/products/${slugMap[item.product_id] || item.product_id}`} className="font-semibold text-slate-800 hover:text-amber-600 transition-colors block line-clamp-2">
                              {item.product_name}
                            </Link>
                            {item.variant_label && <p className="text-sm text-slate-700 mt-1 truncate">{item.variant_label}</p>}
                            <p className="text-sm text-slate-500 mt-1 truncate">SKU: {item.sku}</p>
                            {outOfStockIds.has(item.id) && (
                              <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                                <div className="font-semibold text-sm">{promoIssue(item) === 'ended' ? 'This promo price has ended' : promoIssue(item) === 'changed' ? 'This promo price has changed' : 'Sold out since you added it'}</div>
                                <div className="mt-0.5">{promoIssue(item) ? 'Remove this line to check out, then add it again from the product page or call us for current pricing.' : 'Remove this line to check out, or pick an in-stock colour from the same collection.'}</div>
                                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                                  <Link href={`/products/${slugMap[item.product_id] || item.product_id}#collection-siblings-heading`} className="font-semibold underline hover:text-red-900">
                                    See in-stock colours →
                                  </Link>
                                  <button type="button" onClick={() => deleteMutation.mutate(item.id)} className="font-semibold underline hover:text-red-900">
                                    Remove
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                          <button
                            onClick={() => deleteMutation.mutate(item.id)}
                            className="flex-shrink-0 p-2 -mr-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                            aria-label="Remove item"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </div>

                        <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-4 text-sm">
                          <div>
                            <span className="text-slate-500 block mb-1">Sq.ft needed</span>
                            <div className="flex items-center gap-1">
                              <Button
                                variant="outline"
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => {
                                  const newSqft = Math.max(1, (item.sqft_needed || 0) - (item.sqft_per_box || 20));
                                  updateMutation.mutate({ itemId: item.id, newSqft, product: item });
                                }}
                                disabled={updateMutation.isPending}
                              >
                                <Minus className="w-3 h-3" />
                              </Button>
                              <Input
                                type="number"
                                value={item.sqft_needed || ''}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value) || 1;
                                  if (val > 0 && val <= 10000) {
                                    updateMutation.mutate({ itemId: item.id, newSqft: val, product: item });
                                  }
                                }}
                                className="h-7 w-16 text-center text-sm px-1"
                                min="1"
                                max="10000"
                              />
                              <Button
                                variant="outline"
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => {
                                  const newSqft = (item.sqft_needed || 0) + (item.sqft_per_box || 20);
                                  updateMutation.mutate({ itemId: item.id, newSqft, product: item });
                                }}
                                disabled={updateMutation.isPending}
                              >
                                <Plus className="w-3 h-3" />
                              </Button>
                            </div>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Boxes required</span>
                            <span className="font-semibold text-amber-600 flex items-center gap-1">
                              <Package className="w-4 h-4" />
                              {item.boxes_required}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Actual sq.ft</span>
                            <span className="font-medium">{item.actual_sqft?.toFixed(1)}</span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Line total</span>
                            <span className="font-bold text-lg">C${item.line_total?.toFixed(2)}</span>
                          </div>
                        </div>

                        <div className="mt-3 text-sm text-slate-500">
                          C${item.price_per_sqft?.toFixed(2)}/sq.ft × {item.actual_sqft?.toFixed(1)} sq.ft
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            ))}
          </div>

          {/* Installation upsell removed — was an exit ramp mid-checkout funnel.
             Moved to order confirmation page instead (post-purchase upsell). */}

          {/* Inline transition pieces — vinyl/laminate products only.
             BUGFIX (Aug 13): was gated `transitionItems.length === 0`, so once a
             customer added ONE transition (e.g. a reducer) the add box vanished and
             they couldn't add a second type (T-moulding) from the cart — "the website
             gave me a hard time" (Katherine Castelo, BBS-10044). Now always shown so
             every transition type stays addable regardless of what's already in cart. */}
          {vinylLaminateProducts.length > 0 && (
            <div className="space-y-4">
              {vinylLaminateProducts.map((item) => (
                <TransitionPieces
                  key={`trans-${item.id}`}
                  product={item}
                  sessionId={sessionId}
                  onTransitionAdded={() => queryClient.invalidateQueries({ queryKey: ['cart'] })}
                />
              ))}
            </div>
          )}

          {/* Accessory Items — underlay / quarter round / baseboards */}
          {accessoryItems.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-xl font-semibold text-slate-800 flex items-center gap-2">
                <Package className="w-5 h-5 text-amber-600" />
                Accessories
              </h2>
              {accessoryItems.map((item) => {
                const qty = item.quantity || item.transition_quantity || 1;
                const pricePerUnit = qty > 0 ? (item.line_total || 0) / qty : 0;
                return (
                  <div key={item.id}>
                    <Card className="border-amber-200">
                      <CardContent className="p-4 sm:p-6">
                        <div className="flex gap-3 justify-between items-start">
                          <div className="flex gap-3 flex-1 min-w-0">
                            {item.image_url && (
                              <img src={item.image_url} alt={item.product_name} className="w-14 h-14 rounded-lg object-cover bg-slate-50 flex-shrink-0" />
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="font-semibold text-slate-800 text-sm">{item.product_name}</div>
                              {item.parent_product_name && (
                                <p className="text-xs text-slate-500 mt-0.5">For: {item.parent_product_name}</p>
                              )}
                              <div className="mt-2 flex items-center gap-3">
                                <span className="text-sm text-slate-500">Qty:</span>
                                <div className="flex items-center gap-1">
                                  <Button
                                    variant="outline"
                                    size="icon"
                                    className="h-7 w-7"
                                    onClick={() => {
                                      const newQty = Math.max(1, qty - 1);
                                      updateAccessoryMutation.mutate({ itemId: item.id, newQty, pricePerUnit });
                                    }}
                                    disabled={updateAccessoryMutation.isPending || qty <= 1}
                                  >
                                    <Minus className="w-3 h-3" />
                                  </Button>
                                  <Input
                                    type="number"
                                    value={qty}
                                    onChange={(e) => {
                                      const val = Math.max(1, parseInt(e.target.value) || 1);
                                      if (val <= 200) updateAccessoryMutation.mutate({ itemId: item.id, newQty: val, pricePerUnit });
                                    }}
                                    className="h-7 w-14 text-center text-sm px-1"
                                    min="1"
                                    max="200"
                                  />
                                  <Button
                                    variant="outline"
                                    size="icon"
                                    className="h-7 w-7"
                                    onClick={() => updateAccessoryMutation.mutate({ itemId: item.id, newQty: qty + 1, pricePerUnit })}
                                    disabled={updateAccessoryMutation.isPending}
                                  >
                                    <Plus className="w-3 h-3" />
                                  </Button>
                                </div>
                                <span className="text-sm text-slate-500">× C${pricePerUnit.toFixed(2)}</span>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                            <div className="text-right">
                              <div className="font-bold text-lg">C${item.line_total?.toFixed(2)}</div>
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => deleteMutation.mutate(item.id)}
                              className="text-slate-400 hover:text-red-500"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                );
              })}
            </div>
          )}

          {/* Transition Items */}
          {transitionItems.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-xl font-semibold text-slate-800 flex items-center gap-2">
                <Wrench className="w-5 h-5 text-amber-600" />
                Transition Pieces
              </h2>
              {transitionItems.map((item) => {
                const pricePerPiece = item.transition_quantity > 0 ? item.line_total / item.transition_quantity : 25;
                return (
                <div key={item.id}>
                  <Card className="border-amber-200">
                    <CardContent className="p-6">
                      <div className="flex justify-between items-start gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-slate-800">{item.product_name}</div>
                          <p className="text-xs text-slate-500 mt-1">Matches: {item.parent_product_name}</p>
                          <div className="mt-3 flex items-center flex-wrap gap-3">
                            <span className="text-sm text-slate-500">Qty:</span>
                            <div className="flex items-center gap-1">
                              <Button
                                variant="outline"
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => {
                                  const newQty = Math.max(1, (item.transition_quantity || 1) - 1);
                                  updateTransitionMutation.mutate({ itemId: item.id, newQty, pricePerPiece });
                                }}
                                disabled={updateTransitionMutation.isPending || (item.transition_quantity || 1) <= 1}
                              >
                                <Minus className="w-3 h-3" />
                              </Button>
                              <Input
                                type="number"
                                value={item.transition_quantity || 1}
                                onChange={(e) => {
                                  const val = Math.max(1, parseInt(e.target.value) || 1);
                                  if (val <= 50) {
                                    updateTransitionMutation.mutate({ itemId: item.id, newQty: val, pricePerPiece });
                                  }
                                }}
                                className="h-7 w-14 text-center text-sm px-1"
                                min="1"
                                max="50"
                              />
                              <Button
                                variant="outline"
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => {
                                  const newQty = (item.transition_quantity || 1) + 1;
                                  updateTransitionMutation.mutate({ itemId: item.id, newQty, pricePerPiece });
                                }}
                                disabled={updateTransitionMutation.isPending}
                              >
                                <Plus className="w-3 h-3" />
                              </Button>
                            </div>
                            <span className="text-sm text-slate-500">× C${pricePerPiece.toFixed(2)}/piece</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="text-right">
                            <div className="font-bold text-lg">C${item.line_total?.toFixed(2)}</div>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deleteMutation.mutate(item.id)}
                            className="text-slate-400 hover:text-red-500"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Order Summary */}
        <div>
          <Card className="sticky top-32">
            <CardHeader>
              <CardTitle>Order Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* S4: boxes/coverage are flooring metrics — hide "0 boxes / 0.0 sq.ft" for supplies-only carts */}
              {!noFlooring && (
              <div className="bg-amber-50 rounded-xl p-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600">Total Boxes</span>
                  <span className="font-semibold flex items-center gap-1">
                    <Package className="w-4 h-4 text-amber-600" />
                    {totals.totalBoxes}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600">Total Coverage</span>
                  <span className="font-semibold">{totals.totalSqft.toFixed(1)} sq.ft</span>
                </div>
              </div>
              )}

              {!noFlooring && <Separator />}

              {isTrade && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs text-emerald-800 flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 flex-shrink-0" />
                  <span><strong>Trade account</strong> — trade pricing is confirmed on your quote. Call or text <a href="tel:+16474281111" className="underline">(647) 428-1111</a> before paying for job pricing.</span>
                </div>
              )}
              {!isTrade && (
                <p className="text-xs text-slate-500">Contractor or builder? <Link href="/contractor-flooring" className="text-amber-700 underline">Apply for a trade account</Link> — approved within one business day.</p>
              )}

              {/* Coupon Code */}
              <div className="space-y-2">
                {appliedCoupon ? (
                  <div className="flex items-center justify-between bg-green-50 border border-green-200 rounded-lg px-3 py-2">
                    <div className="flex items-center gap-2">
                      <Tag className="w-4 h-4 text-green-600" />
                      <span className="text-sm font-medium text-green-700">{appliedCoupon.code}</span>
                      <span className="text-xs text-green-600">({appliedCoupon.label})</span>
                    </div>
                    <button onClick={() => setAppliedCoupon(null)} className="text-green-500 hover:text-red-500 transition-colors">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className="flex gap-2">
                      <Input
                        placeholder="Promo code"
                        value={couponCode}
                        onChange={(e) => { setCouponCode(e.target.value); setCouponError(''); }}
                        onKeyDown={(e) => e.key === 'Enter' && handleApplyCoupon()}
                        className="text-sm h-9"
                      />
                      <Button variant="outline" size="sm" onClick={handleApplyCoupon} className="h-9 px-4 whitespace-nowrap">
                        Apply
                      </Button>
                    </div>
                    {couponError && <p className="text-xs text-red-500 mt-1">{couponError}</p>}
                  </div>
                )}
              </div>

              <Separator />

              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-600">Subtotal</span>
                  <span className="font-medium">C${totals.subtotal.toFixed(2)}</span>
                </div>
                {totals.discount > 0 && (
                  <div className="flex justify-between text-green-600">
                    <span>Discount</span>
                    <span className="font-medium">−C${totals.discount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-600">HST (13%)</span>
                  <span className="font-medium">C${totals.tax.toFixed(2)}</span>
                </div>
                {/* A18: surface delivery fee here instead of hiding it until checkout */}
                {suppliesOnly ? (
                  <div className="flex items-start gap-2 rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-900">
                    <CheckCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-emerald-600" />
                    <span>Free showroom pickup in Markham &mdash; we confirm your pickup date within 1 business day. Delivery $140 garage / $200 inside.</span>
                  </div>
                ) : (
                <div className="flex justify-between">
                  <span className="text-slate-600">Delivery</span>
                  <span className="font-medium text-slate-500 text-sm text-right">Free pickup · $140 garage · $200 inside<br/><span className="text-xs">chosen at checkout</span></span>
                </div>
                )}
              </div>

              <Separator />

              <div className="flex justify-between text-lg">
                <span className="font-semibold">Total <span className="text-xs font-normal text-slate-400">(before delivery)</span></span>
                <span className="font-bold text-xl">C${totals.total.toFixed(2)}</span>
              </div>

              {/* A2: surface the 25% restocking policy upfront, not only at checkout */}
              <p className="text-xs text-slate-400 mt-1">Returns accepted within 14 days in-store · 25% restocking fee on returned uninstalled product. See our <a href="/return-policy" className="underline hover:text-slate-600">return policy</a>.</p>

              {/* Financing callout — show when cart total qualifies ($1000+) */}
              {totals.total >= 1000 && (() => {
                const monthly = getMonthlyPayment(Math.round(totals.total));
                if (!monthly) return null;
                return (
                  <div className="bg-gradient-to-r from-slate-800 to-slate-700 rounded-xl p-4 text-white">
                    <div className="flex items-center gap-2 mb-1.5">
                      <CreditCard className="w-4 h-4 text-amber-400" />
                      <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">Financing Available</span>
                    </div>
                    <p className="text-lg font-bold mb-0.5">
                      As low as <span className="text-amber-400">C${monthly}/mo</span>
                    </p>
                    <p className="text-[11px] text-slate-400 mb-3">On approved credit · No prepayment penalty</p>
                    <div className="flex gap-2">
                      <a
                        href={FINANCEIT_LINKS.freeProgram}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-900 font-bold text-xs text-center py-2 rounded-lg transition-colors"
                      >
                        Apply Now
                      </a>
                      <Link
                        href="/financing"
                        className="flex-1 bg-white/10 hover:bg-white/20 text-white font-semibold text-xs text-center py-2 rounded-lg transition-colors border border-white/20"
                      >
                        Learn More
                      </Link>
                    </div>
                  </div>
                );
              })()}

              {/* Complete-your-install attach-sell — highest-intent moment, above CTA.
                 Surfaces top 2-3 accessories for the floors in cart, one-tap add.
                 Renders null when no vinyl/laminate floor or everything's already added. */}
              <CompleteInstallStrip
                cartItems={cartItems}
                productItems={productItems}
                sessionId={sessionId}
                onAdded={() => queryClient.invalidateQueries({ queryKey: ['cart'] })}
              />

              {hasOutOfStock && (
                <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 flex gap-2">
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <span>{outOfStockItems.length === 1 ? '1 item' : `${outOfStockItems.length} items`} {hasPromoIssue ? 'can no longer be ordered as shown' : (outOfStockItems.length === 1 ? 'is now sold out' : 'are now sold out')}. Remove {outOfStockItems.length === 1 ? 'it' : 'them'}{hasPromoIssue ? '' : ' (or swap for an in-stock colour)'} to continue to checkout.</span>
                </div>
              )}
              <Link href={hasOutOfStock ? '#' : '/checkout'} className="block" aria-disabled={hasOutOfStock} onClick={(e) => { if (hasOutOfStock) { e.preventDefault(); toast.error(hasPromoIssue ? 'Remove the flagged item to continue.' : 'Remove the sold-out item to continue.'); } }}>
                <Button
                  size="lg"
                  className="w-full bg-amber-500 hover:bg-amber-600 py-6 text-lg disabled:opacity-60"
                  disabled={hasOutOfStock}
                  onClick={() => {
                    if (hasOutOfStock) return;
                    // GA4 begin_checkout event
                    if (typeof window !== 'undefined' && window.gtag) {
                      window.gtag('event', 'begin_checkout', {
                        currency: 'CAD',
                        value: totals.total,
                        items: cartItems.map(item => ({
                          item_id: item.product_id,
                          item_name: item.product_name,
                          price: item.price_per_sqft,
                          quantity: item.actual_sqft
                        }))
                      });
                    }

                    // Meta Pixel — InitiateCheckout
                    if (typeof window !== 'undefined' && typeof window.fbq === 'function') {
                      window.fbq('track', 'InitiateCheckout', { value: totals.total, currency: 'CAD', num_items: cartItems.length });
                    }
                  }}
                >
                  Proceed to Checkout
                  <ArrowRight className="ml-2 w-5 h-5" />
                </Button>
              </Link>

              <div className="space-y-2 mt-4">
                {!noFlooring && (
                <div className="flex items-start gap-2 text-xs text-slate-500">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>Flooring is sold in full boxes only. Prices shown are per square foot.</span>
                </div>
                )}
                <div className="flex items-start gap-2 text-xs text-slate-500">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>Note: We deliver throughout Ontario. If you are outside our main service area (GTA), shipping rates may vary. Please contact us for a custom delivery quote.</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
