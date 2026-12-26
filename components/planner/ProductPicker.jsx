'use client';

// ─────────────────────────────────────────────────────────────────────────────
// FLOOR PICKER (Dec 26 2026): full screen on a phone, a centred window from sm up.
// One row per collection, colours inside, everything reachable by tapping. Grouping, search,
// order and spec text live in lib/planner-picker.js; every price comes from `priceOf`.
//
// Stays mounted while closed, so the search text, chip, filters and scroll place survive
// closing and reopening ("Change" keeps the shopper's place). The page owns `open` and the
// phone's Back button (components/PlannerClient.jsx).
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ChevronDown, Search, X } from 'lucide-react';
import { collectionKey, formatPrice } from '@/lib/collection-groups';
import {
  CATEGORY_LABELS, PAGE_SIZE, PICKER_CATEGORIES, buildPickerRows, buildSearchIndex, colourLabel, floorsInOtherRooms, onSale, recentFloors,
} from '@/lib/planner-picker';
import ColourTile, { FloorPhoto } from './ColourTile';
import SameFloorButton from './SameFloorButton';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function priceText(row) {
  return row.pricesVary ? `${formatPrice(row.priceMin)} to ${formatPrice(row.priceMax)}` : formatPrice(row.priceMin);
}

function Pill({ on, onClick, children }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className="group/pill flex h-11 items-center focus:outline-none">
      <span className={`whitespace-nowrap rounded-full border px-2 py-1.5 text-[13px] font-semibold leading-5 tracking-tight transition-colors min-[390px]:px-2.5 sm:px-3.5 sm:tracking-normal group-focus-visible/pill:ring-2 group-focus-visible/pill:ring-amber-500 ${
        on ? 'border-amber-600 bg-amber-600 text-slate-900' : 'border-slate-300 bg-white text-slate-700 group-hover/pill:border-amber-400'
      }`}>
        {children}
      </span>
    </button>
  );
}

