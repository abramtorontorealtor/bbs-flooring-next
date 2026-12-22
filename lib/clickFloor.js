/**
 * Click floors: the ONE test every surface reads (product page chip, grid card pill,
 * install kit, cart add-ons). Pure, server-safe, no React.
 *
 * Abram, Dec 22 2026:
 *  - 'We should put a click tag on click engineered. So people know.'
 *  - 'When people buy click engineered or laminate (click) underpad should be an easy
 *    accessible add-on.'
 *
 * Where click lives in the data (checked Dec 22 2026): `products` has no install column.
 * Every click engineered colour says Click in its NAME (28 colours: NAF White Oak Click,
 * NAF Designer 7 1/2" Click, Northernest Click System, Tosca Magic); some also say it in
 * `collection`, `dimensions` or an 'Installation: Click' line in `specifications`. Vidar
 * White Oak carries it on an OPTION (variants_json pattern 'Click System').
 * `product_description` / `product_details` are NOT read: they say things like 'never
 * click-lock' and 'the wider click floors in our lineup'.
 *
 * A floor the data does not call click gets no tag. No guessing from thickness: Simba
 * 1/2", 3/5" and 5/8" engineered say nothing either way (asked Abram Dec 22 2026).
 * A new click product needs nothing but Click in its name or collection.
 */

export const CLICK_CHIP = 'Click install';
export const CLICK_CHIP_OPTION = 'Click install option';

const CLICK_WORD = /\bclick\b/i;
const INSTALL_CLICK = /install[a-z]*\s*:\s*click/i;

function isEngineered(product) {
  return product?.category === 'engineered_hardwood';
}

/** true when ONE option (a variants_json entry or an option row) is a click option. */
export function optionIsClick(option) {
  if (!option) return false;
  return CLICK_WORD.test(`${option.pattern || ''} ${option.label || ''} ${option.name || ''} ${option.variant_group_name || ''}`);
}

/**
 * Engineered hardwood only: 'all' (the colour is a click floor), 'some' (it has a click
 * option), or null. `click_mix` is an optional override a caller attaches when it has read
 * the options (withOptionClick below).
 */
export function clickMix(product) {
  if (!isEngineered(product)) return null;
  const attached = product.click_mix;
  if (attached === 'all' || attached === 'some') return attached;
  const hay = `${product.name || ''} ${product.collection || ''} ${product.dimensions || ''}`;
  if (CLICK_WORD.test(hay) || INSTALL_CLICK.test(product.specifications || '')) return 'all';
  return null;
}

/** The engineered colour itself is a click floor (not just one of its options). */
export function isClickEngineered(product) {
  return clickMix(product) === 'all';
}

/** Card / product-page chip for ONE engineered product: text, or null. */
export function clickChip(product) {
  const mix = clickMix(product);
  if (mix === 'all') return CLICK_CHIP;
  if (mix === 'some') return CLICK_CHIP_OPTION;
  return null;
}

/**
 * Chip for a collection card (one card = many colours): the chip only when EVERY engineered
 * colour on the card is click (or has a click option); a note when only part of it is
 * (NAF Designer: 7 of 21 colours are the 7 1/2" Click).
 */
export function groupClick(colours) {
  const eng = (colours || []).filter(isEngineered);
  const mixes = eng.map(clickMix);
  const n = mixes.filter(Boolean).length;
  let chip = null;
  let note = null;
  if (n > 0 && n === eng.length) chip = mixes.every((m) => m === 'all') ? CLICK_CHIP : CLICK_CHIP_OPTION;
  else if (n > 0) note = `${CLICK_CHIP} on ${n} of ${eng.length} colours`;
  return { clickChip: chip, clickNote: note, clickCount: n };
}

/**
 * Server-side: read a row's options (variants_json) into click_mix WITHOUT dropping
 * variants_json (lib/veneer withOptionVeneer drops it, so call this one first).
 */
export function withOptionClick(row) {
  if (!row || !isEngineered(row) || !('variants_json' in row)) return row;
  let options = [];
  try { options = Array.isArray(row.variants_json) ? row.variants_json : JSON.parse(row.variants_json || '[]') || []; } catch { options = []; }
  if (!Array.isArray(options) || !options.length) return row;
  const n = options.filter(optionIsClick).length;
  if (!n) return row;
  return { ...row, click_mix: n === options.length ? 'all' : 'some' };
}

/**
 * Underpad test: does this floor float on underpad? Laminate always (every laminate we
 * sell is a click floor); engineered only when the colour itself is click. Whether a
 * laminate already carries its own pad stays with lib/installKit underpadMode().
 */
export function floatsOnUnderpad(product) {
  const category = (product?.category || '').toLowerCase();
  if (category === 'laminate') return true;
  return isClickEngineered(product);
}

/**
 * Cart rows carry only the product name. Click engineered = 'engineered' + the word
 * Click in the name (true for all 28 click colours). For a Vidar 'Click System' OPTION the
 * caller adds the row's variant_label to the text (components/CartFloorAddons.jsx).
 */
export function cartNameIsClickEngineered(name) {
  const n = String(name || '');
  return /engineered/i.test(n) && CLICK_WORD.test(n);
}
