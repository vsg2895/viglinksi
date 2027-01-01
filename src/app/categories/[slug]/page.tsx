import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getCasinoFacets, getCategories, getCategory } from '@/lib/api'
import { buildItemListSchema, buildBreadcrumbSchema, buildWebPageSchema, breadcrumbIdFor, jsonLdScript, SHARE_IMAGES } from '@/lib/seo'
import { COPY } from '@/constants/copy'
import CasinoCard, { CASINO_GRID } from '@/components/CasinoCard'
import Pagination from '@/components/Pagination'
import CasinoFilters, { LISTING_FACETS } from '@/components/CasinoFilters'
import CategoryNav from '@/components/CategoryNav'
import { SITE_URL } from '@/lib/config'
import { canonicalPath } from '@/lib/seo/canonical'
import { casinosHeading } from '@/lib/categories'

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? ''

type Props = {
  params: Promise<{ slug: string }>
  // `currency` and `provider` ride alongside `page`. An index signature, so
  // LISTING_FACETS stays the one place a facet key is named.
  searchParams: Promise<{ page?: string } & Record<string, string | undefined>>
}

/**
 * Canonical PATH for a category view — page number only when past the first.
 *
 * A path, not an absolute URL: `alternates.canonical` and `openGraph.url` are
 * resolved by Next against `metadataBase`, so the host is named in exactly one
 * place (lib/config) and cannot drift per page. JSON-LD needs absolute URLs, so
 * the two call sites below prefix SITE_URL explicitly.
 */
function canonicalPathFor(slug: string, page: number): string {
  return canonicalPath(`/categories/${slug}`, page)
}

/*
 * NO generateStaticParams, deliberately — this route renders on demand.
 *
 * Next classifies a dynamic route from what that function RETURNS: a non-empty
 * list builds `f` (dynamic), an EMPTY list builds a fully static route. A
 * static render then throws DYNAMIC_SERVER_USAGE, because the root layout
 * reads the session cookie for the header's account control and a static
 * render may not touch cookies — taking the whole route down with a 500 for
 * every slug, valid or not.
 *
 * Not hypothetical: that is exactly how /special-offers/[slug] broke on the
 * one site with no visible offers. It was reachable here too, because the
 * params lookup failed CLOSED to an empty list, so one API blip was enough to
 * change the build shape.
 *
 * Removing the function pins the route dynamic whatever the data does.
 * `force-dynamic` is deliberately NOT used: it would also downgrade fetchCache
 * to no-store and send every request to the API, where this leaves the
 * existing per-fetch cache and its tags exactly as they were.
 */

/**
 * The profile filters this request asked for — currency, game provider.
 *
 * Read off the query string and handed to the API, which bounds them; an
 * unknown value matches nothing and the page shows its empty state with the
 * controls still on it, which is the way back. Shared by generateMetadata and
 * the page so the two can never describe different lists.
 */
function selectedFacets(sp: Record<string, string | undefined>): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {}
  for (const key of LISTING_FACETS) {
    const value = sp[key]?.trim()
    if (value) out[key] = value
  }
  return out
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params
  const sp = await searchParams
  const page = Math.max(1, Number(sp.page) || 1)
  const facetFilters = selectedFacets(sp)
  try {
    const { data } = await getCategory(slug, page, facetFilters)
    // Distinct title per page so paginated views are never reported as duplicates.
    const heading = casinosHeading(data.category.name)
    const title = page > 1 ? `${heading} — Page ${page}` : heading
    // Was `Best <name> casinos reviewed by <brand>.` — only ~50 characters and
    // formulaic. Composing the category name with this site's own line gives a
    // description long enough for a real snippet, and distinct per domain.
    const description = `${heading} — ${COPY.categories.categoryMetaSuffix}`
    const canonical = canonicalPathFor(slug, page)

    /*
     * An EMPTY category is `noindex, follow`, and the sitemap leaves it out
     * (`casinos_count > 0` in sitemap.ts). A page saying "no casinos" that still
     * asked to be indexed is what Google files as a soft 404. Driven by the
     * data: attaching a casino makes it indexable on the next regeneration.
     * Past-the-end pages never get here: they 404.
     */
    const isEmpty = data.casinos.length === 0

    return {
      title,
      description,
      // Self-referencing canonical: this route is now the canonical home of a
      // category, and /casinos?category=<slug> 301s here (see next.config).
      alternates: { canonical },
      ...(isEmpty ? { robots: { index: false, follow: true } } : {}),
      openGraph: { type: 'website', url: canonical, siteName: SITE_NAME, title, description, images: SHARE_IMAGES },
    }
  } catch {
    return { title: COPY.errors.notFound }
  }
}

