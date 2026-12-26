import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { getProductsForGrid } from '@/lib/products-server';
import { priceSpread, shownPrice } from '@/lib/collection-groups';
import { hasRealImage } from '@/lib/imagePlaceholder';

async function reserveFloors(category) {
  try {
    const rows = await getProductsForGrid({ brand: 'BBS Reserve', category });
    return rows.filter(p => p.in_stock !== false && shownPrice(p) != null);
  } catch {
    // Keep the brand link even when the catalogue is unavailable.
    return [];
  }
}

export default async function ReserveBand() {
  const [vinyl, engineered] = await Promise.all([
    reserveFloors('vinyl'), reserveFloors('engineered_hardwood'),
  ]);
  const boards = vinyl.filter(p => p.thickness === '7mm' && p.slug && p.colour && hasRealImage(p));
  const { priceMin: vinylFrom } = priceSpread(boards);
  const { priceMin: oakFrom } = priceSpread(engineered.filter(p =>
    p.dimensions?.startsWith('6 1/2"') && /\boak\b/i.test(p.species)
  ));

  return (
    <section aria-labelledby="reserve-heading" className="bg-slate-900 text-white">
      <div className="mx-auto max-w-7xl py-4 max-[374px]:py-3 sm:px-8 md:py-7 lg:flex lg:items-center lg:gap-8 xl:gap-14">
        <div className="px-4 sm:px-0 lg:shrink-0">
          <h2 id="reserve-heading" className="text-[23px] font-bold leading-7 tracking-tight md:text-3xl lg:text-[34px] lg:leading-tight">
            BBS Reserve, <span className="text-amber-400 lg:block">our own label</span>
          </h2>
          <div className="mt-1 text-sm leading-5 text-slate-200 md:mt-3 md:text-base md:leading-6">
            {oakFrom != null && <p>6½&quot; engineered oak from ${oakFrom.toFixed(2)}/sq ft</p>}
            {vinylFrom != null && <p>7mm vinyl from ${vinylFrom.toFixed(2)}/sq ft</p>}
          </div>
          <Link href="/bbs-reserve" className="group inline-flex min-h-11 items-center gap-2 text-[15px] font-bold hover:underline md:text-base lg:mt-3">
            Shop BBS Reserve <ArrowRight aria-hidden className="size-5 text-amber-400 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
          </Link>
        </div>
        {boards.length > 0 && (
          <ul aria-label="BBS Reserve 7mm vinyl colours" className="mt-1 flex min-w-0 snap-x gap-1.5 overflow-x-auto scroll-px-4 px-4 sm:scroll-px-0 sm:px-0 lg:mt-0 lg:flex-1">
            {boards.map(p => (
              <li key={p.id} className="min-w-24 flex-1 snap-start md:min-w-20">
                <Link href={`/products/${p.slug}`} prefetch={false} aria-label={`${p.colour}, BBS Reserve vinyl`} className="group block rounded-md text-center focus-visible:outline-offset-[-2px]">
                  <div className="relative h-36 overflow-hidden rounded-md bg-slate-700 max-[374px]:h-32 md:h-52 lg:h-60">
                    {/* Use the clearance cards’ image sizes so shared floors load once and the grain stays sharp on tall crops. */}
                    <Image src={p.image_url.split('?')[0]} alt={p.image_alt_text || p.name} fill sizes="(max-width: 639px) 48vw, (max-width: 1023px) 33vw, 290px" className="object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105" />
                  </div>
                  <span className="mt-1.5 block text-xs font-semibold leading-4 group-hover:underline md:text-[13px]">{p.colour}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
