'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { entities } from '@/lib/base44-compat';
import { getSupabaseBrowserClient } from '@/lib/supabase';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Trash2, ShoppingBag, ArrowRight, Package, AlertCircle, ArrowLeft, Wrench, Zap, Lock, Truck, Phone, Minus, Plus, CheckCircle } from 'lucide-react';
import { getMonthlyPayment, FINANCEIT_LINKS } from '@/lib/financing';
import { toast } from 'sonner';
import CartFloorAddons from '@/components/CartFloorAddons';
import CartQuoteBox from '@/components/CartQuoteBox';
import { cartQuoteHold } from '@/lib/cart-quote-hold';
import { track } from '@/lib/track';
import Breadcrumbs from '@/components/Breadcrumbs';
import { getStaticBreadcrumbs } from '@/lib/breadcrumbs';
import { isSuppliesOnlyCart, hasNoFlooringLines, SUPPLIES_PICKUP_LABEL } from '@/lib/fulfilment';
import { CART_FEE_NOTE, CART_FEE_SHORT, DELIVERY_OPTIONS, FREIGHT_LABEL, FREIGHT_ZONE_NAME, deliveredTotals, feeLabel, readDeliveryChoice, saveDeliveryChoice, totalLabel } from '@/lib/checkout-totals';
import { priceOrderLine } from '@/lib/order-line-price';
import { usePriceLink } from '@/lib/price-link/use-price-link';
import { useTradeCart } from '@/lib/trade/use-trade-cart';
import { storedLine } from '@/lib/trade/cart-lines';
import { TRADE_RATE } from '@/lib/trade-price';

