'use client';

import { useState } from 'react';
import Image from 'next/image';
import PhotoViewer from '@/components/PhotoViewer';
import PhotoTileCue from '@/components/PhotoTileCue';
import { track } from '@/lib/track';

/**
 * A page's grid of job photos: tap one and it opens in the site's photo viewer, inside this set, in this order.
 *
 * @param {{ url, alt, caption? }[]} photos - a caption ('Before', 'After', ...) shows under the open photo
 * @param {string} className, tileClassName, imageClassName - the grid, one tile, its picture
 * @param imageProps - next/image: `sizes`, and `fill` or `width` + `height`
 */
export default function PhotoGrid({ photos, className, tileClassName, imageClassName, ...imageProps }) {
  const [open, setOpen] = useState(null);
  return (
    <>
      <div className={className} data-photo-grid>
        {photos.map((photo, i) => (
          <button key={`${i}-${photo.url}`} type="button" aria-haspopup="dialog" onClick={() => { track('photo_open'); setOpen(i); }}
            className={`group relative block w-full overflow-hidden rounded-photo focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${tileClassName}`}>
            <Image src={photo.url} alt={photo.alt} className={`group-active:brightness-90 ${imageClassName}`} {...imageProps} />
            <PhotoTileCue />
          </button>
        ))}
      </div>
      {open != null && <PhotoViewer photos={photos} index={open} onIndexChange={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}
