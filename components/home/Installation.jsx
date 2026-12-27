import { Band, Heading } from '@/components/ui/storefront';
import { Button } from '@/components/ui/button';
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
  { photo: stairsImages[38], caption: 'Dark treads, white risers' },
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
    <Band tone="band">
      <div className="mb-4 flex items-center justify-between gap-4 md:mb-6">
        <div>
          <p className="mb-1 text-label font-bold uppercase tracking-widest text-link">2,000+ installs since 2012</p>
          <Heading>Our crew’s work</Heading>
        </div>
        <Button asChild kind="text"><Link href="/gallery">Gallery <ArrowUpRight size={16} aria-hidden /></Link></Button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5">
        {projects.map(({ photo, caption }, index) => (
          <Link key={photo.url} href="/gallery" className={`group ${index === 0 ? 'col-span-2 md:col-span-1' : ''}`}>
            <div className={`relative overflow-hidden rounded-photo ${index === 0 ? 'aspect-[1.87]' : 'aspect-[1.35]'} md:aspect-[1.4]`}>
              <Image src={photo.url} alt={caption} fill sizes={`(max-width: 767px) ${index === 0 ? '100vw' : '50vw'}, 400px`} className="object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105" />
            </div>
            <p className="mt-2 text-note text-second group-hover:underline">{caption}</p>
          </Link>
        ))}
      </div>
      <div className="mt-5 grid items-center gap-3 border-t border-line pt-5 md:mt-9 md:grid-cols-[1fr_auto] md:gap-12 md:pt-9">
        {review && (
          <figure className="max-w-2xl">
            <blockquote className="text-body font-medium">“{review.text}”</blockquote>
            <figcaption className="flex flex-wrap items-center gap-x-2 text-note">
              <span className="font-semibold">{review.name}</span>
              <span className="flex" aria-label={`${review.rating} stars`}>
                {Array.from({ length: review.rating }, (_, i) => <Star key={i} size={15} className="fill-current text-action" aria-hidden />)}
              </span>
              <a className="flex min-h-tap items-center gap-1 text-link underline underline-offset-4" href={GOOGLE_REVIEW_STATS.googleMapsUrl} target="_blank" rel="noopener noreferrer">Google reviews <ArrowUpRight size={15} aria-hidden /></a>
            </figcaption>
          </figure>
        )}
        <Button kind="main" asChild>
          <HeroCtaLink href="/free-measurement" cta="home_install_measure">
            Book a free measurement <ArrowRight size={18} aria-hidden />
          </HeroCtaLink>
        </Button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-x-4 md:grid-cols-4 md:gap-x-8">
        {services.map(([label, href]) => (
          <Link key={href} href={href} className="flex min-h-action items-center justify-between gap-1 border-t border-line text-note font-semibold text-link hover:underline">
            {label}<ArrowUpRight size={16} aria-hidden />
          </Link>
        ))}
      </div>
    </Band>
  );
}
