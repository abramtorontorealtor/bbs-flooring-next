/**
 * Showroom open/closed helper — single source of truth for time-aware CTAs.
 *
 * Hours (BUSINESS-FACTS.md): Mon–Sat 10:00–17:00 America/Toronto, closed Sunday.
 * Pure functions, no React. Safe on server and client. Never hardcode a UTC offset —
 * Intl handles EDT/EST.
 *
 * Dated exceptions live here too (winter 2026-27, Abram Dec 11 + Dec 18 2026):
 *   CLOSED_RANGES      real closures: nobody at the showroom, phones not answered by a person.
 *   APPOINTMENT_DATES  the store is open and the phone is answered 10 to 5, but a showroom
 *                      visit needs a call or text first (2 hours' notice). These days still
 *                      count as open: Google hours and the header line do not change.
 * Both lists are Toronto calendar dates (YYYY-MM-DD). An empty list = no exception.
 * components/ClosurePopup.jsx reads them, so a new closure is one line here, not a hand-edit.
 */

export const SHOWROOM_TZ = 'America/Toronto';
export const OPEN_HOUR = 10; // 10:00
export const CLOSE_HOUR = 17; // 17:00 (exclusive)
export const HOURS_LABEL = 'Mon–Sat 10am–5pm';

/** [first day, last day], both included. */
export const CLOSED_RANGES = [['2026-12-24', '2027-01-02']];
export const APPOINTMENT_DATES = ['2026-12-21', '2026-12-22', '2026-12-23', '2027-01-04', '2027-01-06', '2027-01-07', '2027-01-08'];

const WEEKDAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** @returns {{ weekday: number, hour: number, minute: number, ymd: string }} local Toronto clock for `date` */
export function getTorontoClock(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SHOWROOM_TZ,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value;
  const hour = Number(get('hour')) % 24; // some engines emit "24" for midnight
  return {
    weekday: WEEKDAY_INDEX[get('weekday')] ?? 0,
    hour,
    minute: Number(get('minute')),
    ymd: `${get('year')}-${get('month')}-${get('day')}`,
  };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Calendar maths on a YYYY-MM-DD string (noon UTC, so no DST edge). */
export function addDaysYmd(ymd, n) {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function weekdayOfYmd(ymd) {
  return new Date(`${ymd}T12:00:00Z`).getUTCDay();
}
/** "Jan 4" */
export function shortDateLabel(ymd) {
  const d = new Date(`${ymd}T12:00:00Z`);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}
/** "Monday" */
export function weekdayLabel(ymd) {
  return WEEKDAYS[weekdayOfYmd(ymd)];
}

/** The closure range holding `ymd`, or null. */
export function closureFor(ymd) {
  return CLOSED_RANGES.find(([a, b]) => ymd >= a && ymd <= b) || null;
}
/** Sunday or a listed closure day. */
export function isClosedDay(ymd) {
  return weekdayOfYmd(ymd) === 0 || !!closureFor(ymd);
}
export function isAppointmentDay(ymd) {
  return !isClosedDay(ymd) && APPOINTMENT_DATES.includes(ymd);
}
/** First day after `ymd` the showroom is open at all (walk-in or by appointment). */
export function nextOpenDay(ymd) {
  for (let i = 1; i <= 60; i++) {
    const d = addDaysYmd(ymd, i);
    if (!isClosedDay(d)) return d;
  }
  return null;
}
/** First day after `ymd` a customer can walk in without calling first. */
export function nextWalkInDay(ymd) {
  for (let i = 1; i <= 60; i++) {
    const d = addDaysYmd(ymd, i);
    if (!isClosedDay(d) && !isAppointmentDay(d)) return d;
  }
  return null;
}

/** The holiday line starts this many days before the first dated exception. */
export const HOLIDAY_NOTICE_LEAD_DAYS = 14;

/** ['2026-12-23', '2027-01-04', '2027-01-06'] -> "Dec 23 and Jan 4, 6" */
export function dateListLabel(ymds) {
  const groups = [];
  for (const ymd of ymds) {
    const d = new Date(`${ymd}T12:00:00Z`);
    const m = MONTHS[d.getUTCMonth()];
    const last = groups[groups.length - 1];
    if (last && last.m === m) last.days.push(d.getUTCDate());
    else groups.push({ m, days: [d.getUTCDate()] });
  }
  const parts = groups.map((g) => `${g.m} ${g.days.join(', ')}`);
  return parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}
const rangeLabel = ([a, b]) => (a === b ? shortDateLabel(a) : `${shortDateLabel(a)} to ${shortDateLabel(b)}`);

/**
 * The dated exceptions still ahead, as one plain sentence to sit beside any typed
 * "Mon–Sat 10am–5pm" (footer, contact, checkout, emails). null outside the window: from
 * HOLIDAY_NOTICE_LEAD_DAYS before the next exception to the last exception day. Reads the
 * two lists above, so a new closure needs no copy edit anywhere and nothing to remove after.
 * @returns {{ closed: string, appointment: string, text: string } | null}
 */
export function holidayHours(date = new Date()) {
  const { ymd } = getTorontoClock(date);
  const ranges = CLOSED_RANGES.filter(([, b]) => b >= ymd);
  const appts = APPOINTMENT_DATES.filter((d) => d >= ymd && !isClosedDay(d)).sort();
  const firsts = [...ranges.map(([a]) => a), ...appts].sort();
  if (!firsts.length || ymd < addDaysYmd(firsts[0], -HOLIDAY_NOTICE_LEAD_DAYS)) return null;
  const closed = ranges.map(rangeLabel).join(', ');
  const appointment = dateListLabel(appts);
  const bits = [];
  if (closed) bits.push(`showroom closed ${closed}`);
  if (appointment) bits.push(`by appointment ${appointment} (call or text first)`);
  return { closed, appointment, text: `Holiday hours: ${bits.join('; ')}.` };
}

/** "Dec 24 to Jan 2" when a listed closure falls anywhere in [fromYmd, toYmd], else ''. */
export function closureLabelInSpan(fromYmd, toYmd) {
  const hit = CLOSED_RANGES.filter(([a, b]) => a <= toYmd && b >= fromYmd);
  return hit.map(rangeLabel).join(', ');
}

/** True when a human is answering the showroom phone. */
export function isShowroomOpen(date = new Date()) {
  const { hour, ymd } = getTorontoClock(date);
  if (isClosedDay(ymd)) return false; // Sunday or a listed closure
  return hour >= OPEN_HOUR && hour < CLOSE_HOUR;
}

/**
 * Short copy for "when we're back" — "10am today" / "10am tomorrow" / "10am Monday",
 * and "10am Monday, Jan 4" when the next open day is a week or more away (a closure).
 */
export function nextOpenLabel(date = new Date()) {
  const { weekday, hour, ymd } = getTorontoClock(date);
  if (!isClosedDay(ymd) && hour < OPEN_HOUR) return '10am today';
  const next = nextOpenDay(ymd);
  if (!next) return '10am Monday';
  const gap = Math.round((Date.parse(`${next}T12:00:00Z`) - Date.parse(`${ymd}T12:00:00Z`)) / 86400000);
  if (gap === 1 && weekday !== 0) return '10am tomorrow';
  if (gap < 7) return `10am ${weekdayLabel(next)}`;
  return `10am ${weekdayLabel(next)}, ${shortDateLabel(next)}`;
}

/**
 * The dated notice to show right now, or null. Drives components/ClosurePopup.jsx.
 *   { kind: 'closure', key, from, to, back, backByAppointment }
 *       from 5pm the evening before a closure to the end of its last day
 *   { kind: 'appointment', key, ymd, closureTomorrow, nextWalkIn }
 *       on a by-appointment day, until 5pm
 *   { kind: 'appointment-eve', key, ymd, tomorrow, closureAfter, nextWalkIn }
 *       when the next open day (`ymd`) is by appointment and today is over: from 5pm the
 *       evening before, or all day on a closed day such as the Sunday before. Someone
 *       planning tomorrow's trip reads it the night before, not at the locked door.
 */
export function showroomNotice(date = new Date()) {
  const { hour, ymd } = getTorontoClock(date);
  const today = closureFor(ymd);
  const eve = !today && hour >= CLOSE_HOUR ? closureFor(addDaysYmd(ymd, 1)) : null;
  const range = today || eve;
  if (range) {
    const back = nextOpenDay(range[1]);
    return { kind: 'closure', key: `closure-${range[0]}`, from: range[0], to: range[1], back, backByAppointment: back ? isAppointmentDay(back) : false };
  }
  if (isAppointmentDay(ymd) && hour < CLOSE_HOUR) {
    const tomorrow = closureFor(addDaysYmd(ymd, 1));
    return { kind: 'appointment', key: `appointment-${ymd}`, ymd, closureTomorrow: tomorrow, nextWalkIn: nextWalkInDay(ymd) };
  }
  if (isClosedDay(ymd) || hour >= CLOSE_HOUR) {
    const next = nextOpenDay(ymd);
    if (next && isAppointmentDay(next)) {
      return {
        kind: 'appointment-eve',
        key: `appointment-eve-${next}`,
        ymd: next,
        tomorrow: next === addDaysYmd(ymd, 1),
        closureAfter: closureFor(addDaysYmd(next, 1)),
        nextWalkIn: nextWalkInDay(next),
      };
    }
  }
  return null;
}
