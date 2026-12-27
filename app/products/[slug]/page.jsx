import { Suspense, cache } from 'react';
import { notFound } from 'next/navigation';
import ProductDetailClient from '@/components/ProductDetailClient';
import { entities } from '@/lib/base44-compat-server';
import { getSupabaseServerClient } from '@/lib/supabase';
import { generateProductMetaTags, generateProductSchema, generatePromoProductSchema } from '@/lib/seo';
import { getSuppliesCatalog } from '@/lib/suppliesCatalog';
import { slimKitCatalog } from '@/lib/installKit';
import { getProductDocuments } from '@/lib/productDocuments';
import { withOptionVeneer } from '@/lib/veneer';
import { withOptionClick } from '@/lib/clickFloor';

// ISR: revalidate product pages every hour
export const revalidate = 3600;

// Pre-generate all parent product pages at build time
export async function generateStaticParams() {
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) return [];
    const { data: products } = await supabase
      .from('products')
      .select('slug')
      .eq('is_variant', false)
      .not('slug', 'is', null);
    return (products || []).map((p) => ({ slug: p.slug }));
  } catch {
    return [];
  }
}

// Fetch product server-side (shared between metadata + page render).
// Wrapped in React.cache so generateMetadata + the page render dedupe to ONE
// Supabase round-trip per request instead of 2x (C-P02). Cache is per-request.
const getProduct = cache(async (slug) => {
  try {
    const products = await entities.Product.filter({ slug });
    if (products?.[0]) return products[0];
    const lcProducts = await entities.Product.filter({ slug: slug.toLowerCase() });
    return lcProducts?.[0] || null;
  } catch {
    return null;
  }
});

// Fetch product by UUID (for parent lookup from child variants)
async function getProductById(id) {
  try {
    return await entities.Product.get(id);
  } catch {
    return null;
  }
}

// Fetch child variants for a parent product
async function getChildVariants(parentId) {
  try {
    return await entities.Product.filter({ parent_product_id: parentId });
  } catch {
    return [];
  }
}

// Collection siblings — the other colours of the same brand + collection +
// category (Phase 2, memory/COLLECTION-SIBLINGS-PLAN.md). Server-side + cached
// so the swatch strip is SSR'd with real <a href> links (crawlable internal-link
// cluster for collection queries). Oct 15 2026: colour-PARENTS (Vidar/Wickham —
// one parent per colour, variants = width/grade) now get siblings too: other
// parents of the same brand+collection. Child variants never do (filtered via
// is_variant/parent_product_id). Returns [] (strip renders nothing) when < 2 rows.
// category + wear_layer: the strip tags every colour that is 3mm+ veneer (lib/veneer.js). For colour-parents
// the options are read too (variants_json, server-side only: withOptionVeneer turns it into veneer_mix and
// drops it), so a colour whose 3mm+ veneer is an option (Impressive 2mm / 4mm) is tagged as well.
const SIBLING_COLUMNS = 'id, slug, name, colour, brand, collection, category, wear_layer, image_url, image_alt_text, price_per_sqft, sale_price_per_sqft, starting_price, has_variants, hide_price, in_stock';
const getSiblings = cache(async (product) => {
  try {
    if (!product?.brand || !product?.collection || !product?.category) return [];
    if (product.is_variant || product.parent_product_id) return [];
    const isParent = Boolean(product.is_parent_product || product.has_variants);
    const supabase = getSupabaseServerClient();
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('products')
      .select(isParent ? `${SIBLING_COLUMNS}, variants_json` : SIBLING_COLUMNS)
      .eq('brand', product.brand)
      .eq('collection', product.collection)
      .eq('category', product.category)
      .eq('is_variant', false)
      .eq('is_parent_product', isParent)
      .eq('is_archived_variant', false)
      .not('slug', 'is', null)
      .order('name', { ascending: true })
      .limit(60);
    if (error) return [];
    // withOptionClick first: it reads variants_json, withOptionVeneer drops it.
    const rows = (data || []).map(withOptionClick).map(withOptionVeneer);
    return rows.length >= 2 ? rows : [];
  } catch {
    return [];
  }
});