export default async function CategoryDetailPage({ params, searchParams }: Props) {
  const { slug } = await params
  const sp = await searchParams
  const page = Math.max(1, Number(sp.page) || 1)
  const facetFilters = selectedFacets(sp)

  /*
   * THE CATEGORY LIST, so this page can move to another category.
   *
   * It was missing, and that was the whole complaint: choosing a category on
   * the home page or /casinos landed here, where no control was left to change
   * it — so changing your mind meant going BACK to the page you came from. The
   * chips are the same component and the same links /casinos renders, with this
   * category marked current, so a reader can move sideways from either listing.
   */
  const categories = (await getCategories()).data
  // Values counted over THIS category's casinos — see getCasinoFacets.
  const facets = await getCasinoFacets(slug)

  let payload
  try {
    payload = (await getCategory(slug, page, facetFilters)).data
  } catch {
    notFound()
  }

  const { category, casinos, meta } = payload

  /*
   * A PAGE NUMBER PAST THE END IS NOT A PAGE.
   *
   * Without this, /categories/<slug>?page=999 rendered an empty list with HTTP 200 and a
   * self-referencing canonical, so every out-of-range number any crawler ever
   * guessed became its own indexable URL claiming to be a real page of
   * the category. Google calls that a soft 404 and reports it as an error;
   * worse, it spends crawl budget enumerating pages that do not exist.
   *
   * `page > 1` is part of the test on purpose: an EMPTY listing still has a
   * legitimate page 1 (`last_page` is 1, or 0 when the list is empty), and that
   * page must render its empty state rather than 404 — the filters on it are
   * the only way back.
   */
  if (page > 1 && page > (meta?.last_page ?? 1)) notFound()
  // Position continues across pages so the ItemList reflects the real ranking
  // rather than restarting at 1 on every page.
  const offset = ((meta?.current_page ?? page) - 1) * (meta?.per_page ?? casinos.length)
  const heading = casinosHeading(category.name)
  const listSchema = buildItemListSchema(
    heading,
    `${SITE_URL}${canonicalPathFor(slug, page)}`,
    casinos.map((c, i) => ({ position: offset + i + 1, name: c.name, url: `${SITE_URL}/casinos/${c.slug}` })),
  )
  const pageUrl = `${SITE_URL}${canonicalPathFor(slug, page)}`
  const breadcrumb = buildBreadcrumbSchema(
    [
      { name: 'Home', url: SITE_URL },
      { name: 'Categories', url: `${SITE_URL}/categories` },
      { name: category.name, url: `${SITE_URL}/categories/${slug}` },
    ],
    pageUrl,
  )
  const graph = [
    buildWebPageSchema({
      name: heading,
      url: pageUrl,
      // The same sentence generateMetadata puts in the meta description. The
      // formulaic "Best <name> casinos reviewed by <brand>." that was here
      // survived from the template: it contradicted the description actually
      // served in the <head>, and read identically on every sibling domain.
      description: `${heading} — ${COPY.categories.categoryMetaSuffix}`,
      breadcrumbId: breadcrumbIdFor(pageUrl),
    }),
    breadcrumb,
    listSchema,
  ]

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(graph) }} />

      <main className="py-6 px-4 sm:py-12">
        <div className="mx-auto max-w-[1200px]">
          <nav aria-label="Breadcrumb" className="mb-3 text-[13px] sm:mb-6 text-faint">
            <Link href="/" className="inline-block -mx-1 px-1 py-3 -my-3 hover:text-gold">Home</Link> / <Link href="/categories" className="inline-block -mx-1 px-1 py-3 -my-3 hover:text-gold">Categories</Link> / <span className="text-ink-soft">{category.name}</span>
          </nav>
          <h1 className="font-display text-[38px] leading-none text-ink sm:text-[56px]">{heading}</h1>

          {/* The category chips, with THIS category current — the control this page
              was missing. Same component and same links as /casinos, so a reader can
              change category without going back to the page they came from. */}
          {categories.length > 0 && (
            <div className="mb-4 mt-5"><CategoryNav categories={categories} selected={slug} /></div>
          )}

          {/* Currency and game provider, narrowing this category. Renders nothing
              until the operator profiles carry the data. */}
          <CasinoFilters className="mb-5 sm:mb-8" facets={facets} selected={facetFilters} basePath={`/categories/${slug}`} />
          {casinos.length === 0 ? (
            <p className="mt-6 text-muted">{COPY.casinos.noResults}</p>
          ) : (
            <ol className={`mt-5 sm:mt-8 ${CASINO_GRID}`}>
              {casinos.map((casino, i) => <CasinoCard key={casino.id} casino={casino} rank={offset + i + 1} />)}
            </ol>
          )}
          <Pagination
            basePath={(() => {
              const query = Object.entries(facetFilters)
                .filter(([, value]) => Boolean(value))
                .map(([key, value]) => `${key}=${encodeURIComponent(value as string)}`)
                .join('&')
              // Page 2 of a FILTERED category must stay filtered, or the second page
              // silently returns the reader to the whole category.
              return query === '' ? `/categories/${slug}` : `/categories/${slug}?${query}`
            })()} current={meta?.current_page ?? 1} last={meta?.last_page ?? 1} />
        </div>
      </main>
    </>
  )
}
