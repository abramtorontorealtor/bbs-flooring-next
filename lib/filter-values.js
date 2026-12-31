/**
 * What the grid filters mean by a value: the ONE rule CategoryFilterGrid and ProductsClient
 * both read (options, counts, matching, pills, page address). Pure, no React.
 *
 * Abram, Dec 30 2026: '8.0mm and 8mm = the same thing'. The database rows keep the supplier's
 * spelling; the filter shows one box per value and matches every spelling of it.
 *
 *  1. sameValue()    spellings that are plainly one value read as the more common spelling.
 *                    Only those. '6.55mm' is not '6.5mm', '20mil (0.5mm)' is not '20mil', and
 *                    'AB' / 'Select' on their own stay as written.
 *  2. belongsInList() a value typed into the wrong column (a wear layer in the grade column) is
 *                    not offered as a choice. The product stays in the grid.
 *  3. plankWidth()   the width in inches, from the size a row prints. No width column exists.
 */

// ── 1. Same value, one spelling ──
const GRADE_SPELLINGS = {
  'AB (Select & Better)': 'Select & Better (AB)',
  'ABCD (Character)': 'Character (ABCD)',
};

const SPELLING_RULES = {
  // '8.0mm' = '8mm'
  thickness: (v) => v.replace(/^(\d+)\.0+mm$/, '$1mm'),
  // '20 mil' = '20mil', '3mm Top Layer' = '3mm'
  wear_layer: (v) => v.replace(/^(\d+) mil$/, '$1mil').replace(/^(\d+(?:\.\d+)?mm) Top Layer$/, '$1'),
  grade: (v) => GRADE_SPELLINGS[v] || v,
};

/** The one spelling the filter uses for a stored value. `column` is the products column. */
export function sameValue(column, value) {
  const rule = SPELLING_RULES[column];
  return rule && typeof value === 'string' ? rule(value) : value;
}

/** A list of chosen values (page address, saved choice) in the filter's spelling, each once. */
export function sameValues(column, values) {
  return Array.isArray(values) ? [...new Set(values.map((v) => sameValue(column, v)))] : values;
}

const SELECTION_COLUMNS = { thicknesses: 'thickness', wearLayers: 'wear_layer', grades: 'grade' };

/** The grid's filter state with every old spelling read as the one the boxes use. */
export function cleanSelection(filters) {
  const out = { ...filters };
  for (const [key, column] of Object.entries(SELECTION_COLUMNS)) {
    if (key in out) out[key] = sameValues(column, out[key]);
  }
  return out;
}

const ADDRESS_COLUMNS = { thickness: 'thickness', wearLayer: 'wear_layer', grade: 'grade' };

/**
 * The page address with every old spelling read as the one the boxes use. The grids compare
 * against this before they rewrite the address: '?thickness=8.0mm' already says '8mm', so
 * arriving on an old link does not start a navigation. The next real change writes '8mm'.
 */
export function cleanSearch(searchParams) {
  const out = new URLSearchParams(searchParams.toString());
  for (const [param, column] of Object.entries(ADDRESS_COLUMNS)) {
    const value = out.get(param);
    if (value) out.set(param, sameValues(column, value.split(',')).join(','));
  }
  return out.toString();
}

/** Does this product carry one of the chosen values (in any spelling)? */
export function matchesValue(product, column, chosen) {
  return chosen.includes(sameValue(column, product[column]));
}

// ── 2. Values that sit in the wrong column ──
const WRONG_LIST = {
  // '0.5mm', '12mil', '20 mil', 'AC4', 'Commercial' are wear, not a hardwood grade
  grade: /^(?:\d+(?:\.\d+)?\s*(?:mm|mil)\b.*|AC\d|Commercial)$/i,
  wear_layer: /^(?:AC\d|Commercial)$/i,
  species: /^LVT$/i,
};

/** false = never offered as a choice in this column's list. */
export function belongsInList(column, value) {
  return !WRONG_LIST[column]?.test(value);
}

/** Checkbox options for one column: one per value, count = every spelling of it, A to Z. */
export function filterOptionsFor(products, column) {
  const counts = {};
  products.forEach((p) => {
    const v = sameValue(column, p[column]);
    if (v && belongsInList(column, v)) counts[v] = (counts[v] || 0) + 1;
  });
  return Object.entries(counts)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([value, count]) => ({ value, label: value, count }));
}

// ── 3. Width ──
export const WIDTH_BUCKETS = [
  { value: 'narrow', label: 'Narrow (< 5")', test: (w) => w < 5 },
  { value: 'standard', label: 'Standard (5–7")', test: (w) => w >= 5 && w <= 7 },
  { value: 'wide', label: 'Wide Plank (7"+)', test: (w) => w > 7 },
];

const FRACTIONS = { '¼': ' 1/4', '½': ' 1/2', '¾': ' 3/4' };
// One size: 6 1/2" | 7-1/2" | 3/4" | 7.68" | 5-inch | 182mm. The fraction forms come first, so
// the 4 of 3/4" is never read as four inches.
const SIZE = /(\d+)[\s-]+(\d+)\/(\d+)\s*(?:"|-?inch\b)|(\d+)\/(\d+)\s*(?:"|-?inch\b)|(\d+(?:\.\d+)?)\s*(?:"|-?inch\b)|(\d+(?:\.\d+)?)\s*mm\b/gi;

/** Every size printed in a text: { inches, metric }. Notes in brackets are left out. */
function sizesIn(text) {
  const clean = String(text || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[¼½¾]/g, (c) => FRACTIONS[c])
    .replace(/[”″]/g, '"');
  return [...clean.matchAll(SIZE)].map((m) => {
    if (m[1]) return { inches: Number(m[1]) + Number(m[2]) / Number(m[3]), metric: false };
    if (m[4]) return { inches: Number(m[4]) / Number(m[5]), metric: false };
    if (m[6]) return { inches: Number(m[6]), metric: false };
    // To a tenth of an inch, as the planner prints it: 178mm is a 7" plank, not a 7.008" one.
    return { inches: Math.round((Number(m[7]) / 25.4) * 10) / 10, metric: true };
  });
}

/** Of the sizes a floor prints, the width is the smallest one of 2" or more: below that is thickness, above it length. */
function widthIn(sizes) {
  return sizes.filter((s) => s.inches >= 2).reduce((min, s) => (!min || s.inches < min.inches ? s : min), null);
}

/**
 * Plank width in inches, or null when the row does not print one. The size line decides; the
 * name speaks when that line has no width, or has it in mm only ('5-inch' over 125mm).
 */
export function plankWidth(product) {
  const fromSize = widthIn(sizesIn(product?.dimensions));
  if (fromSize && !fromSize.metric) return fromSize.inches;
  const fromName = widthIn(sizesIn(product?.name).filter((s) => !s.metric));
  return (fromName || fromSize)?.inches ?? null;
}

/** 'narrow' | 'standard' | 'wide', or null when the width is not printed. */
export function widthBucket(product) {
  const w = plankWidth(product);
  return w == null ? null : WIDTH_BUCKETS.find((b) => b.test(w)).value;
}
