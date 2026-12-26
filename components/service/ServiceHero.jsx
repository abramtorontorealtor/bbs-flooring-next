import Link from 'next/link';
import { createPageUrl } from '@/lib/routes';
import Breadcrumbs from '@/components/Breadcrumbs';
import { getStaticBreadcrumbs } from '@/lib/breadcrumbs';
import { GOOGLE_RATING, PHONE_HREF, PHONE_DISPLAY } from '@/lib/service-constants';
import { PhoneIcon } from './ServiceIcons';
import HeroPhoto from './HeroPhoto';

/**
 * Unified hero for all service pages: the job photo at full brightness, the words on a solid dark band.
 * Phone: photo on top, words under it, the badges after the buttons. Wide screen: words left, photo right.
 *
 * @param {string}   heroImage       - Full CDN URL of the job photo
 * @param {string}   heroAlt         - Alt text for the photo
 * @param {string}   heroPosition    - CSS object-position of the photo (default 'center')
 * @param {string}   breadcrumbPath  - Path for getStaticBreadcrumbs (e.g. '/stair-refinishing')
 * @param {string[]} badges          - Array of badge strings (e.g. ['⭐ 4.7/5', '🛡️ WSIB'])
 * @param {string}   titleLine1      - First line of H1
 * @param {string}   titleLine2      - Second line (amber highlight), optional
 * @param {string}   subtitle        - Paragraph below title
 * @param {{ value: string, label: string }[]} pricingPills - Pricing pill data
 * @param {{ text: string, href?: string, route?: string }} primaryCTA - Primary button
 * @param {boolean}  showPhoneCTA    - Show phone CTA (default true)
 */
export default function ServiceHero({
  heroImage,
  heroAlt,
  heroPosition,
  breadcrumbPath,
  badges,
  titleLine1,
  titleLine2,
  subtitle,
  pricingPills,
  primaryCTA,
  showPhoneCTA = true,
}) {
  // Auto-inject Google rating badge if not already in badges
  const displayBadges = badges || [
    `⭐ ${GOOGLE_RATING}/5 on Google`,
    '🛡️ WSIB Insured',
  ];

  return (
    <div className="bg-slate-900 text-white">
      <div className="max-w-7xl mx-auto lg:px-8 lg:py-12 lg:grid lg:grid-cols-[55fr_45fr] lg:gap-12 lg:items-center">
        <HeroPhoto
          src={heroImage}
          alt={heroAlt}
          position={heroPosition}
          className="h-[170px] sm:h-[320px] lg:h-[480px] lg:rounded-2xl lg:order-2"
        />

        <div className="px-4 sm:px-6 lg:px-0 pt-3 pb-10 lg:py-0">
          <div className="-mb-3 lg:mb-0"><Breadcrumbs items={getStaticBreadcrumbs(breadcrumbPath)} variant="dark" /></div>

          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black leading-tight mb-3 lg:mb-4">
            {titleLine1}
            {titleLine2 && (
              <>
                <br />
                <span className="text-amber-400">{titleLine2}</span>
              </>
            )}
          </h1>

          <p className="text-slate-300 text-lg md:text-xl leading-relaxed mb-5 lg:mb-8 max-w-2xl">
            {subtitle}
          </p>

          {pricingPills && pricingPills.length > 0 && (
            <div className="flex flex-wrap gap-3 mb-5 lg:mb-8">
              {pricingPills.map(pill => (
                <div key={pill.label} className="bg-white/10 rounded-xl px-4 py-2.5 text-center min-w-[100px]">
                  <p className="text-xl md:text-2xl font-black text-amber-400">{pill.value}</p>
                  <p className="text-[11px] text-slate-300 leading-tight">{pill.label}</p>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            {primaryCTA.route ? (
              <Link
                href={createPageUrl(primaryCTA.route)}
                className="inline-flex items-center justify-center bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold text-base px-7 py-3.5 rounded-xl transition-colors"
              >
                {primaryCTA.text}
              </Link>
            ) : (
              <a
                href={primaryCTA.href}
                className="inline-flex items-center justify-center bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold text-base px-7 py-3.5 rounded-xl transition-colors"
              >
                {primaryCTA.text}
              </a>
            )}
            {showPhoneCTA && (
              <a
                href={PHONE_HREF}
                className="inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-white font-semibold text-base px-7 py-3.5 rounded-xl border border-white/20 transition-colors"
              >
                <PhoneIcon className="w-4 h-4" />
                {PHONE_DISPLAY}
              </a>
            )}
          </div>

          <div className="flex flex-wrap gap-2 mt-6 lg:mt-8">
            {displayBadges.map(badge => (
              <span key={badge} className="bg-white/10 text-amber-200 text-xs font-semibold px-3 py-1.5 rounded-full border border-white/15">
                {badge}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
