import Link from 'next/link'
import NewsletterForm from '@/components/NewsletterForm'
import SocialIcons from '@/components/SocialIcons'
import { SiteCopyProvider } from '@/components/SiteCopy'
import CookieSettingsButton from '@/components/CookieSettingsButton'
import Logo, { LogoMark } from '@/components/Logo'
import { getSocialLinks, hasSpecialOffers, getCategories, getBonusArea } from '@/lib/api'
import { buildOrganizationSchema, buildWebSiteSchema, jsonLdScript } from '@/lib/seo'
import { COPY } from '@/constants/copy'
import NavDropdown from '@/components/NavDropdown'
import FooterNavGroup from '@/components/FooterNavGroup'
import MobileNav from '@/components/MobileNav'
import { resolveImageUrl } from '@/lib/images'
import { LEGAL_PAGES } from '@/constants/legalPages'
import type { SocialLink } from '@shared/types/socialLink'
import type { SiteChromeCopy, SiteChromeFooterKey } from '@shared/types/specialOffer'

// Playfair carries the editorial headings, the italic offer lines and the
// roman numerals of the claim steps.

/**
 * Subscribe capture: every entry point on this site — the newsletter form and,
 * where the site has one, the timed subscribe modal.
 *
 * The components, the /api/newsletter route and the backend double-opt-in flow
 * are never touched by this; it only decides whether they are rendered. That is
 * the point of a flag rather than deleted markup: turning capture off and back
 * on is one edit, and nothing has to be rebuilt from memory.
 */
const SUBSCRIBE_ENABLED = true

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? 'Viglinksi'

// Both strings live in COPY so this site's wording is defined in exactly one
// place — the same place the page-level titles and descriptions come from.
// The previous SITE_DESCRIPTION here was byte-identical to the one shipped by
// two sibling domains, which made this site's default meta/og/twitter
// description duplicate content on every page that falls back to it.


/**
 * Viewport + theme colour.
 *
 * Next 14 moved these out of `metadata` into their own export; leaving
 * themeColor in `metadata` is silently ignored, which is why the sites had no
 * theme-color at all. `viewport-fit=cover` is deliberately omitted — nothing
 * here draws into the notch area.
 */

const NAV_LINK = 'flex min-h-11 items-center whitespace-nowrap rounded-full px-[13px] py-[9px] text-[15px] font-semibold text-ink transition-colors hover:bg-paper'

const FOOTER_LINK = 'inline-flex min-h-11 min-w-11 items-center text-sm text-muted transition-colors hover:text-ink'

const FOOTER_HEAD = 'text-[11px] font-extrabold uppercase tracking-[0.2em] text-gold'

// The 11 legal pages split into the footer's three columns. Every page in
// LEGAL_PAGES lands in exactly one of them.
const FOOTER_EXPLORE = ['about', 'contact']
const FOOTER_LEGAL = ['privacy-policy', 'terms', 'cookie-policy', 'disclaimer']
const FOOTER_POLICIES = ['responsible-gambling', 'affiliate-disclosure', 'editorial-policy', 'aml-policy', 'kyc-policy']

/**
 * Which admin field renames which footer link, keyed by the page's slug.
 *
 * The LABEL only. The slug stays whatever legalPages.ts says, so renaming a
 * link in the admin can never change its URL or break an existing link, and a
 * page with no entry here simply keeps the label the site ships.
 */
const FOOTER_LINK_COPY: Record<string, SiteChromeFooterKey> = {
  about: 'footer_link_about',
  contact: 'footer_link_contact',
  'privacy-policy': 'footer_link_privacy_policy',
  terms: 'footer_link_terms',
  'cookie-policy': 'footer_link_cookie_policy',
  disclaimer: 'footer_link_disclaimer',
  'responsible-gambling': 'footer_link_responsible_gambling',
  'affiliate-disclosure': 'footer_link_affiliate_disclosure',
  'aml-policy': 'footer_link_aml_policy',
  'kyc-policy': 'footer_link_kyc_policy',
  'editorial-policy': 'footer_link_editorial_policy',
}

