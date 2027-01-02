'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import HolidayHoursNote from '@/components/HolidayHoursNote';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { entities } from '@/lib/base44-compat';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { ArrowLeft, ChevronDown, Package, Truck, Store, CheckCircle, AlertCircle, Phone, Loader, Copy, Check, Clock, ShieldCheck, MessageSquare, Wrench, CreditCard } from 'lucide-react';
import { getMonthlyPayment, FINANCEIT_LINKS, FINANCEIT_RATE, PAY_MONTHLY_MIN } from '@/lib/financing';
import { readPriceLinkCode, clearPriceLinkCode } from '@/lib/price-link/use-price-link';
import { useTradeCart } from '@/lib/trade/use-trade-cart';
import { toast } from 'sonner';
import { Analytics, setEnhancedUserData, splitName } from '@/components/analytics';
import Breadcrumbs from '@/components/Breadcrumbs';
import CheckoutTiming from '@/components/CheckoutTiming';
import { getStaticBreadcrumbs } from '@/lib/breadcrumbs';
import TrustStrip from '@/components/TrustStrip';
import { isSuppliesOnlyCart, hasNoFlooringLines, SHOWROOM_PICKUP_ADDRESS, SUPPLIES_PICKUP_LEAD_COPY, SUPPLIES_PICKUP_LABEL } from '@/lib/fulfilment';
import { formatItemQty } from '@/lib/orderItemQty';
import { track } from '@/lib/track';
import { CARD_FEE_LINE, CHOOSE_PAYMENT_ERROR, CHOOSE_PAYMENT_LINE, DELIVERY_OPTIONS, FREIGHT_LABEL, FREIGHT_ZONE_NAME, feeLabel, isOutOfZone, isPaymentMethod, paymentTotalText, paymentTotals, readDeliveryChoice, saveDeliveryChoice, totalLabel } from '@/lib/checkout-totals';
import { orderRequest } from '@/lib/checkout-order';
import { emptyTiming } from '@/lib/delivery-timing';
import { buildCapture, createCaptureQueue } from '@/lib/checkout-capture';
import { lookupPath, takeOrderKey, withoutOrderKey } from '@/lib/order-link-address';

// sessionStorage note for a saved Pay monthly order: { orderNumber, total, delivery, suppliesOnly, at }.
const FINANCING_DONE_KEY = 'bbs_financing_done';