// Same colour, other collections (Nov 30 2026, Abram: Tosca "Marble Grey" lives in
// Monarch 7½" / Noble 6½" / Royal Oak 6" / Magic 5" as four flat, indexed PDPs and
// search "feels all over the place"). These stay separate products (different
// width/thickness/price/locking — and each page earns its own traffic), so instead
// of variants we SSR a "also available in" strip: same brand + colour + category,
// different collection. Real links, crawlable. [] when nothing else matches.
const COLOUR_MATCH_COLUMNS = 'id, slug, name, colour, brand, collection, category, wear_layer, image_url, image_alt_text, price_per_sqft, sale_price_per_sqft, in_stock, dimensions, thickness, grade';
const getColourMatches = cache(async (product) => {
  try {
    if (!product?.brand || !product?.colour || !product?.category) return [];
    if (product.is_variant || product.parent_product_id) return [];
    const supabase = getSupabaseServerClient();
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('products')
      .select(`${COLOUR_MATCH_COLUMNS}, variants_json`)
      .eq('brand', product.brand)
      .eq('category', product.category)
      .ilike('colour', product.colour)
      .eq('is_variant', false)
      .eq('is_archived_variant', false)
      .neq('id', product.id)
      .not('slug', 'is', null)
      .order('price_per_sqft', { ascending: true, nullsFirst: false })
      .limit(12);
    if (error) return [];
    // Different collection only — same-collection rows are the sibling strip's job.
    // variants_json is read for the 3mm+ tag only (withOptionVeneer drops it before the rows reach the browser).
    return (data || []).map(withOptionVeneer).filter((r) => r.collection && r.collection !== product.collection);
  } catch {
    return [];
  }
});