function footerPages(slugs: string[], copy: SiteChromeCopy) {
  return LEGAL_PAGES
    .filter(({ slug }) => slugs.includes(slug))
    .map(({ slug, label }) => {
      const key = FOOTER_LINK_COPY[slug]
      return { slug, label: (key !== undefined ? copy[key] : undefined) ?? label }
    })
}

const NAV_LINKS = [
  { href: '/casinos', label: COPY.nav.casinos },
  { href: '/special-offers', label: COPY.nav.specialOffers },
  { href: '/categories', label: COPY.nav.categories },
]

/*
 * Which admin field renames which menu item. Declared beside NAV_LINKS so the
 * two cannot drift: a link added above with no entry here simply keeps its
 * own label, which is the right failure.
 */
const NAV_COPY_KEYS: Record<string, 'nav_casinos' | 'nav_offers' | 'nav_categories'> = {
  '/casinos': 'nav_casinos',
  '/special-offers': 'nav_offers',
  '/categories': 'nav_categories',
}

/** The header dropdown panel, in this site's own palette. */
const NAV_PANEL = {
  panelClassName: 'bg-paper ring-1 ring-line',
  itemClassName: 'text-ink-soft hover:bg-surface hover:text-brand-soft',
  allItemClassName: 'text-ink hover:bg-surface hover:text-brand-soft',
  arrowClassName: 'text-brand',
}

/** The phone and tablet menu (below `lg`), in this site's own palette. */
const NAV_MOBILE = {
  triggerClassName: 'text-ink hover:bg-paper',
  panelClassName: 'bg-paper border-line',
  rowClassName: 'text-ink hover:bg-surface',
  rowExpandedClassName: 'bg-surface text-brand-soft',
  allClassName: 'text-ink hover:bg-surface',
  childClassName: 'text-ink-soft hover:bg-surface hover:text-brand-soft',
  guideClassName: 'border-line',
}

// Audit-seal mark, matching the header Logo, for the footer brand block.

/**
 * Everything the header and the footer both need, fetched once.
 *
 * Both components call this, and Next de-duplicates identical fetches within a
 * request, so rendering the two slots costs the same as the one layout did.
 */
async function chromeData(siteCopy: SiteChromeCopy) {
  /*
   * The admin's wording for the header, newsletter bar and footer.
   *
   * Only keys somebody overrode are present, so every read below is
   * `siteCopy.x ?? <this site's own string>` and an untouched site — or an
   * unreachable API, which returns the same `{}` — renders exactly as it
   * always did. See getSiteCopy(), which never throws.
   */
  let socialLinks: SocialLink[] = []
  try {
    socialLinks = (await getSocialLinks()).data
  } catch {
    socialLinks = []
  }

  // "Special Offers" only earns its slot in the nav when this site actually has
  // a visible offer to show; with none, the link would lead to an empty page,
  // so both the header and the footer drop it.
  const showSpecialOffers = await hasSpecialOffers()
  /*
   * The menu, keyed by DESTINATION rather than by its words.
   *
   * `nav_offers` reads "Bonuses" here and "Special Offers" on winpalack,
   * because the pages behind them are not quite the same thing — so matching
   * on the label would stop working the day somebody edits copy.ts. Matching
   * on /special-offers cannot.
   */
  const navLinks = NAV_LINKS
    .filter(({ href }) => href !== '/special-offers' || showSpecialOffers)
    .map(({ href, label }) => ({ href, label: siteCopy[NAV_COPY_KEYS[href]] ?? label }))

  // Children for the Casinos and Bonuses entries, header and footer
  // alike. Each carries the icon its chip shows, resolved here on the server so
  // the client menus never need the storage URL. A failed fetch yields no
  // items, and the entry then stays the plain link it always was.
  const categoryMenuItems = await getCategories()
    .then((res) => res.data.map((c) => ({ slug: c.slug, name: c.name, icon: resolveImageUrl(c.logo_path) })))
    .catch(() => [])
  // Bonus types with at least one visible offer on this site (the API drops
  // empty ones). getBonusArea already falls back to [] on failure.
  const bonusMenuItems = (await getBonusArea()).map((section) => ({
    slug: section.slug,
    name: section.name,
    icon: resolveImageUrl(section.icon_path),
  }))

  // Site-wide structured data, rendered once here so every page carries it.
  // Next.js manages the document <head> (manual <head> tags in a root layout are
  // discouraged), so per the framework's JSON-LD guide the <script> is rendered
  // in the layout body — crawlers read JSON-LD from anywhere in the document.
  // The `<` escaping keeps the payload XSS-safe.
  //
  // Two nodes, cross-referenced by @id: the publisher (Organization) and the
  // site (WebSite). socialLinks is already fetched above for the footer, so
  // `sameAs` costs no extra request.
  const siteGraph = [buildOrganizationSchema(socialLinks), buildWebSiteSchema()]

  return { socialLinks, showSpecialOffers, navLinks, categoryMenuItems, bonusMenuItems, siteGraph }
}

