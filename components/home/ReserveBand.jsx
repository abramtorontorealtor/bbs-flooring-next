import { Band, Heading } from '@/components/ui/storefront';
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
    <Band tone="ink" bleed aria-labelledby="reserve-heading" className="lg:flex lg:items-center lg:gap-8 xl:gap-14">
      <div className="px-gutter sm:px-0 lg:shrink-0">
        <Heading id="reserve-heading">
          BBS Reserve, <span className="font-display lg:block">our own label</span>
        </Heading>
        <div className="mt-1 text-note text-page/90 tabular-nums md:mt-3 md:text-body">
          {oakFrom != null && <p>6½&quot; engineered oak from <strong className="font-extrabold">C${oakFrom.toFixed(2)}</strong> /sq ft</p>}
          {vinylFrom != null && <p>7mm vinyl from <strong className="font-extrabold">C${vinylFrom.toFixed(2)}</strong> /sq ft</p>}
        </div>
        <Link href="/bbs-reserve" className="group inline-flex min-h-tap items-center gap-2 text-body font-bold hover:underline lg:mt-3">
          Shop BBS Reserve <ArrowRight aria-hidden className="size-5 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
        </Link>
      </div>
      {boards.length > 0 && (
        <ul aria-label="BBS Reserve 7mm vinyl colours" className="mt-1 flex min-w-0 snap-x snap-mandatory gap-1.5 overflow-x-auto overscroll-x-contain scroll-px-4 px-4 sm:scroll-px-0 sm:px-0 lg:mt-0 lg:flex-1">
          {boards.map(p => (
            <li key={p.id} className="min-w-24 flex-1 snap-start md:min-w-20">
              <Link href={`/products/${p.slug}`} prefetch={false} aria-label={`${p.colour}, BBS Reserve vinyl`} className="group block rounded-card text-center focus-visible:outline-offset-[-2px]">
                <div className="relative h-36 overflow-hidden rounded-photo bg-page/10 max-[374px]:h-32 md:h-52 lg:h-60">
                  {/* Use the clearance cards’ image sizes so shared floors load once and the grain stays sharp on tall crops. */}
                  <Image src={p.image_url.split('?')[0]} alt={p.image_alt_text || p.name} fill sizes="(max-width: 639px) 48vw, (max-width: 1023px) 33vw, 290px" className="object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105" />
                </div>
                <span className="mt-1.5 block text-label font-semibold group-hover:underline md:text-note">{p.colour}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Band>
  );
}
