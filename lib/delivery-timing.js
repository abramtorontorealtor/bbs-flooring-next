// "When do you need it?" at checkout (Dec 27 2026, Abram): the shopper's PREFERRED timing for a
// delivery or a pickup, plus an optional install date. A request, never a promise: the day we
// confirm later is orders.scheduled_date, which nothing here reads or writes.
//
// Hard rule: this can never fail or block an order. normalizeTiming() and saveTiming() do not
// throw, anything unusable becomes 'asap' or null, and the order row is inserted without these
// columns first (app/api/orders/create/route.js).
//
// No imports, so the page, the emails, the Telegram alert and the node tests share this one file.
// Days are 'YYYY-MM-DD' strings; "today" is always the day in Toronto.

const TZ = 'America/Toronto';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const WEEKS_OFFERED = 6;

// ── Words the shopper reads ──
export const TIMING_HEADING = { delivery: 'When do you need it?', pickup: 'When do you want to pick up?' };
export const TIMING_ASAP = 'As soon as possible';
export const TIMING_LATER = 'Later';
export const TIMING_NOT_BEFORE = 'Not before';
export const TIMING_INSTALL_DATE = 'Installation booked for';
export const TIMING_NO_INSTALLER = 'No installer yet';
export const TIMING_NOTE = 'Preferred timing. We confirm the exact day with you by email.';
export const TIMING_DATE_HINT = 'Choose a date from tomorrow to 12 months from now.';
export const TIMING_NO_DATE_HINT = `${TIMING_DATE_HINT} If you leave it empty, we note "${TIMING_ASAP}".`;
export const TIMING_EMAIL_LABEL = 'Preferred timing';
export const INSTALL_LEAD = 'INSTALL LEAD: no installer yet';

// ── Days ──
export function torontoToday(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

const toUtc = (day) => { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const toDay = (date) => date.toISOString().slice(0, 10);

/** A real calendar day written YYYY-MM-DD ('2027-02-30' is not one). */
function isDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = toUtc(value);
  return !Number.isNaN(date.getTime()) && toDay(date) === value;
}

export function addDays(day, n) {
  const date = toUtc(day);
  date.setUTCDate(date.getUTCDate() + n);
  return toDay(date);
}

/** The last day the date boxes take: 12 months from today. */
export function lastDay(today) {
  const date = toUtc(today);
  date.setUTCFullYear(date.getUTCFullYear() + 1);
  return toDay(date);
}

/** Today counts: a page opened yesterday offered it as 'tomorrow'. */
export const isUsableDay = (day, today) => isDay(day) && day >= today && day <= lastDay(today);

/** 'Jan 4' */
export function dayLabel(day) {
  if (!isDay(day)) return '';
  const [, m, d] = day.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

/**
 * The next 6 weeks, Monday to Sunday, from the first Monday after today. A week with no open day
 * is skipped; `isClosed` is isClosedDay() of lib/business-hours.js, passed in by the page. This only
 * decides what is offered: normalizeTiming() never turns a week down over a closure.
 */
export function weekOptions(today, isClosed = () => false) {
  const weekday = toUtc(today).getUTCDay(); // 0 = Sunday
  const monday = addDays(today, ((8 - weekday) % 7) || 7);
  const weeks = [];
  for (let i = 0; i < 52 && weeks.length < WEEKS_OFFERED; i++) {
    const from = addDays(monday, i * 7);
    if ([0, 1, 2, 3, 4, 5, 6].every((d) => isClosed(addDays(from, d)))) continue;
    weeks.push({ from, to: addDays(from, 6), label: `Week of ${dayLabel(from)}` });
  }
  return weeks;
}

// ── What is saved ──
/** What the page starts with. */
export const emptyTiming = () => ({ requested_timing: 'asap', requested_from: null, install_date: null, needs_installer: false });

/**
 * The five columns of public.orders, from whatever the browser sent. Run in the page and again on
 * the server. null = the question was never asked (a page loaded before this shipped): nothing is
 * saved and nothing is shown. A past, malformed or unknown answer = 'asap' with no dates.
 * `hasFloor` false = no flooring in the order: the installation questions are not asked, so a
 * leftover answer to them is dropped.
 */
export function normalizeTiming(raw, now = new Date(), hasFloor = true) {
  try {
    if (raw === undefined || raw === null) return null;
    const today = torontoToday(now);
    const needsInstaller = hasFloor && raw.needs_installer === true;
    const rest = {
      install_date: hasFloor && !needsInstaller && isUsableDay(raw.install_date, today) ? raw.install_date : null,
      needs_installer: needsInstaller,
    };
    const asap = { requested_timing: 'asap', requested_from: null, requested_to: null, ...rest };
    const { requested_timing: timing, requested_from: from, requested_to: to } = raw;
    if (to && isDay(to) && isDay(from) && to < from) return asap;
    if (timing === 'week' && isDay(from) && toUtc(from).getUTCDay() === 1) {
      const sunday = addDays(from, 6);
      // A week already under way still counts, a finished one does not.
      if (sunday >= today && from <= lastDay(today)) return { requested_timing: 'week', requested_from: from, requested_to: sunday, ...rest };
    }
    if (timing === 'not_before' && isUsableDay(from, today)) return { requested_timing: 'not_before', requested_from: from, requested_to: null, ...rest };
    return asap;
  } catch { return null; }
}

/**
 * Writes the columns on an order that ALREADY exists. False when it could not (columns not there
 * yet, database slow): the order stands either way, and the caller's alert says the answer was not saved.
 */
export async function saveTiming(db, orderId, timing, ms = 3000) {
  if (!timing) return false;
  try {
    const { error } = await db.from('orders').update(timing).eq('id', orderId).abortSignal(AbortSignal.timeout(ms));
    if (!error) return true;
    console.error('[Order] preferred timing not saved:', error.message);
  } catch (err) { console.error('[Order] preferred timing not saved:', err?.message); }
  return false;
}

// ── What people read afterwards ──
/** 'Week of Jan 4' / 'As soon as possible' / 'Not before Feb 10', or '' for an order that was never asked. */
export function timingLabel(order) {
  if (order?.requested_timing === 'asap') return TIMING_ASAP;
  const from = dayLabel(order?.requested_from);
  if (!from) return '';
  if (order.requested_timing === 'week') return `Week of ${from}`;
  if (order.requested_timing === 'not_before') return `${TIMING_NOT_BEFORE} ${from}`;
  return '';
}

const join = (parts) => parts.filter(Boolean).join(' · ');
const installText = (order) => (dayLabel(order.install_date) ? `${TIMING_INSTALL_DATE} ${dayLabel(order.install_date)}` : '');

/** For the customer. '' when there is nothing to say. */
export function customerTimingText(order) {
  const label = timingLabel(order);
  return label && join([label, installText(order)]);
}

/** For us: the same line, and a customer with no installer is an installation lead. */
export function adminTimingText(order) {
  const label = timingLabel(order);
  return label && join([label, installText(order), order.needs_installer === true && INSTALL_LEAD]);
}
