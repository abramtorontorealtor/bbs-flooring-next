/** The "today" lines of the contact page and the header. Reads lib/business-hours.js and holds no hours of its own. */
import {
  getTorontoClock, isShowroomOpen, isClosedDay, isAppointmentDay, nextOpenDay, nextOpenLabel, weekdayLabel, OPEN_HOUR, CLOSE_HOUR,
} from './business-hours.js';

const clock = (h) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;

/**
 * { state, line } for today's showroom hours, all of it read from lib/business-hours.js.
 * sayAppointment: false = a by-appointment day reads like any other open day (the header, below).
 */
export function todayHours(date = new Date(), { sayAppointment = true } = {}) {
  const { ymd, hour } = getTorontoClock(date);
  const day = weekdayLabel(ymd);
  const hours = `${clock(OPEN_HOUR)} to ${clock(CLOSE_HOUR)}`;
  if (isShowroomOpen(date)) {
    return sayAppointment && isAppointmentDay(ymd)
      ? { state: 'By appointment today', line: `${day} ${hours}, call or text first` }
      : { state: 'Open now', line: `${day} ${hours}` };
  }
  const openLaterToday = !isClosedDay(ymd) && hour < OPEN_HOUR;
  const next = openLaterToday ? ymd : nextOpenDay(ymd);
  const appt = sayAppointment && next && isAppointmentDay(next) ? ', by appointment' : '';
  return { state: isClosedDay(ymd) ? 'Closed today' : 'Closed now', line: `Opens again ${nextOpenLabel(date)}${appt}` };
}

/**
 * The header's hours: the top bar and the drawer's Showroom card. By-appointment days count as open
 * there and are not named (Abram, Dec 11 + Dec 18 2026, top of lib/business-hours.js); the contact
 * page and the dated popup say it. `short` is the top bar where { state, line } does not fit.
 */
export function headerHours(date = new Date()) {
  return {
    ...todayHours(date, { sayAppointment: false }),
    short: isShowroomOpen(date) ? `Open now · until ${clock(CLOSE_HOUR)}` : `Closed · opens ${nextOpenLabel(date)}`,
  };
}
