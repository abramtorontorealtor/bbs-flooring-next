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
