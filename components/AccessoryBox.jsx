'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, Package, ZoomIn } from 'lucide-react';
import { toast } from 'sonner';
import { DialogClose } from '@/components/ui/dialog';
import PhotoViewer from '@/components/PhotoViewer';
import { entities } from '@/lib/base44-compat';
import { UNDERPAD_CATALOG, TRIM_CATALOG, BASEBOARD_CATALOG } from '@/lib/accessoryCatalog';
// underpadMode + suggestQty moved to lib/installKit.js (Sep 11 2026) so the PDP
// InstallKit and this full box can never drift apart on gating or qty math.
import { underpadMode, suggestQty } from '@/lib/installKit';

// Ordered groups for display. Trim + baseboards are universal (every category).
// Underpad visibility is decided by needsUnderpad() below — it's never hard-hidden,
// just collapsed behind a toggle when the floor likely doesn't need it.
const GROUPS = [
  { key: 'trim',      title: 'Shoe Moulding & Quarter Round', note: 'Finishes the floor-to-wall gap. Sold per full piece.', items: Object.values(TRIM_CATALOG) },
  { key: 'baseboard', title: 'Baseboards',           note: 'Paint-grade MDF. Sold per full piece.',                items: Object.values(BASEBOARD_CATALOG) },
];

const UNDERPAD_ITEMS = Object.values(UNDERPAD_CATALOG);