// Dynamic metadata based on product slug
export async function generateMetadata({ params }) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) {
    return {
      title: 'Product Not Found',
      robots: { index: false, follow: true },
    };
  }
  // Fetch child variants for dynamic meta descriptions on parent products
  const childVariants = product.is_parent_product
    ? await getChildVariants(product.id)
    : [];
  const hidePrice = product.hide_price === true;
  const meta = generateProductMetaTags(product, product.category, childVariants, { hidePrice });

  // Child variants canonical → parent product (prevents 191 thin pages indexing)
  let canonicalSlug = slug;
  if (product.parent_product_id) {
    const parent = await getProductById(product.parent_product_id);
    if (parent?.slug) canonicalSlug = parent.slug;
  }

  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: `/products/${canonicalSlug}` },
    openGraph: {
      title: meta.title,
      description: meta.description,
      images: product.image_url ? [{ url: product.image_url }] : [],
    },
    // Prevent child variant pages from being indexed — canonical + noindex belt-and-suspenders
    ...(product.parent_product_id ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function ProductDetailPage({ params }) {
  const { slug } = await params;
  const product = await getProduct(slug);

  // Return proper 404 for missing products (not a soft 404 with 200 status)
  if (!product) {
    notFound();
  }

  // Fetch child variants server-side for ProductGroup JSON-LD
  const childVariants = product?.is_parent_product
    ? await getChildVariants(product.id)
    : [];
  const [siblings, colourMatches] = await Promise.all([getSiblings(product), getColourMatches(product)]);
  // Manufacturer documents (Docs P3, Sep 14 2026): brand-level + this
  // collection's warranty / install / care / TDS / SDS PDFs, served from
  // /docs/<path>. Child variants resolve through their parent's brand +
  // collection when the row carries them; variant rows often have a NULL
  // collection, so fall back to the parent's brand + collection.
  let docSubject = product;
  if (!product.collection && product.parent_product_id) {
    const parent = await getProductById(product.parent_product_id);
    if (parent?.brand) docSubject = { brand: parent.brand, collection: parent.collection || null };
  }
  const documents = await getProductDocuments(docSubject);
  // Supplies catalog (S2, Sep 12 2026) — DB-backed, cached ~10min, falls back
  // to the static catalog on a DB hiccup. Fetched once server-side and passed
  // down so the client Install Kit never needs its own DB round trip.
  // Oct 3 2026: slimmed to the 6 Install Kit rows only — the full catalog
  // serialized to ~1.5 MB per PDP and drove ISR writes +732% (see installKit.js).
  const suppliesCatalog = slimKitCatalog(await getSuppliesCatalog());

  // JSON-LD: ProductGroup + hasVariant + AggregateOffer for parents, single Product for others
  const hidePrice = product?.hide_price === true;
  // Skip product schema entirely for hide_price products — Google requires
  // either offers or aggregateRating for Product/ProductGroup rich results.
  // Emitting without either just generates GSC validation errors.
  const productSchema = (product && !hidePrice)
    ? generateProductSchema(product, 'https://bbsflooring.ca', childVariants, { hidePrice, siblings, documents })
    // hide_price colour with options on a live supplier promo: schema for those options only (else null).
    : generatePromoProductSchema(product, 'https://bbsflooring.ca', { documents });

  return (
    <>
      {productSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }}
        />
      )}

      {/* 
        initialProduct provides server-fetched data to React Query's initialData.
        The Suspense fallback renders a lightweight shell with the hero image
        so users see content immediately while JS loads and hydrates.
      */}
      <Suspense fallback={
        product ? (
          <div className="min-h-screen bg-page text-ink px-gutter pt-11 lg:pt-14 pb-8">
            <div className="mx-auto max-w-[1216px] grid lg:grid-cols-[minmax(0,1fr)_minmax(380px,480px)] lg:grid-rows-[auto_1fr] gap-x-10">
              <div className={`aspect-[4/3] md:aspect-square rounded-photo overflow-hidden bg-band row-start-2 lg:row-start-1 lg:row-span-2 ${product.is_parent_product || product.additional_images?.length ? 'md:ml-[88px]' : ''}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={product.image_url || '/images/product-placeholder.svg'}
                  alt={product.image_alt_text || product.name}
                  className="w-full h-full object-cover"
                  fetchPriority="high"
                />
              </div>
              <div className="contents">
                <div className="pb-12 lg:col-start-2">
                  <div className="min-h-6 mb-1 flex items-center text-xs font-bold uppercase tracking-widest text-second">{product.brand}</div>
                  <h1 className="font-display text-product-name tracking-title text-ink mb-1">{product.name}</h1>
                </div>
                <div className="mt-3 lg:mt-0 lg:col-start-2">
                  {!hidePrice && product.price_per_sqft > 0 && (
                    <div className="text-product-price tabular-nums text-ink">
                      C${product.price_per_sqft.toFixed(2)}/sqft
                    </div>
                  )}
                  <div className="h-8 bg-band rounded w-1/2 animate-pulse" />
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="min-h-screen bg-page text-ink px-gutter pt-11 lg:pt-14 pb-8">
            <div className="mx-auto max-w-[1216px] grid lg:grid-cols-[minmax(0,1fr)_minmax(380px,480px)] lg:grid-rows-[auto_1fr] gap-x-10">
              <div className="aspect-[4/3] md:aspect-square bg-band rounded-photo row-start-2 lg:row-start-1 lg:row-span-2 animate-pulse" />
              <div className="contents">
                <div className="h-8 bg-band rounded w-1/4 animate-pulse" />
                <div className="h-12 bg-band rounded w-3/4 animate-pulse" />
                <div className="h-6 bg-band rounded w-1/2 animate-pulse" />
              </div>
            </div>
          </div>
        )
      }>
        <ProductDetailClient slug={slug} initialProduct={product} initialSiblings={siblings} initialColourMatches={colourMatches} suppliesCatalog={suppliesCatalog} documents={documents} />
      </Suspense>
    </>
  );
}
