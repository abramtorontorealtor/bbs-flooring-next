/**
 * Financeit payment estimation utilities.
 *
 * Figures follow Financeit's own payment calculator on the Free Program link
 * (read Dec 20 2026, standard credit, 'Use maximum amortization period'):
 *   - rate 13.99% a year, compounded monthly
 *   - Financeit adds a one-time admin fee to the loan: 1.5% of the amount, to a maximum of $149
 *   - longest amortization: 15 years when the loan with its fee is under $10,000,
 *     20 years from $10,000 (so a $9,853 purchase already gets 20 years)
 *   - loans from $1,000 to $100,000
 * Checked against the calculator on 21 amounts from $1,000 to $100,000: the same
 * figure, rounded up to the next dollar. Re-check when Financeit changes the rate or the fee.
 */

export const FINANCEIT_LINKS = {
  freeProgram:  'https://www.financeit.ca/s/qxTmNQ', // Fixed Rate — standard, always available
};

export const FINANCEIT_RATE = 0.1399;
// Financeit lends from this amount.
export const FINANCEIT_MIN = 1000;
// Checkout offers 'Pay monthly' as a way to pay from this order total (goods + HST + delivery, no card fee).
export const PAY_MONTHLY_MIN = 2500;
const FEE_PERCENT = 0.015;
const FEE_MAX = 149;
const LONG_AMORTIZATION_FROM = 10000; // loan + fee

function loanWithFee(amount) {
  return amount + Math.min(amount * FEE_PERCENT, FEE_MAX);
}

/**
 * Longest amortization Financeit offers for a purchase amount, in years (15 or 20).
 * Returns null below the $1,000 minimum.
 */
export function getAmortizationYears(amount) {
  if (!amount || amount < 1000) return null;
  return loanWithFee(amount) >= LONG_AMORTIZATION_FROM ? 20 : 15;
}

/**
 * Returns the estimated monthly payment for a given purchase amount:
 * 13.99%, longest amortization, admin fee included, rounded up to the next dollar.
 * Returns null if amount is below $1,000 minimum.
 */
export function getMonthlyPayment(amount) {
  const years = getAmortizationYears(amount);
  if (!years) return null;
  const r = FINANCEIT_RATE / 12;
  const payment = (loanWithFee(amount) * r) / (1 - Math.pow(1 + r, -years * 12));
  return Math.ceil(Math.round(payment * 100) / 100);
}
