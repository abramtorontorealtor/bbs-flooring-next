// ONE place for the dollar figures printed on /flooring-cost-toronto-2026 and /flooring-installation-cost.
// MATERIAL = regular price_per_sqft of in-stock, priced, non-variant products whose price is shown (DB, Dec 3 2026).
//   avg = mean regular price, count = in-stock listings, brands = lowest regular price per brand.
// LABOUR / REMOVAL / DELIVERY = the quote calculator (components/QuoteCalculatorClient.jsx).
// TRIM = Abram, Dec 3 2026: baseboards $1 material + $2 install, shoe moulding $0.65 + $1.
// When a price moves, edit this file: the tables, totals, FAQ text and FAQ schema on both pages are computed from it.
export const FIGURES_UPDATED = 'December 2026';
export const IN_STOCK_LABEL = '980+';

export const MATERIAL = {
  laminate: { low: 2.09, high: 3.39, avg: 2.76, count: 144, brands: 'Tosca ($2.09) · NAF ($2.39)' },
  vinyl: { low: 2.29, high: 4.35, avg: 3.09, count: 347, brands: 'Triforest ($2.29) · Falcon ($2.39)' },
  engineered: { low: 3.69, high: 8.99, avg: 5.45, count: 415, brands: 'Woden ($3.69) · Simba ($3.69)' },
  solid: { low: 5.35, high: 7.59, avg: 6.33, count: 75, brands: 'Northernest ($5.35) · Sherwood ($6.10)' },
};
export const LABOUR = { floating: 2.0, floatingCondo: 2.25, nailDown: 2.25, glueNail: 3.25, herringboneNail: 3.25, herringboneGlueNail: 4.25 };
export const REMOVAL = { carpet: 1.0, vinylLaminate: 1.5, hardwood: 1.5, tile: 3.0 };
export const TRIM = { baseboard: 3.0, baseboardMaterial: 1.0, baseboardInstall: 2.0, shoe: 1.65, shoeMaterial: 0.65, shoeInstall: 1.0 };
export const DELIVERY = { garage: 140, inside: 200 };
export const STAIRS = { refinish: 125, newTreads: 185, specialty: 225 };
// Regular prices of the products the cost guide names.
export const PICKS = { vinyl: 2.39, laminate: 2.09, engineered: 4.69, solid: 7.59, wodenBlizzard: 4.19, nafEngineered: 4.69, northernestEngineered: 4.5 };

const cents = (n) => Math.round(n * 100);
export const add = (a, b) => (cents(a) + cents(b)) / 100;
export const total = (sqft, rate) => Math.round((sqft * cents(rate)) / 100);
export const money = (n) => '$' + n.toFixed(2);
export const dollars = (n) => '$' + Math.round(n).toLocaleString('en-US');
export const priceRange = (a, b) => money(a) + '–' + money(b);
export const span = (sqft, lo, hi) => dollars(total(sqft, lo)) + '–' + dollars(total(sqft, hi));

// Supplied and installed, per sqft.
export const INSTALLED = {
  laminate: { low: add(MATERIAL.laminate.low, LABOUR.floating), high: add(MATERIAL.laminate.high, LABOUR.floating) },
  vinyl: { low: add(MATERIAL.vinyl.low, LABOUR.floating), high: add(MATERIAL.vinyl.high, LABOUR.floating) },
  engineered: {
    low: add(MATERIAL.engineered.low, LABOUR.nailDown),
    mid: add(MATERIAL.engineered.avg, LABOUR.nailDown),
    highNailDown: add(MATERIAL.engineered.high, LABOUR.nailDown),
    lowGlueNail: add(MATERIAL.engineered.low, LABOUR.glueNail),
    high: add(MATERIAL.engineered.high, LABOUR.glueNail),
  },
  solid: { low: add(MATERIAL.solid.low, LABOUR.nailDown), high: add(MATERIAL.solid.high, LABOUR.nailDown) },
};
