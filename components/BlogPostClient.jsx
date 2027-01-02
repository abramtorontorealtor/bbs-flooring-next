'use client';

import { useState, useEffect, useMemo, useRef, memo, Fragment } from 'react';
import Link from 'next/link';
import { getSupabaseBrowserClient } from '@/lib/supabase';
import { Calendar, Clock, MapPin, ArrowLeft, Share2, Phone, Ruler, Star, ChevronRight, Zap } from 'lucide-react';
import Breadcrumbs from '@/components/Breadcrumbs';
import BlogImage from '@/components/BlogImage';
import { blogImageUrl, dropDeadImages } from '@/lib/blog-image';
import { unwrapOuterDiv } from '@/lib/article-html';
import { watchTableSwipe } from '@/lib/table-swipe';
import { getBlogPostBreadcrumbs } from '@/lib/breadcrumbs';
import MidArticleCTA from '@/components/MidArticleCTA';
import { GOOGLE_RATING } from '@/lib/service-constants';
import { Heading } from '@/components/ui/storefront';
import { Button } from '@/components/ui/button';
import { track } from '@/lib/track';
import { titleParts } from '@/lib/blog-top-link';

// Mirror of inferProductType() in app/blog/[slug]/page.jsx so the mid-article
// CTA speaks to the same category as the bottom DeepPageCapture. Keep in sync.
function inferProductType(post) {
  const s = `${post?.title || ''} ${post?.slug || ''}`.toLowerCase();
  if (s.includes('solid hardwood')) return 'solid-hardwood';
  if (s.includes('engineered') || s.includes('hardwood')) return 'hardwood';
  if (s.includes('vinyl') || s.includes('lvp') || s.includes('lvt') || s.includes('luxury vinyl') || s.includes('spc') || s.includes('wpc')) return 'vinyl';
  if (s.includes('laminate')) return 'laminate';
  if (s.includes('stair')) return 'stair';
  if (/(waterproof|water resistant|condo|basement|pet|dog|kitchen|bathroom|moisture|flood)/.test(s)) return 'vinyl';
  if (/(allerg|asthma|hypoallergenic|durab|hardest|scratch|traffic|resale|luxury|premium)/.test(s)) return 'hardwood';
  return null;
}

// Presentation-only enhancement of the stored article HTML. No copy is changed —
// elements are only wrapped/annotated so the scoped .blog-body CSS can style them.
// (@tailwindcss/typography is NOT installed, so the old .prose classes rendered
// nothing and in-body headings/lists came through as flat body text.)
function enhanceBodyHtml(html) {
  if (!html || typeof html !== 'string') return html || '';
  // 0) A stored picture whose address is known dead never reaches the page.
  let out = dropDeadImages(unwrapOuterDiv(html));
  // 1) Wrap every <table> in a sideways-scrolling frame that says so on a phone (app/globals.css .table-swipe).
  out = out
    .replace(/<table/gi, '<div class="table-swipe"><p class="table-swipe-hint" aria-hidden="true">Swipe for more →</p><div class="table-swipe-box"><div class="blog-table-wrap"><table')
    .replace(/<\/table>/gi, '</table></div></div></div>');
  // 2) Promote labelled lead-in lines ("Tip:", "Note:", "Bottom line", ...) to
  //    callout boxes. Text is untouched — the <p> is just wrapped. Rare in current
  //    content but keeps future cannon output consistent.
  out = out.replace(
    /<p>\s*(<strong>\s*(?:Pro tip|Tip|Note|Warning|Important|Bottom line|Key takeaway|Keep in mind)\b[^<]*<\/strong>[\s\S]*?)<\/p>/gi,
    '<div class="blog-callout"><p>$1</p></div>'
  );
  return out;
}

