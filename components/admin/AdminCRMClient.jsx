'use client';

import React, { Fragment, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { describeItemQty, formatItemQty } from '@/lib/orderItemQty';
import { adminTimingText, TIMING_EMAIL_LABEL } from '@/lib/delivery-timing';
import { useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { entities } from '@/lib/base44-compat';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Phone, Mail, Clock, DollarSign, Users, TrendingUp, Calendar,
  MessageSquare, ShoppingCart, Calculator, Ruler, Filter,
  ChevronDown, ChevronUp, RefreshCw, StickyNote, X, CheckCircle,
  CreditCard, MapPin, Package, AlertTriangle, Send, Eye,
  Warehouse, Save, Truck, ArrowRight, Ban, ChevronRight,
  History, FileText, MailPlus
} from 'lucide-react';
import { toast } from 'sonner';
import CustomerTimeline from '@/components/admin/CustomerTimeline';
import CustomerGroupCard, { CustomerGroupHeader } from '@/components/admin/CustomerGroupCard';
import { groupLeadsByContact } from '@/components/admin/crmGrouping';
import { bookingSyncWarning, isUnverifiedOwnership, isUncertainCreate } from '@/lib/booking/sync-warning';
import { planLeadStatusUpdate, leadStatusToast } from '@/lib/booking/crm-followup';
import { checkFollowUpContent } from '@/lib/followup/send-guards';
import { format } from 'date-fns';

// ─── HELPERS ────────────────────────────────────────────────────────────────

function timeAgo(dateStr) {
  if (!dateStr) return '—';
  const now = new Date();
  const then = new Date(dateStr);
  const diffMs = now - then;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return then.toLocaleDateString();
}

function isUrgent(dateStr) {
  if (!dateStr) return false;
  return (new Date() - new Date(dateStr)) > 15 * 60 * 1000;
}

function todayStart() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function weekStart() {
  const d = todayStart();
  d.setDate(d.getDate() - d.getDay());
  return d;
}

const SOURCE_ICONS = {
  quote: Calculator,
  booking: Ruler,
  contact: MessageSquare,
  order: ShoppingCart,
};

const STATUS_CONFIG = {
  new:       { color: 'bg-red-100 text-red-800 border-red-200', label: '🔴 New', priority: 0 },
  urgent:    { color: 'bg-red-200 text-red-900 border-red-300 animate-pulse', label: '🚨 URGENT', priority: -1 },
  contacted: { color: 'bg-yellow-100 text-yellow-800 border-yellow-200', label: '🟡 Contacted', priority: 1 },
  quoted:    { color: 'bg-orange-100 text-orange-800 border-orange-200', label: '🟠 Quoted', priority: 2 },
  booked:    { color: 'bg-green-100 text-green-800 border-green-200', label: '🟢 Booked', priority: 3 },
  confirmed: { color: 'bg-blue-100 text-blue-800 border-blue-200', label: '📅 Confirmed', priority: 3 },
  // Bookings insert as status 'pending' — same key orders use for 'Order Received'.
  // Booking rows are remapped to this key in displayStatus so a measurement
  // request never reads like a purchase.
  booking_requested: { color: 'bg-red-100 text-red-800 border-red-200', label: '📏 Measurement Requested', priority: 0 },
  order:     { color: 'bg-blue-100 text-blue-800 border-blue-200', label: '🔵 Order', priority: 4 },
  pending_payment: { color: 'bg-yellow-100 text-yellow-800 border-yellow-200', label: '⏳ Pending Payment', priority: 4 },
  awaiting_payment: { color: 'bg-orange-100 text-orange-800 border-orange-200', label: '💳 Awaiting Card', priority: 4 },
  pending:   { color: 'bg-amber-100 text-amber-800 border-amber-200', label: '📦 Order Received', priority: 4 },
  quote_requested: { color: 'bg-cyan-100 text-cyan-800 border-cyan-200', label: '🚛 Freight Quote', priority: 0 },
  paid:      { color: 'bg-green-100 text-green-800 border-green-200', label: '💰 Paid', priority: 5 },
  processing:{ color: 'bg-purple-100 text-purple-800 border-purple-200', label: '⚙️ Processing', priority: 5 },
  shipped:   { color: 'bg-indigo-100 text-indigo-800 border-indigo-200', label: '🚚 Shipped', priority: 5 },
  delivered: { color: 'bg-emerald-100 text-emerald-800 border-emerald-200', label: '✅ Delivered', priority: 6 },
  completed: { color: 'bg-emerald-100 text-emerald-800 border-emerald-200', label: '✅ Done', priority: 6 },
  lost:      { color: 'bg-slate-100 text-slate-500 border-slate-200', label: '⚫ Lost', priority: 7 },
  cancelled: { color: 'bg-slate-100 text-slate-500 border-slate-200', label: '⚫ Cancelled', priority: 7 },
  abandoned: { color: 'bg-slate-100 text-slate-500 border-slate-200', label: '⚫ Abandoned', priority: 7 },
  refunded:  { color: 'bg-slate-100 text-slate-500 border-slate-200', label: '↩️ Refunded', priority: 7 },
};

// Statuses that mean "nothing left to do" — hidden by the Active filter.
const CLOSED_STATUSES = ['lost', 'cancelled', 'completed', 'delivered', 'abandoned', 'refunded'];

// Human label for how an order is (or will be) paid. NEVER a binary — a
// quote_request or blank method must not masquerade as "Credit Card".
const PAYMENT_LABELS = { credit_card: 'Credit Card', etransfer: 'E-Transfer', quote_request: 'Freight Quote' };

// Booking date guards (Dec 22 2026). The showroom runs on Toronto time whatever the browser is set to.
const torontoTodayISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const bookingDatePassed = (d) => Boolean(d) && String(d).slice(0, 10) < torontoTodayISO();
const bookingDateLabel = (d) => {
  if (!d) return 'no date';
  const dt = new Date(String(d).slice(0, 10) + 'T12:00:00');
  return isNaN(dt) ? String(d) : dt.toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
};
const paymentLabel = (o) => {
  const base = PAYMENT_LABELS[o.payment_method] || '—';
  // Custom-freight order where the method was set after the quote call → show both.
  if (o.delivery_preference === 'custom_freight' && o.payment_method && o.payment_method !== 'quote_request') {
    return `Freight · ${base}`;
  }
  return base;
};
const ORDER_STATUS_LABELS = {
  awaiting_payment: 'Awaiting Payment', abandoned: 'Abandoned', pending_payment: 'Pending Payment',
  pending: 'Order Received', confirmed: 'Confirmed', paid: 'Paid', processing: 'Preparing',
  shipped: 'Shipped / Ready', delivered: 'Complete', cancelled: 'Cancelled', refunded: 'Refunded',
  quote_requested: 'Quote Requested',
};

const LOST_REASONS = [
  'Price too high',
  'Went with competitor',
  'Bad timing / not ready',
  'Ghosted / no response',
  'Out of service area',
  'Product unavailable',
  'Other',
];

// ─── MAIN COMPONENT ─────────────────────────────────────────────────────────

export default function AdminCRMClient({ bookingStoreMode = 'auto' } = {}) {
  const queryClient = useQueryClient();
  const urlParams = useSearchParams();
  const initialSource = urlParams.get('source') || 'all';
  // ?lead=booking-<id> (calendar event link) opens that record once the lists load.
  const deepLinkLeadId = urlParams.get('lead') || '';
  const deepLinkDone = useRef(false);
  const [filterSource, setFilterSource] = useState(initialSource);
  const [filterStatus, setFilterStatus] = useState('active');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState('date');
  const [sortDir, setSortDir] = useState('desc');
  const [queueMode, setQueueMode] = useState(false);
  const [selectedLead, setSelectedLead] = useState(null);
  const [noteText, setNoteText] = useState('');
  const [lostReason, setLostReason] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupReference, setPickupReference] = useState('');
  const [scheduleDate, setScheduleDate] = useState('');
  const [scheduleNote, setScheduleNote] = useState('');
  const [cancelOrderId, setCancelOrderId] = useState(null);
  const [cancelReason, setCancelReason] = useState('customer_request');
  const [cancelSendEmail, setCancelSendEmail] = useState(true);

  // ─── DATA QUERIES ───────────────────────────────────────────────────────
  const { data: quotes = [], isLoading: loadingQuotes } = useQuery({
    queryKey: ['crm-quotes'],
    queryFn: () => entities.Quote.list('-created_date', 500),
    refetchInterval: 60000,
  });

  const { data: savedQuotes = [], isLoading: loadingSavedQuotes } = useQuery({
    queryKey: ['crm-saved-quotes'],
    queryFn: () => entities.SavedQuote.list('-created_date', 500),
    refetchInterval: 60000,
  });

  const { data: bookings = [], isLoading: loadingBookings, dataUpdatedAt: bookingsFetchedAt } = useQuery({
    queryKey: ['crm-bookings'],
    queryFn: () => entities.Booking.list('-created_date', 500),
    refetchInterval: 60000,
  });

  const { data: orders = [], isLoading: loadingOrders } = useQuery({
    queryKey: ['crm-orders'],
    queryFn: () => entities.Order.list('-created_date', 200),
    refetchInterval: 60000,
  });

  const { data: contactLeads = [], isLoading: loadingContacts } = useQuery({
    queryKey: ['crm-contacts'],
    queryFn: () => entities.ContactLead.list('-created_date', 500),
    refetchInterval: 60000,
  });

  const isLoading = loadingQuotes || loadingSavedQuotes || loadingBookings || loadingOrders || loadingContacts;

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['crm-quotes'] });
    queryClient.invalidateQueries({ queryKey: ['crm-saved-quotes'] });
    queryClient.invalidateQueries({ queryKey: ['crm-bookings'] });
    queryClient.invalidateQueries({ queryKey: ['crm-orders'] });
    queryClient.invalidateQueries({ queryKey: ['crm-contacts'] });
    toast.success('Refreshed');
  };

  // ─── ORDER MUTATIONS ───────────────────────────────────────────────────
  const capturePaymentMutation = useMutation({
    mutationFn: async (orderId) => {
      const r = await fetch('/api/stripe/capture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId }),
      });
      if (!r.ok) { const err = await r.json().catch(() => ({})); throw new Error(err.error || 'Capture failed'); }
      return r.json();
    },
    onSuccess: (data) => {
      refreshAll();
      // The route says what did not happen after the charge (order row, customer email).
      if (data?.warning) toast.warning(`⚠️ ${data.warning}`, { duration: 30000 });
      else toast.success(`💰 Card charged${data?.amount_captured ? ` $${Number(data.amount_captured).toFixed(2)}` : ''}. Customer emailed.`);
      setSelectedLead(null);
    },
    onError: (err) => toast.error('Not captured: ' + err.message, { duration: 15000 }),
  });

  const cancelOrderMutation = useMutation({
    mutationFn: async ({ orderId, reason, sendEmail }) => {
      const r = await fetch('/api/orders/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, reason, sendEmail }),
      });
      if (!r.ok) { const err = await r.json().catch(() => ({})); throw new Error(err.error || 'Cancel failed'); }
      return r.json();
    },
    onSuccess: (data) => {
      refreshAll();
      const card = data?.money === 'refunded' ? ' Card refunded in full.' : data?.money === 'released' ? ' Card hold released (never charged).' : '';
      if (data?.emailFailed) toast.warning(`⚠️ Order cancelled.${card} The email to the customer did NOT go out. Call them.`, { duration: 30000 });
      else toast.success(`Order cancelled.${card} ${data?.emailed ? 'Customer emailed.' : 'No email sent.'}`);
      setSelectedLead(null);
      setCancelOrderId(null);
    },
    // The route keeps the order as it was when Stripe fails, and says so.
    onError: (err) => toast.error(err.message, { duration: 20000 }),
  });

  const openCancelDialog = (orderId) => {
    setCancelReason('customer_request');
    // Starts unticked (Dec 22 2026): emailing the customer is a choice, not the default.
    setCancelSendEmail(false);
    setCancelOrderId(orderId);
  };

  const quoteFollowupMutation = useMutation({
    mutationFn: async ({ orderId, contacted, paymentMethod }) => {
      const r = await fetch('/api/orders/quote-followup', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, contacted, paymentMethod }),
      });
      if (!r.ok) { const err = await r.json().catch(() => ({})); throw new Error(err.error || 'Failed'); }
      return r.json();
    },
    onSuccess: (data, vars) => {
      refreshAll();
      if (vars.paymentMethod) toast.success(`Payment method: ${PAYMENT_LABELS[vars.paymentMethod] || vars.paymentMethod}`);
      else toast.success(vars.contacted ? '📞 Marked contacted' : 'Contacted cleared');
    },
    onError: (err) => toast.error('Update failed: ' + err.message),
  });

  const confirmEtransferMutation = useMutation({
    mutationFn: async (orderId) => {
      const r = await fetch('/api/orders/confirm-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId }),
      });
      if (!r.ok) { const err = await r.json().catch(() => ({})); throw new Error(err.error || err.message || 'Failed'); }
      return r.json();
    },
    onSuccess: (data) => {
      refreshAll();
      if (data?.emailSent) toast.success('💰 Marked paid. Customer emailed.');
      else toast.warning('⚠️ Marked paid, but the email to the customer did NOT go out. Call them.', { duration: 30000 });
    },
    // 409 = already paid / cancelled / changed by someone else: nothing happened, the message says which.
    onError: (err) => { refreshAll(); toast.error(err.message, { duration: 15000 }); },
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ orderId, newStatus }) => {
      const r = await fetch('/api/orders/update-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, newStatus }),
      });
      if (!r.ok) { const err = await r.json().catch(() => ({})); throw new Error(err.error || 'Failed'); }
      return r.json();
    },
    onSuccess: (data) => {
      refreshAll();
      const emailNote = data.newStatus === 'delivered'
        ? (data.emailSent ? ' — thank you + review email sent!' : ` — ⚠️ email failed: ${data.emailError || 'unknown'}`)
        : '';
      toast.success(`Status: ${data.oldStatus} → ${data.newStatus}${emailNote}`);
    },
    onError: (err) => toast.error('Status update failed: ' + err.message),
  });

  const updatePickupAddressMutation = useMutation({
    mutationFn: async ({ orderId, pickupAddress: addr, pickupReference: ref }) => {
      const r = await fetch('/api/orders/pickup-address', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, pickupAddress: addr, pickupReference: ref }),
      });
      if (!r.ok) { const err = await r.json().catch(() => ({})); throw new Error(err.error || 'Failed'); }
      return r.json();
    },
    onSuccess: () => { refreshAll(); toast.success('Pickup details saved ✅'); },
    onError: (err) => toast.error('Save failed: ' + err.message),
  });

  const sendPickupConfirmationMutation = useMutation({
    mutationFn: async ({ orderId, pickupAddress, pickupReference, scheduledDate, scheduledNote }) => {
      const r = await fetch('/api/orders/send-pickup-confirmation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, pickupAddress, pickupReference, scheduledDate, scheduledNote }),
      });
      if (!r.ok) { const err = await r.json().catch(() => ({})); throw new Error(err.error || 'Failed'); }
      return r.json();
    },
    onSuccess: (data) => { refreshAll(); toast.success(data.emailSent ? '📧 Pickup confirmation emailed to customer!' : '⚠️ Details saved but email failed — follow up manually'); },
    onError: (err) => toast.error('Failed: ' + err.message),
  });

  const scheduleDateMutation = useMutation({
    mutationFn: async ({ orderId, scheduledDate, scheduledNote: note, sendConfirmation }) => {
      const r = await fetch('/api/orders/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId, scheduledDate, scheduledNote: note, sendConfirmation }),
      });
      if (!r.ok) { const err = await r.json().catch(() => ({})); throw new Error(err.error || 'Failed'); }
      return r.json();
    },
    onSuccess: (data) => { refreshAll(); toast.success(data.emailSent ? '📅 Scheduled — customer emailed!' : '📅 Date saved (email failed — follow up manually)'); },
    onError: (err) => toast.error('Schedule failed: ' + err.message),
  });

  // ─── BOOKING MUTATIONS ─────────────────────────────────────────────────
  const [bookingRescheduleDate, setBookingRescheduleDate] = useState('');
  // Stored as a human 12-hour string (e.g. "2:45 PM") to match what email/calendar expect.
  const [bookingRescheduleTime, setBookingRescheduleTime] = useState('');
  const [bookingCancelReason, setBookingCancelReason] = useState('');
  // calendarSync from the last admin-action response per booking id (newer than the list).
  const [bookingLastSync, setBookingLastSync] = useState({});

  // Convert a native <input type="time"> value ("HH:MM", 24h) into a 12-hour label.
  const to12Hour = (hhmm) => {
    if (!hhmm) return '';
    const [hStr, mStr] = hhmm.split(':');
    let h = parseInt(hStr, 10);
    const m = mStr ?? '00';
    const period = h >= 12 ? 'PM' : 'AM';
    h = h % 12;
    if (h === 0) h = 12;
    return `${h}:${m} ${period}`;
  };
  // Feed the native time input back from the stored 12-hour string (round-trip).
  const to24Hour = (label) => {
    if (!label) return '';
    const m = label.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!m) return '';
    let h = parseInt(m[1], 10);
    const min = m[2];
    const period = m[3].toUpperCase();
    if (period === 'PM' && h !== 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${min}`;
  };
  const bookingRescheduleTime24 = to24Hour(bookingRescheduleTime);

  // ── FOLLOW-UP STATE ───────────────────────────────────────────────────
  const [followUpOpen, setFollowUpOpen] = useState(false);
  const [followUpLead, setFollowUpLead] = useState(null);
  const [followUpTemplate, setFollowUpTemplate] = useState('quote_followup');
  const [followUpSubject, setFollowUpSubject] = useState('');
  const [followUpBody, setFollowUpBody] = useState('');
  const [followUpNextDate, setFollowUpNextDate] = useState('');
  const [followUpPrice, setFollowUpPrice] = useState('');   // $/sq ft typed by agent (price_quote template)
  const [followUpSqft, setFollowUpSqft] = useState('');     // sq ft override (pre-filled from the lead)
  const [followUpSending, setFollowUpSending] = useState(false);

  const FOLLOW_UP_TEMPLATES = [
    { key: 'price_quote', label: '🏷️ Price Quote (Compete)', description: 'Send list price + willing-to-compete pitch for a PDP quote request' },
    { key: 'quote_followup', label: '💰 Quote Follow-Up', description: 'For leads who got a quote on the website' },
    { key: 'measurement_followup', label: '📏 Measurement Follow-Up', description: 'After a measurement visit' },
    { key: 'general_checkin', label: '👋 General Check-In', description: 'Casual check-in on their project' },
    { key: 'cold_reengagement', label: '🧊 Cold Re-engagement', description: 'For older leads who went quiet' },
    { key: 'abandoned_cart_followup', label: '🛒 Abandoned Cart', description: 'For leads who left items in cart' },
  ];

  const bookingAdminAction = useMutation({
    mutationFn: async ({ bookingId, action, preferred_date, preferred_time, cancel_reason }) => {
      const res = await fetch('/api/booking/admin-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId, action, preferred_date, preferred_time, cancel_reason }),
      });
      if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error || `${action} failed`); }
      return res.json();
    },
    onSuccess: (data, { bookingId, action }) => {
      // Fix R19: stamp the cached response so a later list refetch / newer revision wins over it.
      if (data?.calendarSync) {
        setBookingLastSync((m) => ({
          ...m,
          [bookingId]: { ...data.calendarSync, receivedAt: Date.now(), revision: data?.booking?.revision ?? null },
        }));
      }
      if (action === 'resolve_calendar_uncertainty') {
        refreshAll();
        toast.success('Marked as checked. Now run Retry calendar sync.');
        return;
      }
      if (action === 'trust_calendar_event') {
        refreshAll();
        toast.success('Calendar event verified. Now run Retry calendar sync.');
        return;
      }
      if (action === 'retry_sync') {
        // Calendar only — no email was sent. Keep the dialog open.
        refreshAll();
        const s = data?.calendarSync?.status;
        if (s === 'synced' || s === 'absent') toast.success('Calendar synced');
        else toast.warning(`Calendar sync still ${s || 'failing'}${data?.calendarSync?.error ? ` — ${data.calendarSync.error}` : ''}`);
        return;
      }
      refreshAll();
      const actionLabels = { confirm: 'Booking confirmed', reschedule: 'Rescheduled', cancel: 'Cancelled', complete: 'Marked complete' };
      const label = actionLabels[action] || 'Done';
      if (data?.unchanged) {
        toast.info(`${label}: already up to date, no email sent`);
        return;
      }
      if (data?.emailSuperseded) {
        toast.info(`${label}, but the booking changed again meanwhile, so that email was not sent`);
        return;
      }
      if (action === 'complete') {
        // No email / calendar side effect for completion.
        toast.success(label);
      } else if (data.emailSent) {
        toast.success(`✅ ${label} — customer emailed`);
      } else {
        toast.warning(`⚠️ ${label} — but email failed to send. Call the customer.`);
      }
      setSelectedLead(null);
      setBookingRescheduleDate('');
      setBookingRescheduleTime('');
      setBookingCancelReason('');
    },
    onError: (err) => toast.error(err.message),
  });

  // ─── ORDER ACTION HELPERS ────────────────────────────────────────────────
  // Every confirm names the order, the person and the amount, so a click on the wrong row is caught.
  const orderLine = (orderId) => {
    const o = (orders || []).find((x) => x.id === orderId);
    if (!o) return 'this order';
    const total = Number(o.total);
    return `${o.order_number || 'this order'}, ${o.customer_name || o.customer_email || 'no name'}${total > 0 ? `, $${total.toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ''}`;
  };

  const handleCapturePayment = (orderId) => {
    if (confirm(`CHARGE THE CARD for ${orderLine(orderId)}?\n\nThe money is taken now and the customer gets a "payment confirmed" email. This cannot be undone here.\n\nOnly press OK if the product is confirmed in stock.`)) {
      capturePaymentMutation.mutate(orderId);
    }
  };

  const handleConfirmEtransfer = (orderId) => {
    if (confirm(`Mark ${orderLine(orderId)} as PAID?\n\nOnly press OK if you have seen the money arrive in the bank for this exact amount. The customer gets a "payment confirmed" email.`)) {
      confirmEtransferMutation.mutate(orderId);
    }
  };

  const handleStatusAdvance = (orderId, newStatus, deliveryPref) => {
    const isPickup = deliveryPref === 'pickup';
    const labels = {
      processing: 'Mark as "Preparing"? (Status update only — no customer email)',
      shipped: isPickup ? 'Mark as "Ready for Pickup"? Customer will be emailed.' : 'Mark as "Shipped"? Customer will be emailed.',
      delivered: isPickup ? 'Mark as "Picked Up / Complete"? Customer will get a thank-you.' : 'Mark as "Delivered"? Customer will get a thank-you.',
    };
    if (confirm(labels[newStatus] || `Change status to ${newStatus}?`)) {
      updateStatusMutation.mutate({ orderId, newStatus });
    }
  };

  const handleCancelOrder = (orderId) => {
    openCancelDialog(orderId);
  };

  const getOrderActions = (o) => {
    if (!o) return [];
    const actions = [];
    const s = o.status;
    const ps = o.payment_status;
    const isCC = o.payment_method === 'credit_card';
    const isEt = o.payment_method !== 'credit_card';
    const isPickup = o.delivery_preference === 'pickup';
    const active = s !== 'cancelled' && s !== 'refunded';

    if (isCC && ps === 'authorized' && active) {
      actions.push({ key: 'capture', label: '✅ Capture Payment (Charge Card)', cls: 'bg-green-600 hover:bg-green-700 text-white', action: () => handleCapturePayment(o.id) });
    }
    if (isEt && (ps === 'pending' || s === 'pending_payment') && active) {
      actions.push({ key: 'confirm-et', label: o.payment_method === 'financing' ? '📆 Confirm Financing Approved (Financeit)' : '🏦 Confirm E-Transfer Received', cls: 'bg-blue-600 hover:bg-blue-700 text-white', action: () => handleConfirmEtransfer(o.id) });
    }
    if (['pending', 'confirmed', 'paid', 'processing', 'shipped'].includes(s)) {
      actions.push({ key: 'delivered', label: isPickup ? '✅ Mark as Picked Up' : '✅ Mark as Delivered', cls: 'bg-emerald-600 hover:bg-emerald-700 text-white', action: () => handleStatusAdvance(o.id, 'delivered', o.delivery_preference) });
    }
    if (active && s !== 'delivered') {
      actions.push({ key: 'cancel', label: '❌ Cancel Order', cls: 'bg-red-600 hover:bg-red-700 text-white', action: () => handleCancelOrder(o.id) });
    }
    return actions;
  };

  const getStatusBadge = (status) => {
    const v = {
      awaiting_payment: { label: 'Awaiting Payment', cls: 'bg-orange-100 text-orange-800' },
      abandoned: { label: 'Abandoned', cls: 'bg-slate-100 text-slate-500' },
      pending_payment: { label: 'Pending Payment', cls: 'bg-yellow-100 text-yellow-800' },
      pending: { label: 'Order Received', cls: 'bg-amber-100 text-amber-800' },
      confirmed: { label: 'Confirmed', cls: 'bg-blue-100 text-blue-800' },
      paid: { label: 'Paid', cls: 'bg-green-100 text-green-800' },
      processing: { label: 'Preparing', cls: 'bg-purple-100 text-purple-800' },
      shipped: { label: 'Shipped / Ready', cls: 'bg-indigo-100 text-indigo-800' },
      delivered: { label: 'Complete', cls: 'bg-emerald-100 text-emerald-800' },
      cancelled: { label: 'Cancelled', cls: 'bg-red-100 text-red-800' },
      quote_requested: { label: 'Quote Requested', cls: 'bg-cyan-100 text-cyan-800' },
    }[status] || { label: status, cls: 'bg-slate-100 text-slate-600' };
    return <Badge className={`${v.cls} border-0`}>{v.label}</Badge>;
  };

  // Booking calendar-sync warning (decision 9(1)): red on failed, quiet amber on pending/unknown.
  const renderBookingSyncBadge = (lead) => {
    if (lead.source !== 'booking') return null;
    // Amber only in store mode 'full' (decision 10(2)); red failed always shows.
    const w = syncWarningFor(lead.raw, lead.entityId);
    if (!w) return null;
    if (w.level === 'failed') {
      return <Badge title={w.title} className="bg-red-100 text-red-800 text-xs border border-red-300 whitespace-nowrap">Calendar sync failed</Badge>;
    }
    return <span title={w.title} className="text-[11px] text-amber-700 whitespace-nowrap">Calendar not verified</span>;
  };
  // One place that decides the sync warning (store mode + list freshness, fixes R13/R19).
  const syncWarningFor = (row, id) => bookingSyncWarning(row, bookingLastSync[id], { storeMode: bookingStoreMode, rowFetchedAt: bookingsFetchedAt || null });
  const retryBookingSync = (lead) => bookingAdminAction.mutate({ bookingId: lead.entityId, action: 'retry_sync' });
  // Fix R7: explicit, reviewed resolution of an uncertain earlier calendar create.
  const resolveCalendarUncertainty = (lead) => {
    const marker = lead.raw?.calendar_op_started_at || null;
    if (!marker) return;
    if (!confirm(`A calendar create for ${lead.name} (started ${marker}) had an unknown outcome, and Google can't guarantee it won't still appear.\n\nSearch Google Calendar for this customer now. Delete any live event for this booking, then confirm. After that, press Retry.`)) return;
    bookingAdminAction.mutate({ bookingId: lead.entityId, action: 'resolve_calendar_uncertainty', marker });
  };
  // Fix R15: vouch for a booking whose calendar ownership can't be proven (pre-migration /
  // possibly forged rows). Only after checking the event in Google Calendar by hand.
  const verifyBookingCalendar = (lead) => {
    const evId = lead.raw?.calendar_event_id || null;
    const msg = evId
      ? `Verify calendar event ${evId}?\n\nOpen it in Google Calendar first and check it is THIS customer's appointment (${lead.name}). Then run Retry.`
      : `Verify this booking as genuine (${lead.name})? Check it in the CRM/phone log first. Then run Retry.`;
    if (!confirm(msg)) return;
    bookingAdminAction.mutate({ bookingId: lead.entityId, action: 'trust_calendar_event', eventId: evId });
  };

  const getPaymentBadge = (method, status) => {
    if (method === 'credit_card') {
      const label = status === 'authorized' ? 'CC — Authorized' : status === 'captured' ? 'CC — Captured' : `CC — ${status}`;
      return <Badge className="bg-blue-100 text-blue-800 border-0 text-xs">{label}</Badge>;
    }
    if (method === 'quote_request') return <Badge className="bg-cyan-100 text-cyan-800 border-0 text-xs">Freight Quote</Badge>;
    if (method === 'etransfer') return <Badge className="bg-emerald-100 text-emerald-800 border-0 text-xs">E-Transfer{status ? ` — ${status}` : ''}</Badge>;
    return <Badge className="bg-slate-100 text-slate-600 border-0 text-xs">No payment method</Badge>;
  };

  const openOrderLead = (lead) => {
    setSelectedLead(lead);
    const o = lead.raw;
    setPickupAddress(o.pickup_address || '');
    setPickupReference(o.pickup_reference || '');
    setScheduleDate(o.scheduled_date || '');
    setScheduleNote(o.scheduled_note || '');
  };

  // ─── UNIFIED LEAD LIST ──────────────────────────────────────────────────
  const allLeads = useMemo(() => {
    const leads = [];

    quotes.forEach(q => {
      leads.push({
        id: `quote-${q.id}`, entityId: q.id, source: 'quote',
        name: q.customer_name || 'Anonymous',
        phone: q.customer_phone || '', email: q.customer_email || '',
        value: q.total || 0,
        status: q.lead_status || 'new',
        date: q.created_date,
        details: `${q.square_footage || '?'} sq ft — ${q.product_name || 'Unknown product'}${q.removal_type && q.removal_type !== 'none' ? ` · ${q.removal_type} removal` : ''}`,
        notes: q.notes || '', lost_reason: q.lost_reason || '',
        raw: q,
        entityType: 'Quote',
      });
    });

    bookings.forEach(b => {
      leads.push({
        id: `booking-${b.id}`, entityId: b.id, source: 'booking',
        name: b.customer_name || 'Anonymous',
        phone: b.customer_phone || '', email: b.customer_email || '',
        value: 0,
        status: b.status === 'completed' ? 'completed' : b.status === 'cancelled' ? 'cancelled' : b.status || 'booked',
        date: b.created_date,
        details: `${b.preferred_date ? new Date(b.preferred_date + 'T00:00:00').toLocaleDateString() : 'No date'} ${b.preferred_time || ''} — ${b.customer_address || b.address || 'No address'}`,
        notes: b.notes || '', lost_reason: '',
        raw: b,
      });
    });

    orders.forEach(o => {
      leads.push({
        id: `order-${o.id}`, entityId: o.id, source: 'order',
        name: o.customer_name || o.shipping_name || 'Anonymous',
        phone: o.customer_phone || o.shipping_phone || '', email: o.customer_email || '',
        value: o.total || o.amount || 0,
        status: o.status || 'pending_payment',
        date: o.created_date,
        details: `Order #${o.order_number || o.id} — ${paymentLabel(o)} — ${ORDER_STATUS_LABELS[o.status] || o.status || 'Pending'}${o.contacted_at ? ' · 📞 contacted' : ''}`,
        notes: o.notes || '', lost_reason: '',
        raw: o,
      });
    });

    // SavedQuote entries (from QuoteCalculator — the main quote flow)
    // Deduplicate against Quote entities by matching email + product + date window
    const quoteEmails = new Set(quotes.map(q => `${q.customer_email}|${q.product_name}`.toLowerCase()));
    savedQuotes.forEach(sq => {
      const dedupeKey = `${sq.user_email}|${sq.product_name}`.toLowerCase();
      if (quoteEmails.has(dedupeKey)) return;

      leads.push({
        id: `savedquote-${sq.id}`, entityId: sq.id, source: 'quote',
        name: sq.user_email ? sq.user_email.split('@')[0] : 'Anonymous',
        phone: '', email: sq.user_email || '',
        value: sq.total_estimate || 0,
        status: sq.lead_status || 'new',
        date: sq.created_date,
        details: `${sq.sqft || '?'} sq ft — ${sq.product_name || 'Unknown product'}`,
        notes: sq.notes || '', lost_reason: sq.lost_reason || '',
        raw: sq,
        entityType: 'SavedQuote',
      });
    });

    contactLeads.forEach(c => {
      leads.push({
        id: `contact-${c.id}`, entityId: c.id, source: 'contact',
        name: c.customer_name || c.name || 'Anonymous',
        phone: c.customer_phone || c.phone || '', email: c.customer_email || c.email || '',
        value: 0,
        status: c.lead_status || c.status || 'new',
        date: c.created_date,
        details: [
          c.source && c.source !== 'contact_form' ? `[${c.source.replace(/_/g, ' ')}]` : '',
          c.message ? c.message.substring(0, 120) + (c.message.length > 120 ? '...' : '') : 'Contact form',
        ].filter(Boolean).join(' '),
        notes: c.notes || '', lost_reason: c.lost_reason || '',
        raw: c,
      });
    });

    leads.forEach(l => {
      if (l.status === 'new' && isUrgent(l.date)) l.displayStatus = 'urgent';
      else if (l.source === 'booking' && (l.status === 'pending' || l.status === 'new')) l.displayStatus = 'booking_requested';
      // Freight-quote order already called → show Contacted, not a red badge.
      else if (l.source === 'order' && l.status === 'quote_requested' && l.raw.contacted_at) l.displayStatus = 'contacted';
      else l.displayStatus = l.status;
    });

    return leads;
  }, [quotes, savedQuotes, bookings, orders, contactLeads]);

  // ─── DEEP LINK (?lead=) ────────────────────────────────────────────────
  useEffect(() => {
    if (!deepLinkLeadId || deepLinkDone.current || isLoading) return;
    deepLinkDone.current = true;
    const lead = allLeads.find(l => l.id === deepLinkLeadId);
    if (!lead) {
      toast.error('That record was not found. It may have been deleted.');
      return;
    }
    // Show it in the list behind the dialog too, even if it is closed / cancelled.
    if (CLOSED_STATUSES.includes(lead.status)) setFilterStatus('all');
    if (lead.source === 'order') openOrderLead(lead); else setSelectedLead(lead);
  }, [deepLinkLeadId, isLoading, allLeads]);

  // ─── FILTERING & SORTING ───────────────────────────────────────────────
  const filteredLeads = useMemo(() => {
    let result = allLeads;
    if (filterSource !== 'all') result = result.filter(l => l.source === filterSource);
    if (filterStatus === 'active') {
      result = result.filter(l => !CLOSED_STATUSES.includes(l.status));
    } else if (filterStatus !== 'all') {
      result = result.filter(l => l.status === filterStatus || l.displayStatus === filterStatus);
    }
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter(l =>
        l.name.toLowerCase().includes(term) ||
        l.phone.includes(term) ||
        l.email.toLowerCase().includes(term)
      );
    }
    result = [...result].sort((a, b) => {
      if (sortField === 'date') {
        const diff = new Date(b.date) - new Date(a.date);
        return sortDir === 'desc' ? diff : -diff;
      }
      if (sortField === 'value') return sortDir === 'desc' ? b.value - a.value : a.value - b.value;
      if (sortField === 'status') {
        const pa = STATUS_CONFIG[a.displayStatus]?.priority ?? 99;
        const pb = STATUS_CONFIG[b.displayStatus]?.priority ?? 99;
        return sortDir === 'desc' ? pa - pb : pb - pa;
      }
      return 0;
    });
    return result;
  }, [allLeads, filterSource, filterStatus, searchTerm, sortField, sortDir]);

  // ─── CUSTOMER GROUPING ──────────────────────────────────────────────────
  // Filters/sort apply to records first (above); group same-customer
  // records (by normalized email OR phone) for display only.
  const groupedLeads = useMemo(() => groupLeadsByContact(filteredLeads), [filteredLeads]);
  const groupedCount = useMemo(() => groupedLeads.filter(g => g.count > 1).length, [groupedLeads]);

  // ─── KPIs ───────────────────────────────────────────────────────────────
  const kpis = useMemo(() => {
    const today = todayStart();
    const week = weekStart();
    const todayLeads = allLeads.filter(l => new Date(l.date) >= today);
    const weekLeads = allLeads.filter(l => new Date(l.date) >= week);
    const newLeads = allLeads.filter(l => l.status === 'new');
    const urgentLeads = allLeads.filter(l => l.displayStatus === 'urgent');
    const pendingCapture = allLeads.filter(l => l.source === 'order' && l.raw.payment_status === 'authorized');
    const pendingEtransfer = allLeads.filter(l => l.source === 'order' && l.raw.payment_method === 'etransfer' && l.raw.payment_status === 'pending');
    const pipeline = allLeads
      .filter(l => !['lost', 'cancelled', 'completed', 'delivered'].includes(l.status))
      .reduce((sum, l) => sum + l.value, 0);
    const weekOrders = weekLeads.filter(l => l.source === 'order');
    const weekRevenue = weekOrders.reduce((sum, l) => sum + l.value, 0);
    return { todayLeads, weekLeads, newLeads, urgentLeads, pendingCapture, pendingEtransfer, pipeline, weekOrders, weekRevenue };
  }, [allLeads]);

  // ─── FOLLOW-UP QUEUE ───────────────────────────────────────────────────
  // Leads needing a follow-up nudge, bucketed by urgency, biggest deal first.
  // Mirrors scripts/crm-followup-digest.py so the in-app queue and the daily
  // Telegram digest agree. Orders are excluded (they have their own pipeline).
  const followUpQueue = useMemo(() => {
    const COLD_STALE_DAYS = 3;
    const today = todayStart();
    const todayISO = today.toISOString().slice(0, 10);
    const dead = ['lost', 'cancelled', 'completed', 'delivered', 'closed', 'won'];

    const rows = allLeads
      .filter(l => l.source !== 'order' && !dead.includes(l.status))
      .map(l => {
        const next = l.raw?.next_follow_up_date || null;
        const created = l.date ? new Date(l.date) : null;
        const ageDays = created ? Math.floor((today - new Date(created.getFullYear(), created.getMonth(), created.getDate())) / 86400000) : null;
        let bucket = null;
        if (next && next < todayISO) bucket = 'overdue';
        else if (next === todayISO) bucket = 'due_today';
        else if (!next && ['new', 'contacted'].includes(l.status) && ageDays !== null && ageDays >= COLD_STALE_DAYS) bucket = 'cold';
        return { ...l, nextDate: next, ageDays, bucket };
      })
      .filter(l => l.bucket);

    const rank = { overdue: 0, due_today: 1, cold: 2 };
    rows.sort((a, b) => (rank[a.bucket] - rank[b.bucket]) || (b.value - a.value));
    return {
      rows,
      overdue: rows.filter(r => r.bucket === 'overdue').length,
      dueToday: rows.filter(r => r.bucket === 'due_today').length,
      cold: rows.filter(r => r.bucket === 'cold').length,
      value: Math.round(rows.reduce((s, r) => s + r.value, 0)),
    };
  }, [allLeads]);

  // Mark a lead contacted AND schedule the next follow-up (+3d high-value, else +7d).
  const markContactedAndSchedule = async (lead) => {
    const days = lead.value >= 10000 ? 3 : 7;
    const d = new Date();
    d.setDate(d.getDate() + days);
    const nextISO = d.toISOString().slice(0, 10);
    await updateLeadStatus(lead, 'contacted', { next_follow_up_date: nextISO });
  };

  // ─── LEAD STATUS UPDATE ────────────────────────────────────────────────
  // Red-team R14: booking rows never get `bookings.status` written from here.
  // Follow-up outcomes (contacted/quoted/booked/lost) are logged to lead_follow_ups via
  // send-followup; "completed" goes through the lifecycle admin-action API; confirm/cancel
  // must use the Booking Actions buttons. Decision logic: lib/booking/crm-followup.js.
  // Quotes / saved quotes / contact leads keep the direct lead_status write.
  const updateLeadStatus = async (lead, newStatus, extraFields = {}, { alreadyLogged = false } = {}) => {
    const plan = planLeadStatusUpdate(lead, newStatus, extraFields, { alreadyLogged });
    try {
      if (plan.kind === 'entity_update') {
        await entities[plan.entity].update(plan.id, plan.updates);
      } else if (plan.kind === 'booking_followup') {
        if (plan.log) {
          const res = await fetch('/api/admin/send-followup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(plan.log),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.success) throw new Error(data.error || 'Could not log follow-up');
        }
      } else if (plan.kind === 'booking_lifecycle') {
        // The mutation's own onSuccess/onError refresh and toast; don't double-toast.
        try {
          await bookingAdminAction.mutateAsync({ bookingId: plan.id, action: plan.action });
          setSelectedLead(null);
        } catch { /* already reported by bookingAdminAction.onError */ }
        return;
      } else if (plan.kind === 'explicit_action') {
        toast.info(plan.message);
        return;
      } else {
        return;
      }
      refreshAll();
      toast.success(leadStatusToast(plan));
      setSelectedLead(null);
    } catch (error) {
      toast.error('Failed to update: ' + error.message);
    }
  };

  const addNote = async (lead, note) => {
    if (!note.trim()) return;
    try {
      const timestamp = new Date().toLocaleString();
      const existingNotes = lead.notes || '';
      const updatedNotes = `[${timestamp}] ${note}\n${existingNotes}`;
      if (lead.source === 'quote' && lead.entityType === 'SavedQuote') {
        await entities.SavedQuote.update(lead.entityId, { notes: updatedNotes });
      } else if (lead.source === 'quote') {
        await entities.Quote.update(lead.entityId, { notes: updatedNotes });
      } else if (lead.source === 'contact') {
        await entities.ContactLead.update(lead.entityId, { notes: updatedNotes });
      }
      refreshAll();
      toast.success('Note added');
      setNoteText('');
    } catch (error) {
      toast.error('Failed to add note: ' + error.message);
    }
  };

  // ─── FOLLOW-UP HELPERS ─────────────────────────────────────────────────
  const getLeadSourceForFollowUp = (lead) => {
    if (lead.entityType === 'SavedQuote') return 'saved_quote';
    if (lead.source === 'quote') return 'quote';
    if (lead.source === 'contact') return 'contact';
    if (lead.source === 'booking') return 'booking';
    return 'contact';
  };

  const getFollowUpVars = (lead) => {
    const o = lead.raw;
    const message = o.message || '';
    // Parse a clean "product + configuration" line out of a PDP quote-request message.
    // PDP messages look like:
    //   Product: Toffee Crunch – Vidar White Oak Engineered Hardwood
    //   SKU: TOFFEE_CRUNCH_PARENT
    //   Variant SKU: VID-TOCR-AWO-61/2-SELBETTER
    //   Configuration: Standard · 6 1/2" · Select & Better (AB)
    let pdpProduct = '';
    let pdpConfig = '';
    if (message) {
      const pm = message.match(/Product:\s*(.+)/i);
      if (pm) pdpProduct = pm[1].trim();
      const cm = message.match(/Configuration:\s*(.+)/i);
      if (cm) pdpConfig = cm[1].trim();
    }
    const productLabel = pdpProduct || o.product_name || '';
    return {
      name: (lead.name || 'there').split(' ')[0],
      product: productLabel,
      product_config: pdpConfig,
      product_full: pdpConfig ? `${productLabel} (${pdpConfig})` : productLabel,
      sqft: o.square_footage || o.sqft || (message.match(/([\d,]+)\s*(?:sq\.?\s*ft|square\s*feet|sqft|sf)\b/i) || [])[1] || '',
      quote_total: lead.value > 0 ? lead.value.toLocaleString('en-CA', { minimumFractionDigits: 0 }) : '',
      address: o.customer_address || o.address || '',
      variant_sku: (message.match(/Variant SKU:\s*(.+)/i) || [])[1]?.trim()
        || (message.match(/\bSKU:\s*(.+)/i) || [])[1]?.trim() || '',
      message,
    };
  };

  const generateFollowUpPreview = useCallback((templateKey, vars) => {
    const name = vars.name || 'there';
    const product = vars.product || 'flooring';
    const productFull = vars.product_full || product;
    const sqft = vars.sqft;
    const quoteTotal = vars.quote_total;
    const address = vars.address;

    const templates = {
      price_quote: {
        subject: `${product || 'Flooring'} Pricing \u2014 BBS Flooring`,
        // Tight + confident: price, terms, one compete line, one ask. The email
        // wrapper already appends the Book Free Measurement button + Abram's
        // sign-off with phone, so no CTA/contact repetition here.
        body: (() => {
          const priceNum = parseFloat(String(vars.price_per_sqft || '').replace(/[^0-9.]/g, ''));
          const sqftNum = parseFloat(String(sqft || '').replace(/[^0-9.]/g, ''));
          const hasPrice = !isNaN(priceNum) && priceNum > 0;
          const hasSqft = !isNaN(sqftNum) && sqftNum > 0;
          const sqftLabel = hasSqft ? sqftNum.toLocaleString('en-CA') : sqft;
          const materialLine = hasPrice ? `$${priceNum.toFixed(2)}/sq ft` : '[$__.__/sq ft]';
          const totalLine = hasPrice && hasSqft
            ? `$${(priceNum * sqftNum).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
            : '[$______]';
          return `Hi ${name},\n\nHere\u2019s the pricing on ${product}${vars.product_config ? ` (${vars.product_config})` : ''}:\n\n\u2022 Material: ${materialLine}${sqft ? `\n\u2022 ${sqftLabel} sq ft: approx. ${totalLine} (plan ~10% extra for cuts)` : ''}\n\u2022 Delivery from $140, or free warehouse pickup\n\u2022 Installation available \u2014 quoted from your measurements\n\nComparing? Send me the written quote. I work hard to beat it, and I\u2019ll tell you straight if I can\u2019t.\n\nReply with your square footage and postal code for an exact all-in number, or book a free in-home measurement below and I\u2019ll bring samples.`;
        })(),
      },
      quote_followup: {
        subject: `Following Up \u2014 Your ${product || 'Flooring'} Quote`,
        body: `Hi ${name},\n\nYou recently put together a quote on our website for ${product}${sqft ? ` (${sqft} sq ft)` : ''} and I wanted to check in.${quoteTotal ? `\n\nYour quote: $${quoteTotal} CAD` : ''}\n\nIf you have any questions about the product, installation, or pricing \u2014 I\u2019m happy to help. We also offer free in-home measurements if you\u2019d like us to come take a look at your space.`,
      },
      measurement_followup: {
        subject: `Following Up on Your Measurement${address ? ` at ${address}` : ''}`,
        body: `Hi ${name},\n\nJust checking in after your measurement${address ? ` at ${address}` : ''}. I hope everything looked good!\n\nIf you\u2019re ready to move forward \u2014 or if you have questions about products, pricing, or the installation process \u2014 just reply to this email or give me a call.`,
      },
      general_checkin: {
        subject: `Checking In on Your Flooring Project`,
        body: `Hi ${name},\n\nJust checking in \u2014 wanted to see how your flooring project is coming along. If you\u2019re still exploring options or comparing products, I\u2019m here to help.\n\nWe\u2019ve got a great selection of vinyl, hardwood, and laminate \u2014 all at competitive prices with professional installation available.`,
      },
      cold_reengagement: {
        subject: `Still Thinking About ${product || 'New Floors'}?`,
        body: `Hi ${name},\n\nIt\u2019s been a little while since you were looking at ${product || 'flooring options'} with us. If the timing wasn\u2019t right before, no worries \u2014 just wanted to let you know we\u2019re still here when you\u2019re ready.${product ? `\n\nWe still carry ${product} and our team is ready to help with a free in-home measurement whenever it works for you.` : ''}`,
      },
      abandoned_cart_followup: {
        subject: `You Had ${product || 'Something Great'} in Your Cart`,
        body: `Hi ${name},\n\nLooks like you were checking out ${product || 'some flooring'} but didn\u2019t finish your order. No pressure at all \u2014 just wanted to make sure everything was okay.${quoteTotal ? `\n\nYour estimate: $${quoteTotal} CAD` : ''}\n\nIf you ran into any issues during checkout or have questions about the product, just reply to this email or give me a call \u2014 I\u2019m happy to help sort it out.`,
      },
    };

    return templates[templateKey] || templates.general_checkin;
  }, []);

  // vars + agent-entered price/sqft (price fills the price_quote template's $ lines)
  const buildFollowUpVars = useCallback((lead, price, sqftOverride) => {
    const vars = getFollowUpVars(lead);
    return { ...vars, price_per_sqft: price || '', sqft: sqftOverride || vars.sqft };
  }, []);

  const openFollowUpCompose = useCallback((lead, seed = {}) => {
    const isPdpQuote = (lead.source === 'contact' && /pdp quote request/i.test(lead.raw?.message || ''))
      || lead.raw?.source === 'pdp_quote_request';
    const bestTemplate = isPdpQuote
      ? 'price_quote'
      : (lead.source === 'booking' ? 'measurement_followup' : 'quote_followup');
    const price = seed.price ? String(seed.price) : '';
    const sqftSeed = seed.sqft ? String(seed.sqft) : '';
    const vars = buildFollowUpVars(lead, price, sqftSeed);
    const preview = generateFollowUpPreview(bestTemplate, vars);

    setFollowUpLead(lead);
    setFollowUpTemplate(bestTemplate);
    setFollowUpPrice(price);
    setFollowUpSqft(sqftSeed || vars.sqft || '');
    setFollowUpSubject(preview.subject);
    setFollowUpBody(preview.body);
    setFollowUpNextDate('');
    setFollowUpOpen(true);
  }, [generateFollowUpPreview, buildFollowUpVars]);

  const handleFollowUpTemplateChange = useCallback((templateKey) => {
    if (!followUpLead) return;
    const vars = buildFollowUpVars(followUpLead, followUpPrice, followUpSqft);
    const preview = generateFollowUpPreview(templateKey, vars);
    setFollowUpTemplate(templateKey);
    setFollowUpSubject(preview.subject);
    setFollowUpBody(preview.body);
  }, [followUpLead, followUpPrice, followUpSqft, generateFollowUpPreview, buildFollowUpVars]);

  // Price / sq ft typed in the composer → regenerate the price_quote body with real numbers
  const handleFollowUpPriceChange = useCallback((price, sqftVal) => {
    setFollowUpPrice(price);
    setFollowUpSqft(sqftVal);
    if (!followUpLead || followUpTemplate !== 'price_quote') return;
    const vars = buildFollowUpVars(followUpLead, price, sqftVal);
    const preview = generateFollowUpPreview('price_quote', vars);
    setFollowUpBody(preview.body);
  }, [followUpLead, followUpTemplate, generateFollowUpPreview, buildFollowUpVars]);

  // Why the composer will not send right now (null = it can). Same function the server uses.
  const followUpBlock = useMemo(() => {
    if (!followUpLead?.email || !followUpSubject || !followUpBody) return null;
    return checkFollowUpContent({ to: followUpLead.email, subject: followUpSubject, body: followUpBody });
  }, [followUpLead, followUpSubject, followUpBody]);

  const sendFollowUp = useCallback(async () => {
    if (!followUpLead || !followUpSubject || !followUpBody) {
      toast.error('Subject and body are required');
      return;
    }

    const email = followUpLead.email;
    if (!email) {
      toast.error('This lead has no email address');
      return;
    }
    // Same checks the server runs (blank price, greeting that is an email address, bad address).
    const block = checkFollowUpContent({ to: email, subject: followUpSubject, body: followUpBody });
    if (block) { toast.error(block.error, { duration: 15000 }); return; }
    // One last look: this goes to a customer under Abram's name.
    if (!confirm(`Send this email to ${followUpLead.name || 'this customer'} <${email}>?\n\nSubject: ${followUpSubject}\n\nIt goes out now, signed by Abram, and cannot be taken back. If you are not sure about a price or a promise in it, press Cancel and ask Abram first.`)) return;

    setFollowUpSending(true);
    try {
      const res = await fetch('/api/admin/send-followup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leadId: followUpLead.entityId,
          leadSource: getLeadSourceForFollowUp(followUpLead),
          to: email,
          template: followUpTemplate,
          customSubject: followUpSubject,
          customBody: `<div style="font-size:15px;color:#334155;line-height:1.8;white-space:pre-wrap;">${followUpBody.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>')}</div>`,
          vars: getFollowUpVars(followUpLead),
          nextFollowUpDate: followUpNextDate || null,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        // A guard refusal (unsubscribed, same email twice, blank price) already says nothing was sent.
        if (data.code) { toast.error(data.error, { duration: 20000 }); return; }
        throw new Error(data.error || 'Failed to send');
      }

      if (data.warning) toast.warning(`\u2709\ufe0f Sent to ${followUpLead.name}. ${data.warning}`);
      else toast.success(`\u2709\ufe0f Follow-up sent to ${followUpLead.name}`);
      setFollowUpOpen(false);
      setFollowUpLead(null);
      refreshAll();
    } catch (err) {
      toast.error('Send failed: ' + err.message);
    } finally {
      setFollowUpSending(false);
    }
  }, [followUpLead, followUpTemplate, followUpSubject, followUpBody, followUpNextDate]);

  // ─── SORT BUTTON ────────────────────────────────────────────────────────
  const SortButton = ({ field, label }) => (
    <button
      onClick={() => {
        if (sortField === field) setSortDir(d => d === 'desc' ? 'asc' : 'desc');
        else { setSortField(field); setSortDir('desc'); }
      }}
      className="flex items-center gap-1 font-semibold text-xs uppercase tracking-wider text-slate-600 hover:text-slate-900"
    >
      {label}
      {sortField === field && (sortDir === 'desc' ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />)}
    </button>
  );

  // ─── RENDER ─────────────────────────────────────────────────────────────
  return (
    <>
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-7xl mx-auto px-4 py-6 sm:py-8">

        {/* ── HEADER ──────────────────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">Lead Command Center</h1>
            <p className="text-slate-500 text-sm mt-1">Every lead. One view. No excuses.</p>
          </div>
          <Button variant="outline" size="sm" onClick={refreshAll}>
            <RefreshCw className="w-4 h-4 mr-2" /> Refresh
          </Button>
        </div>

        {/* ── KPI BAR ─────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 mb-6">
          <Card className={kpis.urgentLeads.length > 0 ? 'border-red-300 bg-red-50' : ''}>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Today</p>
              <p className="text-2xl font-bold text-slate-800">{kpis.todayLeads.length}</p>
              <p className="text-xs text-slate-500">new leads</p>
              {kpis.urgentLeads.length > 0 && (
                <p className="text-xs text-red-600 font-semibold mt-1">🚨 {kpis.urgentLeads.length} untouched &gt;15min!</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Open Leads</p>
              <p className="text-2xl font-bold text-slate-800">{kpis.newLeads.length}</p>
              <p className="text-xs text-slate-500">awaiting contact</p>
            </CardContent>
          </Card>

          <Card className={kpis.pendingCapture.length > 0 ? 'border-amber-300 bg-amber-50' : ''}>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">💳 To Capture</p>
              <p className="text-2xl font-bold text-amber-600">{kpis.pendingCapture.length}</p>
              {kpis.pendingEtransfer.length > 0 && (
                <p className="text-xs text-slate-500">{kpis.pendingEtransfer.length} e-transfer pending</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Pipeline</p>
              <p className="text-2xl font-bold text-slate-800">
                ${kpis.pipeline.toLocaleString('en-CA', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
              </p>
              <p className="text-xs text-slate-500">active value</p>
            </CardContent>
          </Card>

          <Card
            onClick={() => setQueueMode(v => !v)}
            className={`cursor-pointer transition ${queueMode ? 'border-amber-500 bg-amber-50 ring-1 ring-amber-400' : (followUpQueue.overdue > 0 ? 'border-red-300 bg-red-50' : 'hover:bg-slate-50')}`}>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">📋 Follow-Ups</p>
              <p className={`text-2xl font-bold ${followUpQueue.overdue > 0 ? 'text-red-600' : 'text-slate-800'}`}>{followUpQueue.rows.length}</p>
              <p className="text-xs text-slate-500">
                {followUpQueue.overdue} overdue · {queueMode ? 'showing' : 'tap to view'}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">This Week</p>
              <p className="text-2xl font-bold text-slate-800">{kpis.weekLeads.length}</p>
              <p className="text-xs text-slate-500">
                {kpis.weekOrders.length} orders · ${kpis.weekRevenue.toLocaleString('en-CA', { minimumFractionDigits: 0 })}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* ── FOLLOW-UP QUEUE ─────────────────────────────────────── */}
        {queueMode && (
          <Card className="mb-4 border-amber-300">
            <CardContent className="p-3 sm:p-4">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-800">📋 Follow-Up Queue</h2>
                  <p className="text-xs text-slate-500">
                    {followUpQueue.overdue} overdue · {followUpQueue.dueToday} due today · {followUpQueue.cold} cold ·
                    {' '}${followUpQueue.value.toLocaleString('en-CA')} pipeline
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => setQueueMode(false)}>✕ Close</Button>
              </div>
              {followUpQueue.rows.length === 0 ? (
                <div className="py-8 text-center text-slate-500">🎉 No follow-ups due. Inbox zero.</div>
              ) : (
                <div className="space-y-2">
                  {followUpQueue.rows.map(lead => {
                    const bCfg = {
                      overdue: { dot: 'bg-red-500', label: 'Overdue', cls: 'text-red-700' },
                      due_today: { dot: 'bg-amber-500', label: 'Due today', cls: 'text-amber-700' },
                      cold: { dot: 'bg-sky-400', label: 'Cold', cls: 'text-sky-700' },
                    }[lead.bucket];
                    return (
                      <div key={lead.id} className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 rounded-lg border bg-white">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={`inline-block w-2 h-2 rounded-full ${bCfg.dot}`} />
                            <span className="font-semibold text-slate-800 truncate">{lead.name}</span>
                            {lead.value >= 10000 && <span title="High value">🔥</span>}
                            <span className="text-sm font-bold text-slate-700">
                              {lead.value > 0 ? `$${lead.value.toLocaleString('en-CA', { maximumFractionDigits: 0 })}` : ''}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 truncate">
                            <span className={bCfg.cls}>{bCfg.label}</span>
                            {' · '}{lead.source}{lead.ageDays != null ? ` · ${lead.ageDays}d old` : ''}
                            {lead.nextDate ? ` · next ${lead.nextDate}` : ''}
                            {lead.phone ? ` · ${lead.phone}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {lead.phone && (
                            <a href={`tel:${lead.phone}`}
                              className="px-2.5 py-1.5 text-xs rounded-md bg-green-600 text-white hover:bg-green-700">📞 Call</a>
                          )}
                          {lead.email && (
                            <button onClick={() => openFollowUpCompose(lead)}
                              className="px-2.5 py-1.5 text-xs rounded-md bg-blue-600 text-white hover:bg-blue-700">📧 Email</button>
                          )}
                          <button onClick={() => markContactedAndSchedule(lead)}
                            className="px-2.5 py-1.5 text-xs rounded-md bg-slate-200 text-slate-700 hover:bg-slate-300">✅ Done</button>
                          <button onClick={() => setSelectedLead(lead)}
                            className="px-2.5 py-1.5 text-xs rounded-md border text-slate-600 hover:bg-slate-50">Open</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* ── FILTERS ─────────────────────────────────────────────── */}
        <Card className="mb-4">
          <CardContent className="p-3 sm:p-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <Input placeholder="Search name, phone, email..."
                value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="sm:max-w-xs" />
              <Select value={filterSource} onValueChange={setFilterSource}>
                <SelectTrigger className="w-full sm:w-[160px]"><SelectValue placeholder="All Sources" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Sources</SelectItem>
                  <SelectItem value="quote">📐 Quotes</SelectItem>
                  <SelectItem value="booking">📏 Bookings</SelectItem>
                  <SelectItem value="contact">💬 Contacts</SelectItem>
                  <SelectItem value="order">🛒 Orders</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="w-full sm:w-[160px]"><SelectValue placeholder="Active" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active Only</SelectItem>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="new">🔴 New</SelectItem>
                  <SelectItem value="contacted">🟡 Contacted</SelectItem>
                  <SelectItem value="booked">🟢 Booked</SelectItem>
                  <SelectItem value="pending_payment">⏳ Pending Payment</SelectItem>
                  <SelectItem value="paid">💰 Paid</SelectItem>
                  <SelectItem value="lost">⚫ Lost</SelectItem>
                </SelectContent>
              </Select>
              <div className="text-sm text-slate-500 self-center ml-auto hidden sm:block">
                {filteredLeads.length} lead{filteredLeads.length !== 1 ? 's' : ''}
                {groupedCount > 0 && <span className="text-slate-400"> · {groupedLeads.length} customers</span>}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ── LEAD TABLE ──────────────────────────────────────────── */}
        {isLoading ? (
          <div className="text-center py-12 text-slate-500">Loading leads...</div>
        ) : filteredLeads.length === 0 ? (
          <Card><CardContent className="py-12 text-center text-slate-500">No leads match your filters</CardContent></Card>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="sm:hidden space-y-3">
              {groupedLeads.map(group => {
              const renderCard = (lead) => {
                const cfg = STATUS_CONFIG[lead.displayStatus] || STATUS_CONFIG.new;
                const SourceIcon = SOURCE_ICONS[lead.source] || MessageSquare;
                const o = lead.raw;
                return (
                  <Card key={lead.id} className="cursor-pointer active:bg-slate-50"
                    onClick={() => lead.source === 'order' ? openOrderLead(lead) : setSelectedLead(lead)}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge className={`${cfg.color} text-xs border`}>{cfg.label}</Badge>
                            <SourceIcon className="w-3.5 h-3.5 text-slate-400" />
                            {renderBookingSyncBadge(lead)}
                            {lead.source === 'order' && o.fraud_flag && (
                              <Badge className="bg-red-200 text-red-900 text-xs border border-red-300">🚨 FRAUD</Badge>
                            )}
                          </div>
                          <p className="font-semibold text-slate-800 mt-1.5 truncate">{lead.name}</p>
                          <p className="text-xs text-slate-500 truncate">{lead.details}</p>
                        </div>
                        <div className="text-right shrink-0">
                          {lead.value > 0 && <p className="font-bold text-amber-600 text-sm">${lead.value.toLocaleString()}</p>}
                          <p className="text-xs text-slate-400">{timeAgo(lead.date)}</p>
                        </div>
                      </div>
                      <div className="flex gap-2 mt-3 flex-wrap">
                        {lead.phone && (
                          <a href={`tel:${lead.phone}`} onClick={e => e.stopPropagation()}
                            className="flex items-center gap-1 text-xs bg-green-50 text-green-700 px-2.5 py-1.5 rounded-md font-medium">
                            <Phone className="w-3.5 h-3.5" /> Call
                          </a>
                        )}
                        {lead.source === 'order' && o.payment_status === 'authorized' && o.stripe_payment_intent_id && (
                          <button onClick={e => { e.stopPropagation();
                            if (confirm('Capture this payment?')) capturePaymentMutation.mutate(lead.entityId); }}
                            className="flex items-center gap-1 text-xs bg-emerald-50 text-emerald-700 px-2.5 py-1.5 rounded-md font-medium">
                            <CreditCard className="w-3.5 h-3.5" /> Capture
                          </button>
                        )}
                        {lead.source === 'order' && o.payment_method === 'etransfer' && o.payment_status === 'pending' && (
                          <button onClick={e => { e.stopPropagation();
                            handleConfirmEtransfer(lead.entityId); }}
                            className="flex items-center gap-1 text-xs bg-emerald-50 text-emerald-700 px-2.5 py-1.5 rounded-md font-medium">
                            <DollarSign className="w-3.5 h-3.5" /> E-Transfer Received
                          </button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              };
              return group.count > 1
                ? <CustomerGroupCard key={group.id} group={group}>{group.records.map(renderCard)}</CustomerGroupCard>
                : renderCard(group.records[0]);
              })}
            </div>

            {/* Desktop table */}
            <Card className="hidden sm:block overflow-hidden">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-50">
                      <TableHead className="w-[140px]"><SortButton field="status" label="Status" /></TableHead>
                      <TableHead>Lead</TableHead>
                      <TableHead>Contact</TableHead>
                      <TableHead>Source</TableHead>
                      <TableHead><SortButton field="value" label="Value" /></TableHead>
                      <TableHead>Details</TableHead>
                      <TableHead><SortButton field="date" label="Age" /></TableHead>
                      <TableHead className="w-[240px]">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {groupedLeads.map(group => {
                    const isGroup = group.count > 1;
                    const renderRow = (lead) => {
                      const cfg = STATUS_CONFIG[lead.displayStatus] || STATUS_CONFIG.new;
                      const SourceIcon = SOURCE_ICONS[lead.source] || MessageSquare;
                      const o = lead.raw;
                      return (
                        <TableRow key={lead.id}
                          className={`hover:bg-slate-50 cursor-pointer ${isGroup ? 'border-l-4 border-l-amber-300 bg-amber-50/20' : ''} ${lead.source === 'order' && o.fraud_flag ? 'bg-red-50 hover:bg-red-100' : ''}`}
                          onClick={() => lead.source === 'order' ? openOrderLead(lead) : setSelectedLead(lead)}>
                          <TableCell>
                            <div className="space-y-1">
                              <Badge className={`${cfg.color} text-xs border whitespace-nowrap`}>{cfg.label}</Badge>
                              {renderBookingSyncBadge(lead)}
                              {lead.source === 'order' && o.fraud_flag && (
                                <div className="flex items-center gap-1 text-red-600 text-xs">
                                  <AlertTriangle className="w-3 h-3" /> FRAUD
                                </div>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <p className="font-semibold text-slate-800">{lead.name}</p>
                            {lead.notes && (
                              <div className="flex items-center gap-1 mt-0.5">
                                <StickyNote className="w-3 h-3 text-amber-500" />
                                <span className="text-xs text-amber-600 truncate max-w-[120px]">{lead.notes.split('\n')[0]}</span>
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="space-y-1">
                              {lead.phone && (
                                <a href={`tel:${lead.phone}`} onClick={e => e.stopPropagation()}
                                  className="flex items-center gap-1 text-xs text-green-700 hover:text-green-900 font-medium">
                                  <Phone className="w-3 h-3" /> {lead.phone}
                                </a>
                              )}
                              {lead.email && (
                                <a href={`mailto:${lead.email}`} onClick={e => e.stopPropagation()}
                                  className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800">
                                  <Mail className="w-3 h-3" /> {lead.email}
                                </a>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <SourceIcon className="w-4 h-4 text-slate-400" />
                              <span className="text-sm capitalize">{lead.source}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            {lead.value > 0 ? (
                              <span className="font-bold text-amber-600">${lead.value.toLocaleString('en-CA', { minimumFractionDigits: 0 })}</span>
                            ) : <span className="text-slate-300">—</span>}
                          </TableCell>
                          <TableCell>
                            <p className="text-xs text-slate-600 max-w-[200px] truncate">{lead.details}</p>
                          </TableCell>
                          <TableCell>
                            <span className={`text-sm ${lead.displayStatus === 'urgent' ? 'text-red-600 font-bold' : 'text-slate-500'}`}>
                              {timeAgo(lead.date)}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-1 flex-wrap" onClick={e => e.stopPropagation()}>
                              {lead.phone && (
                                <a href={`tel:${lead.phone}`}>
                                  <Button variant="outline" size="sm" className="h-7 text-xs">
                                    <Phone className="w-3 h-3 mr-1" /> Call
                                  </Button>
                                </a>
                              )}
                              {/* Quote/Contact: mark contacted */}
                              {(lead.source === 'quote' || lead.source === 'contact') && lead.status === 'new' && (
                                <Button variant="outline" size="sm" className="h-7 text-xs"
                                  onClick={() => updateLeadStatus(lead, 'contacted')}>
                                  <CheckCircle className="w-3 h-3 mr-1" /> Contacted
                                </Button>
                              )}
                              {/* Follow-up email */}
                              {lead.source !== 'order' && lead.email && (
                                <Button variant="outline" size="sm" className="h-7 text-xs border-blue-200 text-blue-700 hover:bg-blue-50"
                                  onClick={() => openFollowUpCompose(lead)}>
                                  <MailPlus className="w-3 h-3 mr-1" /> Follow Up
                                </Button>
                              )}
                              {/* Order: Capture payment */}
                              {lead.source === 'order' && o.payment_method === 'credit_card' && o.payment_status === 'authorized' && o.stripe_payment_intent_id && (
                                <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                                  disabled={capturePaymentMutation.isPending}
                                  onClick={() => { if (confirm('Capture this payment? Cannot be undone.')) capturePaymentMutation.mutate(lead.entityId); }}>
                                  <CreditCard className="w-3 h-3 mr-1" /> Capture
                                </Button>
                              )}
                              {/* Order: E-transfer received */}
                              {lead.source === 'order' && o.payment_method === 'etransfer' && o.payment_status === 'pending' && (
                                <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                                  onClick={() => handleConfirmEtransfer(lead.entityId)}>
                                  <DollarSign className="w-3 h-3 mr-1" /> Paid
                                </Button>
                              )}
                              {/* Order: Cancel */}
                              {lead.source === 'order' && o.status !== 'cancelled' && o.status !== 'delivered' && (
                                <Button variant="outline" size="sm" className="h-7 text-xs text-red-600 border-red-200 hover:bg-red-50"
                                  disabled={cancelOrderMutation.isPending}
                                  onClick={() => openCancelDialog(lead.entityId)}>
                                  <X className="w-3 h-3 mr-1" /> Cancel
                                </Button>
                              )}
                              {/* Booking: Confirm (pending only) */}
                              {lead.source === 'booking' && (o.status === 'pending' || o.status === 'new') && (
                                <Button size="sm" className="h-7 text-xs bg-green-600 hover:bg-green-700 text-white"
                                  disabled={bookingAdminAction.isPending}
                                  onClick={() => bookingAdminAction.mutate({ bookingId: lead.entityId, action: 'confirm' })}>
                                  <CheckCircle className="w-3 h-3 mr-1" /> Confirm
                                </Button>
                              )}
                              {/* Booking: Retry calendar sync (failed, or pending/unknown with something to recover; no email) */}
                              {lead.source === 'booking' && syncWarningFor(o, lead.entityId)?.canRetry && (
                                <Button variant="outline" size="sm" className="h-7 text-xs text-red-700 border-red-300 hover:bg-red-50"
                                  title={syncWarningFor(o, lead.entityId).title}
                                  disabled={bookingAdminAction.isPending}
                                  onClick={() => retryBookingSync(lead)}>
                                  <RefreshCw className="w-3 h-3 mr-1" /> Retry calendar sync
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    };
                    if (!isGroup) return renderRow(group.records[0]);
                    return (
                      <Fragment key={group.id}>
                        <TableRow className="bg-amber-50/70 hover:bg-amber-50/70 border-l-4 border-l-amber-400">
                          <TableCell colSpan={8} className="py-2">
                            <CustomerGroupHeader group={group} />
                          </TableCell>
                        </TableRow>
                        {group.records.map(renderRow)}
                      </Fragment>
                    );
                    })}
                  </TableBody>
                </Table>
              </div>
            </Card>
          </>
        )}

        {/* ── LEAD DETAIL DIALOG ──────────────────────────────────── */}
        <Dialog open={!!selectedLead} onOpenChange={(open) => { if (!open) { setSelectedLead(null); setLostReason(''); } }}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            {selectedLead && (() => {
              const lead = selectedLead;
              const cfg = STATUS_CONFIG[lead.displayStatus] || STATUS_CONFIG.new;
              const o = lead.raw;

              return (
                <>
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-xl flex-wrap">
                      {lead.source === 'order' ? (
                        <>
                          <span>{o.order_number}</span>
                          {getStatusBadge(o.status)}
                          {getPaymentBadge(o.payment_method, o.payment_status)}
                          {o.fraud_flag && <Badge className="bg-red-200 text-red-900 text-xs border border-red-300">🚨 FRAUD</Badge>}
                        </>
                      ) : (
                        <>
                          {lead.name}
                          <Badge className={`${cfg.color} text-xs border`}>{cfg.label}</Badge>
                          {renderBookingSyncBadge(lead)}
                        </>
                      )}
                    </DialogTitle>
                  </DialogHeader>

                  <div className="space-y-4">

                    {/* ── ORDER DETAIL (full AdminOrders-style layout) ── */}
                    {lead.source === 'order' && (() => {
                      const actions = getOrderActions(o);
                      return (
                        <>
                          {/* Fraud Warning */}
                          {o.fraud_flag && (
                            <div className="bg-red-50 border-2 border-red-400 rounded-xl p-4">
                              <div className="flex items-start gap-3">
                                <AlertTriangle className="w-6 h-6 text-red-600 flex-shrink-0 mt-0.5" />
                                <div>
                                  <h3 className="font-bold text-red-900 mb-1">🚨 FRAUD FLAG — Address Mismatch</h3>
                                  <p className="text-sm text-red-800">Billing address doesn't match shipping. Verify identity before capturing.</p>
                                  <div className="grid grid-cols-2 gap-3 mt-3 text-xs">
                                    <div className="bg-white rounded p-2"><p className="font-semibold text-red-800">Billing (Stripe)</p><p>{o.billing_address || 'N/A'}</p><p>{o.billing_city} {o.billing_postal_code} {o.billing_country}</p></div>
                                    <div className="bg-white rounded p-2"><p className="font-semibold text-red-800">Shipping</p><p>{o.shipping_address || 'N/A'}</p><p>{o.shipping_city} {o.shipping_postal_code}</p></div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Actions Panel */}
                          {actions.length > 0 && (
                            <Card className="border-amber-200 bg-gradient-to-r from-amber-50 to-white">
                              <CardHeader className="pb-3"><CardTitle className="text-base text-amber-800">⚡ Actions</CardTitle></CardHeader>
                              <CardContent>
                                <div className="flex flex-wrap gap-2">
                                  {actions.map(a => (
                                    <Button key={a.key} onClick={(e) => { e.stopPropagation(); a.action(); }}
                                      disabled={capturePaymentMutation.isPending || confirmEtransferMutation.isPending || updateStatusMutation.isPending || cancelOrderMutation.isPending}
                                      className={`${a.cls} text-sm`}>
                                      {a.label}
                                    </Button>
                                  ))}
                                </div>
                              </CardContent>
                            </Card>
                          )}

                          {/* Pickup Details */}
                          {o.delivery_preference === 'pickup' && (() => {
                            const isPaid = o.payment_status === 'captured' || o.payment_status === 'completed' || o.payment_status === 'paid';
                            return (
                            <Card className={`border-amber-200 ${isPaid ? 'bg-amber-50/30' : 'bg-slate-50 opacity-75'}`}>
                              <CardHeader className="pb-3">
                                <CardTitle className="text-base flex items-center gap-2">
                                  <Warehouse className="w-5 h-5 text-amber-600" /> Pickup Details
                                  {!o.pickup_address && <Badge className="bg-amber-200 text-amber-800 border-0 text-xs ml-2">NOT SET</Badge>}
                                  {!isPaid && <Badge className="bg-red-200 text-red-800 border-0 text-xs ml-2">🔒 CAPTURE FIRST</Badge>}
                                </CardTitle>
                              </CardHeader>
                              <CardContent className="space-y-3">
                                {!isPaid && (
                                  <p className="text-sm text-red-600 font-medium">⚠️ Capture payment before setting pickup details. Warehouse address is not revealed until payment is secured.</p>
                                )}
                                <div>
                                  <Label className="text-xs text-slate-500">Warehouse Address</Label>
                                  <Input value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)}
                                    placeholder="e.g. 123 Warehouse Blvd, Unit 5, Vaughan ON" className="mt-1"
                                    disabled={!isPaid} />
                                </div>
                                <div>
                                  <Label className="text-xs text-slate-500">Pickup Reference # (customer shows this to warehouse)</Label>
                                  <Input value={pickupReference} onChange={(e) => setPickupReference(e.target.value)}
                                    placeholder="e.g. PO-12345 or INV-67890" className="mt-1"
                                    disabled={!isPaid} />
                                </div>
                                {/* Pickup Date + Note (merged into one card for pickup orders) */}
                                <div className="border-t border-amber-200 pt-3 mt-1">
                                  <Label className="text-xs text-slate-500 font-semibold">Pickup Date</Label>
                                  {adminTimingText(o) && (
                                    <p className="text-sm text-slate-700 my-2">🗓 {TIMING_EMAIL_LABEL}: <strong>{adminTimingText(o)}</strong></p>
                                  )}
                                  {o.scheduled_date && (
                                    <p className="text-sm text-green-700 my-2">
                                      ✅ Scheduled: <strong>{format(new Date(o.scheduled_date + 'T12:00:00'), 'EEEE, MMMM d, yyyy')}</strong>
                                      {o.scheduled_note && <span className="text-slate-500"> — {o.scheduled_note}</span>}
                                    </p>
                                  )}
                                  <div className="flex gap-2 mt-1">
                                    <div className="flex-1">
                                      <Input type="date" value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)}
                                        min={new Date().toISOString().split('T')[0]} disabled={!isPaid} />
                                    </div>
                                    <div className="flex-1">
                                      <Input value={scheduleNote} onChange={(e) => setScheduleNote(e.target.value)}
                                        placeholder="e.g. 9am-5pm" disabled={!isPaid} />
                                    </div>
                                  </div>
                                </div>

                                {/* One combined button — saves address+ref AND schedules date, sends ONE email */}
                                <Button size="sm" onClick={() => {
                                  if (!pickupAddress.trim()) { toast.error('Enter warehouse address'); return; }
                                  if (!scheduleDate) { toast.error('Pick a date'); return; }
                                  if (confirm(`Send pickup confirmation to customer?\n\n📍 ${pickupAddress.trim()}\n🔖 ${pickupReference.trim() || '(none)'}\n📅 ${scheduleDate} ${scheduleNote.trim()}`)) {
                                    sendPickupConfirmationMutation.mutate({
                                      orderId: o.id,
                                      pickupAddress: pickupAddress.trim(),
                                      pickupReference: pickupReference.trim(),
                                      scheduledDate: scheduleDate,
                                      scheduledNote: scheduleNote.trim(),
                                    });
                                  }
                                }}
                                  disabled={sendPickupConfirmationMutation.isPending || !pickupAddress.trim() || !scheduleDate || !isPaid}
                                  className="bg-amber-600 hover:bg-amber-700 w-full text-base py-5">
                                  <Mail className="w-4 h-4 mr-2" /> {sendPickupConfirmationMutation.isPending ? 'Sending...' : 'Send Pickup Confirmation'}
                                </Button>
                                <p className="text-xs text-slate-500 text-center">Saves address + reference + date and emails the customer ONE confirmation</p>

                                {o.pickup_address && o.scheduled_date ? (
                                  <div className="text-xs space-y-1">
                                    <p className="text-green-600">✅ Pickup confirmation sent</p>
                                    {o.pickup_reference && <p className="text-green-600">🔖 Reference: {o.pickup_reference}</p>}
                                  </div>
                                ) : isPaid ? (
                                  <p className="text-xs text-amber-600">Fill in all fields above to send pickup confirmation</p>
                                ) : (
                                  <p className="text-xs text-slate-400">Until you send this, the customer&apos;s order page shows &quot;Pickup location will be confirmed after payment.&quot;</p>
                                )}
                              </CardContent>
                            </Card>
                            );
                          })()}

                          {/* Schedule Date — only for DELIVERY orders (pickup date is merged above) */}
                          {o.delivery_preference !== 'pickup' && o.status !== 'cancelled' && o.status !== 'refunded' && o.status !== 'delivered' && (
                            <Card className="border-blue-200 bg-blue-50/30">
                              <CardHeader className="pb-3">
                                <CardTitle className="text-base flex items-center gap-2">
                                  <Truck className="w-5 h-5 text-blue-600" />
                                  Schedule Delivery Date
                                  {o.scheduled_date && <Badge className="bg-green-200 text-green-800 border-0 text-xs ml-2">SCHEDULED</Badge>}
                                </CardTitle>
                              </CardHeader>
                              <CardContent>
                                {adminTimingText(o) && (
                                  <p className="text-sm text-slate-700 mb-3">🗓 {TIMING_EMAIL_LABEL}: <strong>{adminTimingText(o)}</strong></p>
                                )}
                                {o.scheduled_date && (
                                  <p className="text-sm text-green-700 mb-3">
                                    ✅ Scheduled: <strong>{format(new Date(o.scheduled_date + 'T12:00:00'), 'EEEE, MMMM d, yyyy')}</strong>
                                    {o.scheduled_note && <span className="text-slate-500"> — {o.scheduled_note}</span>}
                                  </p>
                                )}
                                <div className="flex gap-2 items-end">
                                  <div className="flex-1">
                                    <Label className="text-xs text-slate-500 mb-1">Date</Label>
                                    <Input type="date" value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)}
                                      min={new Date().toISOString().split('T')[0]} />
                                  </div>
                                  <div className="flex-1">
                                    <Label className="text-xs text-slate-500 mb-1">Note (optional)</Label>
                                    <Input value={scheduleNote} onChange={(e) => setScheduleNote(e.target.value)} placeholder="e.g. 9am-12pm" />
                                  </div>
                                  <Button size="sm" onClick={() => {
                                    if (!scheduleDate) { toast.error('Pick a date'); return; }
                                    if (confirm(`Schedule delivery for ${scheduleDate}? Customer will be emailed.`)) {
                                      scheduleDateMutation.mutate({ orderId: o.id, scheduledDate: scheduleDate, scheduledNote: scheduleNote.trim(), sendConfirmation: true });
                                    }
                                  }} disabled={scheduleDateMutation.isPending || !scheduleDate} className="bg-blue-600 hover:bg-blue-700">
                                    <Mail className="w-4 h-4 mr-1" /> {scheduleDateMutation.isPending ? 'Sending...' : 'Send'}
                                  </Button>
                                </div>
                              </CardContent>
                            </Card>
                          )}

                          {/* Customer Info */}
                          <Card>
                            <CardHeader className="pb-3"><CardTitle className="text-base">Customer</CardTitle></CardHeader>
                            <CardContent className="space-y-2 text-sm">
                              <p className="font-semibold text-lg">{o.customer_name}</p>
                              {o.customer_phone && <div className="flex items-center gap-2"><Phone className="w-4 h-4 text-slate-400" /><a href={`tel:${o.customer_phone}`} className="text-blue-600 hover:underline">{o.customer_phone}</a></div>}
                              {o.customer_email && <div className="flex items-center gap-2"><Mail className="w-4 h-4 text-slate-400" /><a href={`mailto:${o.customer_email}`} className="text-blue-600 hover:underline">{o.customer_email}</a></div>}
                              {o.shipping_address && (
                                <div className="flex items-start gap-2 pt-2 border-t">
                                  <MapPin className="w-4 h-4 text-slate-400 mt-0.5" />
                                  <div><p>{o.shipping_address}</p><p>{o.shipping_city}, {o.shipping_postal_code}</p></div>
                                </div>
                              )}
                              <div className="flex items-center gap-2 pt-1">
                                <Package className="w-4 h-4 text-slate-400" />
                                <span>{{
                                  pickup: 'Warehouse Pickup',
                                  delivery: 'Delivery',
                                  inside: 'Inside Delivery',
                                  garage: 'Garage Delivery',
                                  custom_freight: 'Custom Freight',
                                }[o.delivery_preference] || o.delivery_preference}</span>
                              </div>
                            </CardContent>
                          </Card>

                          {/* Items + Totals */}
                          {o.items && o.items.length > 0 && (
                            <Card>
                              <CardHeader className="pb-3"><CardTitle className="text-base">Items</CardTitle></CardHeader>
                              <CardContent>
                                <div className="space-y-2">
                                  {o.items.map((item, idx) => (
                                    <div key={idx} className="flex justify-between items-start p-3 bg-slate-50 rounded-lg">
                                      <div className="flex-1 min-w-0">
                                        <p className="font-medium text-sm">{item.product_name}</p>
                                        <p className="text-xs text-slate-500">{item.sku && `${item.sku} · `}{formatItemQty(item)}</p>
                                      </div>
                                      <div className="text-right flex-shrink-0 ml-3">
                                        <p className="font-semibold text-sm">C${Number(item.line_total).toFixed(2)}</p>
                                        {describeItemQty(item).unitPrice && <p className="text-xs text-slate-400">C${describeItemQty(item).unitPrice.amount.toFixed(2)}/{describeItemQty(item).unitPrice.per}</p>}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                                <div className="mt-4 pt-3 border-t space-y-1 text-sm">
                                  <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span>C${o.subtotal?.toFixed(2)}</span></div>
                                  <div className="flex justify-between"><span className="text-slate-500">Tax (13%)</span><span>C${o.tax?.toFixed(2)}</span></div>
                                  {o.delivery_fee > 0 && <div className="flex justify-between"><span className="text-slate-500">Delivery</span><span>C${o.delivery_fee.toFixed(2)}</span></div>}
                                  {o.processing_fee > 0 && <div className="flex justify-between"><span className="text-slate-500">Processing (2.9%)</span><span className="text-amber-600">C${o.processing_fee.toFixed(2)}</span></div>}
                                  {o.discount > 0 && <div className="flex justify-between"><span className="text-slate-500">Discount</span><span className="text-green-600">-C${o.discount.toFixed(2)}</span></div>}
                                  <div className="flex justify-between pt-2 border-t text-base font-bold"><span>Total</span><span className="text-amber-600">C${o.total?.toFixed(2)}</span></div>
                                </div>
                              </CardContent>
                            </Card>
                          )}

                          {/* Notes */}
                          {o.notes && (
                            <Card>
                              <CardHeader className="pb-3"><CardTitle className="text-base">Customer Notes</CardTitle></CardHeader>
                              <CardContent><p className="text-sm text-slate-700">{o.notes}</p></CardContent>
                            </Card>
                          )}

                          {/* Metadata */}
                          <div className="text-xs text-slate-400 space-y-1 pt-2 border-t">
                            <p>Created: {format(new Date(o.created_date), 'MMM dd, yyyy h:mm a')}</p>
                            {o.stripe_payment_intent_id && <p>Stripe PI: {o.stripe_payment_intent_id}</p>}
                          </div>
                        </>
                      );
                    })()}

                    {/* ── NON-ORDER: Contact buttons + Info card ────── */}
                    {lead.source !== 'order' && (
                      <>
                        <div className="flex flex-wrap gap-2">
                          {lead.phone && (
                            <a href={`tel:${lead.phone}`}>
                              <Button className="bg-green-600 hover:bg-green-700 text-white">
                                <Phone className="w-4 h-4 mr-2" /> {lead.phone}
                              </Button>
                            </a>
                          )}
                          {lead.email && (
                            <a href={`mailto:${lead.email}`}>
                              <Button variant="outline"><Mail className="w-4 h-4 mr-2" /> {lead.email}</Button>
                            </a>
                          )}
                        </div>

                        <div className="bg-slate-50 rounded-lg p-3 space-y-2 text-sm">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Source</span>
                            <span className="font-medium capitalize">{lead.source}</span>
                          </div>
                          {lead.value > 0 && (
                            <div className="flex justify-between">
                              <span className="text-slate-500">Value</span>
                              <span className="font-bold text-amber-600">${lead.value.toLocaleString()}</span>
                            </div>
                          )}
                          <div className="flex justify-between">
                            <span className="text-slate-500">Received</span>
                            <span>{new Date(lead.date).toLocaleString()}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">Age</span>
                            <span className={lead.displayStatus === 'urgent' ? 'text-red-600 font-bold' : ''}>{timeAgo(lead.date)}</span>
                          </div>
                          <div className="pt-1 border-t">
                            <span className="text-slate-500">Details</span>
                            <p className="mt-1">{lead.details}</p>
                          </div>

                          {/* Contact message (full, not truncated) */}
                          {lead.source === 'contact' && o.message && (
                            <div className="pt-1 border-t">
                              <span className="text-slate-500">Full Message</span>
                              <pre className="mt-1 text-sm whitespace-pre-wrap bg-blue-50 border border-blue-200 rounded p-3 max-h-60 overflow-y-auto">{o.message}</pre>
                            </div>
                          )}

                          {/* Booking-specific */}
                          {lead.source === 'booking' && (
                            <div className="pt-1 border-t text-xs space-y-1">
                              {(o.customer_address || o.address) && <div className="flex justify-between"><span className="text-slate-500">Address</span><span className="text-right">{[o.customer_address || o.address, o.postal_code].filter(Boolean).join(', ')}</span></div>}
                              {o.preferred_date && <div className="flex justify-between"><span className="text-slate-500">Appointment</span><span>{new Date(o.preferred_date + 'T00:00:00').toLocaleDateString()} {o.preferred_time || ''}</span></div>}
                              {o.service_type && <div className="flex justify-between"><span className="text-slate-500">Service</span><span className="capitalize">{String(o.service_type).replace(/_/g, ' ')}</span></div>}
                              {o.flooring_type && <div className="flex justify-between"><span className="text-slate-500">Flooring</span><span>{o.flooring_type}</span></div>}
                              {o.product_name && <div className="flex justify-between"><span className="text-slate-500">Product</span><span className="text-right">{o.product_name}</span></div>}
                              {o.square_footage > 0 && <div className="flex justify-between"><span className="text-slate-500">Area</span><span>{o.square_footage} sqft</span></div>}
                              {o.quote_total > 0 && <div className="flex justify-between"><span className="text-slate-500">Est. Total</span><span>C${Number(o.quote_total).toFixed(2)}</span></div>}
                              {o.notes && <div className="pt-1"><span className="text-slate-500">Notes</span><pre className="mt-1 whitespace-pre-wrap bg-slate-50 border rounded p-2">{o.notes}</pre></div>}
                            </div>
                          )}

                          {/* Quote-specific */}
                          {lead.source === 'quote' && (
                            <>
                              {/* Customer-entered contact / appointment / notes */}
                              {(o.customer_address || o.preferred_date || o.preferred_time || o.is_member) && (
                                <div className="pt-1 border-t text-xs space-y-1">
                                  {o.customer_address && <div className="flex justify-between"><span className="text-slate-500">Address</span><span className="text-right">{o.customer_address}</span></div>}
                                  {(o.preferred_date || o.preferred_time) && <div className="flex justify-between"><span className="text-slate-500">Preferred</span><span>{o.preferred_date ? new Date(o.preferred_date + 'T00:00:00').toLocaleDateString() : ''} {o.preferred_time || ''}</span></div>}
                                  {o.is_member && <div className="flex justify-between"><span className="text-slate-500">Member</span><span className="text-amber-600 font-medium">⭐ Yes</span></div>}
                                </div>
                              )}

                              {/* Stair configuration */}
                              {(o.stair_tread_count > 0 || o.stair_pie_count > 0 || o.stair_posts > 0 || o.stair_pickets > 0 || o.stair_nosing?.lf > 0 || o.stair_railing?.lf > 0 || o.stair_stringers?.count > 0 || o.stair_landing) && (
                                <div className="pt-1 border-t text-xs">
                                  <span className="text-slate-500 font-semibold">🪜 Stair Configuration</span>
                                  <div className="mt-1 space-y-1">
                                    {o.stair_tread_count > 0 && <div className="flex justify-between"><span className="text-slate-500">Treads ({o.stair_tread_count})</span><span>{o.stair_refinish ? 'Refinish' : 'New'}</span></div>}
                                    {o.stair_pie_count > 0 && <div className="flex justify-between"><span className="text-slate-500">Pie treads</span><span>{o.stair_pie_count}</span></div>}
                                    {o.stair_posts > 0 && <div className="flex justify-between"><span className="text-slate-500">Posts</span><span>{o.stair_posts}</span></div>}
                                    {o.stair_pickets > 0 && <div className="flex justify-between"><span className="text-slate-500">Pickets</span><span>{o.stair_pickets}</span></div>}
                                    {o.stair_stringers?.count > 0 && <div className="flex justify-between"><span className="text-slate-500">Stringers ({o.stair_stringers.count})</span><span>{o.stair_stringers.type}</span></div>}
                                    {o.stair_nosing?.lf > 0 && <div className="flex justify-between"><span className="text-slate-500">Nosing ({o.stair_nosing.lf} lf)</span><span>{o.stair_nosing.type}</span></div>}
                                    {o.stair_railing?.lf > 0 && <div className="flex justify-between"><span className="text-slate-500">Railing ({o.stair_railing.lf} lf)</span><span>{o.stair_railing.type}</span></div>}
                                    {o.stair_landing && <div className="flex justify-between"><span className="text-slate-500">Landing</span><span>{o.stair_landing.size}</span></div>}
                                    {o.stair_species && o.stair_species !== 'red_oak' && <div className="flex justify-between"><span className="text-slate-500">Species</span><span>{String(o.stair_species).replace('_', ' ')}</span></div>}
                                  </div>
                                </div>
                              )}

                              {/* Cost breakdown */}
                              {o.square_footage > 0 && (
                                <div className="pt-1 border-t grid grid-cols-2 gap-2 text-xs">
                                  {o.flooring_cost > 0 && <div className="flex justify-between"><span className="text-slate-500">Flooring</span><span>C${o.flooring_cost?.toFixed(2)}</span></div>}
                                  {o.installation_cost > 0 && <div className="flex justify-between"><span className="text-slate-500">Install</span><span>C${o.installation_cost?.toFixed(2)}</span></div>}
                                  {o.removal_cost > 0 && <div className="flex justify-between"><span className="text-slate-500">Removal{o.removal_type && o.removal_type !== 'none' ? ` (${o.removal_type})` : ''}</span><span>C${o.removal_cost?.toFixed(2)}</span></div>}
                                  {o.baseboard_cost > 0 && <div className="flex justify-between"><span className="text-slate-500">Baseboards</span><span>C${o.baseboard_cost?.toFixed(2)}</span></div>}
                                  {o.needs_baseboards === false && !o.baseboard_cost && <div className="flex justify-between"><span className="text-slate-400">Baseboards</span><span className="text-slate-400">No</span></div>}
                                  {o.shoe_moulding_cost > 0 && <div className="flex justify-between"><span className="text-slate-500">Shoe Moulding</span><span>C${o.shoe_moulding_cost?.toFixed(2)}</span></div>}
                                  {o.needs_shoe_moulding === false && !o.shoe_moulding_cost && <div className="flex justify-between"><span className="text-slate-400">Shoe Moulding</span><span className="text-slate-400">No</span></div>}
                                  {o.delivery_cost > 0 && <div className="flex justify-between"><span className="text-slate-500">Delivery</span><span>C${o.delivery_cost?.toFixed(2)}</span></div>}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </>
                    )}

                    {/* ── NOTES ────────────────────────────────────── */}
                    {(lead.source === 'quote' || lead.source === 'contact') && (
                      <div>
                        <Label className="text-sm font-semibold">Notes</Label>
                        {lead.notes && (
                          <pre className="text-xs bg-amber-50 border border-amber-200 rounded p-2 mt-1 whitespace-pre-wrap max-h-32 overflow-y-auto">{lead.notes}</pre>
                        )}
                        <div className="flex gap-2 mt-2">
                          <Input placeholder="Add a note..." value={noteText}
                            onChange={(e) => setNoteText(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') addNote(lead, noteText); }}
                            className="text-sm" />
                          <Button size="sm" onClick={() => addNote(lead, noteText)} disabled={!noteText.trim()}>Add</Button>
                        </div>
                      </div>
                    )}

                    {/* ── LEAD PLAYBOOK ───────────────────────────── */}
                    {lead.source !== 'order' && (
                      <LeadPlaybook
                        lead={lead}
                        onSendEmail={(seed) => openFollowUpCompose(lead, seed)}
                        onLogInteraction={async (method, outcome, notes) => {
                          try {
                            const supabaseLeadSource = getLeadSourceForFollowUp(lead);
                            // Calculate smart next follow-up date
                            const daysMap = {
                              'no_answer': 2, 'left_voicemail': 3, 'needs_time': 14,
                              'comparing_prices': 7, 'booked_measurement': null, 'sent_quote': 5,
                              'not_interested': null, 'other': 7,
                            };
                            const nextDays = daysMap[outcome];
                            const nextDate = nextDays ? new Date(Date.now() + nextDays * 86400000).toISOString().split('T')[0] : null;

                            const res = await fetch('/api/admin/send-followup', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                leadId: lead.entityId,
                                leadSource: supabaseLeadSource,
                                to: lead.email || 'no-email@logged.internal',
                                template: 'general_checkin',
                                customSubject: `${method === 'call' ? 'Call' : method === 'text' ? 'Text' : 'Note'}: ${outcome.replace(/_/g, ' ')}`,
                                customBody: `<p>Logged ${method}: ${outcome.replace(/_/g, ' ')}${notes ? '. ' + notes : ''}</p>`,
                                vars: getFollowUpVars(lead),
                                nextFollowUpDate: nextDate,
                                notes: notes || outcome.replace(/_/g, ' '),
                                skipEmail: true,
                                method: method,
                              }),
                            });
                            const logData = await res.json().catch(() => ({}));
                            if (!res.ok || !logData.success) throw new Error(logData.error || 'Could not log interaction');
                            // Also update lead status if appropriate. For bookings the interaction
                            // above IS the follow-up record: no bookings.status write (R14).
                            const logged = { alreadyLogged: true };
                            if (['booked_measurement', 'sent_quote'].includes(outcome)) {
                              await updateLeadStatus(lead, outcome === 'booked_measurement' ? 'booked' : 'quoted', {}, logged);
                            } else if (outcome !== 'not_interested' && lead.status === 'new') {
                              await updateLeadStatus(lead, 'contacted', {}, logged);
                            } else if (outcome === 'not_interested') {
                              await updateLeadStatus(lead, 'lost', { lost_reason: 'Ghosted / no response' }, logged);
                            }
                            refreshAll();
                            toast.success(`Logged ${method} — ${outcome.replace(/_/g, ' ')}${nextDate ? ` · Next follow-up: ${nextDate}` : ''}`);
                          } catch (err) {
                            toast.error('Failed to log: ' + err.message);
                          }
                        }}
                      />
                    )}

                    {/* ── ACTION BUTTONS ───────────────────────────── */}
                    <div className="space-y-3 pt-2 border-t">

                      {/* ORDER ACTIONS */}
                      {lead.source === 'order' && (
                        <div className="space-y-2">
                          <Label className="text-sm font-semibold">Order Actions</Label>

                          {/* Freight quote / unpaid follow-up: mark contacted + record real payment method */}
                          {(o.status === 'quote_requested' || o.delivery_preference === 'custom_freight') && !['captured', 'completed', 'paid'].includes(o.payment_status) && (
                            <div className="rounded-lg border border-cyan-200 bg-cyan-50 p-3 space-y-2">
                              <div className="text-xs font-semibold text-cyan-900">🚛 Freight quote follow-up</div>
                              <div className="flex flex-wrap gap-2 items-center">
                                {o.contacted_at ? (
                                  <span className="text-xs text-cyan-800">📞 Contacted {new Date(o.contacted_at).toLocaleDateString('en-CA')}
                                    <button type="button" className="ml-2 underline text-cyan-700" onClick={() => quoteFollowupMutation.mutate({ orderId: lead.entityId, contacted: false })}>undo</button>
                                  </span>
                                ) : (
                                  <Button size="sm" variant="outline" className="border-cyan-300 text-cyan-900 hover:bg-cyan-100"
                                    disabled={quoteFollowupMutation.isPending}
                                    onClick={() => quoteFollowupMutation.mutate({ orderId: lead.entityId, contacted: true })}>
                                    📞 Mark Contacted
                                  </Button>
                                )}
                              </div>
                              <div className="flex gap-2 items-center">
                                <Label className="text-xs text-slate-600 whitespace-nowrap">Customer will pay by:</Label>
                                <Select value={o.payment_method || 'quote_request'} onValueChange={(val) => quoteFollowupMutation.mutate({ orderId: lead.entityId, paymentMethod: val })}>
                                  <SelectTrigger className="h-8 text-sm bg-white"><SelectValue /></SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="quote_request">Not decided (quote pending)</SelectItem>
                                    <SelectItem value="etransfer">E-Transfer</SelectItem>
                                    <SelectItem value="credit_card">Credit Card</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                            </div>
                          )}

                          {/* Capture payment (credit card authorized) */}
                          {o.payment_method === 'credit_card' && o.payment_status === 'authorized' && o.stripe_payment_intent_id && (
                            <div className="flex gap-2">
                              <Button className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                                disabled={capturePaymentMutation.isPending}
                                onClick={() => { if (confirm('Capture this payment? This cannot be undone.')) capturePaymentMutation.mutate(lead.entityId); }}>
                                {capturePaymentMutation.isPending ? '⏳ Capturing...' : '💰 Capture Payment'}
                              </Button>
                              <Button variant="destructive" className="flex-1"
                                disabled={cancelOrderMutation.isPending}
                                onClick={() => openCancelDialog(lead.entityId)}>
                                {cancelOrderMutation.isPending ? '⏳ Cancelling...' : '❌ Cancel Order'}
                              </Button>
                            </div>
                          )}

                          {/* Mark e-transfer received */}
                          {o.payment_method === 'etransfer' && o.payment_status === 'pending' && (
                            <Button className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                              onClick={() => handleConfirmEtransfer(lead.entityId)}>
                              ✅ Mark as Paid (E-Transfer Received)
                            </Button>
                          )}

                          {/* The raw "Change Status" dropdown was removed Dec 22 2026 (CRM stress test round 1).
                              It wrote the status straight to the database: "Cancelled" there did not release
                              the card or the reserved boxes, "Paid" checked no payment, "Delivered" sent no
                              thank-you. The buttons above and Cancel Order do each step properly. */}
                          <p className="text-[11px] text-slate-500 leading-snug">
                            To move this order, use the buttons above. To cancel it, use Cancel Order (it releases or refunds the card). If the status shown is wrong, tell Abram.
                          </p>
                        </div>
                      )}

                      {/* BOOKING ACTIONS */}
                      {lead.source === 'booking' && (
                        <div className="space-y-3">
                          <Label className="text-sm font-semibold">Booking Actions</Label>

                          {/* Calendar sync failed / not confirmed — retry from current DB state (no email) */}
                          {syncWarningFor(o, lead.entityId)?.canRetry && (
                            <div className="bg-red-50 border border-red-200 rounded-lg p-3 space-y-2"
                              title={syncWarningFor(o, lead.entityId).title}>
                              <p className="text-xs text-red-700 flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" /> {syncWarningFor(o, lead.entityId).level === 'failed'
                                  ? 'Calendar sync failed — the Google Calendar event may not match this booking.'
                                  : syncWarningFor(o, lead.entityId).title}
                              </p>
                              <Button size="sm" variant="outline" className="w-full border-red-300 text-red-700 hover:bg-red-100"
                                disabled={bookingAdminAction.isPending}
                                onClick={() => retryBookingSync(lead)}>
                                <RefreshCw className="w-3 h-3 mr-1" /> Retry calendar sync (no email)
                              </Button>
                              {isUncertainCreate(o, bookingLastSync[lead.entityId], { rowFetchedAt: bookingsFetchedAt || null }) && (
                                <Button size="sm" variant="outline" className="w-full border-amber-300 text-amber-800 hover:bg-amber-50"
                                  disabled={bookingAdminAction.isPending}
                                  onClick={() => resolveCalendarUncertainty(lead)}>
                                  <CheckCircle className="w-3 h-3 mr-1" /> Resolve uncertain calendar create (after checking Google Calendar)
                                </Button>
                              )}
                              {isUnverifiedOwnership(o, bookingLastSync[lead.entityId], { rowFetchedAt: bookingsFetchedAt || null }) && (
                                <Button size="sm" variant="outline" className="w-full border-amber-300 text-amber-800 hover:bg-amber-50"
                                  disabled={bookingAdminAction.isPending}
                                  onClick={() => verifyBookingCalendar(lead)}>
                                  <CheckCircle className="w-3 h-3 mr-1" /> Verify calendar event (after checking Google Calendar)
                                </Button>
                              )}
                            </div>
                          )}

                          {/* Confirm button — only for pending bookings */}
                          {(o.status === 'pending' || o.status === 'new') && (bookingDatePassed(o.preferred_date) ? (
                            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                              This visit was for {bookingDateLabel(o.preferred_date)}, which has passed, so it cannot be confirmed (the customer would get an email for a past date). Reschedule it to a new date below, or cancel it.
                            </p>
                          ) : (
                            <Button className="w-full bg-green-600 hover:bg-green-700 text-white"
                              disabled={bookingAdminAction.isPending}
                              onClick={() => {
                                if (confirm(`Confirm ${lead.name || 'this customer'}'s visit for ${bookingDateLabel(o.preferred_date)}${o.preferred_time ? ` at ${o.preferred_time}` : ' (no time set)'}?\n\nThis emails the customer a confirmation and puts the visit on the calendar.`)) {
                                  bookingAdminAction.mutate({ bookingId: lead.entityId, action: 'confirm' });
                                }
                              }}>
                              {bookingAdminAction.isPending ? '⏳ Confirming...' : '✅ Confirm Booking (sends email)'}
                            </Button>
                          ))}

                          {/* Reschedule — available for pending/confirmed */}
                          {!['completed', 'cancelled'].includes(o.status) && (
                            <div className="bg-slate-50 rounded-lg p-3 space-y-2">
                              <Label className="text-xs font-semibold text-slate-600">Reschedule</Label>
                              {/* Admin can reschedule to ANY date/time — not limited to the
                                  customer-facing online booking window. Date allows today or later;
                                  time is a free picker (any clock time). */}
                              <div className="flex gap-2">
                                <Input type="date" value={bookingRescheduleDate}
                                  min={torontoTodayISO()}
                                  onChange={(e) => setBookingRescheduleDate(e.target.value)}
                                  className="h-8 text-sm flex-1" />
                                <Input type="time" value={bookingRescheduleTime24}
                                  onChange={(e) => setBookingRescheduleTime(to12Hour(e.target.value))}
                                  className="h-8 text-sm w-32"
                                  step={300} />
                              </div>
                              {bookingRescheduleTime && (
                                <p className="text-[11px] text-slate-500">Selected time: {bookingRescheduleTime}</p>
                              )}
                              <Button size="sm" variant="outline" className="w-full"
                                disabled={!bookingRescheduleDate || bookingAdminAction.isPending}
                                onClick={() => {
                                  if (bookingDatePassed(bookingRescheduleDate)) {
                                    toast.error(`${bookingDateLabel(bookingRescheduleDate)} has already passed. Pick today or a later date.`);
                                    return;
                                  }
                                  const timeNote = bookingRescheduleTime
                                    ? ` at ${bookingRescheduleTime}`
                                    : `, with NO time set${o.preferred_time ? ` (the ${o.preferred_time} time will be removed)` : ''}`;
                                  if (!confirm(`Move ${lead.name || 'this customer'}'s visit to ${bookingDateLabel(bookingRescheduleDate)}${timeNote}?\n\nThe booking becomes CONFIRMED, the customer is emailed the new date, and the calendar moves.`)) return;
                                  bookingAdminAction.mutate({
                                    bookingId: lead.entityId,
                                    action: 'reschedule',
                                    preferred_date: bookingRescheduleDate,
                                    preferred_time: bookingRescheduleTime,
                                  });
                                }}>
                                📅 Reschedule (sends email)
                              </Button>
                            </div>
                          )}

                          {/* Cancel — available for pending/confirmed */}
                          {!['completed', 'cancelled'].includes(o.status) && (
                            <div className="bg-red-50 rounded-lg p-3 space-y-2">
                              <Label className="text-xs font-semibold text-red-600">Cancel Booking</Label>
                              <Input placeholder="Reason (optional)" value={bookingCancelReason}
                                onChange={(e) => setBookingCancelReason(e.target.value)}
                                className="h-8 text-sm" />
                              <Button size="sm" variant="destructive" className="w-full"
                                disabled={bookingAdminAction.isPending}
                                onClick={() => {
                                  if (confirm('Cancel this booking? The customer will be emailed.')) {
                                    bookingAdminAction.mutate({ bookingId: lead.entityId, action: 'cancel', cancel_reason: bookingCancelReason });
                                  }
                                }}>
                                ❌ Cancel Booking (sends email)
                              </Button>
                            </div>
                          )}

                          {/* Mark complete — for confirmed bookings after the visit */}
                          {o.status === 'confirmed' && (
                            <Button size="sm" variant="outline" className="w-full border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                              disabled={bookingAdminAction.isPending}
                              onClick={() => bookingAdminAction.mutate({ bookingId: lead.entityId, action: 'complete' })}>
                              ✅ Mark as Completed
                            </Button>
                          )}
                        </div>
                      )}

                      {/* QUOTE / CONTACT STATUS ACTIONS */}
                      {(lead.source === 'quote' || lead.source === 'contact') && (
                        <div className="space-y-2">
                          <Label className="text-sm font-semibold">Lead Status</Label>
                          <div className="flex flex-wrap gap-2">
                            {lead.status !== 'contacted' && (
                              <Button size="sm" variant="outline" className="border-yellow-300 text-yellow-800 hover:bg-yellow-50"
                                onClick={() => updateLeadStatus(lead, 'contacted')}>🟡 Contacted</Button>
                            )}
                            {lead.status !== 'quoted' && lead.source === 'contact' && (
                              <Button size="sm" variant="outline" className="border-orange-300 text-orange-800 hover:bg-orange-50"
                                onClick={() => updateLeadStatus(lead, 'quoted')}>🟠 Quoted</Button>
                            )}
                            {lead.status !== 'booked' && (
                              <Button size="sm" variant="outline" className="border-green-300 text-green-800 hover:bg-green-50"
                                onClick={() => updateLeadStatus(lead, 'booked')}>🟢 Booked</Button>
                            )}
                            {lead.status !== 'completed' && (
                              <Button size="sm" variant="outline" className="border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                                onClick={() => updateLeadStatus(lead, 'completed')}>✅ Completed</Button>
                            )}
                          </div>

                          {/* Lost flow */}
                          {lead.status !== 'lost' && (
                            <div className="mt-2 pt-2 border-t">
                              <div className="flex gap-2 items-end">
                                <div className="flex-1">
                                  <Label className="text-xs text-slate-500">Mark as Lost</Label>
                                  <Select value={lostReason} onValueChange={setLostReason}>
                                    <SelectTrigger className="h-8 text-sm mt-1"><SelectValue placeholder="Why did we lose this?" /></SelectTrigger>
                                    <SelectContent>
                                      {LOST_REASONS.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                                    </SelectContent>
                                  </Select>
                                </div>
                                <Button size="sm" variant="outline" className="border-slate-300 text-slate-600 h-8"
                                  disabled={!lostReason}
                                  onClick={() => { updateLeadStatus(lead, 'lost', { lost_reason: lostReason }); setLostReason(''); }}>
                                  ⚫ Mark Lost
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* ── CUSTOMER TIMELINE (browsing + quotes + orders + calls/texts + emails) ── */}
                    <CustomerTimeline
                      email={lead.email || o?.customer_email || null}
                      phone={lead.phone || o?.customer_phone || null}
                      leadId={lead.source === 'order' ? null : (lead.entityId || null)}
                      leadSource={lead.source === 'order' ? null : lead.entityType === 'SavedQuote' ? 'saved_quote' : lead.source === 'quote' ? 'quote' : lead.source === 'booking' ? 'booking' : 'contact'}
                    />
                  </div>
                </>
              );
            })()}
          </DialogContent>
        </Dialog>

      </div>
    </div>

    {/* ── FOLLOW-UP COMPOSE DIALOG ──────────────────────── */}
    <Dialog open={!!cancelOrderId} onOpenChange={(open) => { if (!open) setCancelOrderId(null); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Ban className="w-5 h-5 text-red-600" />
            Cancel Order
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label className="text-sm font-semibold mb-1.5 block">Reason</Label>
            <div className="space-y-2">
              {[
                { key: 'customer_request', label: 'Customer requested', desc: 'Cancelled at the customer’s request' },
                { key: 'out_of_stock', label: 'Out of stock', desc: 'Item(s) became unavailable' },
                { key: 'other', label: 'Other', desc: 'Unable to fulfill — generic notice' },
              ].map((r) => (
                <button
                  key={r.key}
                  onClick={() => setCancelReason(r.key)}
                  className={`w-full text-left p-3 rounded-lg border transition-all ${
                    cancelReason === r.key
                      ? 'border-red-400 bg-red-50 ring-1 ring-red-400'
                      : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <p className="font-medium text-sm">{r.label}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{r.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
            <input
              type="checkbox"
              checked={cancelSendEmail}
              onChange={(e) => setCancelSendEmail(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-red-600"
            />
            <span>
              <span className="block text-sm font-medium text-slate-800">Email the customer a cancellation notice</span>
              <span className="block text-xs text-slate-500 mt-0.5">Off unless you tick it. Tick it only if the customer has not been told yet. The card step below happens either way.</span>
            </span>
          </label>

          {(() => {
            const co = (orders || []).find((x) => x.id === cancelOrderId);
            if (!co) return null;
            const amt = Number(co.total) > 0 ? ` $${Number(co.total).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '';
            const isCard = co.payment_method === 'credit_card' && co.stripe_payment_intent_id;
            const money = !isCard
              ? (['completed', 'paid'].includes(co.payment_status)
                ? `This order was paid by ${PAYMENT_LABELS[co.payment_method] || 'e-Transfer'}. Cancelling does NOT send the${amt} back: Abram has to refund it by hand. Tell him.`
                : 'No card on this order, so no money moves.')
              : co.payment_status === 'captured'
                ? `The card was charged. Cancelling REFUNDS the full${amt} to the customer's card.`
                : `The card is only on hold. Cancelling releases the${amt} hold; the customer is never charged.`;
            return (
              <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 space-y-1">
                <p className="font-semibold">{co.order_number || 'Order'} · {co.customer_name || co.customer_email || 'no name'}</p>
                <p>{money}</p>
                <p>If the card step fails, the order is NOT cancelled and you will see why.</p>
              </div>
            );
          })()}

          <div className="flex gap-3 pt-1">
            <Button
              variant="outline"
              onClick={() => setCancelOrderId(null)}
              className="flex-1"
            >
              Keep Order
            </Button>
            <Button
              variant="destructive"
              disabled={cancelOrderMutation.isPending}
              onClick={() => cancelOrderMutation.mutate({ orderId: cancelOrderId, reason: cancelReason, sendEmail: cancelSendEmail })}
              className="flex-1"
            >
              {cancelOrderMutation.isPending ? (
                <><RefreshCw className="w-4 h-4 mr-2 animate-spin" /> Cancelling...</>
              ) : (
                <><Ban className="w-4 h-4 mr-2" /> Cancel Order</>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    <Dialog open={followUpOpen} onOpenChange={(open) => { if (!open) { setFollowUpOpen(false); setFollowUpLead(null); } }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MailPlus className="w-5 h-5 text-blue-600" />
            Send Follow-Up{followUpLead ? ` to ${followUpLead.name}` : ''}
          </DialogTitle>
        </DialogHeader>

        {followUpLead && (
          <div className="space-y-4">
            {/* Lead summary */}
            <div className="bg-slate-50 rounded-lg p-3 flex items-center justify-between">
              <div>
                <p className="font-semibold text-slate-800">{followUpLead.name}</p>
                <p className="text-sm text-slate-500">{followUpLead.email}</p>
              </div>
              {followUpLead.value > 0 && (
                <span className="text-lg font-bold text-amber-600">${followUpLead.value.toLocaleString()}</span>
              )}
            </div>

            {/* Template selector */}
            <div>
              <Label className="text-sm font-semibold mb-1.5 block">Template</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {FOLLOW_UP_TEMPLATES.map((t) => (
                  <button
                    key={t.key}
                    onClick={() => handleFollowUpTemplateChange(t.key)}
                    className={`text-left p-3 rounded-lg border transition-all ${
                      followUpTemplate === t.key
                        ? 'border-blue-400 bg-blue-50 ring-1 ring-blue-400'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <p className="font-medium text-sm">{t.label}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{t.description}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Price inputs — price_quote only; typing regenerates the $ lines in the body */}
            {followUpTemplate === 'price_quote' && (
              <div className="flex items-end gap-2 rounded-lg border border-amber-200 bg-amber-50/60 p-2.5">
                <div className="flex-1">
                  <Label className="text-[11px] font-semibold text-slate-500 mb-0.5 block">Price $/sq ft</Label>
                  <Input type="number" step="0.01" inputMode="decimal" placeholder="4.29"
                    value={followUpPrice} onChange={(e) => handleFollowUpPriceChange(e.target.value, followUpSqft)} />
                </div>
                <div className="flex-1">
                  <Label className="text-[11px] font-semibold text-slate-500 mb-0.5 block">Sq ft</Label>
                  <Input type="number" inputMode="numeric" placeholder="1100"
                    value={followUpSqft} onChange={(e) => handleFollowUpPriceChange(followUpPrice, e.target.value)} />
                </div>
                <p className="flex-[1.4] text-xs text-slate-500 text-right pb-1.5">Fills the price lines below. Edit the message freely after.</p>
              </div>
            )}

            {/* Subject */}
            <div>
              <Label className="text-sm font-semibold mb-1.5 block">Subject</Label>
              <Input
                value={followUpSubject}
                onChange={(e) => setFollowUpSubject(e.target.value)}
                placeholder="Email subject line..."
              />
            </div>

            {/* Body */}
            <div>
              <Label className="text-sm font-semibold mb-1.5 block">Message</Label>
              <Textarea
                value={followUpBody}
                onChange={(e) => setFollowUpBody(e.target.value)}
                rows={10}
                className="font-sans text-sm leading-relaxed"
                placeholder="Write your follow-up message..."
              />
              <p className="text-xs text-slate-400 mt-1">Sent as Abram from BBS Flooring. Includes Book Free Measurement CTA + contact info.</p>
              {followUpBlock && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md p-2 mt-2" data-send-block={followUpBlock.code}>
                  Cannot send yet: {followUpBlock.error.replace(/\s*Nothing was sent\.$/, '')}
                </p>
              )}
            </div>

            {/* Schedule next follow-up */}
            <div className="bg-slate-50 rounded-lg p-3">
              <Label className="text-xs font-semibold text-slate-600 mb-1.5 block">
                <Calendar className="w-3.5 h-3.5 inline mr-1" />
                Schedule Next Follow-Up (optional)
              </Label>
              <Input
                type="date"
                value={followUpNextDate}
                onChange={(e) => setFollowUpNextDate(e.target.value)}
                min={new Date(Date.now() + 86400000).toISOString().split('T')[0]}
                className="w-48"
              />
              <p className="text-xs text-slate-400 mt-1">Lead will appear in CRM with this follow-up date.</p>
            </div>

            {/* Send button */}
            <div className="flex gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => { setFollowUpOpen(false); setFollowUpLead(null); }}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                onClick={sendFollowUp}
                disabled={followUpSending || !followUpSubject || !followUpBody || !!followUpBlock}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
              >
                {followUpSending ? (
                  <><RefreshCw className="w-4 h-4 mr-2 animate-spin" /> Sending...</>
                ) : (
                  <><Send className="w-4 h-4 mr-2" /> Send Email</>
                )}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
    </>
  );
}

// ── FOLLOW-UP TIMELINE COMPONENT ────────────────────────────────────────

function FollowUpTimeline({ leadId, leadSource }) {
  const [followUps, setFollowUps] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!leadId || !leadSource) return;
    setLoading(true);
    fetch(`/api/admin/send-followup?leadId=${leadId}&leadSource=${leadSource}`)
      .then(r => r.json())
      .then(data => {
        if (data.success) setFollowUps(data.followUps || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [leadId, leadSource]);

  if (loading) return <p className="text-xs text-slate-400">Loading activity...</p>;
  if (followUps.length === 0) return null;

  const methodIcons = { email: Mail, call: Phone, text: MessageSquare, note: StickyNote };
  const methodColors = {
    email: 'bg-blue-50 border-blue-200 text-blue-800',
    call: 'bg-green-50 border-green-200 text-green-800',
    text: 'bg-purple-50 border-purple-200 text-purple-800',
    note: 'bg-slate-50 border-slate-200 text-slate-700',
  };

  return (
    <div>
      <Label className="text-xs font-semibold text-slate-500 flex items-center gap-1.5 mb-2">
        <History className="w-3.5 h-3.5" /> Activity Timeline
      </Label>
      <div className="space-y-2">
        {followUps.map((fu) => {
          const IconComp = methodIcons[fu.method] || Mail;
          const colorCls = methodColors[fu.method] || methodColors.email;
          return (
            <div key={fu.id} className={`${colorCls} border rounded-lg p-2.5 text-sm`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <IconComp className="w-3.5 h-3.5" />
                  <span className="font-medium">{fu.subject || fu.template?.replace(/_/g, ' ')}</span>
                </div>
                <span className="text-xs text-slate-400">
                  {fu.sent_at ? new Date(fu.sent_at).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' }) : ''}
                </span>
              </div>
              {fu.recipient_email && fu.method === 'email' && (
                <p className="text-xs text-slate-500 mt-1">Sent to {fu.recipient_email}</p>
              )}
              {fu.notes && fu.method !== 'email' && (
                <p className="text-xs text-slate-500 mt-1">{fu.notes}</p>
              )}
              {fu.next_follow_up_date && (
                <p className="text-xs text-amber-600 mt-1">
                  <Calendar className="w-3 h-3 inline mr-1" />
                  Next: {new Date(fu.next_follow_up_date + 'T12:00:00').toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── LEAD PLAYBOOK COMPONENT ─────────────────────────────────────────────

const INTERACTION_OUTCOMES = [
  { key: 'no_answer', label: 'No Answer', icon: '📵', nextDays: 2 },
  { key: 'left_voicemail', label: 'Left Voicemail', icon: '📬', nextDays: 3 },
  { key: 'needs_time', label: 'Needs More Time', icon: '⏳', nextDays: 14 },
  { key: 'comparing_prices', label: 'Comparing Prices', icon: '📊', nextDays: 7 },
  { key: 'booked_measurement', label: 'Booked Measurement!', icon: '🎉', nextDays: null },
  { key: 'sent_quote', label: 'Sent Quote', icon: '💰', nextDays: 5 },
  { key: 'not_interested', label: 'Not Interested', icon: '❌', nextDays: null },
  { key: 'other', label: 'Other', icon: '📝', nextDays: 7 },
];

function LeadPlaybook({ lead, onSendEmail, onLogInteraction }) {
  const [activeTab, setActiveTab] = useState('call');
  const [logOpen, setLogOpen] = useState(false);
  const [logMethod, setLogMethod] = useState('call');
  const [logNotes, setLogNotes] = useState('');
  const [logging, setLogging] = useState(false);
  const [copied, setCopied] = useState(null);
  const [pricePerSqft, setPricePerSqft] = useState('');
  const [sqftInput, setSqftInput] = useState('');

  const o = lead.raw;
  const firstName = (lead.name || 'there').split(' ')[0];

  // PDP price requests (source=pdp_quote_request) carry no product_name column —
  // the product, SKU, config and often the sq ft live in the message body:
  //   Product: <name>\nSKU: ...\nConfiguration: ...\nCustomer note: <free text, often "1100 sq ft">
  const rawMsg = o.message || '';
  const isPdpPriceRequest = (o.source === 'pdp_quote_request') || /^Product:\s/i.test(rawMsg);
  const pdpProductName = (rawMsg.match(/^Product:\s*(.+)$/im) || [])[1]?.trim();
  const pdpSqft = (rawMsg.match(/([\d,]+)\s*(?:sq\.?\s*ft|square\s*feet|sqft|sf)\b/i) || [])[1];

  const product = pdpProductName || o.product_name || 'flooring';
  const sqft = o.square_footage || o.sqft || pdpSqft || '';
  const quoteTotal = lead.value > 0 ? `$${lead.value.toLocaleString('en-CA', { minimumFractionDigits: 0 })}` : '';
  const address = o.customer_address || o.address || '';
  const daysSince = lead.date ? Math.floor((Date.now() - new Date(lead.date)) / 86400000) : 0;

  // ── Suggested next step logic
  const getSuggestedStep = () => {
    if (lead.status === 'new' && daysSince < 1) {
      return { urgency: 'red', icon: '🚨', text: isPdpPriceRequest
        ? `Call ${firstName} now — asked for pricing on ${product}, just came in! Reply within the hour.`
        : `Call ${firstName} now — ${quoteTotal || product} quote, just came in!` };
    }
    if (lead.status === 'new' && daysSince < 3) {
      return { urgency: 'red', icon: '🔴', text: isPdpPriceRequest
        ? `Call ${firstName} — price request for ${product}, ${daysSince}d without contact`
        : `Call ${firstName} — ${quoteTotal || product}, ${daysSince}d without contact` };
    }
    if (lead.status === 'new' && daysSince >= 3) {
      return { urgency: 'amber', icon: '⚠️', text: `${firstName} has been waiting ${daysSince} days. Try a text — less intrusive than a call at this point.` };
    }
    if (lead.status === 'contacted' && daysSince < 7) {
      return { urgency: 'blue', icon: '💬', text: `Follow up with ${firstName} — contacted but no commitment yet. ${lead.value >= 10000 ? 'High value — stay on it.' : ''}` };
    }
    if (lead.status === 'contacted' && daysSince >= 7) {
      return { urgency: 'amber', icon: '🧊', text: `It's been ${daysSince} days since contact. Send a re-engagement text or email.` };
    }
    if (lead.source === 'booking') {
      return { urgency: 'green', icon: '📏', text: `Measurement ${o.status === 'confirmed' ? 'confirmed' : 'pending'}. ${o.status === 'completed' ? 'Ask for a Google review!' : 'Confirm details before the visit.'}` };
    }
    return { urgency: 'slate', icon: '📝', text: `Check in with ${firstName} — see where they're at with their project.` };
  };

  const suggested = getSuggestedStep();
  const urgencyColors = {
    red: 'bg-red-50 border-red-300 text-red-900',
    amber: 'bg-amber-50 border-amber-300 text-amber-900',
    blue: 'bg-blue-50 border-blue-300 text-blue-900',
    green: 'bg-green-50 border-green-300 text-green-900',
    slate: 'bg-slate-50 border-slate-200 text-slate-700',
  };

  // ── Price line (agent types $/sqft; sqft pre-fills from the parsed note, editable)
  const effectiveSqft = (sqftInput || sqft || '').toString().replace(/,/g, '').trim();
  const priceNum = parseFloat((pricePerSqft || '').toString().replace(/[^0-9.]/g, ''));
  const sqftNum = parseFloat(effectiveSqft);
  const hasPrice = !isNaN(priceNum) && priceNum > 0;
  const priceLine = hasPrice
    ? (!isNaN(sqftNum) && sqftNum > 0
        ? `$${priceNum.toFixed(2)}/sq ft × ${sqftNum.toLocaleString('en-CA')} sq ft = $${(priceNum * sqftNum).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} all-in`
        : `$${priceNum.toFixed(2)}/sq ft`)
    : '';

  // ── Generate scripts
  // PDP price requests get their own scripts: the customer asked for PRICING on a
  // specific product — they never built a quote, so "following up on your quote" is wrong.
  const callScript = isPdpPriceRequest
    ? `Hey ${firstName}, it's Abram from BBS Flooring. You asked us for pricing on ${product}${effectiveSqft ? ` for about ${Number(effectiveSqft).toLocaleString('en-CA')} sq ft` : ''} — I've got that ready for you.\n\n${priceLine ? `Quote them: ${priceLine}` : 'Give them the price'}, then:\n“${sqftNum > 0 ? "That's the all-in total for your space." : "That's our all-in price per sq ft. Want me to work out the total for your space?"}”\n\nIf they're comparing prices:\n“Send me the written quote. I'll work hard to beat it, and tell you straight if I can't.”\n\nIf they're ready:\n“I can book a free in-home measurement this week and bring samples — what day works?”`
    : `Hey ${firstName}, it's Abram from BBS Flooring. ${lead.status === 'new'
      ? `You were looking at ${product}${sqft ? ` for about ${sqft} square feet` : ''} on our site — just wanted to check in and see if you had any questions.`
      : `Just following up on your ${product} project — wanted to see how things are going.`
    }\n\nIf they're comparing prices:\n“Send me the written quote. I'll work hard to beat it, and tell you straight if I can't.”\n\nIf they need more time:\n“No rush at all. Want me to hold that pricing for you?”\n\nIf they're ready:\n“Great! I can book a free measurement this week — what day works best?”`;

  const textScript = isPdpPriceRequest
    ? (priceLine
        ? `Hi ${firstName}! It's Abram from BBS Flooring — pricing on ${product}: ${priceLine}. ${sqftNum > 0 ? 'That’s all-in for your space. ' : ''}Happy to answer any questions or book a free in-home measurement with samples whenever works 👍 bbsflooring.ca`
        : `Hi ${firstName}! It's Abram from BBS Flooring — you asked for pricing on ${product}${effectiveSqft ? ` for about ${Number(effectiveSqft).toLocaleString('en-CA')} sq ft` : ''}. Happy to send over the price and answer any questions, or book a free in-home measurement with samples whenever works 👍 bbsflooring.ca`)
    : `Hey ${firstName}! It's Abram from BBS Flooring. ${lead.status === 'new'
      ? `Just following up on your ${product} quote${quoteTotal ? ` (${quoteTotal})` : ''}. Happy to answer any questions or book a free measurement whenever works 👍`
      : `Checking in on your ${product} project — let me know if you need anything!`
    } bbsflooring.ca`;

  const copyToClipboard = (text, label) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(label);
      setTimeout(() => setCopied(null), 2000);
    });
  };

  const handleLog = async (outcome) => {
    setLogging(true);
    try {
      await onLogInteraction(logMethod, outcome, logNotes);
      setLogOpen(false);
      setLogNotes('');
    } catch (e) {
      // handled by parent
    } finally {
      setLogging(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Suggested Next Step */}
      <div className={`${urgencyColors[suggested.urgency]} border rounded-xl p-3`}>
        <p className="text-sm font-semibold">
          <span className="mr-1.5">{suggested.icon}</span>
          {suggested.text}
        </p>
      </div>

      {/* Tabs: Call / Text / Email */}
      <div className="border rounded-xl overflow-hidden">
        <div className="flex border-b bg-slate-50">
          {[{ key: 'call', label: '📞 Call', show: !!lead.phone },
            { key: 'text', label: '📱 Text', show: !!lead.phone },
            { key: 'email', label: '✉️ Email', show: !!lead.email },
          ].filter(t => t.show).map(tab => (
            <button key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
                activeTab === tab.key
                  ? 'bg-white text-slate-900 border-b-2 border-amber-500'
                  : 'text-slate-500 hover:text-slate-700'
              }`}>
              {tab.label}
            </button>
          ))}
        </div>

        <div className="p-3">
          {/* Price inputs — price-request leads, all tabs: fills the call/text scripts and seeds the email composer */}
          {isPdpPriceRequest && (
            <div className="mb-3 flex items-end gap-2 rounded-lg border border-amber-200 bg-amber-50/60 p-2.5">
              <div className="flex-1">
                <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">Price $/sq ft</label>
                <input type="number" step="0.01" inputMode="decimal" placeholder="4.29"
                  value={pricePerSqft} onChange={(e) => setPricePerSqft(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-amber-400" />
              </div>
              <div className="flex-1">
                <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">Sq ft</label>
                <input type="number" inputMode="numeric" placeholder={sqft ? String(sqft) : '1100'}
                  value={sqftInput} onChange={(e) => setSqftInput(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-amber-400" />
              </div>
              {priceLine && (
                <div className="flex-[1.4] text-right">
                  <span className="block text-[11px] text-slate-400">Quotes as</span>
                  <span className="text-sm font-bold text-amber-700">{priceLine}</span>
                </div>
              )}
            </div>
          )}

          {/* Call Tab */}
          {activeTab === 'call' && lead.phone && (
            <div className="space-y-3">
              <pre className="text-sm whitespace-pre-wrap bg-green-50 border border-green-200 rounded-lg p-3 leading-relaxed">{callScript}</pre>
              <div className="flex gap-2">
                <a href={`tel:${lead.phone}`} className="flex-1">
                  <Button className="w-full bg-green-600 hover:bg-green-700 text-white">
                    <Phone className="w-4 h-4 mr-2" /> Call {lead.phone}
                  </Button>
                </a>
                <Button variant="outline" size="sm"
                  onClick={() => copyToClipboard(callScript, 'call')}>
                  {copied === 'call' ? '✅' : '📋'}
                </Button>
              </div>
            </div>
          )}

          {/* Text Tab */}
          {activeTab === 'text' && lead.phone && (
            <div className="space-y-3">
              <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
                <p className="text-sm leading-relaxed">{textScript}</p>
              </div>
              <div className="flex gap-2">
                <a href={`sms:${lead.phone}?body=${encodeURIComponent(textScript)}`} className="flex-1">
                  <Button className="w-full bg-purple-600 hover:bg-purple-700 text-white">
                    <MessageSquare className="w-4 h-4 mr-2" /> Open in Messages
                  </Button>
                </a>
                <Button variant="outline" size="sm"
                  onClick={() => copyToClipboard(textScript, 'text')}>
                  {copied === 'text' ? '✅' : '📋'}
                </Button>
              </div>
            </div>
          )}

          {/* Email Tab */}
          {activeTab === 'email' && lead.email && (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">{isPdpPriceRequest && hasPrice
                ? `Opens the email composer with the price filled in: ${priceLine}.`
                : 'Opens the follow-up email composer with a pre-written template personalized to this lead.'}</p>
              <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white"
                onClick={() => onSendEmail(isPdpPriceRequest ? { price: hasPrice ? priceNum : '', sqft: effectiveSqft } : {})}>
                <MailPlus className="w-4 h-4 mr-2" /> Compose Follow-Up Email
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Log Interaction */}
      {!logOpen ? (
        <Button variant="outline" className="w-full border-dashed" onClick={() => { setLogOpen(true); setLogMethod(activeTab === 'email' ? 'email' : activeTab); }}>
          <CheckCircle className="w-4 h-4 mr-2" /> Log What Happened
        </Button>
      ) : (
        <div className="border rounded-xl p-3 space-y-3 bg-slate-50">
          <Label className="text-sm font-semibold">What happened?</Label>

          {/* Method toggle */}
          <div className="flex gap-2">
            {[{ key: 'call', label: '📞 Called' }, { key: 'text', label: '📱 Texted' }, { key: 'note', label: '📝 Note' }].map(m => (
              <button key={m.key}
                onClick={() => setLogMethod(m.key)}
                className={`flex-1 py-1.5 text-xs font-medium rounded-lg border transition-all ${
                  logMethod === m.key ? 'bg-white border-slate-400 shadow-sm' : 'border-transparent text-slate-500'
                }`}>
                {m.label}
              </button>
            ))}
          </div>

          {/* Outcome buttons */}
          <div className="grid grid-cols-2 gap-2">
            {INTERACTION_OUTCOMES.map(oc => (
              <button key={oc.key}
                onClick={() => handleLog(oc.key)}
                disabled={logging}
                className="text-left p-2.5 rounded-lg border border-slate-200 hover:border-slate-400 hover:bg-white transition-all text-sm">
                <span className="mr-1.5">{oc.icon}</span>
                {oc.label}
                {oc.nextDays && <span className="text-xs text-slate-400 block mt-0.5">Follow up in {oc.nextDays}d</span>}
              </button>
            ))}
          </div>

          {/* Optional note */}
          <Input placeholder="Add a note (optional)..." value={logNotes}
            onChange={(e) => setLogNotes(e.target.value)} className="text-sm" />

          <Button variant="ghost" size="sm" className="w-full text-slate-400"
            onClick={() => { setLogOpen(false); setLogNotes(''); }}>
            Cancel
          </Button>
        </div>
      )}

      {/* Activity Timeline */}
      <FollowUpTimeline
        leadId={lead.entityId}
        leadSource={lead.entityType === 'SavedQuote' ? 'saved_quote' : lead.source === 'quote' ? 'quote' : lead.source === 'booking' ? 'booking' : 'contact'}
      />
    </div>
  );
}