export default function CheckoutClient() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const [sessionId, setSessionId] = useState(null);

  const [formData, setFormData] = useState({
    customer_name: '',
    customer_email: '',
    customer_phone: '',
    shipping_address: '',
    shipping_city: '',
    shipping_postal_code: '',
    // Dec 2026: nothing pre-selected. The old 'delivery' default put $140 in the
    // total on page load, before the visitor had typed anything.
    delivery_preference: '',
    delivery_location: 'garage',
    // Nothing pre-selected here either (Dec 26 2026): 'credit_card' put its 2.9% fee in the total
    // on arrival, so a cart that said C$2,446 opened at C$2,517.
    payment_method: '',
    notes: '',
  });

  // Preferred timing + install date. Kept out of formData: optional, never checked before an order.
  const [timing, setTiming] = useState(emptyTiming);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const [orderComplete, setOrderComplete] = useState(false);
  const [orderNumber, setOrderNumber] = useState('');
  const [isStripeSuccess, setIsStripeSuccess] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  // Order button tapped with the terms box empty: ring the box until it is ticked.
  const [termsNudge, setTermsNudge] = useState(false);
  // Order button tapped with no payment method: say so in the payment block until one is picked.
  const [paymentNudge, setPaymentNudge] = useState(false);
  const [copiedField, setCopiedField] = useState(null);
  const [resumeOrder, setResumeOrder] = useState(null);
  const [isResuming, setIsResuming] = useState(false);
  const orderKeyRef = useRef(null); // the key of the order link this page was opened with
  const [confirmedDeliveryPref, setConfirmedDeliveryPref] = useState(null);
  // S4 (Sep 12 2026): whether THIS placed order was supplies-only — captured at
  // submit time (before cart rows are deleted) or from the persisted order on
  // Stripe-return, since live cartItems is unreliable once the cart is cleared.
  const [suppliesOnlyOrder, setSuppliesOnlyOrder] = useState(false);
  // Set when a 'Pay monthly' order is saved: { total }. Drives the confirmation screen, which
  // must not depend on the cart (it is emptied right after the order is saved).
  const [financingDone, setFinancingDone] = useState(null);
  // Set once the mount effect has read the session id, so the restore below never reads a cart
  // that has not been asked for yet as an empty one.
  const [sessionChecked, setSessionChecked] = useState(false);
  // Guards the supplies-only pickup default so it applies once on cart load and
  // never fights a user's later manual choice.
  const appliedDefaultDeliveryRef = useRef(false);

  // Checkout step events (Dec 2026). Each step fires once per page load, to GA4
  // and to first-party site_events, so we can see WHERE people leave. Never throws.
  const firedStepsRef = useRef(new Set());
  const trackStep = (step, extra = {}, once = true) => {
    try {
      if (once && firedStepsRef.current.has(step)) return;
      firedStepsRef.current.add(step);
      if (typeof window !== 'undefined' && window.gtag) {
        window.gtag('event', 'checkout_step', { step, ...extra });
        if (step === 'delivery_selected') window.gtag('event', 'add_shipping_info', { currency: 'CAD', shipping_tier: extra.choice });
        if (step === 'payment_changed') window.gtag('event', 'add_payment_info', { currency: 'CAD', payment_type: extra.choice });
      }
      track('checkout_step', { meta: { step, ...extra } });
    } catch { /* tracking must never break checkout */ }
  };

  const isCustomZone = isOutOfZone(formData.shipping_postal_code);

  useEffect(() => {
    setSessionId(localStorage.getItem('bbs_session_id'));
    setSessionChecked(true);
    // The promo code box is gone (Dec 20 2026): the order route bills the full price, so a code
    // stored by an earlier visit is dropped here and never lowers the total on screen.
    try { localStorage.removeItem('bbs_applied_coupon'); } catch {}
  }, []);

  // ─── Abandoned Cart Tracking ───
  // Strategy: hold the latest email, name, phone + cart as the form changes. A quiet 'save' goes out
  // once the address is complete and again when the name or phone changes (a short pause in typing, or
  // leaving the field). A 'left' goes out when the shopper really leaves: only that one alerts the
  // owner. What is sent, and never sending the same data twice, lives in lib/checkout-capture.js.
  // Filled by the effect under `cartItems`.
  const captureRef = useRef(null);
  const getCapture = () => {
    if (!captureRef.current) {
      let storage = null;
      try { storage = window.localStorage; } catch { /* storage blocked */ }
      captureRef.current = createCaptureQueue({
        storage,
        send: (payload) => {
          try {
            const body = JSON.stringify(payload);
            const blob = new Blob([body], { type: 'application/json' });
            if (navigator.sendBeacon?.('/api/tracking/abandoned', blob)) return true;
            fetch('/api/tracking/abandoned', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
            return true;
          } catch { return false; }
        },
      });
    }
    return captureRef.current;
  };

  // Fire abandoned tracking only when user truly leaves (not just switching tabs).
  // Strategy: on visibilitychange→hidden, start a 30s timer. If they come back
  // before it fires, cancel it. On pagehide (actual navigation away), fire immediately.
  // An in-site link or Back unmounts this page without a pagehide: fire on unmount too.
  const abandonedTimerRef = useRef(null);

  useEffect(() => {
    const fireAbandoned = () => {
      if (isSubmittingRef.current) return;
      getCapture().left();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        // Start 30s timer — if they're just checking their bank, they'll come back
        abandonedTimerRef.current = setTimeout(fireAbandoned, 30_000);
      } else {
        // Came back — cancel the timer
        if (abandonedTimerRef.current) {
          clearTimeout(abandonedTimerRef.current);
          abandonedTimerRef.current = null;
        }
      }
    };

    // pagehide = actual navigation or tab close — fire immediately
    const handlePageHide = () => {
      if (abandonedTimerRef.current) {
        clearTimeout(abandonedTimerRef.current);
        abandonedTimerRef.current = null;
      }
      fireAbandoned();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      if (abandonedTimerRef.current) clearTimeout(abandonedTimerRef.current);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      fireAbandoned();
    };
  }, []);

  // Clear pending abandoned data when order completes
  const clearAbandonedTracking = () => {
    getCapture().clear();
    isSubmittingRef.current = false;
    sessionStorage.removeItem('bbs_abandoned_checkout_tracked');
  };

  // Copy-to-clipboard helper
  const copyToClipboard = (text, field) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    }).catch(() => {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    });
  };

  // Check for Stripe payment success or abandoned order resume on mount
  // The values, not `searchParams`, are what the effect follows: takeOrderKey changes the address, and a
  // second run would stop the paid re-checks and start them over.
  const paymentSuccess = searchParams.get('payment_success');
  const orderNum = searchParams.get('order_number');
  const resumeOrderNum = searchParams.get('resume_order');
  useEffect(() => {
    if (paymentSuccess === 'true' && orderNum) {
      const decodedOrderNum = decodeURIComponent(orderNum);
      const k = takeOrderKey(decodedOrderNum);
      setIsStripeSuccess(true);
      setOrderComplete(true);
      setOrderNumber(decodedOrderNum);

      // Fetch order details (delivery_preference, supplies-only) and count the sale.
      // `purchase` = PAID only (Dec 2026): landing on this URL proves nothing, the
      // Stripe webhook does, and it can arrive after the visitor. So re-check the
      // order for about 30 seconds and fire `purchase` only once the server says paid.
      let cancelled = false;
      let recheckTimer = null;
      const RECHECK_MS = [2000, 3000, 5000, 8000, 12000];
      const again = (attempt, status) => {
        if (cancelled) return;
        if (attempt < RECHECK_MS.length) {
          recheckTimer = setTimeout(() => lookupOrder(attempt + 1), RECHECK_MS[attempt]);
        } else {
          trackStep('payment_unconfirmed', { status: status || 'unknown' });
        }
      };
      const lookupOrder = (attempt) => {
        fetch(lookupPath(decodedOrderNum, k))
          .then(r => r.json())
          .then(data => {
            if (cancelled) return;
            const o = data.order;
            if (!o) return; // unknown order number: nothing to count
            if (o.delivery_preference) {
              setConfirmedDeliveryPref(o.delivery_preference);
            }
            // S4: server-derived truth for the supplies-only confirmation copy.
            if (typeof o.supplies_only === 'boolean') {
              setSuppliesOnlyOrder(o.supplies_only);
            }
            if (!o.paid) { again(attempt, o.payment_status); return; }
            // H7: GA4 purchase from SERVER totals (never the cart); deduped per order.
            const a = o.analytics;
            if (a) {
              const fired = Analytics.trackPurchaseOnce(decodedOrderNum, {
                value: a.value,
                tax: a.tax,
                items: a.items || [],
                paymentType: 'credit_card',
              });
              if (fired) trackStep('payment_confirmed', { tries: attempt + 1 });
            }
          })
          .catch(() => again(attempt, 'lookup_failed')); // Non-critical — the page falls back to formData
      };
      lookupOrder(0);

      // Clear cart
      const sid = localStorage.getItem('bbs_session_id');
      if (sid) {
        entities.CartItem.filter({ session_id: sid }).then(items => {
          // S4 fallback: the cart is still intact on Stripe return, so it
          // mirrors the order lines. Only set true here — never clear a value
          // the lookup already confirmed (it may resolve before or after this).
          if (isSuppliesOnlyCart(items)) setSuppliesOnlyOrder(true);
          items.forEach(item => entities.CartItem.delete(item.id));
          window.dispatchEvent(new Event('cartUpdated'));
        });
      }
      return () => { cancelled = true; if (recheckTimer) clearTimeout(recheckTimer); };
    } else if (resumeOrderNum) {
      // Customer returned from abandoned Stripe checkout or clicked recovery email
      const decodedOrderNum = decodeURIComponent(resumeOrderNum);
      orderKeyRef.current = takeOrderKey(decodedOrderNum, true); // the resume link keeps its key
      setResumeOrder(decodedOrderNum);
    }
  }, [paymentSuccess, orderNum, resumeOrderNum]);

  useEffect(() => {
    if (orderComplete) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [orderComplete]);

  const { data: rawCartItems = [], isLoading, isFetching } = useQuery({
    queryKey: ['cart', sessionId],
    queryFn: () => sessionId ? entities.CartItem.filter({ session_id: sessionId }) : [],
    enabled: !!sessionId,
    staleTime: 0,
    refetchOnMount: 'always',
  });
  // Trade price (Dec 25 2026): an approved trade account sees each regular-price floor at its
  // trade price, the figure the order route bills (lib/trade/cart-lines.js). For everyone else
  // `cartItems` is the saved rows, untouched.
  const tradeCart = useTradeCart(rawCartItems);
  const cartItems = tradeCart.items;

  // Runs on every change of the contact fields, so an email the browser filled in (no blur) counts.
  useEffect(() => {
    const payload = orderComplete ? null : buildCapture({ form: formData, cartItems, pageUrl: withoutOrderKey(window.location.href) });
    getCapture().queue(payload, cartItems);
  }, [formData.customer_name, formData.customer_email, formData.customer_phone, cartItems, orderComplete]); // eslint-disable-line react-hooks/exhaustive-deps

  // Email first (Dec 26 2026): save it as soon as it is complete, not only when they leave. The pause
  // lets a longer address finish ('ann@mail.co' on the way to 'ann@mail.com').
  const saveContactNow = () => { if (!isSubmittingRef.current) getCapture().save(); };
  useEffect(() => {
    const timer = setTimeout(saveContactNow, 1200);
    return () => clearTimeout(timer);
  }, [formData.customer_email, cartItems]); // eslint-disable-line react-hooks/exhaustive-deps
  // The name and phone come after the email: the saved lead gets them too, same way. The email is in
  // the list so this pause never runs out in the middle of typing the address.
  useEffect(() => {
    const timer = setTimeout(saveContactNow, 1500);
    return () => clearTimeout(timer);
  }, [formData.customer_name, formData.customer_phone, formData.customer_email]); // eslint-disable-line react-hooks/exhaustive-deps

  // An order that was refused (sold out, a card session that did not open) is not being placed any
  // more: saves and the leave count again. Until now the ref stayed on for the rest of the page.
  useEffect(() => { if (!isSubmitting) isSubmittingRef.current = false; }, [isSubmitting]);

  // Pay monthly: Back from Financeit reloads /checkout on most browsers, and by then the cart is
  // empty and the confirmation lived only in React state, so the shopper saw 'Your cart is empty'
  // (preview test order, Dec 21 2026). The saved order is kept in sessionStorage (this tab only)
  // and the confirmation is put back from it when the cart is empty. A cart with items shows the
  // checkout as usual; the note is dropped when the next order is created or after 24 hours.
  useEffect(() => {
    if (orderComplete || !sessionChecked) return;
    if (sessionId && (isLoading || isFetching)) return;
    if (searchParams.get('payment_success') === 'true' || searchParams.get('resume_order')) return;
    if (cartItems.length > 0) return;
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(FINANCING_DONE_KEY) || 'null'); } catch {}
    if (!saved) return;
    const total = Number(saved.total);
    if (!saved.orderNumber || !(total > 0) || !(Date.now() - Number(saved.at) < 24 * 60 * 60 * 1000)) {
      try { sessionStorage.removeItem(FINANCING_DONE_KEY); } catch {}
      return;
    }
    setOrderNumber(String(saved.orderNumber));
    setFinancingDone({ total });
    if (saved.delivery) setConfirmedDeliveryPref(saved.delivery);
    setSuppliesOnlyOrder(!!saved.suppliesOnly);
    setOrderComplete(true);
  }, [sessionChecked, sessionId, isLoading, isFetching, cartItems.length, orderComplete, searchParams]);

  // S4: supplies-only cart (every line is accessory/transition, no flooring).
  const suppliesOnly = useMemo(() => isSuppliesOnlyCart(cartItems), [cartItems]);
  const noFlooring = useMemo(() => hasNoFlooringLines(cartItems), [cartItems]); // cosmetic, and whether to ask about installation

  // S4: supplies-only carts default to free showroom pickup. Applied exactly
  // once, the first time a non-empty cart loads — never re-applied, so a user
  // who switches to delivery/inside afterwards is not fought. Flooring carts
  // start with nothing selected (Dec 2026): the visitor picks a row. A row already
  // picked in the cart comes first (Dec 26 2026), and can still be changed here.
  useEffect(() => {
    if (appliedDefaultDeliveryRef.current) return;
    if (isLoading || cartItems.length === 0) return;
    appliedDefaultDeliveryRef.current = true;
    const start = readDeliveryChoice() || (isSuppliesOnlyCart(cartItems) ? 'pickup' : '');
    if (start) setFormData(prev => ({ ...prev, delivery_preference: start }));
  }, [cartItems, isLoading]);
  // The order is placed: the next cart starts with nothing picked.
  useEffect(() => { if (orderComplete) saveDeliveryChoice(''); }, [orderComplete]);

  const totals = useMemo(() => {
    const subtotal = cartItems.reduce((sum, item) => sum + (item.line_total || 0), 0);

    const totalBoxes = cartItems.reduce((sum, item) => sum + (item.boxes_required || 0), 0);
    const totalSqft = cartItems.reduce((sum, item) => sum + (item.actual_sqft || 0), 0);

    // Fees, HST, the freight rule and the card fee: lib/checkout-totals.js. The payment options
    // below print their totals from the same function.
    const figures = paymentTotals({ subtotal, delivery: formData.delivery_preference, postalCode: formData.shipping_postal_code, method: formData.payment_method });
    return { ...figures, totalBoxes, totalSqft };
  }, [cartItems, formData.delivery_preference, formData.payment_method, formData.shipping_postal_code]);

  // 'Pay monthly' (Financeit) is offered as a way to pay from PAY_MONTHLY_MIN, on the amount
  // with no card fee. Not for out-of-zone freight quotes (no payment is chosen there).
  const payMonthlyBase = totals.subtotal + totals.tax + totals.deliveryFee;
  const payMonthlyOffered = !isCustomZone && payMonthlyBase >= PAY_MONTHLY_MIN;
  const payMonthlyFigure = payMonthlyBase >= 1000 ? getMonthlyPayment(Math.round(payMonthlyBase)) : null;
  // The cart dropped under the minimum (or the postal code left the zone) with it selected: nothing
  // is picked any more. Another method is never chosen for the shopper.
  useEffect(() => {
    if (orderComplete || isSubmitting) return;
    if (formData.payment_method === 'financing' && !payMonthlyOffered) {
      setFormData(prev => ({ ...prev, payment_method: '' }));
    }
  }, [payMonthlyOffered, formData.payment_method, orderComplete, isSubmitting]);

  // Step: checkout seen with a real cart (not the confirmation or resume screens).
  useEffect(() => {
    if (isLoading || cartItems.length === 0 || orderComplete || resumeOrder) return;
    const fromCart = readDeliveryChoice();
    trackStep('view', { value: Math.round(totals.subtotal * 100) / 100, lines: cartItems.length, ...(fromCart && { delivery: fromCart }) });
  }, [isLoading, cartItems, orderComplete, resumeOrder]); // eslint-disable-line react-hooks/exhaustive-deps

  // Steps: contact details complete; delivery address complete.
  useEffect(() => {
    const digits = (formData.customer_phone || '').replace(/\D/g, '');
    if (formData.customer_name.trim() && digits.length >= 10 && /\S+@\S+\.\S+/.test(formData.customer_email)) {
      trackStep('contact_done');
    }
    if (formData.shipping_address.trim() && formData.shipping_city.trim() && formData.shipping_postal_code.trim().length >= 6) {
      trackStep('address_done');
    }
  }, [formData]);

  // Phone total bar: shown while the order button is still below the screen, gone once that button
  // is on screen or past it, so the bar never sits on it. Read from the button's position on every
  // scroll / resize / layout change, the way the cart's phone bar does it (CartClient).
  const submitRef = useRef(null);
  const [submitReached, setSubmitReached] = useState(false);
  useEffect(() => {
    const el = submitRef.current;
    if (!el) return;
    let raf = 0;
    const read = () => { raf = 0; setSubmitReached(el.getBoundingClientRect().top < window.innerHeight); };
    const queue = () => { if (!raf) raf = requestAnimationFrame(read); };
    queue();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(queue) : null;
    if (ro) ro.observe(document.body);
    return () => {
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      if (ro) ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [isLoading, cartItems.length, orderComplete, resumeOrder]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    // Autofill started from another field (the address, say) fills the contact fields without ever
    // focusing them, so focus alone missed it. via: 'input' = filled before any contact field had focus.
    if (name.startsWith('customer_')) trackStep('contact_start', { via: 'input' });
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleResumeOrder = async () => {
    if (!resumeOrder) return;
    setIsResuming(true);
    try {
      const res = await fetch('/api/orders/resume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderNumber: resumeOrder, k: orderKeyRef.current || undefined }),
      });
      const result = await res.json();
      if (result.checkoutUrl) {
        window.location.href = result.checkoutUrl;
      } else {
        toast.error(result.error || 'Unable to resume this order. Please call us or start a new order.');
        setResumeOrder(null);
        setIsResuming(false);
      }
    } catch (err) {
      toast.error('Something went wrong. Please try again or call us.');
      setIsResuming(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // No way to pay picked: no order. A freight quote takes no payment, so it has nothing to pick.
    if (!isCustomZone && !isPaymentMethod(formData.payment_method)) {
      trackStep('submit_blocked', { reason: 'no_payment_method' }, false);
      toast.error(`${CHOOSE_PAYMENT_ERROR}.`);
      setPaymentNudge(true);
      document.getElementById('payment-options')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    // The order button is no longer dead until the box is ticked (a dead button gives
    // no hint why): say what is missing and bring the box into view.
    if (!termsAccepted) {
      trackStep('submit_blocked', { reason: 'terms' }, false);
      toast.error('Please tick "I accept the Terms of Sale" to continue.');
      setTermsNudge(true);
      document.getElementById('terms-of-sale')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const missingFields = [];
    if (!formData.customer_name) missingFields.push('Name');
    if (!formData.customer_email) missingFields.push('Email');
    if (!formData.customer_phone) missingFields.push('Phone');
    
    if (missingFields.length > 0) {
      trackStep('submit_blocked', { reason: 'contact' }, false);
      toast.error(`Missing required field(s): ${missingFields.join(', ')}`);
      return;
    }

    // Nothing is pre-selected any more: a choice is required before an order exists.
    if (!isCustomZone && !formData.delivery_preference) {
      trackStep('submit_blocked', { reason: 'no_delivery_choice' }, false);
      toast.error('Choose delivery or pickup to finish your order.');
      document.getElementById('delivery-options')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const missingAddress = [];
    if (formData.delivery_preference !== 'pickup') {
      if (!formData.shipping_address) missingAddress.push('Street Address');
      if (!formData.shipping_city) missingAddress.push('City');
      if (!formData.shipping_postal_code) missingAddress.push('Postal Code');
      
      if (missingAddress.length > 0) {
        trackStep('submit_blocked', { reason: 'address' }, false);
        toast.error(`Missing address field(s): ${missingAddress.join(', ')}`);
        return;
      }
    }

    trackStep('submit_attempt', { payment: isCustomZone ? 'quote_request' : formData.payment_method }, false);
    setIsSubmitting(true);
    isSubmittingRef.current = true;
    // S4: capture before the cart rows are deleted post-order.
    setSuppliesOnlyOrder(isSuppliesOnlyCart(cartItems));

    try {
      const orderBody = orderRequest({ formData, cartItems, totals, isCustomZone, termsAcceptedAt: new Date().toISOString(), priceLinkCode: readPriceLinkCode(), timing });
      if (!orderBody) throw new Error(CHOOSE_PAYMENT_ERROR); // cannot happen: checked above

      // Create order via API route
      const orderResponse = await fetch('/api/orders/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderBody),
      });

      const orderResult = await orderResponse.json();

      if (!orderResult.success) {
        // End-of-lot: server rejected because the lot can't cover the cart — surface its message as-is.
        if (orderResult.code === 'LOT_EXCEEDED') {
          toast.error(orderResult.error || 'Not enough boxes left in this lot. Please update your cart.');
          setIsSubmitting(false);
          return;
        }
        // Sold out, or a promo price that ended, since the cart was built: the server's message names the line.
        // A quoted price (price link) that ended, was used, or whose quantity was changed: same handling.
        if (orderResult.code === 'PRICE_UNAVAILABLE' || orderResult.code === 'OUT_OF_STOCK' || orderResult.code === 'PRICE_LINK_ENDED' || orderResult.code === 'PRICE_LINK_CHANGED') {
          toast.error(orderResult.error || 'An item in your cart is no longer available. Please update your cart.', { duration: 12000 });
          setIsSubmitting(false);
          return;
        }
        throw new Error(orderResult.error || 'Failed to create order');
      }

      const { order, orderNumber: createdOrderNumber } = orderResult;
      // The order exists: a price link's code has done its job in this browser.
      clearPriceLinkCode();
      // A new order replaces any Pay monthly confirmation kept for this tab.
      try { sessionStorage.removeItem(FINANCING_DONE_KEY); } catch {}
      trackStep('order_created', { payment: isCustomZone ? 'quote_request' : formData.payment_method, delivery: isCustomZone ? 'custom_freight' : formData.delivery_preference });

      // If custom zone, show freight quote success page
      if (isCustomZone) {
        setOrderNumber(createdOrderNumber);
        setOrderComplete(true);
        
        for (const item of cartItems) {
          await entities.CartItem.delete(item.id);
        }
        window.dispatchEvent(new Event('cartUpdated'));
        return;
      }

      // Enhanced Conversions: set customer user_data once the order exists (before Stripe redirect / e-transfer success)
      setEnhancedUserData({
        email: formData.customer_email,
        phone: formData.customer_phone,
        ...splitName(formData.customer_name),
        street: formData.shipping_address,
        city: formData.shipping_city,
        region: 'ON',
        postalCode: formData.shipping_postal_code,
      });

      // If credit card, redirect to Stripe
      if (formData.payment_method === 'credit_card') {
        if (typeof window !== 'undefined' && window.self !== window.top) {
          toast.error('Credit card checkout must be accessed from the full app, not from a preview.');
          setIsSubmitting(false);
          return;
        }

        try {
          const checkoutResponse = await fetch('/api/stripe/checkout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            // SECURITY: send orderId only. The server re-reads the authoritative
            // total + customer fields from the DB order (never trust client amounts).
            body: JSON.stringify({ orderId: order.id }),
          });

          const checkoutResult = await checkoutResponse.json();

          if (checkoutResult.checkoutUrl) {
            clearAbandonedTracking(); // leaving for Stripe — not abandoned
            window.location.href = checkoutResult.checkoutUrl;
          } else {
            console.error('Stripe checkout failed:', checkoutResult);
            toast.error(checkoutResult.error || 'Failed to create payment session. Please try again or contact support.');
            setIsSubmitting(false);
          }
        } catch (stripeError) {
          toast.error('Payment error: ' + stripeError.message);
          setIsSubmitting(false);
        }
      } else {
        // E-transfer - show success page
        setOrderNumber(createdOrderNumber);
        setOrderComplete(true);
        // Clear abandoned cart dedup flag — order placed, not abandoned
        clearAbandonedTracking();
        
        // Not `purchase`: no money has arrived yet (Dec 2026). Its own event.
        if (formData.payment_method === 'financing') {
          const financed = Number(order?.total) || totals.total;
          setFinancingDone({ total: financed });
          try {
            sessionStorage.setItem(FINANCING_DONE_KEY, JSON.stringify({
              orderNumber: createdOrderNumber,
              total: financed,
              delivery: formData.delivery_preference || null,
              suppliesOnly: isSuppliesOnlyCart(cartItems),
              at: Date.now(),
            }));
          } catch {}
          try { if (window.gtag) window.gtag('event', 'financing_order', { currency: 'CAD', value: financed }); } catch {}
        } else Analytics.trackEtransferOrderOnce(createdOrderNumber, {
          value: Number(order?.total) || totals.total,
          tax: Number(order?.tax) || totals.tax,
          items: cartItems.map(item => ({
            item_id: item.product_id || item.sku || item.supply_code || null,
            item_name: item.product_name || item.name || null,
            price: item.unit_price ?? item.price_per_sqft ?? null,
            quantity: item.actual_sqft ?? item.qty ?? item.quantity ?? 1,
          })),
        });
        
        for (const item of cartItems) {
          await entities.CartItem.delete(item.id);
        }
        window.dispatchEvent(new Event('cartUpdated'));
        // Pay monthly: straight to the Financeit application in this tab, the way the card path goes
        // to Stripe (a same-tab move is not blocked; a new tab after the save would be). Back shows the
        // confirmation with the same link: from React state when the browser kept the page, from the
        // sessionStorage note above when it reloads /checkout. The email carries the link too.
        if (formData.payment_method === 'financing') {
          try { track('financing_click', { meta: { placement: 'checkout_redirect', amount: Math.round(Number(order?.total) || totals.total) } }); } catch {}
          window.location.href = FINANCEIT_LINKS.freeProgram;
        }
      }
    } catch (error) {
      console.error('Checkout error:', error);
      toast.error('Failed to process order: ' + error.message);
      setIsSubmitting(false);
    }
  };

  // ─── Resume Abandoned Order UI ───
  if (resumeOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center">
        <div className="w-24 h-24 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-8">
          <Clock className="w-12 h-12 text-amber-600" />
        </div>
        <h1 className="text-3xl font-bold text-slate-800 mb-4">Complete Your Order</h1>
        <p className="text-lg text-slate-600 mb-2">
          Your order <span className="font-semibold text-amber-600">{resumeOrder}</span> is waiting for payment.
        </p>
        <p className="text-slate-500 mb-8">
          Your items are reserved — click below to complete checkout securely via Stripe.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Button
            onClick={handleResumeOrder}
            disabled={isResuming}
            className="bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold text-lg px-8 py-6 rounded-xl"
          >
            {isResuming ? (
              <><Loader className="w-5 h-5 mr-2 animate-spin" /> Redirecting to Payment...</>
            ) : (
              <>Complete Payment →</>
            )}
          </Button>
          <Button
            variant="outline"
            onClick={() => setResumeOrder(null)}
            className="text-slate-600 px-8 py-6 rounded-xl"
          >
            Start a New Order Instead
          </Button>
        </div>

        <p className="text-sm text-slate-400 mt-8">
          Prefer to pay by e-Transfer? <a href="tel:+16474281111" className="text-amber-600 font-semibold hover:underline">Call (647) 428-1111</a>
        </p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="h-96 bg-slate-100 rounded-2xl animate-pulse" />
      </div>
    );
  }

  // Use confirmed delivery preference from DB (Stripe return) or form state
  const effectiveDeliveryPref = confirmedDeliveryPref || formData.delivery_preference;
  const isPickupOrder = effectiveDeliveryPref === 'pickup';
  // S4: supplies-only + pickup → showroom pickup copy (no warehouse address step).
  const isShowroomPickupOrder = isPickupOrder && suppliesOnlyOrder;
  const pickupNextStepCopy = isShowroomPickupOrder
    ? `${SUPPLIES_PICKUP_LEAD_COPY} Pick up at ${SHOWROOM_PICKUP_ADDRESS}.`
    : "We'll email you the Warehouse Pickup Address and your Pickup #.";

  if (orderComplete) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center">
        <div>
          <div className="w-24 h-24 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-8">
            <CheckCircle className="w-12 h-12 text-emerald-600" />
          </div>
          <h1 className="text-4xl font-bold text-slate-800 mb-4">
            {isStripeSuccess ? 'Thank You for Your Order!' : financingDone ? 'Order Saved. One Step Left.' : 'Order Placed Successfully!'}
          </h1>
          <p className="text-xl text-slate-600 mb-2">Your order has been received.</p>
          <p className="text-lg text-amber-600 font-semibold mb-8">Order Number: {orderNumber}</p>
          
          <Card className="text-left mb-8">
            <CardContent className="p-6">
              <h3 className="font-semibold text-slate-800 mb-4">What happens next?</h3>
              <ul className="space-y-3 text-sm text-slate-600">
                {isCustomZone ? (
                  <>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center flex-shrink-0 text-xs font-bold">1</span>
                      <span><strong>Quote request submitted</strong> - We received your long distance freight request.</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center flex-shrink-0 text-xs font-bold">2</span>
                      <span><strong>Freight calculation</strong> - Our team is calculating the best freight rate to {formData.shipping_city}.</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center flex-shrink-0 text-xs font-bold">3</span>
                      <span><strong>Final invoice email</strong> - We&apos;ll email you the complete quote with freight cost details.</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center flex-shrink-0 text-xs font-bold">4</span>
                      <span>Payment will be processed once you approve the freight quote.</span>
                    </li>
                  </>
                ) : financingDone ? (
                  <>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center flex-shrink-0 text-xs font-bold">1</span>
                      <span><strong>Order saved.</strong> Nothing has been charged.</span>
                    </li>
                    <li className="flex items-start gap-3" data-pay-monthly-apply>
                      <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center flex-shrink-0 text-xs font-bold">2</span>
                      <div className="flex-1">
                        <span><strong>Apply with Financeit.</strong> A short application on their secure site.</span>
                        <a
                          href={FINANCEIT_LINKS.freeProgram}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-fin-placement="checkout_done"
                          data-fin-amount={Math.round(financingDone.total)}
                          className="mt-3 flex items-center justify-center w-full bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold text-base px-6 py-3 rounded-xl"
                        >
                          Apply with Financeit →
                        </a>
                        <p className="text-xs text-slate-500 mt-2">
                          Amount to finance: C${financingDone.total.toFixed(2)}.
                          {getMonthlyPayment(Math.round(financingDone.total)) ? ` About C$${getMonthlyPayment(Math.round(financingDone.total))}/mo, on approved credit.` : ''}
                        </p>
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center flex-shrink-0 text-xs font-bold">3</span>
                      <span><strong>We confirm your order</strong> once Financeit approves, then {isPickupOrder ? 'arrange your pickup' : 'schedule your delivery date'}.</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center flex-shrink-0 text-xs font-bold">4</span>
                      <span>The same link is in your email. Questions? Call <a href="tel:+16474281111" className="text-amber-700 font-semibold hover:underline">(647) 428-1111</a>.</span>
                    </li>
                  </>
                ) : isStripeSuccess || formData.payment_method === 'credit_card' ? (
                  <>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0 text-xs font-bold">1</span>
                      <span><strong>Payment authorized</strong> - Your card has been authorized but not yet charged.</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0 text-xs font-bold">2</span>
                      <span><strong>Verifying stock</strong> - We&apos;re checking availability of all items.</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0 text-xs font-bold">3</span>
                      <span><strong>Confirmation email</strong> - Once stock is confirmed, we&apos;ll capture payment and send you a confirmation email.</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0 text-xs font-bold">4</span>
                      <span>{isPickupOrder ? pickupNextStepCopy : "We'll contact you to schedule your delivery date."}</span>
                    </li>
                  </>
                ) : (
                  <>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0 text-xs font-bold">1</span>
                      <span><strong>Open your banking app</strong> and start an Interac e-Transfer.</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0 text-xs font-bold">2</span>
                      <div className="flex-1">
                        <span><strong>Send to:</strong></span>
                        <div className="flex items-center gap-2 mt-1">
                          <code className="bg-slate-100 px-3 py-1.5 rounded-lg font-semibold text-slate-800 text-sm">info@bbsflooring.ca</code>
                          <button
                            type="button"
                            onClick={() => copyToClipboard('info@bbsflooring.ca', 'email')}
                            className="flex items-center gap-1 text-xs text-amber-600 hover:text-amber-700 font-medium transition-colors"
                          >
                            {copiedField === 'email' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedField === 'email' ? 'Copied!' : 'Copy'}
                          </button>
                        </div>
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0 text-xs font-bold">3</span>
                      <div className="flex-1">
                        <span><strong>In the memo field, include:</strong></span>
                        <div className="flex items-center gap-2 mt-1">
                          <code className="bg-red-50 border border-red-200 px-3 py-1.5 rounded-lg font-bold text-red-700 text-sm">{orderNumber}</code>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(orderNumber, 'order')}
                            className="flex items-center gap-1 text-xs text-amber-600 hover:text-amber-700 font-medium transition-colors"
                          >
                            {copiedField === 'order' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedField === 'order' ? 'Copied!' : 'Copy'}
                          </button>
                        </div>
                      </div>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0 text-xs font-bold">4</span>
                      <span><strong>We&apos;ll confirm receipt</strong> {isPickupOrder
                        ? (isShowroomPickupOrder
                          ? <>and get your order ready. {SUPPLIES_PICKUP_LEAD_COPY} Pick up at {SHOWROOM_PICKUP_ADDRESS}.</>
                          : 'and email you the Warehouse Pickup Address and Pickup #.')
                        : 'and contact you to schedule your delivery date.'}</span>
                    </li>
                  </>
                )}

                {/* E-Transfer specific trust & help section */}
                {!isCustomZone && !isStripeSuccess && !financingDone && formData.payment_method !== 'credit_card' && (
                  <>
                    <div className="mt-4 bg-blue-50 border border-blue-200 rounded-lg p-4">
                      <h4 className="font-semibold text-blue-900 text-sm flex items-center gap-2 mb-2">
                        <Clock className="w-4 h-4" />
                        Daily bank limit?
                      </h4>
                      <p className="text-blue-800 text-sm leading-relaxed">
                        Most banks cap e-Transfers at $3,000/day. You can split your payment over multiple days — we&apos;ll hold your stock and confirm each installment.
                      </p>
                    </div>
                    
                    <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
                      <span className="flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Your stock is reserved</span>
                      <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-amber-500" /> Confirmation within 1 business day</span>
                      <span className="flex items-center gap-1.5"><MessageSquare className="w-3.5 h-3.5 text-blue-500" /> Check your email for full instructions</span>
                    </div>
                  </>
                )}
              </ul>
            </CardContent>
          </Card>

          {/* Post-purchase installation upsell */}
          <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-2xl p-6 mb-8 text-left">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
                <Wrench className="w-6 h-6 text-amber-600" />
              </div>
              <div className="flex-1">
                <h3 className="font-bold text-slate-800 text-lg">Need professional installation?</h3>
                <p className="text-sm text-slate-600 mt-1">
                  We install everything we sell — materials, labour, and old floor removal, all in one quote. 
                  Most jobs completed in 1-2 days.
                </p>
                <div className="flex flex-col sm:flex-row gap-3 mt-4">
                  <Link href="/free-measurement">
                    <Button className="bg-amber-500 hover:bg-amber-600 text-slate-900">
                      Book Free In-Home Measurement
                    </Button>
                  </Link>
                  <a href="tel:6474281111">
                    <Button variant="outline" className="border-amber-300 text-amber-700 hover:bg-amber-100">
                      <Phone className="mr-2 w-4 h-4" />
                      Call: 647-428-1111
                    </Button>
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/products">
              <Button variant="outline" size="lg">
                Continue Shopping
              </Button>
            </Link>
            <Link href="/">
              <Button size="lg" className="bg-amber-500 hover:bg-amber-600 text-slate-900">
                Return to Home
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const totalName = totalLabel({ delivery: formData.delivery_preference, postalCode: formData.shipping_postal_code });
  const noPayment = !isCustomZone && !isPaymentMethod(formData.payment_method);
  const paymentMissing = paymentNudge && noPayment;
  const payTotal = (method) => paymentTotalText({ subtotal: totals.subtotal, delivery: formData.delivery_preference, postalCode: formData.shipping_postal_code, method });

  if (cartItems.length === 0) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-20 text-center">
        <h1 className="text-3xl font-bold text-slate-800 mb-4">Your cart is empty</h1>
        <Link href="/products">
          <Button>Browse Products</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 w-full overflow-x-hidden">
      <Breadcrumbs items={getStaticBreadcrumbs('/checkout')} />

      <h1 className="text-4xl font-bold text-slate-800 mb-8">Checkout</h1>

      <form onSubmit={handleSubmit} className="w-full overflow-x-hidden">
        <div className="grid lg:grid-cols-3 gap-8 w-full">
          {/* Form */}
          <div className="lg:col-span-2 space-y-6 w-full min-w-0">
            {/* Contact Information */}
            <Card className="w-full">
              <CardHeader>
                <CardTitle>Contact Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 w-full">
                <div>
                  <Label htmlFor="customer_email">Email Address *</Label>
                  <Input
                    id="customer_email"
                    name="customer_email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={formData.customer_email}
                    onChange={handleInputChange}
                    onFocus={() => trackStep('contact_start', { via: 'focus' })}
                    onBlur={saveContactNow}
                    required
                    className="mt-1 h-11 md:text-base lg:h-9 lg:text-sm"
                    aria-describedby="customer_email_note"
                    data-testid="checkout-email"
                  />
                  <p id="customer_email_note" className="mt-1.5 text-xs text-slate-500">Your order confirmation goes to this email. If you stop before ordering, we&apos;ll email you a reminder of what&apos;s in your cart.</p>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="customer_name">Full Name *</Label>
                    <Input
                      id="customer_name"
                      name="customer_name"
                      value={formData.customer_name}
                      onChange={handleInputChange}
                      onFocus={() => trackStep('contact_start', { via: 'focus' })}
                      onBlur={saveContactNow}
                      autoComplete="name"
                      required
                      className="mt-1 h-11 md:text-base lg:h-9 lg:text-sm"
                    />
                  </div>
                  <div>
                    <Label htmlFor="customer_phone">Phone Number *</Label>
                    <Input
                      id="customer_phone"
                      name="customer_phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={formData.customer_phone}
                      onChange={handleInputChange}
                      onFocus={() => trackStep('contact_start', { via: 'focus' })}
                      onBlur={saveContactNow}
                      required
                      className="mt-1 h-11 md:text-base lg:h-9 lg:text-sm"
                      placeholder="647-XXX-XXXX"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Delivery Preference */}
            <Card className="w-full">
              <CardHeader>
                <CardTitle>Delivery or Pickup</CardTitle>
              </CardHeader>
              <CardContent className="w-full" id="delivery-options">
                {isCustomZone ? (
                  <div className="bg-red-50 border-2 border-red-300 rounded-xl p-4">
                    <div className="flex items-start gap-3">
                      <AlertCircle className="w-6 h-6 text-red-600 flex-shrink-0 mt-0.5" />
                      <div>
                        <h4 className="font-semibold text-red-900">Long Distance Freight Required</h4>
                        <p className="text-sm text-red-800 mt-2">Your postal code indicates an area {FREIGHT_ZONE_NAME}. For this order, we offer:</p>
                        <p className="text-sm font-semibold text-red-900 mt-3">{FREIGHT_LABEL}</p>
                        <p className="text-xs text-red-700 mt-1">We will contact you with a custom freight quote based on your location and order details.</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <RadioGroup
                    value={formData.delivery_preference}
                    onValueChange={(value) => { setFormData(prev => ({ ...prev, delivery_preference: value })); saveDeliveryChoice(value); trackStep('delivery_selected', { choice: value }); }}
                    className="space-y-4"
                  >
                    <label htmlFor="delivery" className={`flex items-center space-x-4 p-4 rounded-xl border-2 cursor-pointer transition-colors ${formData.delivery_preference === 'delivery' ? 'border-amber-500 bg-amber-50' : 'border-slate-200'}`}>
                     <RadioGroupItem value="delivery" id="delivery" />
                     <div className="flex-1 cursor-pointer text-sm font-medium leading-none">
                       <div className="flex items-center gap-3">
                         <Truck className="w-5 h-5 text-amber-600" />
                         <div>
                           <span className="font-medium">{DELIVERY_OPTIONS[0].label}</span>
                           <p className="text-sm text-slate-500">{DELIVERY_OPTIONS[0].note}</p>
                         </div>
                         <span className="ml-auto font-semibold text-slate-800 whitespace-nowrap">{feeLabel('delivery')}</span>
                       </div>
                     </div>
                    </label>
                    <label htmlFor="inside" className={`flex items-center space-x-4 p-4 rounded-xl border-2 cursor-pointer transition-colors ${formData.delivery_preference === 'inside' ? 'border-amber-500 bg-amber-50' : 'border-slate-200'}`}>
                      <RadioGroupItem value="inside" id="inside" />
                      <div className="flex-1 cursor-pointer text-sm font-medium leading-none">
                        <div className="flex items-center gap-3">
                          <Truck className="w-5 h-5 text-amber-600" />
                          <div>
                            <span className="font-medium">{DELIVERY_OPTIONS[1].label}</span>
                            <p className="text-sm text-slate-500">{DELIVERY_OPTIONS[1].note}</p>
                          </div>
                          <span className="ml-auto font-semibold text-slate-800 whitespace-nowrap">{feeLabel('inside')}</span>
                        </div>
                      </div>
                    </label>
                    <label htmlFor="pickup" className={`flex items-start space-x-4 p-4 rounded-xl border-2 cursor-pointer transition-colors ${formData.delivery_preference === 'pickup' ? 'border-amber-500 bg-amber-50' : 'border-slate-200'}`}>
                      <RadioGroupItem value="pickup" id="pickup" className="mt-1" />
                      <div className="flex-1 cursor-pointer text-sm font-medium leading-none">
                        <div className="flex items-start gap-3">
                          <Store className="w-5 h-5 text-amber-600 mt-0.5" />
                          <div className="flex-1">
                            <span className="font-medium">{suppliesOnly ? SUPPLIES_PICKUP_LABEL : DELIVERY_OPTIONS[2].label}</span>
                            {suppliesOnly ? (
                              <>
                                <p className="text-sm text-slate-500">{SHOWROOM_PICKUP_ADDRESS}</p>
                                <p className="text-sm text-slate-500">{SUPPLIES_PICKUP_LEAD_COPY}</p>
                              </>
                            ) : (
                              <p className="text-sm text-slate-500">Warehouse address will be provided after payment (varies by brand)</p>
                            )}
                            {formData.payment_method === 'credit_card' && (
                              <div className="bg-amber-100 border border-amber-300 rounded p-2 mt-2 text-xs text-amber-900">
                                <strong>⚠️ Important:</strong> You must bring valid photo ID and the credit card used for this purchase to collect your order.
                              </div>
                            )}
                          </div>
                          <span className="ml-auto font-semibold text-emerald-700 whitespace-nowrap">Free</span>
                        </div>
                      </div>
                    </label>
                  </RadioGroup>
                )}
                {(isCustomZone || formData.delivery_preference) && (
                  <CheckoutTiming pickup={!isCustomZone && formData.delivery_preference === 'pickup'} askInstall={!noFlooring} value={timing} onChange={setTiming} />
                )}
              </CardContent>
            </Card>

            {/* Shipping Address */}
            {(formData.delivery_preference === 'delivery' || formData.delivery_preference === 'inside') && (
              <div className="w-full">
                <Card className="w-full">
                  <CardHeader>
                    <CardTitle>Delivery Address</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4 w-full">
                    <div>
                      <Label htmlFor="shipping_address">Street Address *</Label>
                      <Input
                        id="shipping_address"
                        name="shipping_address"
                        value={formData.shipping_address}
                        onChange={handleInputChange}
                        autoComplete="street-address"
                        required
                        className="mt-1 h-11 md:text-base lg:h-9 lg:text-sm"
                      />
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="shipping_city">City *</Label>
                        <Input
                          id="shipping_city"
                          name="shipping_city"
                          value={formData.shipping_city}
                          onChange={handleInputChange}
                          autoComplete="address-level2"
                          required
                          className="mt-1 h-11 md:text-base lg:h-9 lg:text-sm"
                        />
                      </div>
                      <div>
                        <Label htmlFor="shipping_postal_code">Postal Code *</Label>
                        <Input
                          id="shipping_postal_code"
                          name="shipping_postal_code"
                          value={formData.shipping_postal_code}
                          onChange={handleInputChange}
                          autoComplete="postal-code"
                          autoCapitalize="characters"
                          required
                          className="mt-1 h-11 md:text-base lg:h-9 lg:text-sm"
                          placeholder="L3P 3B2"
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Payment Method */}
            <Card className="overflow-hidden w-full">
              <CardHeader>
                <CardTitle>Payment Method</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 overflow-hidden w-full max-w-full">
                {isCustomZone ? (
                  <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-4">
                    <p className="text-sm text-amber-900">
                      <strong>Note:</strong> For long distance freight orders, payment will be processed after we provide you with a final quote. A team member will contact you shortly with the complete freight cost.
                    </p>
                  </div>
                ) : (
                  <div id="payment-options" className={paymentMissing ? 'rounded-xl ring-2 ring-red-200' : ''}>
                  {paymentMissing && (
                    <p id="payment-error" className="mb-3 rounded-lg border border-red-400 bg-red-50 px-3 py-2 text-sm font-semibold text-red-800" data-testid="payment-error">{CHOOSE_PAYMENT_ERROR}</p>
                  )}
                  <RadioGroup
                    value={formData.payment_method}
                    aria-label="Payment Method"
                    aria-describedby={paymentMissing ? 'payment-error' : undefined}
                    onValueChange={(value) => { setFormData(prev => ({ ...prev, payment_method: value })); setPaymentNudge(false); trackStep('payment_changed', { choice: value }, false); }}
                    className="space-y-3"
                  >
                    <label 
                      className={`flex items-start space-x-3 p-4 rounded-xl border-2 cursor-pointer transition-colors overflow-hidden ${formData.payment_method === 'etransfer' ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200'}`}
                      htmlFor="etransfer"
                    >
                      <RadioGroupItem value="etransfer" id="etransfer" className="mt-1 flex-shrink-0" />
                      <div className="flex-1 min-w-0 overflow-hidden">
                        <div className="font-semibold text-emerald-800">E-Transfer</div>
                        <div className="text-sm font-semibold text-slate-800" data-testid="pay-total-etransfer">{payTotal('etransfer')}</div>
                        <div className="text-sm text-emerald-700 break-words">Send to: info@bbsflooring.ca</div>
                        <div className="bg-emerald-600 text-white px-2 py-0.5 rounded-full text-xs font-bold inline-block mt-2">
                          SAVE 2.9%
                        </div>
                      </div>
                    </label>

                    <label 
                      className={`flex items-center space-x-3 p-4 rounded-xl border-2 cursor-pointer transition-colors ${formData.payment_method === 'credit_card' ? 'border-amber-500 bg-amber-50' : 'border-slate-200'}`}
                      htmlFor="credit_card"
                    >
                      <RadioGroupItem value="credit_card" id="credit_card" />
                      <div className="flex-1">
                        <div className="font-semibold">Credit Card</div>
                        <div className="text-sm font-semibold text-slate-800" data-testid="pay-total-credit_card">{payTotal('credit_card')}</div>
                      </div>
                    </label>
                    {payMonthlyOffered && (
                      <label
                        className={`flex items-start space-x-3 p-4 rounded-xl border-2 cursor-pointer transition-colors ${formData.payment_method === 'financing' ? 'border-blue-500 bg-blue-50' : 'border-slate-200'}`}
                        htmlFor="financing"
                        data-pay-monthly-option
                      >
                        <RadioGroupItem value="financing" id="financing" className="mt-1 flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-slate-800">Pay monthly</div>
                          <div className="text-sm font-semibold text-slate-800" data-testid="pay-total-financing">{payTotal('financing')}</div>
                          <div className="text-sm text-slate-600">
                            {payMonthlyFigure ? `About C$${payMonthlyFigure}/mo with Financeit, on approved credit` : 'With Financeit, on approved credit'}
                          </div>
                          <div className="bg-slate-800 text-white px-2 py-0.5 rounded-full text-xs font-bold inline-block mt-2">
                            NO PAYMENT TODAY
                          </div>
                        </div>
                      </label>
                    )}
                  </RadioGroup>
                  </div>
                )}

                {!isCustomZone && formData.payment_method === 'financing' && (
                  <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm w-full max-w-full overflow-hidden" data-pay-monthly-how>
                    <p className="font-semibold text-blue-900 mb-3">How Pay Monthly Works</p>
                    <ol className="space-y-2.5 text-blue-900 w-full list-none">
                      <li className="flex items-start gap-2.5 break-words w-full">
                        <span className="w-5 h-5 rounded-full bg-blue-200 text-blue-900 flex items-center justify-center flex-shrink-0 text-xs font-bold mt-0.5">1</span>
                        <span>Place your order. Nothing is charged today.</span>
                      </li>
                      <li className="flex items-start gap-2.5 break-words w-full">
                        <span className="w-5 h-5 rounded-full bg-blue-200 text-blue-900 flex items-center justify-center flex-shrink-0 text-xs font-bold mt-0.5">2</span>
                        <span>Finish a short application with Financeit, our financing partner.</span>
                      </li>
                      <li className="flex items-start gap-2.5 break-words w-full">
                        <span className="w-5 h-5 rounded-full bg-blue-200 text-blue-900 flex items-center justify-center flex-shrink-0 text-xs font-bold mt-0.5">3</span>
                        <span>Once you are approved, we confirm your order and arrange {isPickupOrder ? 'pickup' : 'delivery'}.</span>
                      </li>
                    </ol>
                    <div className="mt-3 pt-3 border-t border-blue-200 text-xs text-blue-800">
                      The monthly figure uses {(FINANCEIT_RATE * 100).toFixed(2)}% over the longest amortization Financeit offers, admin fee included. Financeit sets your rate when you apply. Open loan: pay it off any time with no penalty.
                    </div>
                  </div>
                )}
                {formData.payment_method === 'etransfer' && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm w-full max-w-full overflow-hidden">
                    <p className="font-semibold text-amber-800 mb-3 break-words flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                      How E-Transfer Works
                    </p>
                    <ol className="space-y-2.5 text-amber-800 w-full list-none">
                      <li className="flex items-start gap-2.5 break-words w-full">
                        <span className="w-5 h-5 rounded-full bg-amber-200 text-amber-800 flex items-center justify-center flex-shrink-0 text-xs font-bold mt-0.5">1</span>
                        <span>Place your order — you&apos;ll get a confirmation email with your Order ID</span>
                      </li>
                      <li className="flex items-start gap-2.5 break-words w-full">
                        <span className="w-5 h-5 rounded-full bg-amber-200 text-amber-800 flex items-center justify-center flex-shrink-0 text-xs font-bold mt-0.5">2</span>
                        <span>Open your banking app and e-Transfer to <strong className="break-all">info@bbsflooring.ca</strong></span>
                      </li>
                      <li className="flex items-start gap-2.5 break-words w-full">
                        <span className="w-5 h-5 rounded-full bg-amber-200 text-amber-800 flex items-center justify-center flex-shrink-0 text-xs font-bold mt-0.5">3</span>
                        <span>Include your Order ID in the memo — we&apos;ll confirm receipt and arrange {isPickupOrder ? 'pickup' : 'delivery'}</span>
                      </li>
                    </ol>
                    <div className="mt-3 pt-3 border-t border-amber-200 text-xs text-amber-700">
                      <strong>💡 Daily limit?</strong> Split over multiple days — we hold your stock until fully paid.
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Additional Notes */}
            <Card className="w-full">
              <CardHeader>
                <CardTitle>Additional Notes</CardTitle>
              </CardHeader>
              <CardContent className="w-full">
                <Textarea
                  name="notes"
                  value={formData.notes}
                  onChange={handleInputChange}
                  placeholder="Any special instructions or notes for your order..."
                  rows={4}
                />
              </CardContent>
            </Card>
          </div>

          {/* Order Summary */}
          <div className="w-full min-w-0">
            <Card id="order-summary" className="sticky top-[calc(var(--header-h)+1rem)] w-full scroll-mt-[calc(var(--header-h)+1rem)]">
              <CardHeader>
                <CardTitle>Order Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Items */}
                <div className="space-y-3">
                  {cartItems.map((item) => (
                    <div key={item.id} className="flex justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium">{item.product_name}</p>
                        {item.variant_label && <p className="text-slate-600">{item.variant_label}</p>}
                        <p className="text-slate-500">{(item.item_type === 'accessory' || item.item_type === 'transition')
                          ? formatItemQty(item)
                          : <>{item.boxes_required} boxes × {item.sqft_per_box} sq.ft</>}</p>
                      </div>
                      <span className="font-medium whitespace-nowrap">C${item.line_total?.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
                {tradeCart.lines > 0 && (
                  <p className="text-xs font-medium text-emerald-700" data-trade-summary>
                    Trade price applied: C${tradeCart.saved.toFixed(2)} off {tradeCart.lines === 1 ? 'one floor' : `${tradeCart.lines} floors`}.
                  </p>
                )}

                <Separator />

                {/* S4: boxes/coverage are flooring metrics — hide the "0 boxes / 0.0 sq.ft" block for supplies-only carts */}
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
                    <span className="font-semibold">{totals.totalSqft?.toFixed(1)} sq.ft</span>
                  </div>
                </div>
                )}

                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Subtotal</span>
                    <span className="font-medium">C${totals.subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">HST (13%)</span>
                    <span className="font-medium">C${totals.tax.toFixed(2)}</span>
                  </div>
                  {totals.deliveryFee > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">Delivery Fee</span>
                      <span className="font-medium">C${totals.deliveryFee.toFixed(2)}</span>
                    </div>
                  )}
                  {!isCustomZone && formData.delivery_preference === 'pickup' && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">Pickup</span>
                      <span className="font-medium text-emerald-700">Free</span>
                    </div>
                  )}
                  {!isCustomZone && !formData.delivery_preference && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">Delivery or pickup</span>
                      <span className="font-medium text-slate-500">Choose above</span>
                    </div>
                  )}
                  {totals.processingFee > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">{CARD_FEE_LINE}</span>
                      <span className="font-medium text-amber-600">C${totals.processingFee.toFixed(2)}</span>
                    </div>
                  )}
                </div>

                <Separator />

                <div className="flex justify-between text-lg">
                  <span className="font-semibold">{totalName}</span>
                  <span className="font-bold text-xl" data-testid="checkout-total">C${totals.total.toFixed(2)}</span>
                </div>
                {noPayment && <p className="text-sm text-slate-600" data-testid="choose-payment-line">{CHOOSE_PAYMENT_LINE}</p>}

                {!isCustomZone && formData.payment_method === 'etransfer' && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs text-emerald-700 text-center">
                    💰 You&apos;re saving C${(totals.subtotal * 0.029).toFixed(2)} by choosing E-Transfer!
                  </div>
                )}

                {/* Financing under the total. From PAY_MONTHLY_MIN it selects 'Pay monthly' above, so the order is
                    saved and we are alerted, instead of sending the shopper to Financeit with no record. Under it: the plain link. */}
                {formData.payment_method === 'financing' && payMonthlyFigure && (
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-800 text-center" data-pay-monthly-summary>
                    About C${payMonthlyFigure}/mo with Financeit, on approved credit. Nothing is charged today.
                  </div>
                )}
                {formData.payment_method !== 'financing' && payMonthlyFigure && (() => {
                  const cls = 'w-full text-left flex items-center gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg hover:border-amber-300 transition-colors group';
                  const inner = (
                    <>
                      <CreditCard className="w-5 h-5 text-amber-500 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-slate-700 group-hover:text-amber-700">Prefer monthly payments? From C${payMonthlyFigure}/mo</p>
                        <p className="text-[10px] text-slate-500">{payMonthlyOffered ? 'Choose Pay monthly · Financeit · OAC' : 'Apply with Financeit · Instant decision · OAC'}</p>
                      </div>
                    </>
                  );
                  return payMonthlyOffered ? (
                    <button
                      type="button"
                      data-pay-monthly-nudge
                      className={cls}
                      onClick={() => {
                        setFormData(prev => ({ ...prev, payment_method: 'financing' }));
                        setPaymentNudge(false);
                        trackStep('payment_changed', { choice: 'financing', from: 'summary' }, false);
                        try { document.getElementById('financing')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch {}
                      }}
                    >
                      {inner}
                    </button>
                  ) : (
                    <a
                      href={FINANCEIT_LINKS.freeProgram}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-fin-placement="checkout_summary"
                      data-fin-amount={Math.round(payMonthlyBase)}
                      className={cls}
                    >
                      {inner}
                    </a>
                  );
                })()}

                <div id="terms-of-sale" className={`bg-slate-50 border rounded-lg p-4 mb-4 ${termsNudge && !termsAccepted ? 'border-red-400 ring-2 ring-red-200' : 'border-slate-200'}`}>
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(e) => { setTermsAccepted(e.target.checked); if (e.target.checked) { setTermsNudge(false); trackStep('terms_accepted'); } }}
                      className="mt-1 w-4 h-4 accent-amber-500"
                    />
                    <div className="text-sm">
                      <p className="font-semibold text-slate-800 mb-2">I accept the Terms of Sale:</p>
                      <ul className="space-y-1 text-slate-600">
                        <li>• Returns are subject to a 25% Manufacturer Restocking Fee.</li>
                        <li>• Customer is responsible for return shipping costs.</li>
                        <li>• I must inspect all {noFlooring ? 'items' : 'boxes'} upon delivery/pickup and report damages within 24 hours.</li>
                      </ul>
                    </div>
                  </label>
                </div>

                {/* Trust / risk-reversal strip above submit — Stripe-secured, 14-day returns, price match, real phone */}
                <TrustStrip variant="full" className="pt-1" />

                <Button
                  ref={submitRef}
                  type="submit"
                  size="lg"
                  className="w-full h-auto min-h-[48px] whitespace-normal py-2.5 lg:h-10 lg:min-h-0 lg:whitespace-nowrap lg:py-0 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed text-slate-900"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <Loader className="mr-2 w-5 h-5 animate-spin" />
                      Processing...
                    </>
                  ) : isCustomZone ? (
                    'Submit Quote Request'
                  ) : formData.payment_method === 'financing' ? (
                    'Place Order & Apply for Monthly Payments'
                  ) : formData.payment_method === 'etransfer' ? (
                    'Place Order & Get E-Transfer Instructions'
                  ) : (
                    'Continue to Payment'
                  )}
                </Button>

                {/* What happens after the button depends on the method, so nothing is said until one is picked. */}
                {!noPayment && <div className="flex items-start gap-2 text-xs text-slate-500">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>
                    {isCustomZone
                      ? 'No payment now. We email you the freight quote first.'
                      : formData.payment_method === 'financing'
                      ? 'No payment today. Placing the order takes you straight to the Financeit application.'
                      : formData.payment_method === 'credit_card' 
                      ? 'You will be directed to secure payment after placing your order.'
                      : 'After placing your order, you\'ll receive e-Transfer instructions via email.'}
                  </span>
                </div>}

                {/* ── Order-by-phone fallback — many first-time buyers of a big-ticket item want a human ── */}
                <div className="mt-2 flex flex-col sm:flex-row lg:flex-col items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4" data-checkout-phone-box>
                  <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center flex-shrink-0">
                    <Phone className="w-5 h-5 text-white" />
                  </div>
                  <div className="flex-1 min-w-0 text-center sm:text-left lg:text-center">
                    <p className="text-sm font-semibold text-slate-800">Prefer to order by phone?</p>
                    <p className="text-xs text-slate-500">Big purchase? Talk to a real person and we&apos;ll take your order over the phone — Mon–Sat 10am–5pm.</p>
                    <HolidayHoursNote where="checkout" className="mt-1 text-xs font-medium text-amber-800" />
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <a
                      href="tel:6474281111"
                      className="inline-flex min-h-[44px] lg:min-h-0 items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 px-3.5 py-2 text-sm font-semibold text-slate-900 transition-colors"
                    >
                      <Phone className="w-4 h-4" /> (647) 428-1111
                    </a>
                    <a
                      href="https://wa.me/message/CQQRGZKI3U2VH1"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] lg:min-h-0 items-center gap-1.5 rounded-lg border border-green-500 px-3 py-2 text-sm font-semibold text-green-600 hover:bg-green-50 transition-colors"
                    >
                      <MessageSquare className="w-4 h-4" /> WhatsApp
                    </a>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </form>

      {/* Phone: the Order Summary total stays in view while the form is filled in. Tap = go to the summary. */}
      {!submitReached && (
        <button
          type="button"
          data-testid="checkout-total-bar"
          data-sticky-bar
          onClick={() => document.getElementById('order-summary')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          className="checkout-total-bar lg:hidden fixed bottom-0 inset-x-0 z-40 flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 pt-2.5 text-left shadow-[0_-2px_8px_rgba(15,23,42,0.08)]"
        >
          <span className="text-sm font-semibold text-slate-800">{totalName}</span>
          <span className="flex items-center gap-1.5 text-lg font-bold text-slate-900">
            C${totals.total.toFixed(2)}
            <ChevronDown className="w-4 h-4 text-slate-500" aria-hidden="true" />
          </span>
        </button>
      )}
    </div>
  );
}
