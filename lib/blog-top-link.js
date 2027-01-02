/**
 * The ONE shop link on the first screen of a blog post: which posts get it (app/blog/[slug]/page.jsx),
 * and how the title above it is cut so a short hyphenated word stays on one line.
 * Checked against all 128 published posts on Jan 2 2027: 89 keep their category link, 15 get none,
 * 24 have no category (they get the general /products link).
 */

// Floor families a title can name ...
const TITLE_FAMILY = {
  vinyl: /vinyl|lvp|lvt|\bspc\b|\bwpc\b/,
  laminate: /laminate/,
  stair: /stair/,
  hardwood: /hardwood|engineered/,
};
// ... and the words counted for each in the article. The order matters: on equal counts the first wins.
const BODY_WORDS = {
  vinyl: [/vinyl|lvp|lvt|spc|wpc/g],
  laminate: [/laminate/g],
  stair: [/stair/g],
  hardwood: [/engineered/g, /solid hardwood|solid oak|solid maple/g],
};
// The words inferProductType() (page.jsx) reads as a product. None of them in the title or slug = its
// answer came from an intent word ("condo", "pet", "durable"), which is a guess.
const PRODUCT_WORD = /hardwood|engineered|vinyl|lvp|lvt|spc|wpc|laminate|stair/;

/** The article as lower-case words: no <script> blocks, no tags. */
const plainBody = (html) => String(html || '')
  .replace(/<script[\s\S]*?<\/script>/gi, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ')
  .toLowerCase();

/**
 * True = draw the top link. `type` is inferProductType()'s answer (null = no category: always true,
 * that post gets the general link). False = the category is likely the wrong floor for this reader.
 */
export function keepsTopLink({ title, slug, content, type }) {
  if (!type) return true;
  const s = `${title || ''} ${slug || ''}`.toLowerCase();
  if (type !== 'stair') {
    if (s.includes('stair')) return false; // a stair post sent to a floor grid
    if (/refinish|removal/.test(s)) return false; // a service post: this reader is not buying planks
  }
  if (!PRODUCT_WORD.test(s)) {
    // A guess: keep it only when the article itself talks about that floor more than any other.
    const body = plainBody(content);
    const counts = Object.entries(BODY_WORDS)
      .map(([family, words]) => [family, words.reduce((n, re) => n + (body.match(re) || []).length, 0)])
      .sort((a, b) => b[1] - a[1]); // stable: equal counts keep the order above
    const picked = type === 'solid-hardwood' ? 'hardwood' : type;
    if (counts[0][0] !== picked || counts[0][1] === counts[1][1]) return false;
  }
  // Two floors in the title ("Laminate vs Vinyl Plank"): one link would take a side.
  return Object.values(TITLE_FAMILY).filter((re) => re.test(s)).length < 2;
}

/**
 * The title in pieces, same characters in the same order: { text, keep }. keep = a hyphenated word of
 * 12 characters or fewer ("72-Hour", "Off-Gassing") that must not break at its hyphen.
 */
export function titleParts(title) {
  const parts = [];
  for (const text of String(title || '').split(/(\b[A-Za-z0-9]+(?:-[A-Za-z0-9]+)+\b)/)) {
    if (!text) continue;
    const keep = text.length <= 12 && /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)+$/.test(text);
    const last = parts[parts.length - 1];
    if (last && !last.keep && !keep) last.text += text; // one text node, not two
    else parts.push({ text, keep });
  }
  return parts;
}
