/** The contact page's "today" line. Reads lib/business-hours.js and holds no hours of its own. */
import {
  getTorontoClock, isShowroomOpen, isClosedDay, isAppointmentDay, nextOpenDay, nextOpenLabel, weekdayLabel, OPEN_HOUR, CLOSE_HOUR,
} from './business-hours.js';

const clock = (h) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;

/** { state, line } for today's showroom hours, all of it read from lib/business-hours.js. */
export function todayHours(date = new Date()) {
  const { ymd, hour } = getTorontoClock(date);
  const day = weekdayLabel(ymd);
  const hours = `${clock(OPEN_HOUR)} to ${clock(CLOSE_HOUR)}`;
  if (isShowroomOpen(date)) {
    return isAppointmentDay(ymd)
      ? { state: 'By appointment today', line: `${day} ${hours}, call or text first` }
      : { state: 'Open now', line: `${day} ${hours}` };
  }
  const openLaterToday = !isClosedDay(ymd) && hour < OPEN_HOUR;
  const next = openLaterToday ? ymd : nextOpenDay(ymd);
  const appt = next && isAppointmentDay(next) ? ', by appointment' : '';
  return { state: isClosedDay(ymd) ? 'Closed today' : 'Closed now', line: `Opens again ${nextOpenLabel(date)}${appt}` };
}
