import Link from 'next/link';
import { createPageUrl } from '@/lib/routes';
import PhotoGrid from '@/components/PhotoGrid';

/**
 * Service page project gallery — 6 images in 2x3/3x2 grid. A tap opens the photo viewer.
 *
 * @param {string}   title       - Section heading
 * @param {string}   subtitle    - Optional subtitle
 * @param {{ url: string, alt_text?: string, alt?: string, caption?: string }[]} images - Gallery images (6 recommended)
 * @param {string}   galleryLink - Link text for "View all" (default: 'View all projects')
 * @param {number}   totalCount  - Number to show in link (e.g. "View all 47 projects")
 * @param {string}   bg          - Background class (default: 'bg-white')
 */
export default function ServiceGallery({ title, subtitle, images, galleryLink, totalCount, bg = 'bg-white' }) {
  return (
    <section className={`py-12 md:py-16 ${bg}`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-3xl sm:text-4xl font-bold text-slate-800 mb-3 text-center">{title}</h2>
        {subtitle && (
          <p className="text-slate-500 text-center mb-8 max-w-2xl mx-auto">{subtitle}</p>
        )}

        <PhotoGrid
          photos={images.map((img, i) => ({ url: img.url, alt: img.alt_text || img.alt || `BBS Flooring project ${i + 1}`, caption: img.caption }))}
          className="grid grid-cols-2 md:grid-cols-3 gap-3"
          tileClassName="aspect-[4/3]"
          imageClassName="object-cover motion-safe:[@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-105 motion-safe:transition-transform motion-safe:duration-300"
          fill
          sizes="(max-width: 768px) 50vw, 33vw"
        />

        <div className="mt-6 text-center">
          <Link
            href={createPageUrl('Gallery')}
            className="text-amber-600 hover:text-amber-700 font-semibold text-sm underline underline-offset-2"
          >
            {galleryLink || `View all${totalCount ? ` ${totalCount}` : ''} projects`} →
          </Link>
        </div>
      </div>
    </section>
  );
}