export async function SiteChromeHeader({ copy }: { copy: SiteChromeCopy }) {
  const siteCopy = copy
  const { navLinks, categoryMenuItems, bonusMenuItems, siteGraph } = await chromeData(siteCopy)

  return (
    <SiteCopyProvider copy={copy}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLdScript(siteGraph),
          }}
        />
        <header className="sticky top-0 z-40 border-b border-line bg-cream/90 backdrop-blur-[14px]">
          {/* gap-2 below 360px: at 320 the logo and the burger needed 3px more than the row had. */}
          <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-3 max-[359px]:gap-2">
            <Logo tagline={siteCopy.logo_tagline} />
            <nav aria-label="Main navigation" className="hidden lg:block no-scrollbar -mr-4 min-w-0 overflow-x-auto pr-4">
              <ul className="flex items-center gap-0.5" role="list">
                {navLinks.map(({ href, label }) =>
                  href === '/casinos' && categoryMenuItems.length > 0 ? (
                    <NavDropdown key={href} label={label} href={href} allLabel={(siteCopy.nav_all_casinos ?? COPY.nav.allCasinos)} itemBasePath="/categories" items={categoryMenuItems} triggerClassName={NAV_LINK} {...NAV_PANEL} />
                  ) : href === '/special-offers' && bonusMenuItems.length > 0 ? (
                    <NavDropdown key={href} label={label} href={href} allLabel={(siteCopy.nav_all_offers ?? COPY.nav.allOffers)} itemBasePath="/bonuses" items={bonusMenuItems} triggerClassName={NAV_LINK} {...NAV_PANEL} />
                  ) : (
                  <li key={href}>
                    <Link href={href} className={NAV_LINK}>
                      {label}
                    </Link>
                  </li>
                ),
                )}
              </ul>
            </nav>
            {/* Below lg the strip above is hidden and this menu replaces it. */}
            <MobileNav
              hideFrom="lg"
              links={navLinks}
              groups={{
                '/casinos': { allLabel: (siteCopy.nav_all_casinos ?? COPY.nav.allCasinos), items: categoryMenuItems, itemBasePath: '/categories' },
                '/special-offers': { allLabel: (siteCopy.nav_all_offers ?? COPY.nav.allOffers), items: bonusMenuItems, itemBasePath: '/bonuses' },
              }}
              theme={NAV_MOBILE}
            />
          </div>
        </header>

        {/* Newsletter strip — rendered while SUBSCRIBE_ENABLED is true. */}
        {SUBSCRIBE_ENABLED && (
          <section className="border-b border-line" aria-label="Newsletter">
            <div className="mx-auto max-w-[1200px] px-4 py-4">
              <NewsletterForm />
            </div>
          </section>
        )}

    </SiteCopyProvider>
  )
}

