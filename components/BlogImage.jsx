'use client';

import { useState } from 'react';
import Image from 'next/image';
import { BLOG_FALLBACK_IMAGE, blogImageUrl } from '@/lib/blog-image';

/**
 * A blog post's picture that can never show as a broken icon: no address, a known dead address
 * or a picture that fails to load all end on the site's own plank panel.
 * Parent must be `relative` with a height (the picture fills it).
 */
export default function BlogImage({ src, alt, className = '', ...rest }) {
  const real = blogImageUrl(src);
  const [failed, setFailed] = useState(null);
  const useReal = real && failed !== real;
  return (
    <Image
      {...rest}
      src={useReal ? real : BLOG_FALLBACK_IMAGE}
      alt={useReal ? alt : ''}
      fill
      className={className}
      onError={useReal ? () => setFailed(real) : undefined}
    />
  );
}
