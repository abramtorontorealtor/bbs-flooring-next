import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Star } from 'lucide-react';
import { GOOGLE_REVIEW_STATS } from '@/data/googleReviews';
import HeroCtaLink from '@/components/HeroCtaLink';

// The room is the product's own lead photo, not a BBS installation.
const featuredFloor = 'halo-naf-12mm-waterproof-laminate-plus';

// Starting prices are the original home page offers. In particular, the
// engineered price is a sale offer, not the standard starting price.
const materials = [
  { name: 'Laminate', href: '/laminate', note: 'From $1.49', image: '/images/naf/nova-naf-12mm-waterproof-laminate-plus-1.webp' },
  { name: 'Vinyl', href: '/vinyl', note: 'From $1.89', image: '/images/naf/mykonos-naf-classic-7mm-vinyl-flooring-1.webp' },
  { name: 'Engineered', href: '/engineered-hardwood', note: 'Sale from $3.19', image: '/images/naf/cedar-naf-5-inch-white-oak-click-engineered-hardwood-flooring-1.webp' },
  { name: 'Solid wood', href: '/solid-hardwood', note: 'Solid hardwood', image: '/images/naf/tan-naf-4-3-4-exotic-walnut-solid-hardwood-flooring-1.webp' },
  { name: 'Waterproof', href: '/waterproof-flooring', note: 'SPC and WPC', image: '/images/naf/volga-naf-aquawood-wpc-10mm-vinyl-flooring-1.webp' },
  { name: 'Clearance', href: '/clearance', note: 'Closeout deals', image: 'https://cdn.bbsflooring.ca/storage/v1/object/public/blog-images/categories/clearance.webp' },
];

export default function Showroom() {
  return (
    <>
      <section className="bg-stone-100">
        <div className="mx-auto max-w-[1680px] md:grid md:grid-cols-[46%_54%]">
          <div className="relative h-[clamp(190px,55vw,340px)] md:order-last md:h-auto md:min-h-[clamp(350px,31vw,520px)]">
            <Image
              src={`/images/naf/${featuredFloor}-0.webp`}
              alt="Halo laminate in a sunlit living room with a cream sofa and a red chair"
              fill priority fetchPriority="high"
              sizes="(max-width: 767px) 100vw, 54vw"
              className="object-cover object-[center_58%]"
            />
            <HeroCtaLink
              href={`/products/${featuredFloor}`}
              cta="hero_featured_floor"
              className="group absolute bottom-[10%] right-[6%] flex min-h-11 items-center gap-3 rounded-full text-xs font-semibold text-slate-900 sm:text-sm"
            >
              <span className="size-3 rounded-full border-2 border-white bg-slate-900 ring-[6px] ring-white/50" />
              <span className="flex items-center gap-1.5 rounded-full bg-white px-3 py-2 shadow-sm group-hover:underline">
                Shop Halo laminate <ArrowUpRight size={16} aria-hidden />
              </span>
            </HeroCtaLink>
          </div>
          <div className="self-center px-4 py-5 sm:px-8 md:py-10 lg:pl-[max(3rem,calc((100vw-76rem)/2))] min-[1680px]:pl-[232px]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-medium text-slate-700 sm:text-sm">
              <span className="flex items-center gap-1.5 font-semibold text-slate-900">
                <Star className="size-[17px] fill-amber-500 text-amber-500" aria-hidden />
                {GOOGLE_REVIEW_STATS.averageRating} on Google
              </span>
              <span className="border-l border-stone-300 pl-3">Family owned since 2012</span>
            </div>
            <h1 className="mt-2 text-[clamp(1rem,4.95vw,1.5rem)] font-medium leading-snug tracking-tight sm:mt-4 lg:text-2xl">
              <span className="inline-block w-full text-[clamp(1.5rem,8.2vw,3rem)] font-extrabold leading-[1.1] tracking-[-0.05em] md:mb-3 md:text-[clamp(2.375rem,4.6vw,4.5rem)] md:leading-none">Markham Flooring Store.</span>{' '}
              1,000+ Floors. Wholesale Prices.
            </h1>
            <p className="mt-2 hidden text-slate-700 md:block lg:text-lg">Installed by our own crew across the GTA.</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 md:mt-6 lg:gap-x-7">
              <HeroCtaLink href="/products" cta="hero_shop" className="flex min-h-12 items-center gap-3 rounded-lg bg-amber-500 px-5 text-[15px] font-bold hover:bg-amber-400 sm:text-base lg:min-h-14 lg:px-7">
                Shop all floors <ArrowRight size={19} aria-hidden />
              </HeroCtaLink>
              <HeroCtaLink href="/free-measurement" cta="hero_measure" className="flex min-h-11 items-center text-sm font-semibold underline decoration-stone-400 underline-offset-4 hover:decoration-slate-900 lg:text-base">
                Free measurement
              </HeroCtaLink>
            </div>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-8 md:py-10">
        <div className="mb-3 flex items-baseline justify-between gap-2 md:mb-5">
          <h2 className="text-[23px] font-bold tracking-tight md:text-3xl">Shop by type</h2>
          <p className="text-[13px] text-slate-600 md:text-sm">Prices per sq ft</p>
        </div>
        <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:gap-5 lg:grid-cols-6">
          {materials.map(({ name, href, note, image }) => (
            <Link key={href} href={href} className="group min-w-0">
              <div className="relative mb-2 aspect-[1.45] overflow-hidden rounded-lg bg-stone-100 sm:aspect-[1.6] lg:aspect-[1.35]">
                <Image src={image} alt={name === 'Engineered' ? 'Engineered hardwood' : `${name} flooring`} fill sizes="(max-width: 1023px) 32vw, 190px" className="object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105" />
              </div>
              <div className="flex items-center justify-between text-sm font-bold leading-5 tracking-tight group-hover:underline sm:text-base">
                {name}<ArrowUpRight className="hidden size-4 sm:block" aria-hidden />
              </div>
              <p className="mt-0.5 text-xs font-medium text-slate-600 sm:text-sm">{note}</p>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