// Split article HTML at natural <h2> breaks so we can drop mid-read CTAs without
// cutting mid-sentence. Long posts (>=3 sections, >4k chars) get TWO CTAs at
// ~1/3 and ~2/3; shorter posts get ONE at ~1/2; posts with <2 <h2> get none
// (the bottom DeepPageCapture still covers the page). Returns an array of
// segments; a MidArticleCTA is rendered between each.
function splitContentForCTAs(html) {
  if (!html || typeof html !== 'string') return [html || ''];
  const positions = [];
  const re = /<h2\b/gi;
  let m;
  while ((m = re.exec(html)) !== null) positions.push(m.index);
  // Never cut at the first <h2> (keep the intro + opening section intact).
  const candidates = positions.slice(1);
  if (candidates.length === 0) return [html];
  const len = html.length;
  // Long pillar posts (~1,400+ words) get two CTAs at ~1/3 + ~2/3; shorter
  // neighbourhood posts (~5k chars) stay at a single ~1/2 CTA so they don't feel
  // ad-stuffed. Threshold calibrated to the live corpus (pillars 19-24k chars,
  // neighbourhood posts ~5k).
  const fractions = (candidates.length >= 3 && len > 8000) ? [1 / 3, 2 / 3] : [1 / 2];
  const cutSet = new Set();
  for (const f of fractions) {
    const target = len * f;
    let best = candidates[0];
    let bestDist = Math.abs(best - target);
    for (const p of candidates) {
      const d = Math.abs(p - target);
      if (d < bestDist) { bestDist = d; best = p; }
    }
    cutSet.add(best);
  }
  const cuts = [...cutSet].sort((a, b) => a - b);
  const segments = [];
  let prev = 0;
  for (const c of cuts) { segments.push(html.slice(prev, c)); prev = c; }
  segments.push(html.slice(prev));
  return segments;
}

function formatDate(dateStr, long = false) {
  if (!dateStr) return '';
  const opts = long
    ? { month: 'long', day: 'numeric', year: 'numeric' }
    : { month: 'short', day: 'numeric', year: 'numeric' };
  return new Date(dateStr).toLocaleDateString('en-US', opts);
}

function detectTopic(post) {
  const t = (post.title || '').toLowerCase();
  if (t.includes('stair')) return 'Stairs';
  if (t.includes('vinyl')) return 'Vinyl';
  if (t.includes('laminate')) return 'Laminate';
  if (t.includes('solid hardwood')) return 'Solid Hardwood';
  if (t.includes('engineered hardwood') || t.includes('engineered')) return 'Engineered Hardwood';
  if (t.includes('trend') || t.includes('guide') || t.includes('vs.') || t.includes('vs ')) return 'Guides';
  return 'Flooring Tips';
}

/**
 * Article body: presentation-enhanced, split at natural <h2> breaks to inject 1-2 contextual CTAs.
 * .blog-body CSS styles the raw HTML. memo on purpose: the page draws again when the related posts
 * arrive, and React would then write the article HTML a second time (new table nodes, hints lost).
 */
const ArticleBody = memo(function ArticleBody({ content, productType }) {
  const ref = useRef(null);
  const segments = useMemo(() => splitContentForCTAs(enhanceBodyHtml(content)).map((html) => ({ __html: html })), [content]);
  // Tables: show the "Swipe for more" line and the edge fade only while columns are hidden.
  useEffect(() => {
    const stops = [...ref.current.querySelectorAll('.table-swipe')]
      .map((frame) => watchTableSwipe(frame, frame.querySelector('.blog-table-wrap')));
    return () => stops.forEach((stop) => stop());
  }, [segments]);
  return (
    <div ref={ref}>
      {segments.map((seg, i) => (
        <Fragment key={i}>
          {i > 0 && <MidArticleCTA productType={productType} />}
          <div className="blog-body" dangerouslySetInnerHTML={seg} />
        </Fragment>
      ))}
    </div>
  );
});

