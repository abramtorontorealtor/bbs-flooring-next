/**
 * What the grid filters mean by a value: the ONE rule CategoryFilterGrid and ProductsClient
 * both read (options, counts, matching, pills, page address). Pure, no React.
 *
 * Abram, Dec 30 2026: '8.0mm and 8mm = the same thing'. The database rows keep the supplier's
 * spelling; the filter shows one box per value and matches every spelling of it.
 *
 *  1. sameValue()    spellings that are plainly one value read as one box. The owner's calls, Jan 1
 *                    2027, are in the tables below; 'Select' is not 'Select & Better (AB)', 'ABC' is
 *                    not 'Select (ABC)', and species and finishes are never merged.
 *  2. belongsInList() a value typed into the wrong column (a wear layer in the grade column) is
 *                    not offered as a choice. The product stays in the grid.
 *  3. plankWidth()   the width in inches, from the size a row prints. No width column exists.
 */

// ── 1. Same value, one spelling ──
const SELECT_AND_BETTER = 'Select & Better (AB)';
const CHARACTER = 'Character (ABCD)';
const GRADE_SPELLINGS = {
  'ab (select & better)': SELECT_AND_BETTER, 'select & better': SELECT_AND_BETTER, ab: SELECT_AND_BETTER,
  'abcd (character)': CHARACTER, character: CHARACTER,
};
// Not a rounding rule: 6.55mm is Simba Galaxy only, and every one of its names says 6.5mm.
const THICKNESS_SPELLINGS = { '6.55mm': '6.5mm' };

const SPELLING_RULES = {
  // '8.0mm' = '8mm', and a note is a note: '8mm (6+2mm IXPE underpad)' = '8mm'
  thickness: (v) => {
    const mm = v.replace(/^(\d+(?:\.\d+)?)\s*mm(?:\s*\(.*\))?$/i, (_, size) => `${Number(size)}mm`);
    return THICKNESS_SPELLINGS[mm] || mm;
  },
  // '20 mil' = '20mil', '20mil (0.5mm)' goes by its mil, '3mm Top Layer' = '3mm'
  wear_layer: (v) => {
    const mil = /^(\d+)\s*mil$/i.exec(v) || (/\dmm\b/i.test(v) && /(\d+)\s*mil\b/i.exec(v));
    return mil ? `${mil[1]}mil` : v.replace(/^(\d+(?:\.\d+)?)\s*mm(?: Top Layer)?$/i, '$1mm');
  },
  grade: (v) => GRADE_SPELLINGS[v.toLowerCase()] || v,
};

/** The one spelling the filter uses for a stored value. `column` is the products column. */
export function sameValue(column, value) {
  const rule = SPELLING_RULES[column];
  return rule && typeof value === 'string' ? rule(value.trim()) : value;
}

// A vinyl wear layer given in mm belongs to the mil box it is within half a mil of: 0.5mm = 19.7 =
// 20mil, 0.3mm = 12mil, 0.55mm = 22mil, 0.7mm = 28mil. These are the mil sizes the catalogue sells;
// any other mil box a page has counts too. 1mm or more is near none of them.
const MIL_BOXES = [12, 20, 22, 28];
const milBoxes = (values) => [...MIL_BOXES, ...values.map((v) => Number(/^(\d+)mil$/.exec(v)?.[1])).filter(Boolean)];
const HARDWOOD = ['engineered_hardwood', 'solid_hardwood'];

/** The box a product sits in for one column. On hardwood the wear layer is the veneer: it never joins a mil box. */
function boxOf(product, column, mils) {
  const value = sameValue(column, product[column]);
  const mm = column === 'wear_layer' && !HARDWOOD.includes(product.category) && /^(\d+(?:\.\d+)?)mm$/.exec(value)?.[1];
  const mil = mm && mils.find((m) => Math.abs(mm * 39.37 - m) <= 0.5);
  return mil ? `${mil}mil` : value;
}
const pageMils = (products, column) => (column === 'wear_layer' ? milBoxes(products.map((p) => sameValue(column, p[column]))) : []);

