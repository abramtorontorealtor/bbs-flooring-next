import Link from 'next/link';
import { getSupabaseAdminClient, getSupabaseServerClient } from '@/lib/supabase';
import BlogPostClient from '@/components/BlogPostClient';
import DeepPageCapture from '@/components/DeepPageCapture';
import { JsonLd } from '@/lib/schemas';
import Breadcrumbs from '@/components/Breadcrumbs';
import { blogImageUrl } from '@/lib/blog-image';
import { keepsTopLink } from '@/lib/blog-top-link';

// --- Server-side internal-link computation (Phase A: blog -> money pages) ---
// Only cities with a live /flooring-in/{slug} page.
const NEIGHBOURHOOD_TO_CITY = {
  // Markham neighbourhoods
  'Markham': 'markham', 'Unionville': 'markham', 'Cornell': 'markham', 'Cachet': 'markham',
  'Cathedraltown': 'markham', 'Markham Village': 'markham', 'Old Markham Village': 'markham',
  'Berczy Village': 'markham', 'Wismer': 'markham', 'Downtown Markham': 'markham',
  'Milliken': 'markham', 'Greensborough': 'markham', 'Angus Glen': 'markham',
  'Box Grove': 'markham', 'Raymerville': 'markham', 'Legacy': 'markham',
  'Markville': 'markham', 'Bullock': 'markham', 'Vinegar Hill': 'markham',
  'Sherwood-Amberglen': 'markham', 'Vinegar Hill ': 'markham',
  // Scarborough
  'Agincourt': 'scarborough', 'Malvern': 'scarborough',
  // Richmond Hill
  'Oak Ridges': 'richmond-hill', 'Elgin Mills': 'richmond-hill',
  // Vaughan
  'Kleinburg': 'vaughan', 'Maple': 'vaughan', 'Concord': 'vaughan', 'Thornhill': 'vaughan',
  // Whitchurch-Stouffville → stouffville page exists
  'Ballantrae': 'stouffville', 'Stonehaven': 'stouffville', 'Vinegar Hill, Stouffville': 'stouffville',
  // Toronto
  'Bridle Path': 'toronto',
};

// City×product pages (data/cityProductData.js) have all been noindexed since
// Aug 2026 (Phase D), so posts no longer link to them: the city hub and the
// category page carry the links instead. Add a slug here only if its page is
// indexable again.
const LIVE_CITY_PRODUCT = new Set([]);

const PRODUCT_CATEGORY_PAGE = {
  vinyl: '/vinyl',
  hardwood: '/engineered-hardwood',
  'solid-hardwood': '/solid-hardwood',
  laminate: '/laminate',
  stair: '/stairs',
};
const PRODUCT_LABEL = {
  vinyl: 'Vinyl', hardwood: 'Engineered Hardwood', 'solid-hardwood': 'Solid Hardwood',
  laminate: 'Laminate', stair: 'Stairs',
};
const CITY_DISPLAY = {
  markham: 'Markham', scarborough: 'Scarborough', 'richmond-hill': 'Richmond Hill',
  vaughan: 'Vaughan', toronto: 'Toronto', stouffville: 'Stouffville',
};

function inferProductType(post) {
  const s = `${post?.title || ''} ${post?.slug || ''}`.toLowerCase();
  // 1) Explicit product mentions win (most specific first).
  if (s.includes('solid hardwood')) return 'solid-hardwood';
  if (s.includes('engineered') || s.includes('hardwood')) return 'hardwood';
  if (s.includes('vinyl') || s.includes('lvp') || s.includes('lvt') || s.includes('luxury vinyl') || s.includes('spc') || s.includes('wpc')) return 'vinyl';
  if (s.includes('laminate')) return 'laminate';
  if (s.includes('stair')) return 'stair';
  // 2) Intent-based fallback for research posts that never name a product.
  //    These map the reader's problem to the category that BEST solves it,
  //    so the capture block stays specific ("200+ vinyl floors") instead of
  //    the weak generic ("flooring options"). Verified against top-click blogs
  //    2026-07-17: waterproof/condo/basement/pet/kitchen/bathroom = vinyl intent;
  //    allergy/asthma & durable/hardest = hardwood intent.
  if (/(waterproof|water resistant|condo|basement|pet|dog|kitchen|bathroom|moisture|flood)/.test(s)) return 'vinyl';
  if (/(allerg|asthma|hypoallergenic|durab|hardest|scratch|traffic|resale|luxury|premium)/.test(s)) return 'hardwood';
  // 3) True catch-all: only for genuinely category-agnostic posts
  //    (e.g. "how much flooring do I need"). Return null -> generic capture.
  return null;
}

