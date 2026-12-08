// Install method keys sent by the quote calculator, with the labels staff read in alerts and emails.
// The quotes table has no column for this: the route passes it from the request to the alert and admin email.
export const INSTALL_METHOD_LABELS = {
  naildown: 'Nail-down',
  glue_nail: 'Glue + nail',
  naildown_herringbone: 'Herringbone, nail only',
  glue_nail_herringbone: 'Herringbone, glue + nail',
  floating_house: 'Floating, house',
  floating_condo: 'Floating, condo',
};

export function normalizeInstallMethod(value) {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(INSTALL_METHOD_LABELS, value) ? value : null;
}

export function installMethodLabel(value) {
  const key = normalizeInstallMethod(value);
  return key ? INSTALL_METHOD_LABELS[key] : null;
}

// ─── Which hardwood methods the calculator may offer ───
// A herringbone or chevron floor is only ever laid as a pattern, and a plank floor never is
// (Abram, Dec 8 2026: a 6 1/2" plank quote came in priced as herringbone). Pattern floors are
// told apart by name or subcategory, the same signal the product page and the schema use.
const PATTERN_FLOOR = /herringbone|chevron/i;
export const HARDWOOD_PLANK_METHODS = ['naildown', 'glue_nail'];
export const HARDWOOD_PATTERN_METHODS = ['naildown_herringbone', 'glue_nail_herringbone'];
const PLANK_TO_PATTERN = { naildown: 'naildown_herringbone', glue_nail: 'glue_nail_herringbone' };
const PATTERN_TO_PLANK = { naildown_herringbone: 'naildown', glue_nail_herringbone: 'glue_nail' };

export function isPatternFloor(product) {
  if (!product) return false;
  return PATTERN_FLOOR.test(`${product.name || ''} ${product.subcategory || ''}`);
}

export function hardwoodMethodsFor(product) {
  return isPatternFloor(product) ? HARDWOOD_PATTERN_METHODS : HARDWOOD_PLANK_METHODS;
}

// The method to price and send for this product: the chosen one when the product allows it,
// else its nail / glue twin on the other side, else the first allowed method.
export function hardwoodMethodFor(product, method) {
  const allowed = hardwoodMethodsFor(product);
  if (allowed.includes(method)) return method;
  const twin = isPatternFloor(product) ? PLANK_TO_PATTERN[method] : PATTERN_TO_PLANK[method];
  return allowed.includes(twin) ? twin : allowed[0];
}
