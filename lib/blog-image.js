/**
 * Which picture a blog post may show. Some posts were saved with a placeholder address that
 * answers 404, so "there is a URL in the row" does not mean "there is a picture".
 * No picture = the drawn plank panel that ships with the site (public/images/blog-fallback.svg).
 */
export const BLOG_FALLBACK_IMAGE = '/images/blog-fallback.svg';

const DEAD_IMAGE = /blog-hero-placeholder\./i;

/** The post's own picture address, or null when the row has none or a known dead one. */
export function blogImageUrl(url) {
  const u = typeof url === 'string' ? url.trim() : '';
  return u && !DEAD_IMAGE.test(u) ? u : null;
}

/** Remove known dead pictures from stored article HTML (whole <figure> when that is all it holds). */
export function dropDeadImages(html) {
  if (!html || typeof html !== 'string' || !DEAD_IMAGE.test(html)) return html || '';
  return html
    .replace(/<figure\b[^>]*>(?:(?!<\/figure>)[\s\S])*?<\/figure>/gi, (f) => (DEAD_IMAGE.test(f) ? '' : f))
    .replace(/<img\b[^>]*>/gi, (i) => (DEAD_IMAGE.test(i) ? '' : i))
    .replace(/<p>\s*<\/p>/gi, '');
}
