'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { CheckCircle2, Copy, Loader2, Plus, Search, X } from 'lucide-react';
import { toast } from 'sonner';

const API = '/api/admin/price-links';
const LIST_KEY = ['admin-price-links'];
const MAX_LINES = 10;
const HOLD_CHOICES = [3, 7, 14, 30];
const FIELD = 'h-11 text-base md:text-base bg-white';
const TRY_AGAIN = 'That did not go through. Try again.';

const num = new Intl.NumberFormat('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (n) => `C$${num.format(Number(n) || 0)}`;
const round2 = (n) => Math.round(Number(n) * 100) / 100;
const boxesWord = (n) => `${n} ${Number(n) === 1 ? 'box' : 'boxes'}`;
// "1,200" is twelve hundred square feet; "3,49" typed as a price is 3.49.
const parseSqft = (v) => Number(String(v).replace(/[,\s]/g, ''));
const parsePrice = (v) => round2(Number(String(v).replace(/[$\s]/g, '').replace(',', '.')));

// Today in Toronto plus the hold days, so the date shown matches the one the server saves.
function heldToText(days) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, text.length);
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(area);
    return ok;
  }
}

async function apiGet(query = '') {
  const res = await fetch(`${API}${query}`, { cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.error || 'failed');
  return data;
}

async function apiPost(body) {
  const res = await fetch(API, {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    const err = new Error(data.message || TRY_AGAIN);
    err.code = data.error;
    err.warnings = data.warnings || [];
    throw err;
  }
  return data;
}

const blankLine = (key) => ({ key, search: '', product: null, optionSku: '', sqft: '', price: '' });

// Everything worked out from one floor line: the chosen option, whole boxes, the total, what is missing.
function workOut(line) {
  const { product } = line;
  const options = Array.isArray(product?.options) ? product.options : null;
  const option = options ? options.find((o) => String(o.sku) === line.optionSku) || null : null;
  const source = options ? option : product;
  const sqftPerBox = Number(source?.sqft_per_box);
  const want = parseSqft(line.sqft);
  const price = parsePrice(line.price);
  const boxes = sqftPerBox > 0 && want > 0 ? Math.ceil(want / sqftPerBox - 1e-9) : null;
  const sqft = boxes ? round2(boxes * sqftPerBox) : null;
  const total = sqft && price > 0 ? round2(price * sqft) : null;

  let missing = null;
  if (!product) missing = 'Pick a floor';
  else if (options && !option) missing = 'Choose width and grade';
  else if (!(sqftPerBox > 0)) missing = 'This floor has no square feet per box on file';
  else if (!(want > 0)) missing = 'Enter the square feet';
  else if (!(price > 0)) missing = 'Enter your price';

  return { options, option, source, sqftPerBox, boxes, sqft, price, total, missing };
}

function PriceReference({ source, price }) {
  const site = Number(source.site_price) > 0 ? Number(source.site_price) : null;
  const usual = Number(source.usual_price) > 0 ? Number(source.usual_price) : null;
  const ref = site ?? usual;
  if (ref == null) return <p className="text-sm text-slate-500">No price on file for this floor</p>;

  const what = site != null ? 'the site price' : 'your usual quote price';
  const diff = price > 0 ? round2(price - ref) : null;
  return (
    <div className="text-sm">
      <p className="text-slate-500">{site != null ? 'Site price' : 'Your usual quote price'} {money(ref)}</p>
      {diff != null && diff < 0 && (
        <p className="text-emerald-700">{money(-diff)} under ({Math.round((-diff / ref) * 100)}%)</p>
      )}
      {diff != null && diff > 0 && <p className="font-semibold text-red-600">{money(diff)} OVER {what}</p>}
      {diff === 0 && <p className="text-slate-600">Same as {what}</p>}
    </div>
  );
}

function FloorSearch({ id, value, onChange, onPick }) {
  const [term, setTerm] = useState(value.trim());

  useEffect(() => {
    const timer = setTimeout(() => setTerm(value.trim()), 300);
    return () => clearTimeout(timer);
  }, [value]);

  const ready = term.length >= 2 && value.trim().length >= 2;
  const { data, isFetching, isError } = useQuery({
    queryKey: ['admin-price-link-search', term],
    queryFn: async () => (await apiGet(`?search=${encodeURIComponent(term)}`)).products || [],
    enabled: ready,
  });
  const results = ready ? (data || []).slice(0, 12) : [];

  return (
    <div>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input
          id={id}
          type="search"
          autoComplete="off"
          aria-label="Search a floor by name"
          placeholder="Search a floor by name"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${FIELD} pl-10`}
        />
      </div>
      {ready && (
        <div className="mt-2 rounded-lg border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden">
          {results.map((p) => {
            const out = p.in_stock === false;
            return (
              <button
                key={p.id}
                type="button"
                disabled={out}
                onClick={() => onPick(p)}
                className="block w-full min-h-11 px-3 py-2 text-left hover:bg-amber-50 disabled:cursor-not-allowed disabled:hover:bg-white"
              >
                <span className={`block text-sm font-medium break-words ${out ? 'text-slate-400' : 'text-slate-800'}`}>{p.name}</span>
                <span className="block text-xs text-slate-500">
                  {p.hide_price ? 'price hidden on site' : Number(p.site_price) > 0 ? `${money(p.site_price)} on site` : 'no price on site'}
                  {out && <span className="ml-2 font-semibold text-red-600">out of stock</span>}
                </span>
              </button>
            );
          })}
          {isFetching && !results.length && <p className="px-3 py-3 text-sm text-slate-500">Searching...</p>}
          {isError && <p className="px-3 py-3 text-sm text-red-600">The search did not work. Try again.</p>}
          {!isFetching && !isError && data && !results.length && <p className="px-3 py-3 text-sm text-slate-500">No floor found.</p>}
        </div>
      )}
    </div>
  );
}

function FloorLine({ line, index, count, onChange, onRemove }) {
  const { options, source, boxes, sqft, sqftPerBox, price, total } = workOut(line);
  const id = `floor-${line.key}`;

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-700">{count > 1 ? `Floor ${index + 1}` : 'Floor'}</h3>
        {count > 1 && (
          <Button type="button" variant="ghost" className="h-11 text-slate-500" onClick={onRemove}>
            <X /> Remove
          </Button>
        )}
      </div>

      {line.product ? (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 pl-3 pr-1 py-1">
          <span className="flex-1 min-w-0 text-sm font-medium text-slate-800 break-words">{line.product.name}</span>
          <Button
            type="button"
            variant="ghost"
            className="h-11 text-amber-800 underline"
            onClick={() => onChange({ product: null, optionSku: '', price: '' })}
          >
            Change
          </Button>
        </div>
      ) : (
        <FloorSearch
          id={`${id}-search`}
          value={line.search}
          onChange={(search) => onChange({ search })}
          onPick={(product) => onChange({ product, optionSku: '', price: '' })}
        />
      )}

      {options && (
        <select
          aria-label="Choose width and grade"
          value={line.optionSku}
          onChange={(e) => onChange({ optionSku: e.target.value })}
          className="h-11 w-full min-w-0 rounded-md border border-input bg-white px-3 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <option value="">Choose width and grade</option>
          {options.map((o) => (
            <option key={o.sku} value={String(o.sku)} disabled={o.in_stock === false}>
              {o.label}{o.in_stock === false ? ' (out of stock)' : ''}
            </option>
          ))}
        </select>
      )}

      <div className="space-y-1.5">
        <Label htmlFor={`${id}-sqft`}>Square feet needed</Label>
        <Input
          id={`${id}-sqft`}
          inputMode="decimal"
          autoComplete="off"
          value={line.sqft}
          onChange={(e) => onChange({ sqft: e.target.value })}
          className={FIELD}
        />
        {boxes && <p className="text-sm text-slate-600">{boxesWord(boxes)} = {num.format(sqft)} sq ft</p>}
        {line.product && source && !(sqftPerBox > 0) && (
          <p className="text-sm text-red-600">This floor has no square feet per box on file, so a link cannot be made for it.</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${id}-price`}>Your price per sq ft (C$)</Label>
        <Input
          id={`${id}-price`}
          inputMode="decimal"
          autoComplete="off"
          value={line.price}
          onChange={(e) => onChange({ price: e.target.value })}
          className={FIELD}
        />
        {line.product && source && <PriceReference source={source} price={price} />}
      </div>

      {total != null && (
        <p className="flex justify-between border-t border-slate-200 pt-2 text-sm text-slate-600">
          <span>Line total</span>
          <span className="font-semibold text-slate-800">{money(total)}</span>
        </p>
      )}
    </div>
  );
}

function LinkForm({ onCreated }) {
  const queryClient = useQueryClient();
  const [customer, setCustomer] = useState({ name: '', phone: '', email: '' });
  const [lines, setLines] = useState(() => [blankLine(1)]);
  const [holdDays, setHoldDays] = useState(7);
  const [note, setNote] = useState('');
  const [confirm, setConfirm] = useState(null);
  const [error, setError] = useState('');
  const nextKey = useRef(2);

  const create = useMutation({
    mutationFn: apiPost,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: LIST_KEY });
      onCreated(data.link);
    },
    onError: (err, body) => {
      if (err.code === 'needs_confirm') {
        setConfirm({ body, message: err.message, warnings: err.warnings });
      } else {
        setConfirm(null);
        setError(err.message || TRY_AGAIN);
      }
    },
  });

  // Any edit makes the last answer from the server out of date.
  const edited = () => {
    setConfirm(null);
    setError('');
  };
  const editCustomer = (patch) => {
    edited();
    setCustomer((c) => ({ ...c, ...patch }));
  };
  const editLine = (key, patch) => {
    edited();
    setLines((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };
  const addLine = () => {
    edited();
    const key = nextKey.current++;
    setLines((all) => [...all, blankLine(key)]);
  };
  const removeLine = (key) => {
    edited();
    setLines((all) => all.filter((l) => l.key !== key));
  };

  const worked = lines.map(workOut);
  const subtotal = round2(worked.reduce((sum, w) => sum + (w.total != null ? w.price * w.sqft : 0), 0));
  const badLine = worked.findIndex((w) => w.missing);
  let missing = null;
  if (customer.name.trim().length < 2) missing = 'Enter the customer name';
  else if (badLine >= 0) missing = `${lines.length > 1 ? `Floor ${badLine + 1}: ` : ''}${worked[badLine].missing}`;

  const submit = () => {
    edited();
    create.mutate({
      action: 'create',
      customer_name: customer.name.trim(),
      customer_email: customer.email.trim(),
      customer_phone: customer.phone.trim(),
      note: note.trim(),
      hold_days: holdDays,
      lines: lines.map((l, i) => ({
        product_id: l.product.id,
        sku: worked[i].option ? worked[i].option.sku : l.product.sku,
        sqft: parseSqft(l.sqft),
        price_per_sqft: worked[i].price,
      })),
      confirmed: false,
    });
  };

  return (
    <fieldset disabled={create.isPending} className="min-w-0 space-y-5">
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="pl-name">Customer name</Label>
          <Input id="pl-name" autoComplete="off" autoCapitalize="words" value={customer.name}
            onChange={(e) => editCustomer({ name: e.target.value })} className={FIELD} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pl-phone">Phone (optional)</Label>
            <Input id="pl-phone" type="tel" autoComplete="off" value={customer.phone}
              onChange={(e) => editCustomer({ phone: e.target.value })} className={FIELD} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pl-email">Email (optional)</Label>
            <Input id="pl-email" type="email" autoComplete="off" value={customer.email}
              onChange={(e) => editCustomer({ email: e.target.value })} className={FIELD} />
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {lines.map((line, index) => (
          <FloorLine
            key={line.key}
            line={line}
            index={index}
            count={lines.length}
            onChange={(patch) => editLine(line.key, patch)}
            onRemove={() => removeLine(line.key)}
          />
        ))}
        {lines.length < MAX_LINES && (
          <Button type="button" variant="outline" className="h-11 w-full" onClick={addLine}>
            <Plus /> Add another floor
          </Button>
        )}
      </div>

      <div>
        <p className="text-sm font-medium text-slate-800 mb-2">Hold the price for</p>
        <div className="grid grid-cols-4 gap-2">
          {HOLD_CHOICES.map((days) => (
            <Button
              key={days}
              type="button"
              variant="outline"
              aria-pressed={holdDays === days}
              className={`h-11 px-1 ${holdDays === days ? 'border-amber-500 bg-amber-100 text-amber-900 hover:bg-amber-100' : ''}`}
              onClick={() => {
                edited();
                setHoldDays(days);
              }}
            >
              {days} days
            </Button>
          ))}
        </div>
        <p className="text-sm text-slate-600 mt-2">Held to {heldToText(holdDays)}</p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="pl-note">Note for yourself (the customer never sees it)</Label>
        <Textarea id="pl-note" value={note} maxLength={1000}
          onChange={(e) => {
            edited();
            setNote(e.target.value);
          }}
          className="text-base md:text-base bg-white" />
      </div>

      <div className="border-t border-slate-200 pt-4 space-y-3">
        <p className="font-semibold text-slate-800">Subtotal {money(subtotal)} before HST and delivery</p>

        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        {confirm ? (
          <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 space-y-3">
            {confirm.message && <p className="text-sm font-semibold text-amber-900">{confirm.message}</p>}
            <ul className="space-y-1">
              {confirm.warnings.map((w, i) => (
                <li key={i} className="text-sm text-amber-900 break-words">{w.text}</li>
              ))}
            </ul>
            <Button
              type="button"
              className="h-auto min-h-11 w-full whitespace-normal bg-amber-600 hover:bg-amber-700 text-white"
              onClick={() => create.mutate({ ...confirm.body, confirmed: true })}
            >
              {create.isPending && <Loader2 className="animate-spin" />}
              Yes, make the link at this price
            </Button>
          </div>
        ) : (
          <div>
            <Button
              type="button"
              className="h-12 w-full text-base bg-amber-600 hover:bg-amber-700 text-white"
              disabled={create.isPending || Boolean(missing)}
              onClick={submit}
            >
              {create.isPending && <Loader2 className="animate-spin" />}
              {create.isPending ? 'Making the link...' : 'Make the link'}
            </Button>
            {missing && <p className="mt-2 text-center text-sm text-slate-500">{missing}</p>}
          </div>
        )}
      </div>
    </fieldset>
  );
}

function SuccessPanel({ link, onReset }) {
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const firstName = String(link.customer_name || '').trim().split(/\s+/)[0];

  // The form was long: bring the finished link into view.
  useEffect(() => {
    panelRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, []);

  const copyLink = async () => {
    if (await copyText(link.url)) {
      toast.success('Link copied');
    } else {
      inputRef.current?.focus();
      inputRef.current?.select();
      toast.error('Could not copy. The link is selected, copy it by hand.');
    }
  };

  const copyMessage = async () => {
    const message = `Hi ${firstName}, here is your price from BBS Flooring, held to ${link.held_label}: ${link.url}`;
    if (await copyText(message)) toast.success('Message copied');
    else toast.error('Could not copy the message. Copy the link instead.');
  };

  return (
    <div ref={panelRef} className="scroll-mt-16 rounded-xl border border-green-200 bg-green-50 p-4 space-y-3">
      <p className="flex items-start gap-2 font-semibold text-green-900 break-words">
        <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
        <span className="min-w-0">Link ready for {link.customer_name}</span>
      </p>
      <Input ref={inputRef} readOnly aria-label="Price link" value={link.url} onFocus={(e) => e.target.select()} className={FIELD} />
      <Button type="button" className="h-14 w-full text-base bg-green-600 hover:bg-green-700 text-white" onClick={copyLink}>
        <Copy /> Copy link
      </Button>
      <Button type="button" variant="outline" className="h-11 w-full" onClick={copyMessage}>
        Copy a message
      </Button>
      <Button type="button" variant="ghost" className="h-11 w-full" onClick={onReset}>
        Make another
      </Button>
    </div>
  );
}

const STATE_BADGES = {
  open: { label: 'Open', className: 'bg-green-100 text-green-800 border-green-200' },
  ordered: { label: 'Ordered', className: 'bg-blue-100 text-blue-800 border-blue-200' },
  expired: { label: 'Ended', className: 'bg-slate-100 text-slate-700 border-slate-200' },
  cancelled: { label: 'Cancelled', className: 'bg-slate-100 text-slate-700 border-slate-200' },
};

function LinkCard({ link, onCancel, cancelling }) {
  const badge = STATE_BADGES[link.state] || STATE_BADGES.expired;
  const opened = Number(link.open_count) || 0;

  const copyLink = async () => {
    if (await copyText(link.url)) toast.success('Link copied');
    else window.prompt('Copy this link', link.url);
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-slate-800 min-w-0 break-words">{link.customer_name}</h3>
        <Badge variant="outline" className={`shrink-0 ${badge.className}`}>
          {badge.label}{link.state === 'ordered' && link.order_number ? ` ${link.order_number}` : ''}
        </Badge>
      </div>
      <ul className="space-y-1">
        {(link.lines || []).map((l, i) => (
          <li key={i} className="text-sm text-slate-700 break-words">
            {[l.product_name, l.variant_label].filter(Boolean).join(', ')}: {boxesWord(l.boxes)}, {num.format(Number(l.sqft) || 0)} sq ft at {money(l.price_per_sqft)}/sq ft
          </li>
        ))}
      </ul>
      <p className="text-sm font-semibold text-slate-800">Subtotal {money(link.subtotal)}</p>
      <p className="text-xs text-slate-500">
        Held to {link.held_label} · {opened ? `Opened ${opened} ${opened === 1 ? 'time' : 'times'}` : 'Not opened yet'}
        {link.created_via === 'chat' ? ' · Made by chat' : ''}
      </p>
      {link.note && <p className="text-sm text-slate-600 whitespace-pre-line break-words">{link.note}</p>}
      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="button" variant="outline" className="h-11" onClick={copyLink}>
          <Copy /> Copy link
        </Button>
        {link.state === 'open' && (
          <Button
            type="button"
            variant="outline"
            className="h-11 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
            disabled={cancelling}
            onClick={() => {
              if (window.confirm('Cancel this price link? The customer will no longer be able to use it.')) onCancel(link.id);
            }}
          >
            Cancel link
          </Button>
        )}
      </div>
    </div>
  );
}

export default function AdminPriceLinksClient() {
  const [created, setCreated] = useState(null);
  const queryClient = useQueryClient();

  const { data: links, isLoading, isError } = useQuery({
    queryKey: LIST_KEY,
    queryFn: async () => (await apiGet()).links || [],
  });

  const cancel = useMutation({
    mutationFn: (id) => apiPost({ action: 'cancel', id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: LIST_KEY });
      toast.success('Link cancelled');
    },
    onError: () => toast.error(TRY_AGAIN),
  });

  const sorted = [...(links || [])].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-slate-800">Price links</h1>
          <p className="text-slate-500 mt-1">Set a price for one customer. They open the link and check out at it. Nothing is sent to the customer: you send the link.</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 mb-8">
          <h2 className="font-bold text-slate-800 text-lg mb-4">New price link</h2>
          {created ? (
            <SuccessPanel link={created} onReset={() => setCreated(null)} />
          ) : (
            <LinkForm onCreated={setCreated} />
          )}
        </div>

        <h2 className="font-bold text-slate-800 text-lg mb-3">Recent links</h2>
        {isLoading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="w-8 h-8 animate-spin text-amber-500" aria-label="Loading" />
          </div>
        ) : (
          <div className="space-y-3">
            {isError && <p role="alert" className="text-sm text-red-600">Could not load the links. Refresh the page.</p>}
            {!isError && sorted.length === 0 && <p className="text-sm text-slate-500">No price links yet.</p>}
            {sorted.map((link) => (
              <LinkCard
                key={link.id}
                link={link}
                onCancel={cancel.mutate}
                cancelling={cancel.isPending && cancel.variables === link.id}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
