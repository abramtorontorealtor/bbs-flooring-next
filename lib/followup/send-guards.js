/**
 * Guards on a customer email written in the CRM follow-up composer
 * (CRM stress test round 1, Dec 22 2026).
 *
 * Pure, no imports: the server handler (lib/followup/send-followup.js) is the
 * authority, the composer (AdminCRMClient) calls the same function so the person
 * typing sees the reason before the Send button does anything.
 *
 * checkFollowUpContent({ to, subject, body }) → null when the email may go,
 * or { code, error } with a sentence an office admin can act on.
 *   bad_recipient  the address is not an email address
 *   placeholder    a blank from a template is still in the text ("[$__.__/sq ft]")
 *   greeting       the first line greets an email address, or the part before the @
 *                  (saved quotes carry no name, so the composer falls back to it).
 *                  A capitalised plain word ("Hi Kim," to kim@…) is taken as a real name.
 */
const EMAIL_RE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
// "[$__.__/sq ft]", "[$______]", any "[$…]" a template left behind, or a run of 3+ underscores.
const PLACEHOLDER_RE = /\[\s*\$[^\]]*\]|_{3,}/;
const GREETING_RE = /^\s*(?:hi|hello|hey|dear|good (?:morning|afternoon|evening))[\s,]+([^\n,!:]*)/i;

/** The composer wraps the typed text in one <div> and escapes < > before it posts. */
export function plainText(s) {
  return String(s ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ');
}

export function isEmailAddress(s) {
  return EMAIL_RE.test(String(s ?? '').trim());
}

export function checkFollowUpContent({ to, subject, body } = {}) {
  const addr = String(to ?? '').trim();
  if (!isEmailAddress(addr)) {
    return { code: 'bad_recipient', error: `"${addr || 'blank'}" is not an email address. Nothing was sent.` };
  }
  const text = plainText(body);
  const subj = plainText(subject);

  const blank = (text.match(PLACEHOLDER_RE) || subj.match(PLACEHOLDER_RE) || [])[0];
  if (blank) {
    return {
      code: 'placeholder',
      error: `The email still has a blank to fill in: ${blank}. Type the price or delete that line. Nothing was sent.`,
    };
  }

  const firstLine = text.split('\n').find((l) => l.trim()) || '';
  const greeted = (firstLine.match(GREETING_RE) || [])[1]?.trim() || '';
  if (greeted) {
    const local = addr.split('@')[0].toLowerCase();
    // "Hi Kim," to kim@… is a real name; "Hi kim," / "Hi jsmith99," / "Hi kim.lee," is the address.
    const looksLikeName = /^[A-Z][a-z]+$/.test(greeted);
    if (greeted.includes('@') || (greeted.toLowerCase() === local && !looksLikeName)) {
      return {
        code: 'greeting',
        error: `The first line greets "${greeted}", which is the email address, not a name. Put the customer's name (or just "Hi,"). Nothing was sent.`,
      };
    }
  }
  return null;
}

/** Two sends count as the same email when subject and text match after trimming. */
export function sameEmail(a, b) {
  const norm = (x) => plainText(x).replace(/\s+/g, ' ').trim();
  return norm(a?.subject) === norm(b?.subject) && norm(a?.body) === norm(b?.body);
}

export const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;
