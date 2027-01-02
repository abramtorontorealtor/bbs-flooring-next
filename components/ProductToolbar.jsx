'use client';

import React, { useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Search, SlidersHorizontal, Grid3X3, LayoutList, X } from 'lucide-react';

const SORT_OPTIONS = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'price_low', label: 'Price ↑' },
  { value: 'price_high', label: 'Price ↓' },
  { value: 'newest', label: 'Newest' },
  { value: 'name', label: 'A-Z' },
];

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Below sm: two rows (search + Filters, Sort + count), 97px with the rule = what GridFallback reserves.
// From sm up: the chips. Both are in the HTML and CSS shows one, so the server and the browser agree.
export default function ProductToolbar({
  filters,
  onFilterChange,
  onSortChange,
  filterSheetOpen,
  onFilterSheetOpenChange,
  FilterSidebar,
  activeFilterCount = 0,
  resultCount = 0,
  collectionCount = 0,
  phoneCount = { collections: collectionCount, colours: resultCount }, // + note: words after the colours; phones only
  viewMode = 'grid',
  onViewModeChange,
  onSearchSubmit,
}) {
  const handleSearchChange = (e) => {
    onFilterChange({ ...filters, search: e.target.value });
  };

  // Enter on an empty flooring result set -> let the parent try accessories.
  const handleSearchKeyDown = (e) => {
    if (e.key !== 'Enter' || !onSearchSubmit) return;
    const q = (filters.search || '').trim();
    if (resultCount === 0 && q) {
      e.preventDefault();
      onSearchSubmit(q);
    }
  };

  const clearSearch = () => {
    onFilterChange({ ...filters, search: '' });
  };

  // "Show N results": a tick in the drawer can leave the page scrolled to its very top, where no
  // floor is on screen. Closing with this button lands on the filter row with the results under it.
  const gridTopRef = useRef(null);
  const showResults = () => {
    requestAnimationFrame(() => gridTopRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' }));
  };

  const [sortOpen, setSortOpen] = useState(false);
  const { collections, colours, note } = phoneCount;
  const countLines = collections > 0 && collections < colours
    ? [plural(collections, 'collection'), [plural(colours, 'colour'), note].filter(Boolean).join(' ')]
    : [plural(colours, colours < 2 ? 'result' : 'product')];

  return (
    <>
    <div ref={gridTopRef} aria-hidden="true" className="scroll-mt-[var(--header-h)]" />
    <div className="sticky top-[var(--header-h)] z-40 mb-2 border-b border-line bg-page py-0.5 text-ink sm:py-1 xl:flex xl:items-center xl:gap-3">
      {/* Row 1: Search + View toggle + Filter button (below lg) */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {/* Search */}
        <div className="relative flex-1 min-w-0">
          <Input
            type="text"
            placeholder="Search flooring…"
            value={filters.search}
            onChange={handleSearchChange}
            onKeyDown={handleSearchKeyDown}
            className={`h-tap rounded-button border-line bg-page pl-9 text-body text-ink placeholder:text-second focus-visible:ring-ink md:text-note ${filters.search ? 'pr-11' : 'pr-2'}`}
          />
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-second" />
          {filters.search && (
            <button
              aria-label="Clear search"
              onClick={clearSearch}
              className="absolute right-0 top-0 grid h-tap w-tap place-items-center text-second hover:text-ink"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* View toggle — desktop only */}
        {onViewModeChange && (
          <div className="hidden sm:flex items-center rounded-button overflow-hidden">
            <button
              onClick={() => onViewModeChange('grid')}
              className={`grid h-tap w-tap place-items-center transition-colors ${viewMode === 'grid' ? 'bg-band text-ink' : 'text-second hover:text-ink'}`}
              aria-label="Grid view"
            >
              <Grid3X3 className="w-4 h-4" />
            </button>
            <button
              onClick={() => onViewModeChange('list')}
              className={`grid h-tap w-tap place-items-center transition-colors ${viewMode === 'list' ? 'bg-band text-ink' : 'text-second hover:text-ink'}`}
              aria-label="List view"
            >
              <LayoutList className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Result count — desktop */}
        <span className="hidden md:block text-label text-second whitespace-nowrap tabular-nums">
          {collectionCount > 0 && collectionCount < resultCount
            ? `${collectionCount} collections · ${resultCount} colours`
            : `${resultCount} products`}
        </span>

        {/* Result count — sm to md; a phone has it in row 2 */}
        <span className="hidden max-w-24 shrink-0 text-center text-label text-second tabular-nums sm:block md:hidden">
          {collectionCount > 0 && collectionCount < resultCount ? `${collectionCount} · ${resultCount} colours` : resultCount}
        </span>

        {/* Filter button — mobile */}
        <Sheet open={filterSheetOpen} onOpenChange={onFilterSheetOpenChange}>
          <SheetTrigger asChild className="lg:hidden">
            <Button kind="text" aria-label="Filters" className="relative w-24 shrink-0 rounded-button bg-band !text-ink max-sm:gap-1.5 sm:w-auto sm:px-3">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-card bg-ink text-label font-bold text-page">
                  {activeFilterCount}
                </span>
              )}
            </Button>
          </SheetTrigger>
          {/* Title row and "Show N results" stay put, only the filters between them scroll. */}
          <SheetContent side="left" hideClose aria-describedby={undefined} className="w-80 max-w-full sm:w-[360px] bg-page text-ink p-0 flex flex-col gap-0">
            <div className="flex-shrink-0 h-14 border-b border-line pl-5 pr-1.5 flex items-center justify-between">
              <SheetTitle className="text-card-title font-bold text-ink">Filters</SheetTitle>
              <SheetClose aria-label="Close filters" className="w-11 h-11 flex items-center justify-center rounded-card text-ink hover:bg-band">
                <X className="w-5 h-5" />
              </SheetClose>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4">
              {/* Called, not rendered as a component: it is a new function on every render, so as a
                  component React rebuilt it after each tick and the opened sections snapped shut. */}
              {FilterSidebar && FilterSidebar()}
            </div>
            <div className="flex-shrink-0 border-t border-line bg-page px-5 pt-3 safe-bottom">
              <p className="mb-2 text-center text-label font-medium text-second tabular-nums sm:hidden">{countLines.join(' · ')}</p>
              <SheetClose asChild onClick={showResults}>
                <Button kind="main" className="w-full tabular-nums">
                  Show {resultCount} {resultCount === 1 ? 'result' : 'results'}
                </Button>
              </SheetClose>
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {/* Row 2, phone: one Sort control + the count in words */}
      <div className="mt-1 grid grid-cols-[174px_minmax(0,1fr)] gap-2 sm:hidden">
        <Select value={filters.sortBy} onValueChange={onSortChange} onOpenChange={setSortOpen}>
          <SelectTrigger
            aria-label="Sort"
            className="h-auto min-h-tap flex-wrap justify-start gap-x-1 !rounded-button border-line bg-page px-1.5 py-0 font-semibold text-ink shadow-none focus:ring-0 focus-visible:ring-1 focus-visible:ring-ink [&>span]:line-clamp-none [&>svg]:ml-auto [&>svg]:size-3.5"
          >
            <span className="text-label font-medium text-second">Sort:</span>
            {/* The label as a child: on its own Radix fills it in only after hydration. */}
            <SelectValue>{(SORT_OPTIONS.find((opt) => opt.value === filters.sortBy) || SORT_OPTIONS[0]).label}</SelectValue>
          </SelectTrigger>
          <SelectContent className="max-h-[min(24rem,var(--radix-select-content-available-height))] w-[220px] !rounded-button border-line bg-page text-ink shadow-panel">
            {SORT_OPTIONS.map((opt) => (
              <SelectItem
                key={opt.value}
                value={opt.value}
                className="min-h-tap !rounded-card pl-3 pr-9 font-semibold focus:bg-band focus:text-ink focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ink data-[state=checked]:bg-band [&>span:first-child]:right-3"
              >
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {/* While the list is open Radix takes touch off the whole page, and Safari sends no click for a tap on
            nothing: the list stayed open. This layer catches the tap; Radix then closes the list itself. */}
        {sortOpen && <div aria-hidden="true" className="pointer-events-auto fixed inset-0" onClick={() => {}} />}
        <div className="self-center text-right text-label font-medium text-second tabular-nums">
          {countLines.map((line) => <span key={line} className="block">{line}</span>)}
        </div>
      </div>

      {/* Row 2, from sm: Sort chips — inline, scrollable */}
      <div className="hidden items-center gap-1 overflow-x-auto scrollbar-none sm:flex">
        <span className="text-label text-second font-medium whitespace-nowrap mr-0.5">Sort:</span>
        {SORT_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            onClick={() => onSortChange(opt.value)}
            className={`min-h-tap min-w-tap shrink-0 whitespace-nowrap rounded-button px-2 text-label font-semibold transition-colors ${
              filters.sortBy === opt.value
                ? 'bg-ink text-page'
                : 'text-second hover:bg-band'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
    </>
  );
}
