/**
 * Engineered hardwood veneer: the ONE rule every surface reads (grid cards, filter,
 * product page, compare table, schema, .md routes). Pure, server-safe, no React.
 *
 * Abram, Dec 17 + 18 2026:
 *  - Shoppers hunting 3mm or thicker will not settle for less, so a floor that has it
 *    says so: chip on the card and the product page, on 3mm+ floors ONLY.
 *  - Everything else is "Under 3mm": a filter option and a spec line. Never a card
 *    chip, never the thickness number.
 *  - A blank wear_layer counts as under 3mm (a maker that does not advertise the
 *    veneer is not selling a 3mm one). No guessing from spec sheets.
 *  - Applies to category 'engineered_hardwood' only. Solid hardwood, vinyl and
 *    laminate keep their own wear-layer handling.
 *  - The DB value is never changed (the sales team reads the real number).
 *
 * Abram, Dec 22 2026: 'all current and future 3mm veneer hardwoods have this 3mm+ tag on
 * the swatch.' Every swatch of a 3mm+ colour carries the tag, on every swatch surface
 * (product page colour strip, grid card colour strip, same-colour rows), whether or not
 * the rest of its collection is 3mm+. swatchVeneer() below is the one test. A new
 * product needs nothing but its wear_layer (or a wear_layer on its options).
 */

export const VENEER_3PLUS_LABEL = '3mm or thicker';
export const VENEER_UNDER_LABEL = 'Under 3mm';
/** Sidebar filter options, in display order. Values are also the ?wearLayer= URL values. */
export const VENEER_FILTER_OPTIONS = [VENEER_3PLUS_LABEL, VENEER_UNDER_LABEL];

export const VENEER_CHIP = '3mm+ veneer';
export const VENEER_CHIP_OPTION = '3mm+ veneer option';
/** The tag on a colour swatch. Short on purpose: a swatch is 36 to 96 px wide. */
export const VENEER_SWATCH_TAG = '3mm+';

export function isEngineered(product) {
  return product?.category === 'engineered_hardwood';
}

/** First number in a wear_layer string ("3mm Top Layer" = 3, "1.2 mm" = 1.2). Blank or no digits = null. */
export function veneerMm(wearLayer) {
  if (wearLayer == null) return null;
  const m = String(wearLayer).match(/(\d+(?:\.\d+)?)/);
  if (!m) return null;
  const mm = parseFloat(m[1]);
  return Number.isFinite(mm) ? mm : null;
}

/** true = 3mm or thicker. Blank counts as under 3mm. */
export function is3mmPlus(wearLayer) {
  const mm = veneerMm(wearLayer);
  return mm != null && mm >= 3;
}

/**
 * Class of a colour from the wear_layer of its options, for products whose options carry
 * one (Impressive variants_json). Returns 'all' | 'some' | 'none'; null when there are no
 * options. NOT used for Vidar: its live options (variants_json) carry no wear_layer and
 * 126 of its 195 old option rows are archived and do not match the live SKUs (checked
 * Dec 18 2026), so a Vidar colour reads from its own wear_layer like every other brand.
 */
export function veneerMixFromOptions(wearLayers) {
  const list = Array.isArray(wearLayers) ? wearLayers : [];
  if (!list.length) return null;
  const plus = list.filter(is3mmPlus).length;
  if (plus === 0) return 'none';
  return plus === list.length ? 'all' : 'some';
}

/**
 * How much of this product is 3mm or thicker:
 *  'all'  = every option, 'some' = at least one option (a 3mm choice exists), 'none' = under 3mm.
 * null = not engineered hardwood (no veneer claim of either kind).
 * `veneer_mix` is an optional override a caller attaches when it has read the options
 * (withOptionVeneer: the product page's colour strip does). Grid card queries do not
 * select variants_json, so a card reads the product's own wear_layer.
 */
export function veneerMix(product) {
  if (!isEngineered(product)) return null;
  const attached = product.veneer_mix;
  if (attached === 'all' || attached === 'some' || attached === 'none') return attached;
  return is3mmPlus(product.wear_layer) ? 'all' : 'none';
}

