// How far a visitor gets on the two booking forms (/free-measurement, /quote-booking), as site_events
// rows through the site's one logger (lib/track.js -> /api/track). The path says which form it was.
//   booking_step2, booking_time_picked, booking_submit, booking_saved
//   booking_error, meta.code = the check that refused it (name_missing, phone_missing, phone_invalid,
//     email_invalid, address_missing, date_missing, time_missing), http_<status> from the server, or network
// Never what was typed: only the event name and one of those codes leave the form.
import { track } from '@/lib/track';

/** Fire and forget: whatever happens in here, the booking goes on. */
export function logBookingStep(event, code) {
  try {
    track(event, code ? { meta: { code } } : {});
  } catch { /* a lost event is fine, a lost booking is not */ }
}
