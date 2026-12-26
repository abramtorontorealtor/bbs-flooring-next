/**
 * The /planner floor picker, pure parts (no React, no storage): search, filters, one row per
 * collection, colour labels, spec line. Dec 26 2026.
 *
 * The picker used to list 918 single colours A to Z and stop at 40. It now lists collections
 * (lib/collection-groups.js, the category grids' own grouping) in the grids' Recommended order.
 *
 * PRICES: every function that needs a price takes `priceOf`, the planner's own unitPrice() (what
 * the room is charged). Never print groupByCollection's priceMin / minPrice here: they follow
 * another rule, and a picker price that differs from the room's line is the worst outcome.
 */
import { collectionKey, groupByCollection, priceSpread, getDiscountPct } from './collection-groups.js';

export const PAGE_SIZE = 24;

export const CATEGORY_LABELS = {
  engineered_hardwood: 'Engineered hardwood',
  solid_hardwood: 'Solid hardwood',
  vinyl: 'Vinyl',
  laminate: 'Laminate',
};

export const PICKER_CATEGORIES = [
  { value: 'all', label: 'All' },
  { value: 'engineered_hardwood', label: 'Engineered' },
  { value: 'vinyl', label: 'Vinyl' },
  { value: 'laminate', label: 'Laminate' },
  { value: 'solid_hardwood', label: 'Solid' },
];

// What a shopper types for a category (the DB value is 'engineered_hardwood').
const CATEGORY_WORDS = {
  engineered_hardwood: 'engineered hardwood',
  solid_hardwood: 'solid hardwood',
  vinyl: 'vinyl lvp',
  laminate: 'laminate',
};

const uniq = (list) => [...new Set(list.filter((x) => x != null && x !== ''))];
const isWood = (p) => p?.category === 'engineered_hardwood' || p?.category === 'solid_hardwood';

/** Lower case, 'gray' = 'grey'. Used on both sides of a search. */
export function normalizeText(text) {
  return String(text || '').toLowerCase().replace(/gray/g, 'grey');
}

/**
 * The colour's short name. `colour` is trusted only when the product's own name contains it:
 * the DB has a few that a spreadsheet broke ('Oct-61' for 6661-10) or copied from a neighbour.
 */
export function colourLabel(p) {
  const name = String(p?.name || '');
  const colour = String(p?.colour || '').trim();
  if (colour && name.toLowerCase().includes(colour.toLowerCase())) return colour;
  return name.split(/\s+[-–—]\s+/)[0].trim() || colour || String(p?.sku || '');
}

// ── Sizes ───────────────────────────────────────────────────────────────────
const FRACTIONS = { '¼': ' 1/4', '½': ' 1/2', '¾': ' 3/4' };

/** One size ('6 1/2"', '6-1/2"', '7½"', '9.4"', '182mm') in inches, or null when it is not one plain size. */
function inches(token) {
  const t = String(token).replace(/[¼½¾]/g, (c) => FRACTIONS[c]).trim();
  const mm = t.match(/^(\d+(?:\.\d+)?)\s*mm$/i);
  if (mm) return Math.round((parseFloat(mm[1]) / 25.4) * 10) / 10;
  const m = t.match(/^(?:(\d+(?:\.\d+)?)(?:[\s-]+(\d+)\/(\d+))?|(\d+)\/(\d+))\s*"$/);
  if (!m) return null;
  if (m[4]) return Number(m[4]) / Number(m[5]);
  return Number(m[1]) + (m[2] ? Number(m[2]) / Number(m[3]) : 0);
}

function formatInches(v) {
  const eighths = Math.round(v * 8);
  if (Math.abs(v * 8 - eighths) > 0.001) return `${Math.round(v * 100) / 100}"`;
  const whole = Math.floor(eighths / 8);
  let top = eighths % 8;
  let bottom = 8;
  while (top && top % 2 === 0) { top /= 2; bottom /= 2; }
  return `${[whole || null, top ? `${top}/${bottom}` : null].filter(Boolean).join(' ')}"`;
}

/** Plank width in inches from `dimensions`: the smallest plain size of 2" or more (the rest is thickness and length). */
export function plankWidth(p) {
  const sizes = String(p?.dimensions || '')
    .replace(/\([^)]*\)/g, ' ')
    .split(/\s*[x×]\s*/i)
    .map(inches)
    .filter((v) => v != null && v >= 2);
  return sizes.length ? Math.min(...sizes) : null;
}

