import { Band, Heading } from '@/components/ui/storefront';
import { Button } from '@/components/ui/button';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Star, Tag } from 'lucide-react';
import { GOOGLE_REVIEW_STATS } from '@/data/googleReviews';
import HeroCtaLink from '@/components/HeroCtaLink';

// The room is the product's own lead photo, not a BBS installation.
const featuredFloor = 'halo-naf-12mm-waterproof-laminate-plus';

// Starting prices are the original home page offers. In particular, the
// engineered price is a sale offer, not the standard starting price.
const materials = [
  { name: 'Laminate', href: '/laminate', note: 'From C$1.49', image: '/images/naf/nova-naf-12mm-waterproof-laminate-plus-1.webp' },
  { name: 'Vinyl', href: '/vinyl', note: 'From C$1.89', image: '/images/naf/mykonos-naf-classic-7mm-vinyl-flooring-1.webp' },
  { name: 'Engineered', href: '/engineered-hardwood', note: 'Sale from C$3.19', image: '/images/naf/cedar-naf-5-inch-white-oak-click-engineered-hardwood-flooring-1.webp' },
  { name: 'Hardwood', href: '/solid-hardwood', note: 'Solid planks', image: 'https://cdn.bbsflooring.ca/storage/v1/object/public/blog-images/categories/solid-hardwood.webp' },
  { name: 'Waterproof', href: '/waterproof-flooring', note: 'SPC and WPC', image: '/images/naf/volga-naf-aquawood-wpc-10mm-vinyl-flooring-1.webp' },
  { name: 'Clearance', href: '/clearance', note: 'Closeout deals', image: 'https://cdn.bbsflooring.ca/storage/v1/object/public/blog-images/categories/clearance.webp' },
];

export default function Showroom() {
  return (
    <>
      <section className="bg-band">
        <div className="mx-auto max-w-[1680px] md:grid md:grid-cols-2 lg:grid-cols-[46%_54%]">
          {/* Explicit positions keep the streamed room in place. The whole
              photograph and its separate caption share one tracked link. */}
          <HeroCtaLink href={`/products/${featuredFloor}`} cta="hero_featured_floor"
            className="group flex flex-col md:col-start-2 md:row-start-1">
            <span className="relative block h-[clamp(176px,50vw,min(340px,30svh))] sm:h-[clamp(210px,38svh,340px)] md:h-auto md:min-h-[clamp(320px,28vw,470px)] md:flex-1">
              <Image
                src={`/images/naf/${featuredFloor}-0.webp`}
                alt="Halo laminate in a sunlit living room with a cream sofa and a red chair"
                fill priority fetchPriority="high"
                sizes="(max-width: 767px) 100vw, 54vw"
                className="object-cover object-[center_58%]"
              />
            </span>
            <span className="mx-gutter flex min-h-tap items-center gap-1 text-note font-semibold text-link underline underline-offset-4 group-hover:text-ink md:mx-0">
              Shop Halo laminate <ArrowUpRight size={16} aria-hidden />
            </span>
          </HeroCtaLink>
          <div className="self-center px-gutter pb-section md:col-start-1 md:row-start-1 md:px-5 md:py-section lg:pr-gutter lg:pl-[clamp(2rem,calc((100vw-76rem)/2),232px)]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-3 text-label font-medium text-second sm:text-note md:border-0 md:pt-0">
              <span className="flex items-center gap-1.5 font-semibold text-ink">
                <Star className="size-4 fill-current text-action" aria-hidden />
                {GOOGLE_REVIEW_STATS.averageRating} on Google
              </span>
              <span className="border-l border-line pl-3">Family owned since 2012</span>
            </div>
            <Heading page className="mt-2 md:mt-4">
              Markham Flooring Store.{' '}
              <span className="mt-1 block text-lead tracking-lead md:mt-3">1,000+ Floors. Wholesale Prices.</span>
            </Heading>
            <p className="mt-1 hidden text-body text-second md:block">Installed by our own crew across the GTA.</p>
            <div className="mt-4 flex flex-wrap items-center gap-2 md:mt-6 lg:gap-4">
              <Button asChild kind="main">
                <HeroCtaLink href="/products" cta="hero_shop">
                  Shop all floors <ArrowRight size={18} aria-hidden />
                </HeroCtaLink>
              </Button>
              <Button asChild kind="second">
                <HeroCtaLink href="/free-measurement" cta="hero_measure">Free measure</HeroCtaLink>
              </Button>
            </div>
          </div>
        </div>
      </section>
      <Band>
        <div className="mb-3 flex items-baseline justify-between gap-2 md:mb-5 md:justify-start md:gap-6">
          <Heading>Shop by type</Heading>
          <p className="text-note text-second">Prices per sq ft</p>
        </div>
        <div className="grid grid-cols-3 gap-x-3 gap-y-4 sm:gap-5 lg:grid-cols-6">
          {materials.map(({ name, href, note, image }) => (
            <Link key={href} href={href} className="group min-w-0"
              aria-label={`${name === 'Engineered' ? 'Engineered hardwood' : name}, ${note}${note.includes('$') ? ' per square foot' : ''}`}>
              <div className="relative mb-1.5 aspect-[1.8] overflow-hidden rounded-photo bg-band sm:mb-2 sm:aspect-[1.6] lg:aspect-[1.35]">
                <Image src={image} alt={`${name} flooring sample`} fill sizes="(max-width: 1023px) 32vw, 190px" className="object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105" />
              </div>
              <div className="flex items-center justify-between text-note font-bold tracking-tight group-hover:underline sm:text-card-title">
                {href === '/clearance' ? (
                  <span className="inline-flex items-center gap-1 rounded-card bg-sale px-1.5 text-page">
                    <Tag className="hidden size-3.5 min-[384px]:block" aria-hidden />
                    {name}
                  </span>
                ) : name}
                <ArrowUpRight className="hidden size-4 sm:block" aria-hidden />
              </div>
              <p className="mt-0.5 text-label font-medium text-second max-[349px]:tracking-tight sm:text-note">{note}</p>
            </Link>
          ))}
        </div>
      </Band>
    </>
  );
}