// city×product slug uses 'hardwood' for engineered HW pages
function cityProductSlug(productType, citySlug) {
  if (!citySlug) return null;
  const seg = productType === 'hardwood' ? 'hardwood-flooring'
    : productType === 'vinyl' ? 'vinyl-flooring'
    : productType === 'laminate' ? 'laminate-flooring'
    : null; // solid-hardwood & stair have no city pages yet
  if (!seg) return null;
  const slug = `${seg}-${citySlug}`;
  return LIVE_CITY_PRODUCT.has(slug) ? slug : null;
}

function buildInternalLinks(post) {
  if (!post) return [];
  const citySlug = NEIGHBOURHOOD_TO_CITY[post.neighbourhood] || null;
  const productType = inferProductType(post);
  const links = [];

  if (citySlug) {
    links.push({
      href: `/flooring-in/${citySlug}`,
      label: `Flooring in ${CITY_DISPLAY[citySlug] || citySlug} — Local Showroom & Prices`,
    });
    const cps = cityProductSlug(productType, citySlug);
    if (cps) {
      links.push({
        href: `/${cps}`,
        label: `${PRODUCT_LABEL[productType]} Flooring in ${CITY_DISPLAY[citySlug] || citySlug}`,
      });
    }
  }
  if (productType && PRODUCT_CATEGORY_PAGE[productType]) {
    links.push({
      href: PRODUCT_CATEGORY_PAGE[productType],
      label: productType === 'vinyl'
        ? 'Shop LVP & Vinyl Plank Flooring'
        : `Browse All ${PRODUCT_LABEL[productType]} Flooring`,
    });
  }
  // Commercial bridges (Oct 20 2026): informational posts carry ~70k impr/mo but
  // never pointed at the pages that sell. Exact-match anchors to the striking-
  // distance pages (/clearance pos ~10 for "flooring sale"/"hardwood sale",
  // /flooring-cost-toronto-2026 for the "flooring cost" cluster).
  const text = `${post.title || ''} ${post.slug || ''} ${post.excerpt || ''}`.toLowerCase();
  if (/(cost|price|pricing|budget|cheap|afford|how much|sale|clearance|deal|discount|value)/.test(text)) {
    links.push({ href: '/flooring-cost-toronto-2026', label: 'Flooring Cost Guide — Toronto & GTA Prices (2026)' });
  }
  links.push({ href: '/clearance', label: 'Flooring Sale & Clearance — Hardwood, Vinyl & Laminate up to 30% Off' });
  // De-dupe by href, cap at 5
  const seen = new Set();
  return links.filter((l) => (seen.has(l.href) ? false : (seen.add(l.href), true))).slice(0, 5);
}

// ISR: revalidate blog posts every hour
export const revalidate = 3600;

// Pre-generate published blog posts at build time
export async function generateStaticParams() {
  try {
    const supabase = getSupabaseAdminClient() || getSupabaseServerClient();
    if (!supabase) return [];
    const { data: posts } = await supabase
      .from('blog_posts')
      .select('slug')
      .eq('status', 'published')
      .not('slug', 'is', null);
    return (posts || []).map((p) => ({ slug: p.slug }));
  } catch {
    return [];
  }
}

async function getPost(slug) {
  const supabase = getSupabaseAdminClient() || getSupabaseServerClient();
  if (!supabase) return null;
  const { data: posts, error } = await supabase
    .from('blog_posts')
    .select('*')
    .eq('slug', slug)
    .eq('status', 'published')
    .limit(1);
  if (error) console.error('[BlogPost] Server fetch error:', error.message);
  return posts?.[0] || null;
}

// Strip trailing "| BBS Flooring" — root layout template adds it
// FAQPage JSON-LD for posts whose body has an in-body FAQ section (<h2>FAQ…</h2>
// followed by <h3>Q</h3><p>A</p> pairs) but no FAQPage script of its own. Posts that
// already embed a FAQPage <script> in `content` (cannon v3 output) are left alone so we
// never emit two FAQPage blocks for one URL. Returns null when <2 clean Q/A pairs.
function stripTags(s) {
  return String(s || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}
function buildFaqSchema(post, slug) {
  const html = post?.content;
  if (!html || typeof html !== 'string') return null;
  if (/FAQPage/.test(html)) return null; // already carries its own schema
  const h2 = /<h2[^>]*>[^<]*(?:Frequently Asked|FAQ)[^<]*<\/h2>/i.exec(html);
  if (!h2) return null;
  let section = html.slice(h2.index + h2[0].length);
  const next = /<h2\b/i.exec(section);
  if (next) section = section.slice(0, next.index);
  const pairRe = /<h3[^>]*>([\s\S]*?)<\/h3>[\s+]*<p[^>]*>([\s\S]*?)<\/p>/gi;
  const faqs = [];
  let m;
  while ((m = pairRe.exec(section)) !== null) {
    const q = stripTags(m[1]).replace(/^\d+[.)]\s*/, '');
    const a = stripTags(m[2]);
    if (q.length >= 8 && a.length >= 20) faqs.push({ q, a });
    if (faqs.length >= 12) break;
  }
  if (faqs.length < 2) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': `https://bbsflooring.ca/blog/${slug}#faq`,
    mainEntity: faqs.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  };
}