/** Thickness as written, without the pad note in brackets: '6.5mm (5+1.5mm IXPE underpad)' = '6.5mm', '8.0mm' = '8mm'. */
function thicknessText(p) {
  return String(p?.thickness || '').replace(/\([^)]*\)/g, '').replace(/\.0+(?=\s*mm)/i, '').trim();
}
function thicknessValue(text) {
  const mm = text.match(/^(\d+(?:\.\d+)?)\s*mm$/i);
  return mm ? parseFloat(mm[1]) / 25.4 : inches(text);
}

/** 'A', 'A or B', 'A to C' (sorted), or null. */
function span(values, format = (v) => v) {
  if (!values.length) return null;
  if (values.length === 1) return format(values[0]);
  return `${format(values[0])} ${values.length === 2 ? 'or' : 'to'} ${format(values[values.length - 1])}`;
}

// 229mm and 230mm are the same plank to a shopper: widths a tenth of an inch apart count as one.
function widthsOf(colours) {
  return uniq(colours.map(plankWidth)).sort((a, b) => a - b)
    .filter((v, i, all) => i === 0 || v - all[i - 1] > 0.11);
}
function thicknessesOf(colours) {
  const all = uniq(colours.map(thicknessText));
  if (all.some((t) => thicknessValue(t) == null)) return all;
  return all.sort((a, b) => thicknessValue(a) - thicknessValue(b));
}
function speciesOf(colours) {
  return uniq(colours.filter(isWood).map((c) => String(c.species || '').trim()));
}

/** The one line a shopper chooses by. Only what the rows really have: 'Waterproof · 7mm thick · 7" wide'. */
export function specLine(colours) {
  const parts = [];
  const species = speciesOf(colours);
  if (species.length) parts.push(species.length <= 2 ? species.join(', ') : `${species.length} wood species`);
  const wet = colours.filter((c) => c.is_waterproof === true).length;
  if (wet) parts.push(wet === colours.length ? 'Waterproof' : `Waterproof on ${wet} of ${colours.length}`);
  const thick = span(thicknessesOf(colours));
  // '14mm (12+2mm IXPE underpad)': the number includes the pad, and the product's name says 12mm. Say so.
  const padded = colours.length > 0 && colours.every((c) => /\([^)]*pad[^)]*\)/i.test(c.thickness || ''));
  if (thick) parts.push(`${thick} thick${padded ? ' with underpad' : ''}`);
  const wide = span(widthsOf(colours), formatInches);
  if (wide) parts.push(`${wide} wide`);
  return parts.join(' · ');
}

/**
 * What must be said under a colour's name because it is NOT the same across the collection
 * (NAF Classic Hardwood has a Maple 'Natural' and a Walnut 'Natural'; Tosca Dawn comes in 3 widths).
 */
export function colourNote(p, colours) {
  const parts = [];
  if (speciesOf(colours).length > 1 && p.species) parts.push(p.species);
  if (widthsOf(colours).length > 1 && plankWidth(p) != null) parts.push(`${formatInches(plankWidth(p))} wide`);
  if (thicknessesOf(colours).length > 1 && thicknessText(p)) parts.push(`${thicknessText(p)} thick`);
  return parts.join(', ');
}

// ── Order, search, rows ─────────────────────────────────────────────────────
/** Recommended, as ProductsClient sorts it: one category = sort_score, all categories = sort_score_all. */
export function sortRecommended(products, cat = 'all') {
  const key = cat === 'all' ? 'sort_score_all' : 'sort_score';
  return [...products].sort((a, b) => (Number(b[key]) || 0) - (Number(a[key]) || 0));
}

/** A sale the way the picker has always flagged it: a sale price below the regular one. */
export function onSale(p) {
  return getDiscountPct(p) > 0 || (Number(p?.sale_price_per_sqft) > 0 && Number(p.sale_price_per_sqft) < Number(p.price_per_sqft));
}