function CollectionRow({ row, open, currentId, priceOf, onToggle, onPick, searching }) {
  const single = row.total === 1;
  const panelId = `colours-${row.colours[0].id}`;
  const picked = [...row.colours, ...row.others].find((c) => c.id === currentId);
  const all = open ? [...row.colours, ...row.others] : null;
  const mixedSale = !!all && all.some(onSale) && !all.every(onSale); // tag the sale colours only when some are not
  const tile = (c) => (
    <ColourTile key={c.id} product={c} colours={all} priceOf={priceOf} showPrice={row.tilePrices}
      showSale={mixedSale} selected={c.id === currentId} onPick={onPick} />
  );
  const countText = single ? `1 colour: ${colourLabel(row.hero)}`
    : row.others.length ? `${row.colours.length} of ${row.total} colours match`
    : `${row.total} colours`;

  return (
    <li data-collection-row={row.key} className={open ? 'bg-amber-50/60' : ''}>
      <button
        type="button"
        onClick={(e) => (single ? onPick(row.colours[0]) : onToggle(row.key, e.currentTarget.parentElement))}
        aria-expanded={single ? undefined : open}
        aria-controls={single || !open ? undefined : panelId}
        className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset [@media(hover:hover)]:hover:bg-amber-50 focus-visible:ring-amber-500"
      >
        <span className="relative block h-[76px] w-[76px] shrink-0 min-[390px]:h-[84px] min-[390px]:w-[84px] overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200">
          <FloorPhoto src={row.hero.image_url} />
        </span>
        <span className="min-w-0 flex-1">
          <span data-collection-name className="block break-words text-sm font-bold leading-snug tracking-tight text-slate-900 min-[390px]:text-[15px] min-[390px]:tracking-normal">{row.name}</span>
          <span className="block text-xs leading-snug text-slate-600">{[row.brand, CATEGORY_LABELS[row.category]].filter(Boolean).join(' · ')}</span>
          {row.spec && <span className="mt-0.5 block text-xs leading-snug text-slate-700">
              {/* each part stays whole, so a size never breaks across two lines */}
              {row.spec.split(' · ').map((part, i, all) => <span key={part} className="mr-1 inline-block">{part}{i < all.length - 1 ? ' ·' : ''}</span>)}
            </span>}
          {(row.saleNote || row.veneer || row.click || picked) && (
            <span className="mt-1 flex flex-wrap gap-1 text-xs font-bold leading-4">
              {picked && <span className="rounded bg-amber-600 px-1.5 py-0.5 text-slate-900">Picked: {colourLabel(picked)}</span>}
              {row.saleNote && <span className="rounded bg-red-600 px-1.5 py-0.5 text-white">{row.saleNote}</span>}
              {row.veneer && <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-900">{row.veneer}</span>}
              {row.click && <span className="rounded bg-sky-100 px-1.5 py-0.5 text-sky-900">{row.click}</span>}
            </span>
          )}
          <span className="mt-1 flex flex-wrap items-baseline gap-x-3">
            <span data-row-price className="text-sm font-bold text-slate-900">{priceText(row)}<span className="text-xs font-normal text-slate-600"> /sqft</span></span>
            <span data-row-count className="text-[13px] font-semibold text-amber-800">{countText}</span>
          </span>
        </span>
        {!single && <ChevronDown aria-hidden="true" className={`mt-8 h-5 w-5 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />}
      </button>
      {open && !single && (
        <div id={panelId} role="group" aria-label={`${row.name} colours`} className="px-3 pb-4">
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">{row.colours.map(tile)}</div>
          {row.others.length > 0 && (
            <>
              <p className="mb-1 mt-3 px-1 text-xs font-semibold text-slate-700">{searching ? 'Other colours in this collection' : 'Colours outside your filter'}</p>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">{row.others.map(tile)}</div>
            </>
          )}
        </div>
      )}
    </li>
  );
}

export default function ProductPicker({ open, onClose, returnFocusId, room, rooms, products, productById, recentIds, loading, error, priceOf, onPick }) {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('all');
  const [waterproof, setWaterproof] = useState(false);
  const [sale, setSale] = useState(false);
  const [openKey, setOpenKey] = useState(undefined); // undefined = the shopper has not opened or closed one
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [wasOpen, setWasOpen] = useState(false);

  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const placeRef = useRef(0); // scroll place kept while closed
  const anchorRef = useRef(null);

  const currentId = room?.productId || null;
  const currentKey = useMemo(() => {
    const p = currentId ? productById.get(currentId) : null;
    return p ? collectionKey(p) : null;
  }, [currentId, productById]);

  const index = useMemo(() => buildSearchIndex(products), [products]);
  const { rows, counts, colourCount } = useMemo(
    () => buildPickerRows(index, { query, cat, waterproof, sale }, priceOf),
    [index, query, cat, waterproof, sale, priceOf],
  );

  // Opening on a room that has a floor: show that collection, open. The search and filters stay
  // unless they hide it (the floor came from a shortcut or another room), then they are cleared.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open && currentKey) {
      let at = rows.findIndex((r) => r.key === currentKey);
      if (at < 0) {
        setQuery(''); setCat('all'); setWaterproof(false); setSale(false);
        at = buildPickerRows(index, {}, priceOf).rows.findIndex((r) => r.key === currentKey);
      }
      setOpenKey(currentKey);
      setVisible((v) => Math.max(v, Math.ceil((at + 1) / PAGE_SIZE) * PAGE_SIZE));
    }
  }

  const narrowed = (change) => { // a new search or filter starts at the top of a new list
    change();
    setOpenKey(undefined);
    setVisible(PAGE_SIZE);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  };
  const clearFilters = () => narrowed(() => { setCat('all'); setWaterproof(false); setSale(false); });
  const clearSearch = () => { narrowed(() => setQuery('')); inputRef.current?.focus({ preventScroll: true }); };

  const searching = query.trim().length > 0;
  const filtered = cat !== 'all' || waterproof || sale;
  const effectiveOpen = openKey === undefined && searching && rows.length === 1 ? rows[0].key : openKey;
  const shown = rows.slice(0, visible);
  const left = rows.length - shown.length;

  const shortcuts = !searching && !filtered;
  const sameFloors = shortcuts && room ? floorsInOtherRooms(rooms, room.id, productById) : [];
  const recents = shortcuts ? recentFloors(recentIds, productById, sameFloors.map((s) => s.product.id)) : [];

  const toggle = useCallback((key, li) => {
    anchorRef.current = { li, top: li.getBoundingClientRect().top };
    setOpenKey(effectiveOpen === key ? null : key);
  }, [effectiveOpen]);

  // Opening one collection closes the one above it: hold the tapped row still, and when its
  // colours would open below the screen, bring the row to the top.
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const box = scrollRef.current;
    anchorRef.current = null;
    if (!anchor || !box || !anchor.li.isConnected) return;
    box.scrollTop += anchor.li.getBoundingClientRect().top - anchor.top;
    const panel = anchor.li.querySelector('[role="group"]');
    if (!panel) return;
    const boxRect = box.getBoundingClientRect();
    if (panel.getBoundingClientRect().top + 150 > boxRect.bottom) {
      box.scrollTo({ top: box.scrollTop + anchor.li.getBoundingClientRect().top - boxRect.top, behavior: 'smooth' });
    }
  }, [openKey]);

  // Focus lands in the search box without the phone keyboard covering half the list: the keyboard
  // is held back (inputmode none) until the shopper taps the box.
  const onOpenAutoFocus = (e) => {
    e.preventDefault();
    const box = scrollRef.current;
    if (box) {
      const li = currentKey ? [...box.querySelectorAll('[data-collection-row]')].find((el) => el.dataset.collectionRow === currentKey) : null;
      box.scrollTop = li ? li.getBoundingClientRect().top - box.getBoundingClientRect().top : placeRef.current;
    }
    const input = inputRef.current;
    if (input && window.matchMedia('(pointer: coarse)').matches) input.setAttribute('inputmode', 'none');
    input?.focus({ preventScroll: true });
  };
  const onInputTap = (e) => {
    const input = e.currentTarget;
    if (input.getAttribute('inputmode') !== 'none') return;
    input.setAttribute('inputmode', 'search');
    input.blur();
    input.focus({ preventScroll: true });
  };
  const onListTouch = () => { // scrolling the results puts the keyboard away
    const input = inputRef.current;
    if (input && document.activeElement === input && input.getAttribute('inputmode') !== 'none') input.blur();
  };

  const pick = (via) => (product) => onPick(product, via);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[70] bg-black/60" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={(e) => { e.preventDefault(); if (returnFocusId) document.getElementById(returnFocusId)?.focus({ preventScroll: true }); }}
          data-floor-picker
          className="fixed inset-0 z-[70] flex h-[100dvh] flex-col bg-white focus:outline-none sm:inset-auto sm:left-1/2 sm:top-1/2 sm:h-[88dvh] sm:w-[calc(100vw-3rem)] sm:max-w-3xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:overflow-hidden sm:rounded-2xl sm:shadow-2xl"
        >
          <div className="shrink-0 border-b border-slate-200 px-4 pb-1 pt-[max(0.25rem,env(safe-area-inset-top))]">
            <div className="flex items-center justify-between gap-3">
              <DialogPrimitive.Title className="min-w-0 break-words text-base font-bold leading-tight text-slate-900">
                Pick a floor for {room?.name?.trim() || 'this room'}
              </DialogPrimitive.Title>
              <DialogPrimitive.Close className="-mr-2 flex h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
                <X className="h-5 w-5" aria-hidden="true" /> Close
              </DialogPrimitive.Close>
            </div>
            <div className="relative mt-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                value={query}
                onClick={onInputTap}
                onChange={(e) => { const v = e.target.value; narrowed(() => setQuery(v)); }}
                placeholder="Colour, brand or SKU"
                aria-label="Search floors by colour, collection, brand or SKU"
                className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-12 text-base text-slate-900 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200 [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button type="button" onClick={clearSearch} aria-label="Clear search" className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-x-1 sm:gap-x-2" role="group" aria-label="Floor type and filters">
              {PICKER_CATEGORIES.map((c) => (
                <Pill key={c.value} on={cat === c.value} onClick={() => narrowed(() => setCat(c.value))}>
                  {c.label} <span data-chip-count={c.value} className="font-normal">{counts[c.value]}</span>
                </Pill>
              ))}
              <Pill on={waterproof} onClick={() => narrowed(() => setWaterproof(!waterproof))}>Waterproof</Pill>
              <Pill on={sale} onClick={() => narrowed(() => setSale(!sale))}>On sale</Pill>
            </div>
          </div>

          <div ref={scrollRef} data-picker-scroll onTouchMove={onListTouch} onScroll={(e) => { placeRef.current = e.currentTarget.scrollTop; }}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[max(1rem,env(safe-area-inset-bottom))] [overflow-anchor:none]">
            {loading && <p className="p-4 text-sm text-slate-600">Loading floors…</p>}
            {error && <p className="p-4 text-sm text-red-700">Couldn&apos;t load products. Please refresh and try again.</p>}

            {!loading && !error && (
              <>
                {sameFloors.length > 0 && (
                  <div className="space-y-2 px-4 pt-3">
                    {sameFloors.map((s) => <SameFloorButton key={s.product.id} product={s.product} rooms={s.rooms} priceOf={priceOf} onPick={pick('same_as_room')} />)}
                  </div>
                )}
                {recents.length > 0 && (
                  <div className="pt-3" data-recent-floors>
                    <p className="px-4 text-xs font-bold text-slate-700">Recently viewed</p>
                    <div className="mt-1 flex items-start gap-1.5 overflow-x-auto px-3 pb-2 pt-1">
                      {recents.map((p) => (
                        <ColourTile key={p.id} product={p} colours={[p]} priceOf={priceOf} showPrice showSale selected={p.id === currentId}
                          onPick={pick('recent')} className="w-24 shrink-0" />
                      ))}
                    </div>
                  </div>
                )}

                {rows.length === 0 ? (
                  <div className="p-4">
                    <p className="text-sm text-slate-700">{searching ? `No floors match "${query.trim()}".` : 'No floors match these filters.'}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {searching && <button type="button" onClick={clearSearch} className="h-11 rounded-xl border border-amber-600 px-4 text-sm font-bold text-amber-800 hover:bg-amber-50">Clear search</button>}
                      {filtered && <button type="button" onClick={clearFilters} className="h-11 rounded-xl border border-slate-300 px-4 text-sm font-bold text-slate-700 hover:bg-slate-50">Clear filters</button>}
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="px-4 pb-1 pt-3 text-xs text-slate-600" aria-live="polite" data-result-count>
                      {plural(rows.length, 'collection', 'collections')}, {plural(colourCount, 'colour', 'colours')}
                    </p>
                    <ul className="divide-y divide-slate-200 border-y border-slate-200">
                      {shown.map((row) => (
                        <CollectionRow key={row.key} row={row} open={effectiveOpen === row.key} currentId={currentId} priceOf={priceOf}
                          onToggle={toggle} onPick={pick(searching ? 'search' : 'collection')} searching={searching} />
                      ))}
                    </ul>
                    {left > 0 && (
                      <div className="p-4">
                        <button type="button" onClick={() => setVisible((v) => v + PAGE_SIZE)}
                          className="h-12 w-full rounded-xl border-2 border-amber-600 bg-white text-sm font-bold text-amber-800 transition-colors hover:bg-amber-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
                          Show more ({left} left)
                        </button>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
