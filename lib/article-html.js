/**
 * Most stored articles are wrapped in one outer <div>. The article page cuts the HTML at <h2> breaks to
 * put a contact block between two pieces; with the wrapper still on, the first piece never closes and
 * the last one closes twice, so the browser nests the page differently from React and the whole page is
 * drawn a second time (React error 418). Taking that one wrapper off changes no words.
 */
export function unwrapOuterDiv(html) {
  if (typeof html !== 'string') return '';
  const open = /^\s*<div\b[^>]*>/i.exec(html);
  if (!open) return html;
  const tags = /<(\/?)div\b[^>]*>/gi;
  let depth = 0;
  let m;
  while ((m = tags.exec(html)) !== null) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return html.slice(open[0].length, m.index) + html.slice(m.index + m[0].length);
  }
  return html; // wrapper never closed: leave the article as stored
}
