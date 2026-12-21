import type { Metadata } from 'next'
import { getOfferListingCopy, getSpecialOffers } from '@/lib/api'
import {
  buildBreadcrumbSchema,
  buildItemListSchema,
  buildWebPageSchema,
  breadcrumbIdFor,
  jsonLdScript,
  SHARE_IMAGES,
} from '@/lib/seo'
import { COPY } from '@/constants/copy'
import SpecialOfferCard from '@/components/SpecialOfferCard'
import { SITE_URL } from '@/lib/config'

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? ''

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: COPY.specialOffers.pageTitle,
    description: COPY.specialOffers.pageDescription,
    alternates: { canonical: `/special-offers` },
    openGraph: { type: 'website', url: `/special-offers`, siteName: SITE_NAME, title: COPY.specialOffers.pageTitle, description: COPY.specialOffers.pageDescription, images: SHARE_IMAGES },
  }
}

export default async function SpecialOffersPage() {
  /*
   * The admin's wording for this page, or `{}` when nobody has changed
   * anything — and `{}` is also what an unreachable copy endpoint returns, so
   * every `??` below falls back to the heading this page already ships and the
   * two cases need no telling apart.
   *
   * `generateMetadata` above is deliberately NOT wired to this. The <title>
   * and meta description of a listing already have an owner — the per-site SEO
   * patterns screen — and having two screens write the same tag is how they
   * end up disagreeing.
   */
  const [res, copy] = await Promise.all([getSpecialOffers(), getOfferListingCopy()])
  const offers = res.data

  const pageUrl = `${SITE_URL}/special-offers`

  // WebPage + breadcrumb + the list the page visibly is. Only the offers the
  // API returned are enumerated, and the public endpoint already excludes
  // hidden ones — so the markup can never advertise an offer a visitor cannot
  // see, which is the line between structured data and structured-data spam.
  const graph = [
    buildWebPageSchema({
      name: copy.listing_title ?? COPY.specialOffers.pageTitle,
      url: pageUrl,
      description: copy.listing_intro ?? COPY.specialOffers.pageDescription,
      breadcrumbId: breadcrumbIdFor(pageUrl),
    }),
    buildBreadcrumbSchema(
      [
        { name: 'Home', url: SITE_URL },
        { name: COPY.nav.specialOffers, url: pageUrl },
      ],
      pageUrl,
    ),
    buildItemListSchema(
      COPY.specialOffers.pageTitle,
      pageUrl,
      offers.map((o, i) => ({
        position: i + 1,
        name: o.title,
        url: `${SITE_URL}/special-offers/${o.slug}`,
      })),
    ),
  ]

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(graph) }} />
      <main className="py-6 px-4 sm:py-12">
      <div className="mx-auto max-w-[1200px]">
        <header className="mb-4 sm:mb-8">
          <h1 className="font-display text-[38px] leading-none text-ink sm:text-[56px]">{copy.listing_title ?? COPY.specialOffers.pageTitle}</h1>
          <p className="mt-3 max-w-[560px] text-muted">{copy.listing_intro ?? COPY.specialOffers.pageDescription}</p>
        </header>
        {offers.length === 0 ? (
          <p className="text-muted">{copy.listing_empty ?? COPY.specialOffers.noResults}</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {offers.map((offer) => <SpecialOfferCard key={offer.id} offer={offer} />)}
          </div>
        )}
      </div>
      </main>
    </>
  )
}