// Which products column each list of the filter state, and each parameter of the page address, is about.
const SELECTION_COLUMNS = {
  brands: 'brand', collections: 'collection', species: 'species', colours: 'colour', thicknesses: 'thickness',
  finishes: 'finish', grades: 'grade', wearLayers: 'wear_layer', acRatings: 'ac_rating', categories: 'category',
};
const ADDRESS_COLUMNS = {
  brand: 'brand', collection: 'collection', species: 'species', colour: 'colour', thickness: 'thickness',
  finish: 'finish', grade: 'grade', wearLayer: 'wear_layer', acRating: 'ac_rating', cat: 'category',
};

const plain = (v) => v.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * The values behind one address parameter, in the boxes' spelling, each once. The grids join the
 * ticked values with a comma, and a value can have commas of its own ('Embossed (EIR), Medium
 * Gloss'), so cutting at every comma gave three finishes nobody has and an empty grid. Here the
 * pieces are put back together when they spell a value the products carry, the longest one first.
 * Upper or lower case and spaces around a value do not matter. A piece nobody has stays a piece.
 */
export function readValues(text, products, column) {
  if (!text) return [];
  const mils = pageMils(products, column);
  const boxes = new Map();
  products.forEach((p) => {
    if (typeof p[column] !== 'string' || !p[column]) return;
    const box = boxOf(p, column, mils);
    boxes.set(plain(p[column]), box).set(plain(box), box);
  });
  const longest = Math.max(1, ...[...boxes.keys()].map((v) => v.split(',').length));
  const pieces = text.split(',');
  const values = [];
  while (pieces.length) {
    let n = Math.min(longest, pieces.length);
    while (n > 1 && !boxes.has(plain(pieces.slice(0, n).join(',')))) n -= 1;
    const piece = pieces.splice(0, n).join(',');
    const box = boxOf({ [column]: piece }, column, mils);
    values.push(boxes.get(plain(piece)) || boxes.get(plain(box)) || box);
  }
  return [...new Set(values)];
}

/**
 * The grid's filter state as the boxes spell it: values with a comma put back together, every old
 * spelling read as the new one. Same for an address and for a choice saved in the tab.
 */
export function cleanSelection(filters, products = []) {
  const out = { ...filters };
  for (const [key, column] of Object.entries(SELECTION_COLUMNS)) {
    if (Array.isArray(out[key])) out[key] = readValues(out[key].join(','), products, column);
  }
  return out;
}

/**
 * The page address read the same way. The grids compare against this before they rewrite the
 * address: '?thickness=8.0mm' already says '8mm', so arriving on an old link does not start a
 * navigation. The next real change writes '8mm'.
 */
export function cleanSearch(searchParams, products = []) {
  const out = new URLSearchParams(searchParams.toString());
  for (const [param, column] of Object.entries(ADDRESS_COLUMNS)) {
    const value = out.get(param);
    if (value) out.set(param, readValues(value, products, column).join(','));
  }
  return out.toString();
}

/** Does this product sit in one of the chosen boxes (in any spelling)? */
export function matchesValue(product, column, chosen) {
  return chosen.includes(boxOf(product, column, milBoxes(chosen)));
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
  const mils = pageMils(products, column);
  products.forEach((p) => {
    const v = boxOf(p, column, mils);
    if (v && belongsInList(column, v)) counts[v] = (counts[v] || 0) + 1;
  });
  return Object.entries(counts)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([value, count]) => ({ value, label: value, count }));
}

// ── 3. Width ──
export const WIDTH_BUCKETS = [
  { value: 'narrow', label: 'Narrow (< 5")', test: (w) => w < 5 },
  { value: 'standard', label: 'Standard (5" to under 7")', test: (w) => w >= 5 && w < 7 },
  { value: 'wide', label: 'Wide Plank (7"+)', test: (w) => w >= 7 },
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