export default function BlogPostClient({ slug, initialPost = null, topLink = null }) {
  const [post, setPost] = useState(initialPost);
  const [relatedPosts, setRelatedPosts] = useState([]);
  const [isLoading, setIsLoading] = useState(!initialPost);

  useEffect(() => {
    async function loadPost() {
      const supabase = getSupabaseBrowserClient();
      if (!supabase || !slug) { setIsLoading(false); return; }
      let p = initialPost;
      if (!p) {
        const { data: posts } = await supabase.from('blog_posts').select('*').eq('slug', slug).eq('status', 'published').limit(1);
        p = posts?.[0] || null;
        setPost(p);
      }
      // Fetch related posts — prefer same neighbourhood, then same category
      if (p) {
        let related = [];
        if (p.neighbourhood) {
          const { data } = await supabase
            .from('blog_posts')
            .select('id,slug,title,excerpt,featured_image,image_alt_text,published_at,read_time,neighbourhood')
            .eq('status', 'published')
            .eq('neighbourhood', p.neighbourhood)
            .neq('id', p.id)
            .limit(3);
          related = data || [];
        }
        // Fill remaining slots from same category
        if (related.length < 3 && p.category) {
          const existingIds = [p.id, ...related.map(r => r.id)];
          const { data } = await supabase
            .from('blog_posts')
            .select('id,slug,title,excerpt,featured_image,image_alt_text,published_at,read_time,neighbourhood')
            .eq('category', p.category)
            .eq('status', 'published')
            .not('id', 'in', `(${existingIds.join(',')})`)
            .order('published_at', { ascending: false })
            .limit(3 - related.length);
          related = [...related, ...(data || [])];
        }
        setRelatedPosts(related);
      }
      setIsLoading(false);
    }
    loadPost();
  }, [slug, initialPost]);

  const handleShare = async () => {
    const shareData = { title: post?.title, text: post?.excerpt, url: window.location.href };
    if (navigator.share) {
      try { await navigator.share(shareData); } catch {}
    } else {
      navigator.clipboard.writeText(window.location.href);
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="space-y-6">
          <div className="h-8 bg-slate-100 rounded animate-pulse w-1/3" />
          <div className="h-12 bg-slate-100 rounded animate-pulse" />
          <div className="h-4 bg-slate-100 rounded animate-pulse w-2/3" />
          <div className="h-80 bg-slate-100 rounded-2xl animate-pulse" />
          <div className="space-y-3">{[...Array(5)].map((_, i) => <div key={i} className="h-4 bg-slate-100 rounded animate-pulse" />)}</div>
        </div>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center">
        <div className="text-6xl mb-4">📝</div>
        <h1 className="text-3xl font-bold text-slate-800 mb-4">Blog Post Not Found</h1>
        <p className="text-slate-600 mb-8">The article you&apos;re looking for doesn&apos;t exist or hasn&apos;t been published yet.</p>
        <Link href="/blog" className="inline-flex items-center gap-2 bg-amber-500 hover:bg-amber-600 text-slate-900 font-semibold px-6 py-3 rounded-xl transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back to Blog
        </Link>
      </div>
    );
  }

  const topic = detectTopic(post);
  // The one shop link of the first screen. page.jsx moved it here from the foot of the page.
  const shopButton = (className) => (
    <Button kind="main" asChild className={`${className} w-full !whitespace-normal !h-auto min-h-action py-2.5 text-center sm:w-fit sm:!px-5`}>
      <Link href={topLink.href} onClick={() => track('cta_click', { meta: { cta: 'blog_top_shop' } })}>{topLink.label}</Link>
    </Button>
  );

  return (
    <div className="max-w-3xl mx-auto px-gutter pb-12 md:pb-16">
      {/* The crumb's look on a post is set from here: Breadcrumbs.jsx is shared with every other page. */}
      <div className="[&_nav]:mb-2 md:[&_nav]:mb-4 [&_ol]:flex-nowrap [&_ol]:gap-1 [&_ol]:text-label [&_li]:min-w-0 [&_li]:gap-1 [&_li:not(:last-child)]:shrink-0 [&_li>span]:text-second [&_svg]:shrink-0 [&_a]:inline-flex [&_a]:min-h-tap [&_a]:min-w-tap [&_a]:items-center [&_a]:justify-center [&_a]:text-link">
        <Breadcrumbs items={getBlogPostBreadcrumbs(post.title)} />
      </div>

      {/* Article header: title FIRST, then image */}
      <article>
        {/* Topic + place */}
        <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-label font-bold text-link">
          <span>{topic}</span>
          {post.neighbourhood && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              {post.neighbourhood}
            </span>
          )}
        </div>

        {/* Title. A short hyphenated word ("72-Hour") stays on one line; inherit because app/globals.css gives every element Inter. */}
        <Heading page className="break-words text-ink">
          {titleParts(post.title).map(({ text, keep }, i) => (keep
            ? <span key={i} className="inline-block whitespace-nowrap" style={{ font: 'inherit', letterSpacing: 'inherit' }}>{text}</span>
            : text))}
        </Heading>

        {/* Picture + author, date, read time + share, one row. The picture stays right after the title in the HTML.
            A post with no picture gets the plank panel in the same small box. */}
        <div className="mb-4 mt-3 flex items-center gap-2 min-[375px]:gap-3">
          <div className="relative h-[60px] w-14 shrink-0 overflow-hidden rounded-photo bg-band min-[375px]:h-[68px] min-[375px]:w-[76px] sm:h-[72px] sm:w-[104px]">
            <BlogImage
              src={post.featured_image}
              alt={post.image_alt_text || post.title}
              className="object-cover"
              sizes="(max-width: 768px) 100vw, 768px"
              priority
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-[3px] text-label text-second sm:text-note">
            <span className="font-bold">
              {post.author_name || 'BBS Flooring Team'}
            </span>
            {post.published_at && (
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                {formatDate(post.published_at, true)}
              </span>
            )}
            {post.read_time && (
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {post.read_time} min read
              </span>
            )}
          </div>
          <button
            onClick={handleShare}
            className="inline-flex min-h-tap min-w-tap shrink-0 flex-col items-center justify-center gap-0.5 rounded-button text-note font-semibold text-link underline-offset-4 hover:underline min-[375px]:flex-row min-[375px]:gap-1.5"
            aria-label="Share article"
          >
            <Share2 className="w-4 h-4" /> Share
          </button>
        </div>

        {/* Quick-reference / "short answer" card: the existing excerpt above the body, and the one shop link under it.
            The link stays OUTSIDE the <aside>: that block is what an AI answer quotes. */}
        {post.excerpt ? (
          <div className="mb-5 flex flex-col rounded-info bg-band p-4">
            <aside>
              <div className="mb-1.5 flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-link" />
                <span className="text-label font-bold uppercase tracking-wider text-link">The Short Answer</span>
              </div>
              <p className="text-body font-medium text-ink">
                {post.excerpt}
              </p>
            </aside>
            {topLink && shopButton('mt-3')}
          </div>
        ) : topLink && <div className="mb-4 flex">{shopButton('')}</div>}

        <ArticleBody content={post.content} productType={inferProductType(post)} />
      </article>

      {/* Category-Contextual Internal Links */}
      {post.category && (() => {
        const linkMap = {
          flooring_tips: [
            { href: '/products', label: 'Browse 1,000+ Flooring Products', icon: '🏠' },
            { href: '/quote-calculator', label: 'Get a Free Quote', icon: '💰' },
            { href: '/compare', label: 'Compare Flooring Types', icon: '⚖️' },
          ],
          installation_guide: [
            { href: '/installation', label: 'Professional Installation', icon: '🔨' },
            { href: '/free-measurement', label: 'Book a Free Measurement', icon: '📏' },
            { href: '/flooring-installation-cost', label: 'Installation Cost Calculator', icon: '💰' },
          ],
          design_trends: [
            { href: '/gallery', label: 'Project Gallery & Inspiration', icon: '📸' },
            { href: '/vinyl', label: 'Shop Vinyl Flooring', icon: '🏠' },
            { href: '/engineered-hardwood', label: 'Shop Engineered Hardwood', icon: '🪵' },
          ],
          product_reviews: [
            { href: '/products', label: 'Browse All Products', icon: '🛒' },
            { href: '/vidar-flooring', label: 'Vidar Collection', icon: '🌳' },
            { href: '/quote-calculator', label: 'Get Your Quote', icon: '💰' },
          ],
          maintenance: [
            { href: '/hardwood-refinishing', label: 'Hardwood Refinishing', icon: '✨' },
            { href: '/products', label: 'Shop Replacement Flooring', icon: '🏠' },
            { href: '/contact', label: 'Ask an Expert', icon: '💬' },
          ],
          company_news: [
            { href: '/about', label: 'About BBS Flooring', icon: '📖' },
            { href: '/flooring-showroom-markham', label: 'Visit Our Showroom', icon: '📍' },
            { href: '/free-measurement', label: 'Book a Free Measurement', icon: '📏' },
          ],
        };
        const links = linkMap[post.category] || linkMap.flooring_tips;
        return (
          <div className="mt-12 bg-slate-50 rounded-xl p-6 border border-slate-200">
            <h3 className="text-base font-bold text-slate-800 mb-4">Related Products & Services</h3>
            <div className="grid sm:grid-cols-3 gap-2.5">
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="flex items-center gap-3 p-3 bg-white rounded-lg border border-slate-100 hover:border-amber-300 hover:shadow-sm transition-all group"
                >
                  <span className="text-lg">{link.icon}</span>
                  <span className="text-sm font-medium text-slate-700 group-hover:text-amber-600 transition-colors">{link.label}</span>
                </Link>
              ))}
            </div>
          </div>
        );
      })()}

      {/* CTA Block */}
      <div className="mt-12 bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl p-7 sm:p-8 md:p-10 text-white">
        <h2 className="text-2xl md:text-3xl font-bold mb-2">Ready to Transform Your Floors?</h2>
        <p className="text-slate-300 mb-6 text-sm sm:text-base max-w-xl">
          Get expert advice and a free in-home measurement. 1,000+ products in stock, professional installation, and wholesale-direct pricing.
        </p>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/free-measurement" className="inline-flex items-center gap-2 bg-amber-500 hover:bg-amber-600 text-slate-900 font-semibold px-5 py-2.5 sm:px-6 sm:py-3 rounded-xl transition-colors text-sm sm:text-base">
            <Ruler className="w-4 h-4" /> Free Measurement
          </Link>
          <a href="tel:6474281111" className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white font-semibold px-5 py-2.5 sm:px-6 sm:py-3 rounded-xl transition-colors border border-white/20 text-sm sm:text-base">
            <Phone className="w-4 h-4" /> (647) 428-1111
          </a>
        </div>
        <div className="flex flex-wrap items-center gap-3 mt-4 text-xs sm:text-sm text-slate-400">
          <span className="flex items-center gap-1"><Star className="w-3.5 h-3.5 text-amber-400" /> {GOOGLE_RATING}★ on Google</span>
          <span className="hidden sm:inline">·</span>
          <span>Serving Markham, Toronto & Durham</span>
        </div>
      </div>

      {/* Related Articles */}
      {relatedPosts.length > 0 && (
        <div className="mt-14 pt-10 border-t border-slate-200">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-800">Keep Reading</h2>
            <Link href="/blog" className="text-sm text-amber-600 hover:text-amber-700 font-medium flex items-center gap-1">
              All articles <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {relatedPosts.map((rp) => (
              <Link key={rp.id} href={`/blog/${rp.slug}`} className="group">
                <article className="bg-white rounded-xl overflow-hidden border border-slate-200 hover:shadow-lg hover:border-slate-300 transition-all h-full flex flex-col">
                  <div className="relative aspect-[16/10] overflow-hidden">
                    <BlogImage
                      src={rp.featured_image}
                      alt={rp.image_alt_text || rp.title}
                      className="object-cover group-hover:scale-105 transition-transform duration-500"
                      sizes="(max-width: 768px) 100vw, 33vw"
                    />
                  </div>
                  <div className="p-4 flex flex-col flex-1">
                    {rp.neighbourhood && (
                      <div className="flex items-center gap-1 text-amber-600 text-xs font-medium mb-1.5">
                        <MapPin className="w-3 h-3" />
                        {rp.neighbourhood}
                      </div>
                    )}
                    <h3 className="font-semibold text-slate-800 group-hover:text-amber-600 transition-colors line-clamp-2 text-sm leading-snug mb-1.5">
                      {rp.title}
                    </h3>
                    <p className="text-xs text-slate-500 line-clamp-2 flex-1">{rp.excerpt}</p>
                    <div className="flex items-center gap-2 text-xs text-slate-400 mt-2 pt-2 border-t border-slate-100">
                      {rp.published_at && <span>{formatDate(rp.published_at)}</span>}
                      {rp.read_time && <span>· {rp.read_time} min</span>}
                    </div>
                  </div>
                </article>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
