'use client';

import React, { useRef } from 'react';
import { Input } from '@/components/ui/input';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Search, SlidersHorizontal, Grid3X3, LayoutList, X } from 'lucide-react';

const SORT_OPTIONS = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'price_low', label: 'Price ↑' },
  { value: 'price_high', label: 'Price ↓' },
  { value: 'newest', label: 'Newest' },
  { value: 'name', label: 'A-Z' },
];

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

  return (
    <>
    <div ref={gridTopRef} aria-hidden="true" className="scroll-mt-[var(--header-h)]" />
    <div className="sticky top-[var(--header-h)] z-40 bg-white/95 backdrop-blur-md py-1.5 sm:py-2.5 border-b border-slate-200 mb-3 sm:mb-4">
      {/* Row 1: Search + View toggle + Filter button (mobile) */}
      <div className="flex gap-2 items-center px-1">
        {/* Search */}
        <div className="relative flex-1 min-w-0">
          <Input
            type="text"
            placeholder="Search flooring…"
            value={filters.search}
            onChange={handleSearchChange}
            onKeyDown={handleSearchKeyDown}
            className="pl-8 pr-8 h-9 text-sm rounded-lg border-slate-200 focus:border-amber-400 focus:ring-amber-400/20"
          />
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
          {filters.search && (
            <button
              onClick={clearSearch}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* View toggle — desktop only */}
        {onViewModeChange && (
          <div className="hidden sm:flex items-center border border-slate-200 rounded-lg overflow-hidden">
            <button
              onClick={() => onViewModeChange('grid')}
              className={`p-1.5 transition-colors ${viewMode === 'grid' ? 'bg-slate-100 text-slate-800' : 'text-slate-400 hover:text-slate-600'}`}
              aria-label="Grid view"
            >
              <Grid3X3 className="w-4 h-4" />
            </button>
            <button
              onClick={() => onViewModeChange('list')}
              className={`p-1.5 transition-colors ${viewMode === 'list' ? 'bg-slate-100 text-slate-800' : 'text-slate-400 hover:text-slate-600'}`}
              aria-label="List view"
            >
              <LayoutList className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Result count — desktop */}
        <span className="hidden md:block text-xs text-slate-500 whitespace-nowrap tabular-nums">
          {collectionCount > 0 && collectionCount < resultCount
            ? `${collectionCount} collections · ${resultCount} colours`
            : `${resultCount} products`}
        </span>

        {/* Filter button — mobile */}
        <Sheet open={filterSheetOpen} onOpenChange={onFilterSheetOpenChange}>
          <SheetTrigger asChild className="lg:hidden">
            <Button variant="outline" size="sm" className="gap-1.5 h-9 flex-shrink-0 relative">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Filters</span>
              {activeFilterCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 w-4.5 h-4.5 bg-amber-500 text-slate-900 text-[10px] font-bold rounded-full flex items-center justify-center min-w-[18px] h-[18px]">
                  {activeFilterCount}
                </span>
              )}
            </Button>
          </SheetTrigger>
          {/* Title row and "Show N results" stay put, only the filters between them scroll. */}
          <SheetContent side="left" hideClose aria-describedby={undefined} className="w-[320px] sm:w-[360px] p-0 flex flex-col gap-0">
            <div className="flex-shrink-0 h-14 border-b border-slate-100 pl-5 pr-1.5 flex items-center justify-between">
              <SheetTitle className="text-lg font-bold text-slate-800">Filters</SheetTitle>
              <SheetClose aria-label="Close filters" className="w-11 h-11 flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100">
                <X className="w-5 h-5" />
              </SheetClose>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4">
              {/* Called, not rendered as a component: it is a new function on every render, so as a
                  component React rebuilt it after each tick and the opened sections snapped shut. */}
              {FilterSidebar && FilterSidebar()}
            </div>
            <div className="flex-shrink-0 border-t border-slate-200 bg-white px-5 pt-3 safe-bottom">
              <SheetClose onClick={showResults} className="w-full h-12 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-900 text-base font-bold tabular-nums">
                Show {resultCount} {resultCount === 1 ? 'result' : 'results'}
              </SheetClose>
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {/* Row 2: Sort chips — inline, scrollable */}
      <div className="flex gap-1 sm:gap-1.5 items-center mt-1.5 sm:mt-2 px-1 overflow-x-auto scrollbar-none">
        <span className="text-[11px] text-slate-400 font-medium whitespace-nowrap mr-0.5">Sort:</span>
        {SORT_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            onClick={() => onSortChange(opt.value)}
            className={`whitespace-nowrap text-xs px-2.5 py-1 rounded-full transition-all duration-150 font-medium ${
              filters.sortBy === opt.value
                ? 'bg-slate-800 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {opt.label}
          </button>
        ))}

        {/* Mobile result count */}
        <span className="md:hidden text-[11px] text-slate-400 ml-auto whitespace-nowrap tabular-nums">
          {collectionCount > 0 && collectionCount < resultCount ? `${collectionCount} · ${resultCount} colours` : resultCount}
        </span>
      </div>
    </div>
    </>
  );
}
