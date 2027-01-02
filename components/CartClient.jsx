'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { entities } from '@/lib/base44-compat';
import { getSupabaseBrowserClient } from '@/lib/supabase';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { Button } from "@/components/ui/button";
import { Heading } from '@/components/ui/storefront';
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

// The cart's look. Every control is 44 px or more to the finger. Plain elements, not ui/input or ui/card:
// cn() drops a type token (text-note) as soon as a colour token stands beside it.
const ROW = 'border-t border-line py-4';
const RING = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';
const STEP = `inline-flex h-tap w-tap shrink-0 items-center justify-center rounded-button border-button border-ink bg-page text-ink transition-colors hover:bg-band disabled:pointer-events-none disabled:opacity-50 ${RING}`;
const FIELD = `h-tap w-[82px] min-w-0 rounded-button border border-second bg-page px-1 text-center text-body text-ink ${RING}`;
const BIN = `-mr-3 -mt-[11px] inline-flex h-tap w-tap shrink-0 items-center justify-center rounded-button text-second transition-colors hover:text-red-700 ${RING}`;
// A link inside a sentence: the padding makes it 44 px high to the finger and leaves the lines where they are;
// relative keeps the words on the next line from taking the lower half of it.
const INLINE_LINK = 'relative py-[14px] text-link underline underline-offset-4';
// A long caption wraps and the button grows.
const PURCHASE = 'w-full !h-auto min-h-action !whitespace-normal py-2.5 text-center';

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
      <div className="bg-page text-ink">
        <div className="mx-auto max-w-7xl px-gutter py-section">
          <div className="flex flex-col gap-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-32 animate-pulse rounded-info bg-band" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!sessionId || cartItems.length === 0) {
    return (
      <div className="bg-page text-ink">
        <div className="mx-auto max-w-7xl px-gutter py-section">
          <ShoppingBag className="mb-4 h-12 w-12 text-second" />
          <Heading page className="mb-4">Your Cart is Empty</Heading>
          <p className="mb-4 text-body text-second">Start shopping to add products to your cart.</p>
          <Button kind="purchase" asChild className={`${PURCHASE} sm:w-auto`}>
            <Link href="/products">
              Browse Products
              <ArrowRight className="h-5 w-5 shrink-0" />
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  // One link per Checkout (it was a button inside a link: two Tab stops, and Enter on the link sent no event).
  const checkoutButton = () => (
    <Button kind="purchase" asChild className={`${PURCHASE} aria-disabled:opacity-60`}>
      <Link
        href={hasOutOfStock ? '#' : '/checkout'}
        aria-disabled={hasOutOfStock}
        onClick={(e) => {
          if (hasOutOfStock) {
            e.preventDefault();
            toast.error(hasPromoIssue ? 'Remove the flagged item to continue.' : 'Remove the sold-out item to continue.');
            return;
          }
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
        <ArrowRight className="h-5 w-5 shrink-0" />
      </Link>
    </Button>
  );

  return (
    <div className="bg-page text-ink">
    <div className="mx-auto max-w-7xl px-gutter pt-section pb-28 lg:pb-section" data-cart>
      <div className="hidden sm:block">
        <Breadcrumbs items={getStaticBreadcrumbs('/cart')} />
      </div>

      <Heading page className="mb-4">Your Cart</Heading>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(375px,36%)] lg:gap-10">
        {/* Cart Items. min-w-0 on both columns: without it a grid column is never narrower than its widest
            row, and the accessory row (photo + stepper + price + bin) pushed the whole cart off a phone. */}
        <div className="flex min-w-0 flex-col gap-6">
          {/* Product Items */}
          <div>
            <Heading className="mb-3">Flooring Products</Heading>
            {productItems.map((item) => (
              <div key={item.id} className={ROW}>
                {/* Phone: photo + name, then everything else across the full width. From sm up it all sits under the name. */}
                <div className="grid grid-cols-[64px_minmax(0,1fr)] gap-x-3 min-[375px]:grid-cols-[80px_minmax(0,1fr)] sm:grid-rows-[auto_1fr] md:grid-cols-[96px_minmax(0,1fr)] md:gap-x-6" data-cart-line>
                  <div className="h-16 w-16 overflow-hidden rounded-photo bg-band min-[375px]:h-20 min-[375px]:w-20 sm:row-span-2 md:h-24 md:w-24">
                    <img
                      src={item.image_url || '/images/product-placeholder.svg'}
                      alt={item.product_name}
                      className="h-full w-full object-cover"
                    />
                  </div>

                  <div className="min-w-0">
                    {item.id === justId && <div className="text-label font-bold uppercase tracking-wide text-good" data-just-added>✓ Added to your cart</div>}
                    <Link id={`line-${item.id}-name`} href={`/products/${slugMap[item.product_id] || item.product_id}`} className="flex min-h-tap items-center text-card-title text-ink transition-colors [overflow-wrap:anywhere] hover:text-link">
                      {item.product_name}
                    </Link>
                    {item.variant_label && <p className="mt-1 break-words text-note text-second">{item.variant_label}</p>}
                    <p className="mt-1 break-words text-note text-second">SKU: {item.sku}</p>
                  </div>

                  <div className="col-span-2 min-w-0 sm:col-span-1 sm:col-start-2">
                    {outOfStockIds.has(item.id) && (
                      <div className="mt-2 rounded-card border border-red-200 bg-red-50 p-3 text-note text-red-800">
                        <div className="font-semibold">{quoteIssue(item) ? quoteIssueTitle(item) : promoIssue(item) === 'ended' ? 'This promo price has ended' : promoIssue(item) === 'changed' ? 'This promo price has changed' : 'Sold out since you added it'}</div>
                        <div className="mt-0.5">{quoteIssue(item) === 'changed' ? 'Open your price link again to reset it, or remove this line to check out.' : quoteIssue(item) ? 'Remove this line to check out, or call or text us for a current price.' : promoIssue(item) ? 'Remove this line to check out, then add it again from the product page or call us for current pricing.' : 'Remove this line to check out, or pick an in-stock colour from the same collection.'}</div>
                        <div className="flex flex-wrap gap-x-5">
                          {!quoteIssue(item) && (
                            <Link href={`/products/${slugMap[item.product_id] || item.product_id}#collection-siblings-heading`} className="inline-flex min-h-tap items-center font-semibold underline underline-offset-4 hover:text-red-900">
                              See in-stock colours →
                            </Link>
                          )}
                          <button type="button" id={`line-${item.id}-drop`} aria-labelledby={`line-${item.id}-drop line-${item.id}-name`} onClick={() => deleteMutation.mutate(item.id)} className="inline-flex min-h-tap items-center font-semibold underline underline-offset-4 hover:text-red-900">
                            Remove
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="min-w-0 text-note text-second" data-line-facts>{item.boxes_required} {item.boxes_required === 1 ? 'box' : 'boxes'} · {item.actual_sqft?.toFixed(1)} sq ft · C${item.price_per_sqft?.toFixed(2)}/sq ft</span>
                      <span className="ml-auto whitespace-nowrap text-price tabular-nums text-ink" data-line-total>C${item.line_total?.toFixed(2)}</span>
                    </div>
                    {item.trade_regular_price != null && (
                      <p className="mt-0.5 text-note font-medium text-good" data-trade-line>
                        Trade price · regular C${Number(item.trade_regular_price).toFixed(2)}/sq ft
                      </p>
                    )}
                    {priceLink.quoted.has(item.id) && (
                      <div className="mt-1.5 rounded-card border border-emerald-200 bg-emerald-50 p-3 text-note text-emerald-900" data-quoted-line>
                        <div className="font-semibold">Your quoted price{priceLink.heldLabel ? `, held to ${priceLink.heldLabel}` : ''}</div>
                        <div className="mt-0.5 text-emerald-800">The price is for this quantity. Need more or less? Call or text us and we will update it.</div>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-x-5">
                      {!priceLink.quoted.has(item.id) && !quoteIssue(item) && (
                        <Button kind="text" type="button" id={`line-${item.id}-change`} aria-labelledby={`line-${item.id}-change line-${item.id}-name`} aria-expanded={editId === item.id} onClick={() => setEditId(editId === item.id ? null : item.id)}>Change sq ft</Button>
                      )}
                      <Button kind="text" type="button" id={`line-${item.id}-remove`} aria-labelledby={`line-${item.id}-remove line-${item.id}-name`} onClick={() => deleteMutation.mutate(item.id)}>Remove</Button>
                    </div>
                    {editId === item.id && !priceLink.quoted.has(item.id) && (
                      <div className="mt-1" data-line-edit>
                        <span id={`line-${item.id}-sqft`} className="mb-1 block text-note text-second">Sq.ft needed</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            className={STEP}
                            onClick={() => {
                              const newSqft = Math.max(1, (item.sqft_needed || 0) - (item.sqft_per_box || 20));
                              updateMutation.mutate({ itemId: item.id, newSqft, product: item });
                            }}
                            disabled={updateMutation.isPending}
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <input
                            type="number"
                            aria-labelledby={`line-${item.id}-sqft line-${item.id}-name`}
                            value={item.sqft_needed || ''}
                            onChange={(e) => {
                              const val = parseInt(e.target.value) || 1;
                              if (val > 0 && val <= 10000) {
                                updateMutation.mutate({ itemId: item.id, newSqft: val, product: item });
                              }
                            }}
                            className={FIELD}
                            min="1"
                            max="10000"
                          />
                          <button
                            type="button"
                            className={STEP}
                            onClick={() => {
                              const newSqft = (item.sqft_needed || 0) + (item.sqft_per_box || 20);
                              updateMutation.mutate({ itemId: item.id, newSqft, product: item });
                            }}
                            disabled={updateMutation.isPending}
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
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

          {/* Accessory Items — underlay / quarter round / baseboards.
              Four rows, so nothing shares a line with the name but the photo and the bin. */}
          {accessoryItems.length > 0 && (
            <div>
              <Heading className="mb-3 flex items-center gap-2">
                <Package className="h-5 w-5 shrink-0 text-second" />
                Accessories
              </Heading>
              {accessoryItems.map((item) => {
                const qty = item.quantity || item.transition_quantity || 1;
                const pricePerUnit = qty > 0 ? (item.line_total || 0) / qty : 0;
                return (
                  <div key={item.id} className={ROW}>
                    <div className="flex items-start gap-3">
                      {item.image_url && (
                        <img src={item.image_url} alt={item.product_name} className="h-14 w-14 shrink-0 rounded-photo bg-band object-cover" />
                      )}
                      <div id={`line-${item.id}-name`} className="min-w-0 flex-1 text-card-title text-ink [overflow-wrap:anywhere]">{item.product_name}</div>
                      <button type="button" onClick={() => deleteMutation.mutate(item.id)} className={BIN}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    {item.parent_product_name && (
                      <p className="mt-1 break-words text-note text-second">For: {item.parent_product_name}</p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span id={`line-${item.id}-qty`} className="text-note text-second">Qty:</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          className={STEP}
                          onClick={() => {
                            const newQty = Math.max(1, qty - 1);
                            updateAccessoryMutation.mutate({ itemId: item.id, newQty, pricePerUnit });
                          }}
                          disabled={updateAccessoryMutation.isPending || qty <= 1}
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <input
                          type="number"
                          aria-labelledby={`line-${item.id}-qty line-${item.id}-name`}
                          value={qty}
                          onChange={(e) => {
                            const val = Math.max(1, parseInt(e.target.value) || 1);
                            if (val <= 200) updateAccessoryMutation.mutate({ itemId: item.id, newQty: val, pricePerUnit });
                          }}
                          className={FIELD}
                          min="1"
                          max="200"
                        />
                        <button
                          type="button"
                          className={STEP}
                          onClick={() => updateAccessoryMutation.mutate({ itemId: item.id, newQty: qty + 1, pricePerUnit })}
                          disabled={updateAccessoryMutation.isPending}
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                      <span className="whitespace-nowrap text-note text-second">× C${pricePerUnit.toFixed(2)}</span>
                    </div>
                    <div className="mt-1 whitespace-nowrap text-right text-price tabular-nums text-ink">C${item.line_total?.toFixed(2)}</div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Transition Items: the same four rows, no photo */}
          {transitionItems.length > 0 && (
            <div>
              <Heading className="mb-3 flex items-center gap-2">
                <Wrench className="h-5 w-5 shrink-0 text-second" />
                Transition Pieces
              </Heading>
              {transitionItems.map((item) => {
                const pricePerPiece = item.transition_quantity > 0 ? item.line_total / item.transition_quantity : 25;
                return (
                  <div key={item.id} className={ROW}>
                    <div className="flex items-start gap-3">
                      <div id={`line-${item.id}-name`} className="min-w-0 flex-1 text-card-title text-ink [overflow-wrap:anywhere]">{item.product_name}</div>
                      <button type="button" onClick={() => deleteMutation.mutate(item.id)} className={BIN}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="mt-1 break-words text-note text-second">Matches: {item.parent_product_name}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span id={`line-${item.id}-qty`} className="text-note text-second">Qty:</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          className={STEP}
                          onClick={() => {
                            const newQty = Math.max(1, (item.transition_quantity || 1) - 1);
                            updateTransitionMutation.mutate({ itemId: item.id, newQty, pricePerPiece });
                          }}
                          disabled={updateTransitionMutation.isPending || (item.transition_quantity || 1) <= 1}
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <input
                          type="number"
                          aria-labelledby={`line-${item.id}-qty line-${item.id}-name`}
                          value={item.transition_quantity || 1}
                          onChange={(e) => {
                            const val = Math.max(1, parseInt(e.target.value) || 1);
                            if (val <= 50) {
                              updateTransitionMutation.mutate({ itemId: item.id, newQty: val, pricePerPiece });
                            }
                          }}
                          className={FIELD}
                          min="1"
                          max="50"
                        />
                        <button
                          type="button"
                          className={STEP}
                          onClick={() => {
                            const newQty = (item.transition_quantity || 1) + 1;
                            updateTransitionMutation.mutate({ itemId: item.id, newQty, pricePerPiece });
                          }}
                          disabled={updateTransitionMutation.isPending}
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                      <span className="whitespace-nowrap text-note text-second">× C${pricePerPiece.toFixed(2)}/piece</span>
                    </div>
                    <div className="mt-1 whitespace-nowrap text-right text-price tabular-nums text-ink">C${item.line_total?.toFixed(2)}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Order Summary: one Oat receipt in the page's flow (not pinned: with the quote box it is taller than a window). */}
        <div className="min-w-0">
          <div className="rounded-info bg-band p-4 text-ink lg:p-6">
            <div className="font-display text-section tracking-tight">Order Summary</div>

            {isTrade && (
              <div className="mt-3 flex items-start gap-2 rounded-card border border-emerald-200 bg-emerald-50 p-3 text-note text-emerald-800">
                <CheckCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0" data-trade-summary>
                  {tradeCart.lines > 0 ? (
                    <><strong>Trade account.</strong> Your trade price, C${TRADE_RATE.toFixed(2)} a sq ft off, is on {tradeCart.lines === 1 ? 'the floor' : `${tradeCart.lines} floors`} in this cart: C${tradeCart.saved.toFixed(2)} off.</>
                  ) : (
                    <><strong>Trade account.</strong> The trade price is C${TRADE_RATE.toFixed(2)} a sq ft off regular-price floors. Sale, clearance and promo prices stay as they are.</>
                  )}{' '}
                  Over 2,000 sq ft? Call or text <a href="tel:+16474281111" className="relative whitespace-nowrap py-[14px] underline underline-offset-4">(647) 428-1111</a> for a project price.
                </span>
              </div>
            )}
            {!isTrade && (
              <p className="mt-3 text-note text-second">Contractor or builder? <Link href="/contractor-flooring" className={INLINE_LINK}>Apply for a trade account</Link>.</p>
            )}

            <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-line pt-3">
              <span className="min-w-0 text-body text-second">Subtotal</span>
              <span className="whitespace-nowrap text-body font-semibold tabular-nums text-ink">C${totals.subtotal.toFixed(2)}</span>
            </div>
            {/* A18: the delivery fee is shown here, not first at checkout. Dec 26 2026: picked here too, so the
                total below is the delivered one. Nothing is pre-selected; checkout starts from this choice. */}
            {suppliesOnly && (
              <div className="mt-3 flex items-start gap-2 rounded-card border border-emerald-200 bg-emerald-50 p-3 text-note text-emerald-900">
                <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-good" />
                <span className="min-w-0">Free showroom pickup in Markham. We confirm your pickup date within 1 business day.</span>
              </div>
            )}
            <div className="mt-3" data-cart-delivery>
              <p id="cart-delivery-title" className="mb-2 text-card-title text-ink">Delivery or Pickup</p>
              <RadioGroup value={delivery} onValueChange={pickDelivery} aria-labelledby="cart-delivery-title" className="gap-2">
                {DELIVERY_OPTIONS.map((o) => (
                  <label
                    key={o.value}
                    htmlFor={`cart-${o.value}`}
                    className={`flex min-h-action cursor-pointer items-center gap-3 rounded-button bg-page p-3 transition-shadow ${delivery === o.value ? 'ring-2 ring-inset ring-ink' : 'ring-1 ring-inset ring-line'}`}
                  >
                    <RadioGroupItem value={o.value} id={`cart-${o.value}`} className="flex-shrink-0" data-testid={`cart-delivery-${o.testId}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-card-title font-semibold text-ink">{o.value === 'pickup' && suppliesOnly ? SUPPLIES_PICKUP_LABEL : o.label}</span>
                      {o.note && <span className="block text-note text-second">{o.note}</span>}
                    </span>
                    <span className={`whitespace-nowrap text-card-title font-semibold ${o.fee > 0 ? 'tabular-nums text-ink' : 'text-good'}`}>{feeLabel(o.value)}</span>
                  </label>
                ))}
              </RadioGroup>
              <p className="mt-2 text-note text-second">If your postal code is {FREIGHT_ZONE_NAME}: {FREIGHT_LABEL}.</p>
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-3">
              <span className="min-w-0 text-body text-second">HST (13%)</span>
              <span className="whitespace-nowrap text-body font-semibold tabular-nums text-ink">C${delivered.tax.toFixed(2)}</span>
            </div>

            <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 border-t border-line pt-3">
              <span className="min-w-0 text-card-title text-ink">{totalLabel({ delivery })}</span>
              <span className="ml-auto whitespace-nowrap text-[24px] font-extrabold leading-[30px] tabular-nums text-ink" data-testid={delivery ? 'cart-delivered-total' : undefined}>C${delivered.total.toFixed(2)}</span>
            </div>
            <p className="mt-2 text-note text-second" data-testid="cart-card-fee">{CART_FEE_NOTE}</p>

            {/* A2: surface the 25% restocking policy upfront, not only at checkout */}
            <p className="mt-2 text-note text-second">Returns accepted within 14 days in-store · 25% restocking fee on returned uninstalled product. See our <a href="/return-policy" className={INLINE_LINK}>return policy</a>.</p>

            {hasOutOfStock && (
              <div className="mt-4 flex gap-2 rounded-card border border-red-200 bg-red-50 p-3 text-note text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0">{outOfStockItems.length === 1 ? '1 item' : `${outOfStockItems.length} items`} {hasPromoIssue ? 'can no longer be ordered as shown' : (outOfStockItems.length === 1 ? 'is now sold out' : 'are now sold out')}. Remove {outOfStockItems.length === 1 ? 'it' : 'them'}{hasPromoIssue ? '' : ' (or swap for an in-stock colour)'} to continue to checkout.</span>
              </div>
            )}
            <div ref={ctaRef} className="mt-4" data-cart-checkout>
              {checkoutButton()}
              <p className="mt-2 text-center text-note text-second">Card or Interac e-Transfer · 14-day returns</p>
              {/* $1,000 or more: the monthly figure sits under the button (it was a dark card above it). */}
              {financeMonthly && (
                <p className="mt-1 text-center text-note text-second" data-cart-financeit>
                  Or{' '}
                  <a
                    href={FINANCEIT_LINKS.freeProgram} data-fin-placement="cart"
                    target="_blank"
                    rel="noopener noreferrer"
                    className={INLINE_LINK}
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
            <Link href="/products" className="mt-2 flex min-h-tap items-center justify-center text-note font-semibold text-link underline underline-offset-4" data-cart-keep-shopping>Keep shopping</Link>

            <div className="mt-2 flex flex-col gap-2">
              {!noFlooring && (
              <div className="flex items-start gap-2 text-note text-second">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0">Flooring is sold in full boxes only. Prices shown are per square foot.</span>
              </div>
              )}
              <div className="flex items-start gap-2 text-note text-second">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0">Note: We deliver throughout Ontario. If you are outside our main service area (GTA), shipping rates may vary. Please contact us for a custom delivery quote.</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Phone: Checkout stays in reach while the button in the summary is off screen. Solid, so the page never reads through it. */}
      {!ctaInView && (
        <div className="cart-checkout-bar lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-line bg-page px-gutter pt-3 shadow-control" data-cart-sticky>
          {checkoutButton()}
          <p className="mt-1.5 text-center text-label text-second">{CART_FEE_SHORT}</p>
        </div>
      )}
    </div>
    </div>
  );
}
