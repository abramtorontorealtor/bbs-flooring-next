'use client';
// "Often needed with this floor": the one-tap adds under each floor line in the cart
// (PDP redraw screen b, Dec 2026). One place per floor, one tap per row. It replaces the
// TransitionPieces box and the CompleteInstallStrip that used to sit in the cart.
//
// PRICING: every trim row is priced from lib/accessoryCatalog.js, the list the order route
// bills against. Cart rows are built by kitLineToCartItem() (lib/installKit.js), so the qty
// steppers in the cart and priceAccessoryLine() on the server work unchanged.
// The '10% extra for cuts' row adds whole boxes to the floor line itself (no new row).
import React, { useMemo, useState } from 'react';
import { entities } from '@/lib/base44-compat';
import { toast } from 'sonner';
import { track } from '@/lib/track';
import { kitLineToCartItem } from '@/lib/installKit';
import { cartNameIsClickEngineered } from '@/lib/clickFloor';
import { TRANSITION_CATALOG, TRIM_CATALOG, BASEBOARD_CATALOG, UNDERPAD_CATALOG } from '@/lib/accessoryCatalog';

const money = (n) => `C$${Number(n).toFixed(2)}`;

// What '10% extra for cuts' does to a floor line: whole boxes that bring the order to the
// typed sq ft + 10%. Whole boxes never land on 10% exactly, so 9% over counts as covered:
// 215 sq ft at 19.61 a box is 11 boxes, the tap makes it 12 (235.3 sq ft), not 13.
// null when the boxes already carry the spare, when the line has no price, or when a counted
// lot does not have the boxes. newSqft is the sq ft the stepper will show after the tap.
export function cutExtra(item, lotLeft) {
  const spb = Number(item.sqft_per_box) || 20;
  const need = Number(item.sqft_needed) || 0;
  const boxes = Number(item.boxes_required) || 0;
  const unit = Number(item.price_per_sqft) || 0;
  if (!need || !boxes || !unit) return null;
  const short = need * 1.09 - boxes * spb;
  if (short <= 0) return null;
  const extraBoxes = Math.ceil(short / spb);
  const newSqft = Math.floor((boxes + extraBoxes) * spb + 1e-6);
  if (Math.ceil(newSqft / spb) !== boxes + extraBoxes) return null;
  if (lotLeft && boxes + extraBoxes > lotLeft) return null;
  return { newSqft, extraBoxes, price: extraBoxes * spb * unit };
}

// Ordered trim rows for one floor line. The cart row only carries the product name, so the
// floor type is read from it (same read the cart used before).
function picksFor(item) {
  const n = (item.product_name || '').toLowerCase();
  const lam = n.includes('laminate');
  const floating = lam || n.includes('vinyl');
  const trans = (key, sub) => ({ kind: 'transition', key, ...TRANSITION_CATALOG[key], qty: 1, name: `${TRANSITION_CATALOG[key].label}, 8 ft`, sub: `${money(TRANSITION_CATALOG[key].price)} each${sub ? ` · ${sub}` : ''}` });
  const acc = (row, name, sub) => ({ kind: 'accessory', ...row, qty: 1, name, sub });
  const out = [];
  // Underpad leads for bare laminate and for click engineered (Abram, Dec 22 2026).
  if ((lam && !/14\s*mm|ixpe|attached|underpad|underlay/.test(n)) || cartNameIsClickEngineered(`${n} ${item.variant_label || ''}`)) {
    const pad = UNDERPAD_CATALOG.underpad_3_black;
    const rolls = Math.max(1, Math.ceil((Number(item.actual_sqft) || 0) / (pad.coverage_sqft || 1)));
    out.push({ kind: 'accessory', ...pad, qty: rolls, name: pad.label, sub: `${rolls} ${rolls === 1 ? 'roll' : 'rolls'} for this floor · ${money(pad.price * rolls)}` });
  }
  if (floating) {
    out.push(trans('t_moulding', 'matches this floor'));
    out.push(trans('reducer', 'matches this floor'));
  }
  const shoe = TRIM_CATALOG.shoe_d02;
  out.push(acc(shoe, 'Shoe moulding, 10 ft', `${money(shoe.price)} each · covers the gap at the wall`));
  if (floating) out.push(trans('stair_nosing', 'matches this floor'));
  const bb = BASEBOARD_CATALOG.bb_b05;
  out.push(acc(bb, 'Colonial baseboard 5 in, 10 ft', `${money(bb.price)} each`));
  return out;
}