/** Text each floor is searched by. Build once per product list. */
export function buildSearchIndex(products) {
  return (products || []).map((product) => ({
    product,
    key: collectionKey(product),
    text: normalizeText([
      product.name, product.brand, product.sku, product.subcategory, product.collection, colourLabel(product),
      product.species, CATEGORY_WORDS[product.category], product.is_waterproof === true ? 'waterproof' : '',
    ].filter(Boolean).join(' ')),
  }));
}

/**
 * The picker's list. Filter first, sort, THEN group (as lib/collection-groups.js asks), so a row's
 * photo is the first colour that matches.
 *
 * Returns { rows, counts, colourCount }:
 *   rows    one per brand + collection: `colours` match the search and filters, `others` are the
 *           rest of the collection (shown after them when the row is open), `total` = both
 *   counts  collections per category chip under the same search and filters
 */
export function buildPickerRows(index, { query = '', cat = 'all', waterproof = false, sale = false } = {}, priceOf) {
  const words = normalizeText(query).split(/\s+/).filter(Boolean);
  const matching = index.filter(({ product, text }) =>
    (!waterproof || product.is_waterproof === true) && (!sale || onSale(product)) && words.every((w) => text.includes(w)));

  const keysByCategory = { all: new Set() };
  for (const { product, key } of matching) {
    keysByCategory.all.add(key);
    (keysByCategory[product.category] ||= new Set()).add(key);
  }
  const counts = Object.fromEntries(PICKER_CATEGORIES.map((c) => [c.value, keysByCategory[c.value]?.size || 0]));

  const inCategory = matching.filter(({ product }) => cat === 'all' || product.category === cat).map((x) => x.product);
  const wholeCollection = new Map();
  for (const { product, key } of index) {
    if (!wholeCollection.has(key)) wholeCollection.set(key, []);
    wholeCollection.get(key).push(product);
  }

  const rows = groupByCollection(sortRecommended(inCategory, cat)).map((group) => {
    const { key, colours, hero } = group;
    const matched = new Set(colours.map((c) => c.id));
    const others = sortRecommended((wholeCollection.get(key) || []).filter((c) => !matched.has(c.id)), cat);
    const all = [...colours, ...others];
    const saleCount = colours.filter(onSale).length;
    return {
      key,
      name: hero.collection || hero.name,
      brand: hero.brand || '',
      category: hero.category,
      // A colour with no photo must not stand for the collection when another matching one has a photo.
      hero: hero.image_url ? hero : colours.find((c) => c.image_url) || hero,
      colours,
      others,
      total: all.length,
      ...priceSpread(colours, priceOf),
      tilePrices: priceSpread(all, priceOf).pricesVary,
      spec: specLine(colours),
      saleNote: !saleCount ? null : saleCount === colours.length ? 'Sale' : `Sale on ${saleCount} of ${colours.length} colours`,
      veneer: group.veneerChip || group.veneerNote,
      click: group.clickChip || group.clickNote,
    };
  });
  return { rows, counts, colourCount: inCategory.length };
}

/** Every pickable colour of each collection, Recommended order: Map(collectionKey -> products). */
export function colourMap(products) {
  const map = new Map();
  for (const p of sortRecommended(products || [], 'category')) {
    const key = collectionKey(p);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(p);
  }
  return map;
}

// ── Shortcuts ───────────────────────────────────────────────────────────────
/** Floors already picked in the plan's other rooms: [{ product, rooms: ['Living room', 'Hallway'] }]. */
export function floorsInOtherRooms(rooms, roomId, productById) {
  const byId = new Map();
  for (const r of rooms || []) {
    if (r.id === roomId || r.kind === 'stairs' || !r.productId) continue;
    const product = productById.get(r.productId);
    if (!product) continue;
    if (!byId.has(product.id)) byId.set(product.id, { product, rooms: [] });
    byId.get(product.id).rooms.push(r.name || 'another room');
  }
  return [...byId.values()];
}

/** Recently viewed product ids -> pickable floors, newest first, without the ones already offered. */
export function recentFloors(ids, productById, skipIds = []) {
  const skip = new Set(skipIds);
  return uniq(Array.isArray(ids) ? ids : []).map((id) => productById.get(id)).filter((p) => p && !skip.has(p.id));
}