const SITE_SHARE_IMAGE = 'https://cdn.bbsflooring.ca/storage/v1/object/public/Base44/hero-optimized-v2.webp';

function cleanTitle(t) { return t ? t.replace(/\s*\|\s*BBS\s*Flooring\s*$/i, '').trim() : t; }

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) return { title: 'Blog Post Not Found' };
  const title = cleanTitle(post.seo_title || post.title);
  // A shared link never points at a dead picture: the post's own, else the site's share picture (app/layout.js).
  const shareImage = blogImageUrl(post.featured_image) || SITE_SHARE_IMAGE;
  return {
    title,
    description: post.seo_description || post.excerpt,
    alternates: { canonical: `/blog/${slug}` },
    keywords: post.keywords || undefined,
    openGraph: {
      title,
      description: post.seo_description || post.excerpt,
      type: 'article',
      images: [shareImage],
      publishedTime: post.created_at,
      modifiedTime: post.updated_at || post.created_at,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description: post.seo_description || post.excerpt,
      images: [shareImage],
    },
  };
}

export default async function BlogPostPage({ params }) {
  const { slug } = await params;
  const post = await getPost(slug);

  // BlogPosting JSON-LD
  const articleSchema = post ? {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.seo_title || post.title,
    description: post.seo_description || post.excerpt,
    image: blogImageUrl(post.featured_image) || undefined,
    datePublished: post.created_at,
    dateModified: post.updated_at || post.created_at,
    author: {
      '@type': 'Person',
      name: post.author || 'BBS Flooring Team',
    },
    publisher: {
      '@type': 'Organization',
      '@id': 'https://bbsflooring.ca/#business',
      name: 'BBS Flooring',
      logo: {
        '@type': 'ImageObject',
        url: 'https://cdn.bbsflooring.ca/storage/v1/object/public/blog-images/bbs-logo-official-v2.png',
      },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `https://bbsflooring.ca/blog/${slug}`,
    },
  } : null;

  // Breadcrumb JSON-LD
  const breadcrumbSchema = post ? {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://bbsflooring.ca/' },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://bbsflooring.ca/blog' },
      { '@type': 'ListItem', position: 3, name: post.title },
    ],
  } : null;

  const faqSchema = post ? buildFaqSchema(post, slug) : null;

  const allLinks = buildInternalLinks(post);
  const captureProductType = post ? inferProductType(post) : null;
  // The link to this post's floor is MOVED to the first screen, not copied: out of the list below when the
  // category is right for the subject (lib/blog-top-link.js), or out of DeepPageCapture when there is none.
  const generic = Boolean(post) && !captureProductType;
  const moved = captureProductType && keepsTopLink({ ...post, type: captureProductType })
    ? allLinks.find((l) => l.href === PRODUCT_CATEGORY_PAGE[captureProductType])
    : null;
  const topLink = generic ? { href: '/products', label: 'Shop our in-stock flooring options' } : moved || null;
  const internalLinks = allLinks.filter((l) => l !== moved);

  return (
    <>
      {articleSchema && (
        <JsonLd data={faqSchema ? [articleSchema, breadcrumbSchema, faqSchema] : [articleSchema, breadcrumbSchema]} />
      )}
      <BlogPostClient slug={slug} initialPost={post} topLink={topLink} />
      {internalLinks.length > 0 && (
        <nav
          aria-label="Related local flooring pages"
          className="max-w-3xl mx-auto px-4 sm:px-6 -mt-4 mb-12"
        >
          <div className="bg-amber-50 rounded-xl p-6 border border-amber-200">
            <h2 className="text-base font-bold text-slate-800 mb-3">
              Shop Flooring &amp; Local Pages
            </h2>
            <ul className="space-y-2">
              {internalLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-amber-700 hover:text-amber-900 font-medium underline underline-offset-2"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      )}
      {post && <DeepPageCapture productType={captureProductType} withoutBrowseLink={generic} />}
    </>
  );
}