export default function CartFloorAddons({ item, cartItems, sessionId, lotLeft, cutPrev, busy, onCutAdd, onCutUndo, onAdded }) {
  const [busyKey, setBusyKey] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const parentId = item.product_id || item.id;

  const picks = useMemo(() => {
    const have = new Set();
    (cartItems || []).forEach((i) => {
      if (i.item_type === 'transition' && i.parent_product_id === parentId) have.add(`t:${i.transition_type}`);
      if (i.item_type === 'accessory') have.add(`a:${i.sku || i.transition_type}`);
    });
    return picksFor(item).filter((p) => !have.has(`${p.kind === 'transition' ? 't' : 'a'}:${p.key}`));
  }, [item, cartItems, parentId]);

  const cut = cutPrev == null ? cutExtra(item, lotLeft) : null;
  if (!cut && cutPrev == null && picks.length === 0) return null;

  const send = (addon, qty, price) => {
    track('cart_addon_add', { product_id: item.product_id, product_name: item.product_name, meta: { addon, qty, price: Math.round(price * 100) / 100 } });
    if (typeof window !== 'undefined' && window.gtag) window.gtag('event', 'cart_addon_add', { addon, value: Math.round(price * 100) / 100, currency: 'CAD' });
  };

  const addPick = async (p) => {
    if (busyKey) return;
    setBusyKey(p.key);
    try {
      await entities.CartItem.create(kitLineToCartItem(p, p.qty, item, sessionId));
      window.dispatchEvent(new Event('cartUpdated'));
      toast.success(`Added ${p.label}`);
      send(p.key, p.qty, p.price * p.qty);
      if (onAdded) onAdded();
    } catch (err) {
      toast.error('Could not add it. Please try again.');
      console.error(err);
    } finally {
      setBusyKey(null);
    }
  };

  const shown = showAll ? picks : picks.slice(0, 3);
  const rowCls = 'flex items-center gap-2 border-t border-line py-1.5';
  const nameCls = 'text-note font-semibold text-ink';
  const subCls = 'block text-label text-second';
  const btnCls = 'ml-auto inline-flex min-h-tap shrink-0 items-center justify-center whitespace-nowrap rounded-button border-button border-ink bg-page px-3 text-note font-bold text-ink transition-colors hover:bg-band disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';
  // Each button is read out with the name of its own row: both are already on the page.
  const ids = (key) => ({ name: `addon-${item.id}-${key}-name`, btn: `addon-${item.id}-${key}-btn` });
  const named = (key) => ({ id: ids(key).btn, 'aria-labelledby': `${ids(key).btn} ${ids(key).name}` });

  return (
    <div className="mt-1.5 rounded-info bg-band px-3 text-ink" data-cart-addons>
      <div className="pb-2 pt-3 text-label font-bold uppercase tracking-wide text-second">Often needed with this floor</div>
      {cut && (
        <div className={rowCls} data-addon="extra_10">
          <div className="min-w-0">
            <span id={ids('extra_10').name} className={nameCls}>10% extra for cuts</span>
            <small className={subCls}>+{cut.extraBoxes} {cut.extraBoxes === 1 ? 'box' : 'boxes'} · {money(cut.price)}</small>
          </div>
          <button type="button" {...named('extra_10')} className={btnCls} disabled={busy} onClick={() => { send('extra_10', cut.extraBoxes, cut.price); onCutAdd(cut); }}>+ Add</button>
        </div>
      )}
      {cutPrev != null && (
        <div className={rowCls} data-addon="extra_10_added">
          <div className="min-w-0">
            <span id={ids('extra_10_added').name} className="text-note font-semibold text-good">✓ 10% extra for cuts added</span>
            <small className={subCls}>Was {cutPrev} sq ft before the extra</small>
          </div>
          <button type="button" {...named('extra_10_added')} className={btnCls} disabled={busy} onClick={onCutUndo}>Undo</button>
        </div>
      )}
      {shown.map((p) => (
        <div key={`${p.kind}-${p.key}`} className={rowCls} data-addon={p.key}>
          <div className="min-w-0">
            <span id={ids(p.key).name} className={nameCls}>{p.name}</span>
            <small className={subCls}>{p.sub}</small>
          </div>
          <button type="button" {...named(p.key)} className={btnCls} disabled={busyKey === p.key} onClick={() => addPick(p)}>{busyKey === p.key ? 'Adding' : '+ Add'}</button>
        </div>
      ))}
      {!showAll && picks.length > 3 && (
        <button type="button" onClick={() => setShowAll(true)} className="flex min-h-tap w-full items-center border-t border-line text-left text-note font-semibold text-link underline-offset-4 hover:underline" data-addon-more>
          Show {picks.length - 3} more
        </button>
      )}
    </div>
  );
}