export async function SiteChromeFooter({ copy }: { copy: SiteChromeCopy }) {
  const siteCopy = copy
  const { socialLinks, navLinks, categoryMenuItems, bonusMenuItems } = await chromeData(siteCopy)

  return (
    <SiteCopyProvider copy={copy}>
        <footer className="mt-12 border-t border-line bg-night">
          <div className="mx-auto max-w-[1200px] px-4 pb-7 pt-14">
            <div className="flex flex-wrap justify-between gap-10">
              <div className="max-w-[360px] flex-[1_1_260px]">
                <div className="flex items-center gap-3">
                  <LogoMark />
                  <p className="font-display text-[26px] leading-none text-ink">
                    Vig<span className="italic text-gold">linksi</span>
                  </p>
                </div>
                <p className="mt-3.5 text-sm text-muted">{(siteCopy.footer_tagline ?? COPY.footer.tagline)}</p>
                {socialLinks.length > 0 && (
                  <div className="mt-5">
                    <p className={`${FOOTER_HEAD} mb-2.5`}>{siteCopy.footer_follow_us ?? 'Follow us'}</p>
                    <SocialIcons links={socialLinks} />
                  </div>
                )}
              </div>

              <div className="grid flex-[2_1_480px] grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-6">
                <div>
                  <p className={FOOTER_HEAD}>{siteCopy.footer_explore_heading ?? 'Explore'}</p>
                  <ul className="mt-2.5 flex flex-col">
                    {navLinks.map(({ href, label }) =>
                      href === '/casinos' && categoryMenuItems.length > 0 ? (
                        <FooterNavGroup key={href} label={label} href={href} allLabel={(siteCopy.nav_all_casinos ?? COPY.nav.allCasinos)} itemBasePath="/categories" items={categoryMenuItems} linkClassName={FOOTER_LINK} guideClassName="border-line" />
                      ) : href === '/special-offers' && bonusMenuItems.length > 0 ? (
                        <FooterNavGroup key={href} label={label} href={href} allLabel={(siteCopy.nav_all_offers ?? COPY.nav.allOffers)} itemBasePath="/bonuses" items={bonusMenuItems} linkClassName={FOOTER_LINK} guideClassName="border-line" />
                      ) : (
                        <li key={href}>
                          <Link href={href} className={FOOTER_LINK}>{label}</Link>
                        </li>
                      ),
                    )}
                    {footerPages(FOOTER_EXPLORE, siteCopy).map(({ slug, label }) => (
                      <li key={slug}><Link href={`/${slug}`} className={FOOTER_LINK}>{label}</Link></li>
                    ))}
                  </ul>
                </div>
                <nav aria-label="Legal">
                  <p className={FOOTER_HEAD}>{siteCopy.footer_legal_heading ?? 'Legal'}</p>
                  <ul className="mt-2.5 flex flex-col">
                    {footerPages(FOOTER_LEGAL, siteCopy).map(({ slug, label }) => (
                      <li key={slug}><Link href={`/${slug}`} className={FOOTER_LINK}>{label}</Link></li>
                    ))}
                    <li>
                      <CookieSettingsButton className={FOOTER_LINK} />
                    </li>
                  </ul>
                </nav>
                <nav aria-label="Policies">
                  <p className={FOOTER_HEAD}>{siteCopy.footer_policies_heading ?? 'Policies'}</p>
                  <ul className="mt-2.5 flex flex-col">
                    {footerPages(FOOTER_POLICIES, siteCopy).map(({ slug, label }) => (
                      <li key={slug}><Link href={`/${slug}`} className={FOOTER_LINK}>{label}</Link></li>
                    ))}
                  </ul>
                </nav>
              </div>
            </div>

            {/* The 18+ mark with the responsible-play line beside it. Not
                `aria-hidden`: the sentence never says the age. */}
            <div className="mt-10 flex flex-wrap items-center gap-4 border-t border-line pt-6">
              <span className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full border-[1.5px] border-gold font-extrabold text-gold">{siteCopy.footer_age_badge ?? '18+'}</span>
              <p className="flex-[1_1_300px] text-sm text-muted">
                <b className="text-ink">{siteCopy.footer_responsibly_lead ?? 'Gamble responsibly.'}</b> {(siteCopy.footer_disclaimer ?? COPY.footer.disclaimer)}
              </p>
            </div>

            <div className="mt-[22px] flex flex-wrap justify-between gap-3 text-[13px] text-faint">
              <p>{(siteCopy.footer_copyright ?? '© {year} {site}. All rights reserved.')
                .replace('{year}', String(new Date().getFullYear()))
                .replace('{site}', SITE_NAME)}</p>
              {/* `not-italic` is load-bearing: the browser default for the tag is italic. */}
              <address className="not-italic">{siteCopy.footer_postal_address ?? COPY.footer.postalAddress}</address>
            </div>
          </div>
        </footer>
    </SiteCopyProvider>
  )
}
