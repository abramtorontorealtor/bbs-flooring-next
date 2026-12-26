import Image from 'next/image';

/**
 * The job photo of a page hero, at full brightness: no filter, no words on it. The words sit on the
 * solid band beside it (wide screen) or under it (phone).
 *
 * @param {string} position - CSS object-position, for the crop
 * @param {string} className - size of the frame
 */
export default function HeroPhoto({ src, alt, position = 'center', sizes = '(min-width: 1024px) 45vw, 100vw', className = '' }) {
  return (
    <div data-hero-photo className={`relative overflow-hidden bg-slate-800 ${className}`}>
      <Image src={src} alt={alt} fill priority sizes={sizes} className="object-cover" style={{ objectPosition: position }} />
    </div>
  );
}