/**
 * Swatch tag test for ONE colour: 'all' (the colour is 3mm or thicker), 'some' (it has a
 * 3mm or thicker option), or null = no tag. Engineered hardwood only.
 */
export function swatchVeneer(product) {
  const mix = veneerMix(product);
  return mix === 'all' || mix === 'some' ? mix : null;
}

/**
 * Server-side: read the wear_layer of a row's options (variants_json) into veneer_mix and
 * drop variants_json, so a list of colours can carry the option-level answer to the
 * browser without the option payload. Options that carry no wear_layer (Vidar) leave the
 * row to its own wear_layer. Rows without variants_json come back unchanged.
 */
export function withOptionVeneer(row) {
  if (!row || !('variants_json' in row)) return row;
  const { variants_json: raw, ...rest } = row;
  let options = [];
  try { options = Array.isArray(raw) ? raw : JSON.parse(raw || '[]') || []; } catch { options = []; }
  const layers = (Array.isArray(options) ? options : [])
    .map((o) => o?.wear_layer)
    .filter((w) => w != null && String(w).trim() !== '');
  if (!isEngineered(rest) || !layers.length) return rest;
  return { ...rest, veneer_mix: veneerMixFromOptions(layers) };
}

/** Card / product-page chip for ONE product: text, or null when there is nothing to claim. */
export function veneerChip(product) {
  const mix = veneerMix(product);
  if (mix === 'all') return VENEER_CHIP;
  if (mix === 'some') return VENEER_CHIP_OPTION;
  return null;
}

/**
 * Chip for a collection card (one card = many colours).
 *  veneerChip: short text for the card's pill row when EVERY colour has 3mm+ (or a 3mm+ option), else null
 *  veneerNote: "3mm+ veneer on N of M colours" when only part of the collection has it, else null
 *  veneer3Plus / veneerCount: N and M (engineered colours only)
 */
export function groupVeneer(colours) {
  const mixes = (colours || []).map(veneerMix).filter((m) => m != null);
  const veneerCount = mixes.length;
  const veneer3Plus = mixes.filter((m) => m !== 'none').length;
  let chip = null;
  let note = null;
  if (veneer3Plus > 0 && veneer3Plus === veneerCount) {
    chip = mixes.every((m) => m === 'all') ? VENEER_CHIP : VENEER_CHIP_OPTION;
  } else if (veneer3Plus > 0) {
    note = `${VENEER_CHIP} on ${veneer3Plus} of ${veneerCount} colours`;
  }
  return { veneerChip: chip, veneerNote: note, veneer3Plus, veneerCount };
}

/**
 * Filter buckets this product belongs to. A colour with both kinds of option sits in
 * both lists (both exist). Not engineered = no bucket.
 */
export function veneerFilterBuckets(product) {
  const mix = veneerMix(product);
  if (mix == null) return [];
  if (mix === 'all') return [VENEER_3PLUS_LABEL];
  if (mix === 'some') return [VENEER_3PLUS_LABEL, VENEER_UNDER_LABEL];
  return [VENEER_UNDER_LABEL];
}

/**
 * What a spec table / compare row / .md page prints for the wear layer.
 *  engineered, 3mm or thicker: the real value ("3mm", "4mm")
 *  engineered, anything else (incl. blank): "Under 3mm", never the number
 *  other categories: the stored value unchanged, or null when blank
 */
export function veneerSpecValue(category, wearLayer) {
  const raw = wearLayer == null ? '' : String(wearLayer).trim();
  if (category !== 'engineered_hardwood') return raw || null;
  return is3mmPlus(raw) ? raw : VENEER_UNDER_LABEL;
}

/** GA4 param for select_item on a card: '3plus' | 'option' | 'mixed' | 'none'. */
export function veneerEventValue(chip, note) {
  if (chip === VENEER_CHIP) return '3plus';
  if (chip === VENEER_CHIP_OPTION) return 'option';
  return note ? 'mixed' : 'none';
}
