import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, ArrowUpRight, Star } from 'lucide-react';
import { stairsImages, flooringImages } from '@/data/galleryImages';
import { GOOGLE_REVIEWS, GOOGLE_REVIEW_STATS } from '@/data/googleReviews';
import HeroCtaLink from '@/components/HeroCtaLink';

// Describe only what is visible. The gallery doesn't identify the exact
// floor, address or completion date of each job.
const projects = [
  { photo: stairsImages[42], caption: 'Matching stairs and hallway' },
  { photo: flooringImages[0], caption: 'Laminate kitchen floor' },
  { photo: stairsImages[38], caption: 'Dark treads with white risers' },
];
const services = [
  ['Installation', '/installation'],
  ['Stair renovation', '/stairs'],
  ['Refinishing', '/hardwood-refinishing'],
  ['Carpet removal', '/carpet-removal'],
];
const review = GOOGLE_REVIEWS.find(item => item.id === 'melanie-2025');

export default function Installation() {
  return (
    <section className="bg-stone-100">
      <div className="mx-auto max-w-7xl px-4 py-7 sm:px-8 md:py-12">
        <div className="mb-4 flex items-center justify-between gap-4 md:mb-6">
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-widest text-amber-800">2,000+ installs since 2012</p>
            <h2 className="text-[23px] font-bold leading-tight tracking-tight md:text-3xl">Our crew’s work</h2>
          </div>
          <Link href="/gallery" className="flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline">Gallery <ArrowUpRight size={17} aria-hidden /></Link>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5">
          {projects.map(({ photo, caption }, index) => (
            <Link key={photo.url} href="/gallery" className={`group ${index === 0 ? 'col-span-2 md:col-span-1' : ''}`}>
              <div className={`relative overflow-hidden rounded-lg ${index === 0 ? 'aspect-[1.87]' : 'aspect-[1.35]'} md:aspect-[1.4]`}>
                <Image src={photo.url} alt={caption} fill sizes={`(max-width: 767px) ${index === 0 ? '100vw' : '50vw'}, 400px`} className="object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105" />
              </div>
              <p className="mt-2 text-[13px] font-medium leading-tight text-slate-700 group-hover:underline sm:text-sm">{caption}</p>
            </Link>
          ))}
        </div>
        <div className="mt-6 grid items-center gap-6 border-t border-stone-300 pt-6 md:mt-9 md:grid-cols-[1fr_auto] md:gap-12 md:pt-9">
          {review && (
            <figure className="max-w-2xl">
              <blockquote className="text-[17px] font-medium leading-snug tracking-tight md:text-xl">“{review.text}”</blockquote>
              <figcaption className="flex flex-wrap items-center gap-x-2 text-sm">
                <span className="font-semibold">{review.name}</span>
                <span className="flex" aria-label={`${review.rating} stars`}>
                  {Array.from({ length: review.rating }, (_, i) => <Star key={i} size={15} className="fill-amber-500 text-amber-500" aria-hidden />)}
                </span>
                <a className="flex min-h-11 items-center gap-1 text-slate-700 underline underline-offset-4" href={GOOGLE_REVIEW_STATS.googleMapsUrl} target="_blank" rel="noopener noreferrer">Google reviews <ArrowUpRight size={15} aria-hidden /></a>
              </figcaption>
            </figure>
          )}
          <HeroCtaLink href="/free-measurement" cta="home_install_measure" className="flex min-h-12 items-center justify-center gap-3 rounded-lg bg-amber-500 px-5 font-bold hover:bg-amber-400 md:min-h-14">
            Book a free measurement <ArrowRight size={19} aria-hidden />
          </HeroCtaLink>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-x-4 md:grid-cols-4 md:gap-x-8">
          {services.map(([label, href]) => (
            <Link key={href} href={href} className="flex min-h-12 items-center justify-between gap-1 border-t border-stone-300 text-sm font-medium hover:underline md:text-base">
              {label}<ArrowUpRight size={16} aria-hidden />
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
