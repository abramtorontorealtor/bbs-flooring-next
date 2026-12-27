/**
 * Floor Finder answers: the allowed values, the answers in the page address, and the line shown when
 * an answer was relaxed. Client-safe and pure. The ranking is lib/floor-finder.js (server only).
 *
 * The answers live in the part of the address after '#':
 *   /floor-finder#room=basement&priority=style&q=3   question 3, two answered
 *   /floor-finder#room=...&lifestyle=no              all five, no q = the results
 * After '#' and not '?': a new query string on every step would write a page_view row each time
 * (components/VisitorTracker.jsx) and give search engines 960 addresses for one page.
 */
export const ANSWER_VALUES = {
  room: ['living_room', 'bedroom', 'kitchen', 'bathroom', 'basement', 'commercial'],
  priority: ['durability', 'style', 'budget', 'waterproof', 'low_maintenance'],
  budget: ['budget', 'mid', 'premium', 'unsure'],
  style: ['modern_light', 'classic_warm', 'dark_rich', 'no_preference'],
  lifestyle: ['pets_kids', 'no'],
};
export const QUESTIONS = Object.keys(ANSWER_VALUES);

export const isComplete = (answers) => QUESTIONS.every((q) => ANSWER_VALUES[q].includes(answers?.[q]));

/** Address part -> { answers, step, more }. step counts from 0; step === QUESTIONS.length = results. Unknown values are dropped. */
export function readAnswers(hash) {
  const params = new URLSearchParams(String(hash || '').replace(/^#/, ''));
  const answers = {};
  for (const q of QUESTIONS) if (ANSWER_VALUES[q].includes(params.get(q))) answers[q] = params.get(q);
  const missing = QUESTIONS.findIndex((q) => !answers[q]);
  const furthest = missing === -1 ? QUESTIONS.length : missing;
  const asked = Number(params.get('q'));
  const step = Number.isInteger(asked) && asked >= 1 && asked <= QUESTIONS.length ? Math.min(asked - 1, furthest) : furthest;
  return { answers, step, more: step === QUESTIONS.length && params.get('more') === '1' };
}

/** The reverse. '' when nothing is answered. */
export function writeAnswers(answers, step, more = false) {
  const params = new URLSearchParams();
  for (const q of QUESTIONS) if (answers?.[q]) params.set(q, answers[q]);
  if (![...params].length) return '';
  if (step < QUESTIONS.length) params.set('q', String(step + 1));
  else if (more) params.set('more', '1');
  return `#${params}`;
}

/**
 * The line that replaces 'here are the best flooring options' when not every floor fits every answer.
 * `products` decides the pets wording: 'not waterproof' only when none of them is.
 * `labels`: the button text the shopper tapped, by question. null = every floor fits.
 */
export function relaxedNote({ relaxed, exact = 0, products = [] } = {}, labels = {}) {
  if (!Array.isArray(relaxed) || !relaxed.length) return null;
  const say = {
    lifestyle: `pets and kids (${products.some((p) => p.is_waterproof) ? 'not every floor here is waterproof' : 'not waterproof'})`,
    budget: `your budget${labels.budget ? ` (${labels.budget})` : ''}`,
    priority: `what matters most${labels.priority ? ` (${labels.priority})` : ''}`,
  };
  const names = relaxed.map((q) => say[q]).filter(Boolean);
  if (!names.length) return null;
  const what = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  const lead = exact > 0
    ? `Only the first ${exact === 1 ? 'floor here fits' : `${exact} floors here fit`} every answer. The rest are the closest matches.`
    : 'No floor fits every answer, so these are the closest matches.';
  return `${lead} We relaxed ${what}.`;
}