export default function AccessoryBox({ product, sessionId: initialSessionId, onAccessoryAdded, floorSqft = null, padRecommended = false }) {
  const [quantities, setQuantities] = useState({});
  // padRecommended: the chosen OPTION is a click floor (Vidar White Oak 'Click System'), which
  // underpadMode cannot see from the product row alone.
  const padMode = padRecommended ? 'recommend' : underpadMode(product);
  const [showOptionalPad, setShowOptionalPad] = useState(false);
  // Lightbox: profiles matter (8 baseboard shapes, 6 doorstop profiles) — let the
  // customer tap the thumbnail to see the actual profile they're committing to.
  // { items, index }: the list it was tapped in, so a swipe goes to the next profile of that list.
  const [zoom, setZoom] = useState(null);
  const zoomItem = zoom?.items[zoom.index];

  const getSessionId = () => {
    let sid = initialSessionId || (typeof window !== 'undefined' && localStorage.getItem('bbs_session_id'));
    if (!sid) {
      sid = 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
      if (typeof window !== 'undefined') localStorage.setItem('bbs_session_id', sid);
    }
    return sid;
  };

  const setQty = (key, value) => {
    const qty = Math.max(0, parseInt(value) || 0);
    setQuantities(prev => ({ ...prev, [key]: qty }));
  };

  const handleAdd = async (item, qtyOverride = null) => {
    // qtyOverride lets the lightbox 'Add to Cart' pass an explicit qty without
    // waiting on the async setQty state update (stale-read guard).
    const qty = qtyOverride != null ? qtyOverride : (quantities[item.key] || 0);
    if (qty <= 0) { toast.error('Please enter a quantity greater than 0'); return; }
    const sid = getSessionId();
    const unitWord = item.unit === 'roll' ? 'Roll' : 'Piece';
    const data = {
      session_id: sid,
      item_type: 'accessory',
      // accessory_key isn't a real column — persist the key in sku so both the
      // cart render and the server billing resolver can find it in the catalog.
      transition_type: item.key,   // reused column: holds the accessory key
      sku: item.key,
      quantity: qty,
      transition_quantity: qty,    // mirror so cart qty stepper (shared shape) works
      product_name: `${item.label} (${item.unit === 'roll' ? item.coverage_sqft + ' sqft roll' : item.length_ft + 'ft'})`,
      parent_product_id: product.product_id || product.id,
      parent_product_name: product.product_name || product.name,
      image_url: item.image,
      line_total: Math.round(item.price * qty * 100) / 100,
    };
    try {
      await entities.CartItem.create(data);
      toast.success(`Added ${qty}× ${item.label}`);
      setQuantities(prev => ({ ...prev, [item.key]: 0 }));
      window.dispatchEvent(new Event('cartUpdated'));
      if (onAccessoryAdded) onAccessoryAdded();
    } catch (error) {
      toast.error('Failed to add accessory');
      console.error(error);
    }
  };

  const renderItemRow = (item, index, items) => {
    const suggested = suggestQty(item, floorSqft);
    const effectiveQty = (quantities[item.key] != null && quantities[item.key] > 0)
      ? quantities[item.key]
      : 0;
    return (
    <div key={item.key} className={`grid grid-cols-[auto_1fr] sm:flex items-center gap-3 rounded-card p-2.5 border ${item.recommended ? 'bg-band border-second' : 'bg-page border-line'}`}>
      <button
        type="button"
        onClick={() => setZoom({ items, index })}
        className="relative w-12 h-12 rounded overflow-hidden bg-band flex-shrink-0 group focus:outline-none focus:ring-2 focus:ring-ink"
        aria-label={`View ${item.label} profile`}
      >
        <img src={item.image} alt={item.label} className="w-12 h-12 object-cover" loading="lazy" />
        <span className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/30 transition-colors">
          <ZoomIn className="w-4 h-4 text-page opacity-0 group-hover:opacity-100 transition-opacity" />
        </span>
      </button>
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-ink text-sm leading-tight flex items-center gap-1.5 flex-wrap">
          {item.label}
          {item.recommended && <span className="text-xs font-bold text-good bg-band px-1.5 py-0.5 rounded-full">BEST VALUE</span>}
        </div>
        <div className="text-xs text-second leading-tight mt-0.5">{item.blurb}</div>
        <div className="text-xs font-bold text-link mt-0.5">C${item.price.toFixed(2)}/{item.unit}</div>
      </div>
      <div className="col-span-2 flex flex-wrap sm:flex-col items-end gap-1 flex-shrink-0">
        <div className="flex items-center gap-1.5">
          <Input type="number" min="0" value={quantities[item.key] ?? ''} onChange={(e) => setQty(item.key, e.target.value)} placeholder={suggested > 0 ? String(suggested) : 'Qty'} className="w-14 text-center h-11 text-base" />
          <Button onClick={() => handleAdd(item)} disabled={effectiveQty <= 0} size="sm" className="border-button border-ink bg-page hover:bg-band h-11 w-11 p-0 text-ink" aria-label={`Add ${item.label}`}>
            <Plus className="w-4 h-4" />
          </Button>
        </div>
        {suggested > 0 && (quantities[item.key] == null || quantities[item.key] === 0) && (
          <button
            type="button"
            onClick={() => setQty(item.key, suggested)}
            className="min-h-tap text-xs font-semibold text-link hover:text-link hover:underline leading-none whitespace-nowrap"
          >
            {item.unit === 'roll'
              ? `Use ${suggested} for your ${floorSqft} sqft →`
              : `~${suggested} for your perimeter →`}
          </button>
        )}
      </div>
    </div>
    );
  };

  return (
   <>
    <Card className="border-0 shadow-none rounded-info bg-band">
      <CardHeader className="p-4 pb-3">
        <CardTitle className="text-lg flex items-center gap-2">
          <Package className="w-5 h-5 text-link" />
          Finish the Job — Add Accessories
        </CardTitle>
        <p className="text-sm text-second mt-1">
          Underlay, quarter round, and baseboards to complete your install. Priced per full piece or roll.
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* ── Underlay — recommended (expanded) vs optional (collapsed toggle) ── */}
        {padMode === 'recommend' && (
          <div>
            <div className="mb-2">
              <h4 className="text-sm font-bold text-ink">Underlay <span className="text-xs font-semibold text-good">· Recommended for this floor</span></h4>
              <p className="text-xs text-second">This floating floor needs underlay. Sold per full roll — pick one tier.</p>
            </div>
            <div className="space-y-2">{UNDERPAD_ITEMS.map(renderItemRow)}</div>
          </div>
        )}
        {padMode === 'optional' && (
          <div>
            {!showOptionalPad ? (
              <button type="button" onClick={() => setShowOptionalPad(true)} className="min-h-tap text-sm font-semibold text-link hover:text-link underline">
                + Need underlay? This floor usually has pad attached — add a roll anyway
              </button>
            ) : (
              <div>
                <div className="mb-2">
                  <h4 className="text-sm font-bold text-ink">Underlay</h4>
                  <p className="text-xs text-second">Most of these floors are pre-padded, so underlay usually isn&apos;t needed. Add a roll only if your subfloor calls for it.</p>
                </div>
                <div className="space-y-2">{UNDERPAD_ITEMS.map(renderItemRow)}</div>
              </div>
            )}
          </div>
        )}

        {GROUPS.map(group => (
          <div key={group.key}>
            <div className="mb-2">
              <h4 className="text-sm font-bold text-ink">{group.title}</h4>
              <p className="text-xs text-second">{group.note}</p>
            </div>
            <div className="space-y-2">{group.items.map(renderItemRow)}</div>
          </div>
        ))}

        {/* Backlink to the full accessories page (internal-linking + attach discovery) */}
        <a href="/flooring-accessories" className="block text-center min-h-tap text-sm font-semibold text-link hover:text-link underline pt-1">
          See all flooring accessories &amp; underlay guide →
        </a>
      </CardContent>
    </Card>

    {/* Profile lightbox — tap any accessory thumbnail to see the actual profile. */}
    {zoomItem && (
      <PhotoViewer
        photos={zoom.items.map((item) => ({ url: item.image, alt: item.label }))}
        index={zoom.index}
        onIndexChange={(index) => setZoom((z) => ({ ...z, index }))}
        onClose={() => setZoom(null)}
        details={(
          <div className="p-4">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="font-bold text-ink">{zoomItem.label}</h4>
              {zoomItem.recommended && <span className="text-xs font-bold text-good bg-band px-1.5 py-0.5 rounded-full">BEST VALUE</span>}
            </div>
            {zoomItem.blurb && <p className="text-sm text-second mt-1">{zoomItem.blurb}</p>}
            <div className="flex items-center justify-between mt-3">
              <span className="text-sm font-bold text-link">C${zoomItem.price.toFixed(2)}/{zoomItem.unit}</span>
              <DialogClose asChild>
                <Button
                  onClick={() => { const q = Math.max(1, quantities[zoomItem.key] || suggestQty(zoomItem, floorSqft) || 1); handleAdd(zoomItem, q); }}
                  size="sm"
                  className="bg-ink hover:bg-second text-page min-h-tap"
                >
                  <Plus className="w-4 h-4 mr-1" /> Add to Cart
                </Button>
              </DialogClose>
            </div>
          </div>
        )}
      />
    )}
   </>
  );
}