export default function CartClient() {
  const queryClient = useQueryClient();
  const [sessionId, setSessionId] = useState(null);
  const { user } = useAuth();
  const isTrade = user?.role === 'trade';
  const [justAdded, setJustAdded] = useState(null); // { product_id, sku } written by the product page on Add to Cart
  const [editId, setEditId] = useState(null);       // floor line whose sq ft stepper is open
  const [cutMap, setCutMap] = useState({});         // item.id -> sq ft before the '10% extra for cuts' tap
  const [ctaInView, setCtaInView] = useState(false);
  const [delivery, setDelivery] = useState('');     // 'delivery' | 'inside' | 'pickup', '' until picked
  const ctaRef = useRef(null);
  const quoteRef = useRef(null); // wraps the price-in-writing box ($1,000+)
  const viewSent = useRef(false);
  const setCut = (id, prev) => setCutMap((m) => {
    if (prev == null && !(id in m)) return m;
    const n = { ...m };
    if (prev == null) delete n[id]; else n[id] = prev;
    try { localStorage.setItem('bbs_cut_extra', JSON.stringify(n)); } catch { /* private mode */ }
    return n;
  });

  useEffect(() => {
    setSessionId(localStorage.getItem('bbs_session_id'));
    setDelivery(readDeliveryChoice()); // picked earlier in this tab, here or at checkout
    try {
      const a = JSON.parse(sessionStorage.getItem('bbs_cart_added'));
      sessionStorage.removeItem('bbs_cart_added');
      if (a && a.product_id && Date.now() - a.t < 10 * 60 * 1000) {
        setJustAdded(a);
        // Arriving from Add to Cart on a scrolled product page, the router's smooth scroll stopped with the
        // top of this page under the sticky header (phone: title hidden, the green label clipped). Open at the top.
        const toTop = () => { try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch { window.scrollTo(0, 0); } };
        toTop();
        requestAnimationFrame(toTop);
      }
    } catch { /* nothing was just added */ }
    try { setCutMap(JSON.parse(localStorage.getItem('bbs_cut_extra')) || {}); } catch { /* private mode */ }
  }, []);

  const { data: rawCartItems = [], isLoading } = useQuery({
    queryKey: ['cart', sessionId],
    queryFn: () => sessionId ? entities.CartItem.filter({ session_id: sessionId }) : [],
    enabled: !!sessionId,
    // Cart is DB truth — never serve the global 5-min cached copy. Oct 21 2026:
    // "badge says 1, cart is empty" = stale [] cached from an earlier visit.
    staleTime: 0,
    refetchOnMount: 'always',
  });

  // Trade price (Dec 25 2026): an approved trade account sees each regular-price floor at its
  // trade price, the figure the order route bills (lib/trade/cart-lines.js). The saved rows keep
  // the regular price; for everyone else `cartItems` is the saved rows, untouched.
  const tradeCart = useTradeCart(rawCartItems);
  const cartItems = tradeCart.items;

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
  // A price link (a price Abram set for this customer, app/q/[code]): its lines keep the quoted
  // price and a fixed quantity; the order route bills them from the link. `issues` = a line that
  // still shows a quoted price the link can no longer bill.
  const priceLink = usePriceLink(cartItems);
  const quoteIssue = (item) => priceLink.issues.get(item.id) || null;
  const promoLineIssues = useMemo(() => {
    const m = new Map();
    cartItems.forEach((item) => {
      if (item.item_type && item.item_type !== 'product') return;
      if (priceLink.quoted.has(item.id) || priceLink.issues.has(item.id)) return;
      const p = item.product_id ? cartProductMap[item.product_id] : null;
      if (!p || p.hide_price !== true || p.in_stock === false) return;
      const lp = priceOrderLine(p, item);
      if (lp.refuse) m.set(item.id, lp.refuse === 'OUT_OF_STOCK' ? 'sold_out' : 'ended');
      else if (Math.abs(lp.unit - Number(item.price_per_sqft)) > 0.004) m.set(item.id, 'changed');
    });
    return m;
  }, [cartItems, cartProductMap, priceLink]);
  // The date the cart quote box promises the price to (lib/cart-quote-hold.js): 7 days, or a
  // supplier promo's last day when a line is billed at a promo price that ends sooner. The
  // quote route works out the same date on the server; the email carries the server's.
  const quoteHeldTo = useMemo(() => cartQuoteHold(cartItems.map((item) => {
    const p = item.product_id && (!item.item_type || item.item_type === 'product') ? cartProductMap[item.product_id] : null;
    const lp = p ? priceOrderLine(p, item) : null;
    return { name: item.product_name, promoUntil: lp?.source === 'promo' ? lp.promo?.until : null };
  })).heldTo, [cartItems, cartProductMap]);

  // Lines that block checkout until removed: sold out, or a promo line that can no longer be billed as shown.
  const outOfStockItems = useMemo(() => cartItems.filter((item) => {
    if (item.item_type && item.item_type !== 'product') return false;
    if (promoLineIssues.has(item.id) || priceLink.issues.has(item.id)) return true;
    const p = item.product_id ? cartProductMap[item.product_id] : null;
    return !!p && p.in_stock === false;
  }), [cartItems, cartProductMap, promoLineIssues, priceLink]);
  const promoIssue = (item) => { const k = promoLineIssues.get(item.id); return k && k !== 'sold_out' ? k : null; };
  const hasPromoIssue = outOfStockItems.some((item) => !!promoIssue(item) || !!quoteIssue(item));
  const quoteIssueTitle = (item) => (quoteIssue(item) === 'changed' ? 'The quantity no longer matches your quoted price'
    : priceLink.link?.state === 'expired' ? `Your quoted price ended on ${priceLink.heldLabel}`
      : priceLink.link?.state === 'ordered' ? 'Your quoted price was already used on an order'
        : 'Your quoted price is no longer active');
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
    mutationFn: ({ itemId, newSqft, product: shownLine, fromCut }) => {
      // The row is saved at the regular price; a trade line on screen is never written back.
      const product = storedLine(shownLine);
      if (!fromCut) setCut(itemId, null);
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

  // The promo code box is gone (Dec 20 2026): it lowered the total on screen while the order route
  // bills the full price. A code a shopper stored earlier is dropped here so nothing reads it again.
  useEffect(() => {
    try { localStorage.removeItem('bbs_applied_coupon'); } catch {}
  }, []);

  const totals = useMemo(() => {
    const subtotal = cartItems.reduce((sum, item) => sum + (item.line_total || 0), 0);
    const { tax, total } = deliveredTotals({ subtotal }); // goods + HST, no delivery
    const totalBoxes = productItems.reduce((sum, item) => sum + (item.boxes_required || 0), 0);
    const totalSqft = productItems.reduce((sum, item) => sum + (item.actual_sqft || 0), 0);

    return { subtotal, tax, total, totalBoxes, totalSqft };
  }, [cartItems, productItems]);

  // What the summary and the Checkout button show: the same subtotal plus the picked delivery and
  // HST on both. `totals` stays goods only (monthly figure, quote box, begin_checkout).
  const delivered = deliveredTotals({ subtotal: totals.subtotal, delivery });
  const pickDelivery = (value) => {
    setDelivery(value);
    saveDeliveryChoice(value);
    track('cart_delivery_choice', { meta: { choice: value, subtotal: Math.round(totals.subtotal * 100) / 100 } });
  };

  // Financeit estimate for the line under Checkout: null under $1,000.
  const financeMonthly = totals.total >= 1000 ? getMonthlyPayment(Math.round(totals.total)) : null;

  // The line the shopper just added on a product page (latest row for that product).
  const justId = useMemo(() => {
    if (!justAdded) return null;
    const c = productItems.filter((i) => i.product_id === justAdded.product_id && (!justAdded.sku || i.sku === justAdded.sku));
    if (!c.length) return null;
    return c.reduce((a, b) => (String(b.created_at || b.created_date || '') > String(a.created_at || a.created_date || '') ? b : a)).id;
  }, [justAdded, productItems]);

  // cart_view: once per visit to the cart, when it has loaded with something in it.
  useEffect(() => {
    if (viewSent.current || isLoading || !sessionId || cartItems.length === 0) return;
    viewSent.current = true;
    track('cart_view', { meta: { lines: cartItems.length, floors: productItems.length, subtotal: Math.round(totals.subtotal * 100) / 100, after_add: !!justAdded } });
  }, [isLoading, sessionId, cartItems.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Phone bar shows only while the Checkout button in the summary is still below the screen:
  // it hides once that button is on screen and stays hidden past it (it would sit on the footer).
  // One exception, $1,000+ carts: it returns while the price-in-writing box is on screen with the
  // button hidden under the header (see read() below).
  // Read from the button's position on every scroll / resize / layout change: an observer alone
  // misses the jump back to the top after a route change from a scrolled product page.
  useEffect(() => {
    const el = ctaRef.current;
    if (!el) return;
    let raf = 0;
    const read = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      // $1,000+ carts: once the Checkout block has gone up under the site header and the
      // price-in-writing box is what is on screen, the bar comes back; past the box it stays away.
      const box = quoteRef.current ? quoteRef.current.getBoundingClientRect() : null;
      const headerBottom = box ? (document.querySelector('header')?.getBoundingClientRect().bottom || 0) : 0;
      const boxOnly = !!box && box.height > 0 && r.bottom <= headerBottom && box.bottom > headerBottom + 48;
      setCtaInView(r.top < window.innerHeight && !boxOnly);
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(read); };
    read();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(queue) : null;
    if (io) io.observe(el);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(queue) : null;
    if (ro) ro.observe(document.body);
    return () => {
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      if (io) io.disconnect();
      if (ro) ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [isLoading, sessionId, cartItems.length]);

  // Boxes left in a counted lot for this line, else null (same read the sq ft stepper uses).
  const lotLeftFor = (item) => {
    const row = item.product_id ? cartProductMap[item.product_id] : null;
    return row && row.in_stock !== false && Number.isInteger(row.lot_boxes_left) && row.lot_boxes_left > 0 ? row.lot_boxes_left : null;
  };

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
            <Button size="lg" className="bg-amber-500 hover:bg-amber-600 text-slate-900">
              Browse Products
              <ArrowRight className="ml-2 w-5 h-5" />
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const checkoutButton = () => (
              <Link href={hasOutOfStock ? '#' : '/checkout'} className="block" aria-disabled={hasOutOfStock} onClick={(e) => { if (hasOutOfStock) { e.preventDefault(); toast.error(hasPromoIssue ? 'Remove the flagged item to continue.' : 'Remove the sold-out item to continue.'); } }}>
                <Button
                  size="lg"
                  className="w-full bg-amber-500 hover:bg-amber-600 py-6 text-lg disabled:opacity-60 text-slate-900"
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
                  Checkout · C${delivered.total.toFixed(2)}
                  <ArrowRight className="ml-2 w-5 h-5" />
                </Button>
              </Link>
  );

  return (
    <div className="max-w-6xl mx-auto px-4 pt-4 pb-28 lg:py-8" data-cart>
      <div className="hidden sm:block">
        <Breadcrumbs items={getStaticBreadcrumbs('/cart')} />
      </div>

      <h1 className="text-xl sm:text-3xl font-bold text-slate-800 mb-3 sm:mb-5">Your Cart</h1>

      <div className="grid lg:grid-cols-3 gap-8">
        {/* Cart Items. min-w-0 on both columns: without it a grid column is never narrower than its widest
            row, and the accessory row (photo + stepper + price + bin) pushed the whole cart off a phone. */}
        <div className="min-w-0 lg:col-span-2 space-y-6">
          {/* Product Items */}
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-slate-800">Flooring Products</h2>
            {productItems.map((item) => (
              <div key={item.id}>
                <Card className={item.id === justId ? 'border-emerald-300 bg-emerald-50' : ''} data-cart-line>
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
                            {item.id === justId && <div className="text-xs font-bold uppercase tracking-wide text-emerald-700" data-just-added>✓ Added to your cart</div>}
                            <Link href={`/products/${slugMap[item.product_id] || item.product_id}`} className="font-semibold text-slate-800 hover:text-amber-600 transition-colors block line-clamp-2">
                              {item.product_name}
                            </Link>
                            {item.variant_label && <p className="text-sm text-slate-700 mt-1 truncate">{item.variant_label}</p>}
                            <p className="text-sm text-slate-500 mt-1 truncate">SKU: {item.sku}</p>
                            {outOfStockIds.has(item.id) && (
                              <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                                <div className="font-semibold text-sm">{quoteIssue(item) ? quoteIssueTitle(item) : promoIssue(item) === 'ended' ? 'This promo price has ended' : promoIssue(item) === 'changed' ? 'This promo price has changed' : 'Sold out since you added it'}</div>
                                <div className="mt-0.5">{quoteIssue(item) === 'changed' ? 'Open your price link again to reset it, or remove this line to check out.' : quoteIssue(item) ? 'Remove this line to check out, or call or text us for a current price.' : promoIssue(item) ? 'Remove this line to check out, then add it again from the product page or call us for current pricing.' : 'Remove this line to check out, or pick an in-stock colour from the same collection.'}</div>
                                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                                  {!quoteIssue(item) && (
                                    <Link href={`/products/${slugMap[item.product_id] || item.product_id}#collection-siblings-heading`} className="font-semibold underline hover:text-red-900">
                                      See in-stock colours →
                                    </Link>
                                  )}
                                  <button type="button" onClick={() => deleteMutation.mutate(item.id)} className="font-semibold underline hover:text-red-900">
                                    Remove
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="mt-1 flex items-baseline justify-between gap-3">
                          <span className="text-sm text-slate-600" data-line-facts>{item.boxes_required} {item.boxes_required === 1 ? 'box' : 'boxes'} · {item.actual_sqft?.toFixed(1)} sq ft · C${item.price_per_sqft?.toFixed(2)}/sq ft</span>
                          <span className="whitespace-nowrap text-base font-extrabold text-slate-900" data-line-total>C${item.line_total?.toFixed(2)}</span>
                        </div>
                        {item.trade_regular_price != null && (
                          <p className="mt-0.5 text-xs font-medium text-emerald-700" data-trade-line>
                            Trade price · regular C${Number(item.trade_regular_price).toFixed(2)}/sq ft
                          </p>
                        )}
                        {priceLink.quoted.has(item.id) && (
                          <div className="mt-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900" data-quoted-line>
                            <div className="font-semibold">Your quoted price{priceLink.heldLabel ? `, held to ${priceLink.heldLabel}` : ''}</div>
                            <div className="mt-0.5 text-emerald-800">The price is for this quantity. Need more or less? Call or text us and we will update it.</div>
                          </div>
                        )}
                        <div className="mt-1 flex items-center gap-6 text-sm font-semibold text-amber-800">
                          {!priceLink.quoted.has(item.id) && !quoteIssue(item) && (
                            <button type="button" className="py-2 hover:underline" aria-expanded={editId === item.id} onClick={() => setEditId(editId === item.id ? null : item.id)}>Change sq ft</button>
                          )}
                          <button type="button" className="py-2 hover:underline" onClick={() => deleteMutation.mutate(item.id)}>Remove</button>
                        </div>
                        {editId === item.id && !priceLink.quoted.has(item.id) && (
                          <div className="mt-2 text-sm" data-line-edit>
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
                          </div>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
                {!outOfStockIds.has(item.id) && (
                  <CartFloorAddons
                    item={item}
                    cartItems={cartItems}
                    sessionId={sessionId}
                    lotLeft={lotLeftFor(item)}
                    cutPrev={cutMap[item.id] ?? null}
                    busy={updateMutation.isPending}
                    onCutAdd={(c) => { setCut(item.id, item.sqft_needed); updateMutation.mutate({ itemId: item.id, newSqft: c.newSqft, product: item, fromCut: true }); }}
                    onCutUndo={() => { const prev = cutMap[item.id]; setCut(item.id, null); updateMutation.mutate({ itemId: item.id, newSqft: prev, product: item, fromCut: true }); }}
                    onAdded={() => queryClient.invalidateQueries({ queryKey: ['cart'] })}
                  />
                )}
              </div>
            ))}
          </div>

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
        <div className="min-w-0">
          <Card className="sticky top-[calc(var(--header-h)+1rem)]">
            <CardHeader>
              <CardTitle>Order Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {isTrade && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs text-emerald-800 flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 flex-shrink-0" />
                  <span data-trade-summary>
                    {tradeCart.lines > 0 ? (
                      <><strong>Trade account.</strong> Your trade price, C${TRADE_RATE.toFixed(2)} a sq ft off, is on {tradeCart.lines === 1 ? 'the floor' : `${tradeCart.lines} floors`} in this cart: C${tradeCart.saved.toFixed(2)} off.</>
                    ) : (
                      <><strong>Trade account.</strong> The trade price is C${TRADE_RATE.toFixed(2)} a sq ft off regular-price floors. Sale, clearance and promo prices stay as they are.</>
                    )}{' '}
                    Over 2,000 sq ft? Call or text <a href="tel:+16474281111" className="underline">(647) 428-1111</a> for a project price.
                  </span>
                </div>
              )}
              {!isTrade && (
                <p className="text-xs text-slate-500">Contractor or builder? <Link href="/contractor-flooring" className="text-amber-700 underline">Apply for a trade account</Link>.</p>
              )}

              <Separator />

              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-600">Subtotal</span>
                  <span className="font-medium">C${totals.subtotal.toFixed(2)}</span>
                </div>
                {/* A18: the delivery fee is shown here, not first at checkout. Dec 26 2026: picked here too, so the
                    total below is the delivered one. Nothing is pre-selected; checkout starts from this choice. */}
                {suppliesOnly && (
                  <div className="flex items-start gap-2 rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-900">
                    <CheckCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-emerald-600" />
                    <span>Free showroom pickup in Markham. We confirm your pickup date within 1 business day.</span>
                  </div>
                )}
                <div className="py-1" data-cart-delivery>
                  <p id="cart-delivery-title" className="mb-2 text-sm font-semibold text-slate-800">Delivery or Pickup</p>
                  <RadioGroup value={delivery} onValueChange={pickDelivery} aria-labelledby="cart-delivery-title" className="gap-2">
                    {DELIVERY_OPTIONS.map((o) => (
                      <label
                        key={o.value}
                        htmlFor={`cart-${o.value}`}
                        className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border-2 px-3 py-2 text-sm transition-colors ${delivery === o.value ? 'border-amber-500 bg-amber-50' : 'border-slate-200'}`}
                      >
                        <RadioGroupItem value={o.value} id={`cart-${o.value}`} className="flex-shrink-0" data-testid={`cart-delivery-${o.testId}`} />
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium text-slate-800">{o.value === 'pickup' && suppliesOnly ? SUPPLIES_PICKUP_LABEL : o.label}</span>
                          {o.note && <span className="block text-xs text-slate-500">{o.note}</span>}
                        </span>
                        <span className={`whitespace-nowrap font-semibold ${o.fee > 0 ? 'text-slate-800' : 'text-emerald-700'}`}>{feeLabel(o.value)}</span>
                      </label>
                    ))}
                  </RadioGroup>
                  <p className="mt-2 text-xs text-slate-500">If your postal code is {FREIGHT_ZONE_NAME}: {FREIGHT_LABEL}.</p>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">HST (13%)</span>
                  <span className="font-medium">C${delivered.tax.toFixed(2)}</span>
                </div>
              </div>

              <Separator />

              <div className="flex justify-between text-lg">
                <span className="font-semibold">{totalLabel({ delivery })}</span>
                <span className="font-bold text-xl" data-testid={delivery ? 'cart-delivered-total' : undefined}>C${delivered.total.toFixed(2)}</span>
              </div>
              <p className="text-xs text-slate-600" data-testid="cart-card-fee">{CART_FEE_NOTE}</p>

              {/* A2: surface the 25% restocking policy upfront, not only at checkout */}
              <p className="text-xs text-slate-400 mt-1">Returns accepted within 14 days in-store · 25% restocking fee on returned uninstalled product. See our <a href="/return-policy" className="underline hover:text-slate-600">return policy</a>.</p>

              {hasOutOfStock && (
                <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 flex gap-2">
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <span>{outOfStockItems.length === 1 ? '1 item' : `${outOfStockItems.length} items`} {hasPromoIssue ? 'can no longer be ordered as shown' : (outOfStockItems.length === 1 ? 'is now sold out' : 'are now sold out')}. Remove {outOfStockItems.length === 1 ? 'it' : 'them'}{hasPromoIssue ? '' : ' (or swap for an in-stock colour)'} to continue to checkout.</span>
                </div>
              )}
              <div ref={ctaRef} data-cart-checkout>
                {checkoutButton()}
                <p className="mt-2 text-center text-xs text-slate-500">Card or Interac e-Transfer · 14-day returns</p>
                {/* $1,000 or more: the monthly figure sits under the button (it was a dark card above it). */}
                {financeMonthly && (
                  <p className="mt-1 text-center text-xs text-slate-500" data-cart-financeit>
                    Or{' '}
                    <a
                      href={FINANCEIT_LINKS.freeProgram} data-fin-placement="cart"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-slate-700 underline underline-offset-2 hover:text-slate-900"
                      onClick={() => track('cta_click', { meta: { cta: 'cart_financeit' } })}
                    >
                      pay monthly with Financeit
                    </a>
                    , about C${financeMonthly}/mo on approved credit
                  </p>
                )}
              </div>

              {/* $1,000 or more: 'send me this price in writing'. Kept outside the node the phone bar
                  watches; the bar's scroll reader (quoteRef, above) brings the Checkout bar back while
                  this box is on screen and the button has gone up under the header.
                  Not drawn on a trade account, or while a line cannot be ordered. */}
              {totals.total >= 1000 && !isTrade && !hasOutOfStock && priceLink.quoted.size === 0 && (
                <div ref={quoteRef}>
                  <CartQuoteBox sessionId={sessionId} lineCount={cartItems.length} heldTo={quoteHeldTo} />
                </div>
              )}
              <Link href="/products" className="mt-3 block text-center text-sm font-semibold text-slate-700 underline underline-offset-2 hover:text-slate-900" data-cart-keep-shopping>Keep shopping</Link>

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

      {/* Phone: Checkout stays in reach while the button in the summary is off screen. */}
      {!ctaInView && (
        <div className="cart-checkout-bar lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 bg-white/95 px-4 pt-3 backdrop-blur" data-cart-sticky>
          {checkoutButton()}
          <p className="mt-1.5 text-center text-xs text-slate-600">{CART_FEE_SHORT}</p>
        </div>
      )}
    </div>
  );
}
