// How far a visitor gets in the two calculators, as site_events rows through lib/track.js:
//   calculator_step, meta = { calc, step, from }
//   calc 'flooring': product, room, addons, contact (the locked screen that asks for name, phone and email),
//     quote (the total is on screen), saved (the server answered with the id of the saved quote)
//   calc 'stairs': configure (the first question is on screen), contact (the contact fields are), quote, saved
//   from: 'product' = came with a floor picked, 'stairs' = came for stairs, 'bare' = anything else
// Each step once per arrival on the page. 'quote' without 'saved' = the shopper saw a total and the send failed
// (or is signed in: that total opens without the contact screen). Never anything typed.
import { track } from '@/lib/track';

export function stepLogger(from) {
  const seen = new Set();
  return (calc, step) => {
    const key = `${calc}:${step}`;
    if (seen.has(key)) return;
    seen.add(key);
    track('calculator_step', { meta: { calc, step, from } });
  };
}

/** A ref that runs `onSeen` once half of the element has been on screen. Stable refs only (made once). */
export function seenRef(onSeen) {
  return (node) => {
    if (!node || typeof IntersectionObserver === 'undefined') return undefined;
    const watch = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      watch.disconnect();
      onSeen();
    }, { threshold: 0.5 });
    watch.observe(node);
    return () => watch.disconnect();
  };
}
