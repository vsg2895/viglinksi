import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getCasinoFacets, getCategories, getCategory } from '@/lib/api'
import {
  buildBreadcrumbSchema,
  buildItemListSchema,
  buildWebPageSchema,
  breadcrumbIdFor,
  jsonLdScript,
  SHARE_IMAGES,
} from '@/lib/seo'
import { COPY } from '@/constants/copy'
import CasinoCard, { CASINO_GRID } from '@/components/CasinoCard'
import CasinoFilters, { LISTING_FACETS } from '@/components/CasinoFilters'
import CategoryNav from '@/components/CategoryNav'
import Pagination from '@/components/Pagination'
import { SITE_URL } from '@/lib/config'
import type { Category } from '@shared/types/category'
import { canonicalPath } from '@/lib/seo/canonical'

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? ''

// `currency` and `provider` ride alongside the existing two. An index
// signature rather than named keys, so LISTING_FACETS stays the one place a
// facet is named and adding `licence` later needs no change here.
type Props = {
  searchParams: Promise<{ category?: string; page?: string } & Record<string, string | undefined>>
}

async function resolve(searchParams: Props['searchParams']) {
  const sp = await searchParams
  const page = Math.max(1, Number(sp.page) || 1)
  const categories = (await getCategories()).data
  // `requested` is the category the URL actually asked for; `selected` falls back
  // to the first category so the page always renders something. The two must stay
  // distinct: the canonical may only reflect what was requested, or the clean
  // /casinos URL would declare itself a duplicate of /casinos?category=<first>.
  const requested =
    sp.category && categories.some((c) => c.slug === sp.category) ? sp.category : undefined
  const selected = requested ?? categories[0]?.slug

  /*
   * The profile filters in force — currency and game provider.
   *
   * Read straight off the query string and handed to the API, which bounds and
   * validates them; an unknown value simply matches nothing, and the page then
   * shows its empty state with the controls still on it, which is the way back.
   * They are NOT part of the canonical — a filtered view is a slice of this
   * listing, not a page of its own.
   */
  const facetFilters: Record<string, string | undefined> = {}
  for (const key of LISTING_FACETS) {
    const value = sp[key]?.trim()
    if (value) facetFilters[key] = value
  }

  // Scoped to the category being shown, so a currency with no casinos in it is
  // never offered here — see getCasinoFacets.
  const facets = await getCasinoFacets(selected)

  return { categories, requested, selected, page, facetFilters, facets }
}

/**
 * The canonical URL for a listing view, carrying only the parameters that
 * genuinely change the content.
 */
function canonicalPathFor(requested: string | undefined, page: number): string {
  /*
   * TAKES `requested`, NOT `selected` — that distinction is the whole bug this
   * function used to have, and `resolve()` above explains both halves of it:
   * `selected` falls back to the first category so the page always renders
   * something, while `requested` is what the URL actually asked for. Handed
   * `selected`, a bare /casinos?page=2 declared itself a copy of
   * /categories/<first-category>?page=2 — exactly what Search Console
   * reported, and it meant this catalogue's own paginated pages were never
   * indexed under their own URL.
   *
   * /casinos is the canonical UNFILTERED catalogue and self-canonicals, past
   * page 1 included. /categories/<slug> is the canonical home of each FILTERED
   * view, and /casinos?category=<slug> 301s there (lib/seo/redirects.ts) — so a
   * category can never reach this page and the two routes cannot canonical at
   * each other.
   */
  return requested ? canonicalPath(`/categories/${requested}`, page) : canonicalPath('/casinos', page)
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { requested, page } = await resolve(searchParams)
  // Page 2+ gets its own title so paginated views are not reported as duplicate
  // titles, and so a searcher landing on one knows where they are.
  const title = page > 1 ? `${COPY.casinos.pageTitle} — Page ${page}` : COPY.casinos.pageTitle
  const canonical = canonicalPathFor(requested, page)

  return {
    title,
    description: COPY.casinos.pageDescription,
    // Self-referencing canonical. Pointing page 3 back at page 1 (the previous
    // behaviour) tells Google the deeper pages are duplicates of the first, so
    // the casinos listed only on those pages never get indexed.
    alternates: { canonical },
    openGraph: { type: 'website', url: canonical, siteName: SITE_NAME, title, description: COPY.casinos.pageDescription, images: SHARE_IMAGES },
  }
}

export default async function CasinosPage({ searchParams }: Props) {
  const { categories, requested, selected, page, facetFilters, facets } = await resolve(searchParams)

  if (!selected) {
    return (
      <main className="px-4 py-6 sm:py-16">
        <div className="mx-auto max-w-[1200px]">
          <h1 className="font-display text-[38px] leading-none text-ink sm:text-[56px]">{COPY.casinos.pageTitle}</h1>
          <p className="mt-4 text-muted">{COPY.casinos.noResults}</p>
        </div>
      </main>
    )
  }

  const { category, casinos, meta } = (await getCategory(selected, page, facetFilters)).data

  /*
   * A PAGE NUMBER PAST THE END IS NOT A PAGE.
   *
   * Without this, /casinos?page=999 rendered an empty list with HTTP 200 and a
   * self-referencing canonical, so every out-of-range number any crawler ever
   * guessed became its own indexable URL claiming to be a real page of
   * the catalogue. Google calls that a soft 404 and reports it as an error;
   * worse, it spends crawl budget enumerating pages that do not exist.
   *
   * `page > 1` is part of the test on purpose: an EMPTY listing still has a
   * legitimate page 1 (`last_page` is 1, or 0 when the list is empty), and that
   * page must render its empty state rather than 404 — the filters on it are
   * the only way back.
   */
  if (page > 1 && page > meta.last_page) notFound()
  // Paginate on the canonical route so no internal link goes through the 301.
  // Page 2 of a FILTERED list must be page 2 of that list. Without the
  // filters the paginator silently returned the reader to the whole category
  // on the second page.
  const basePath = (() => {
    const query = Object.entries(facetFilters)
      .filter(([, value]) => Boolean(value))
      .map(([key, value]) => `${key}=${encodeURIComponent(value as string)}`)
      .join('&')
    return query === '' ? `/categories/${selected}` : `/categories/${selected}?${query}`
  })()
  const cats = categories as Category[]

  const listSchema = buildItemListSchema(
    `${category.name} — ${COPY.casinos.pageTitle}`,
    `${SITE_URL}${basePath}`,
    casinos.map((c, i) => ({ position: (meta.current_page - 1) * meta.per_page + i + 1, name: c.name, url: `${SITE_URL}/casinos/${c.slug}` })),
  )

  const pageUrl = `${SITE_URL}${canonicalPathFor(requested, page)}`
  const graph = [
    buildWebPageSchema({
      name: COPY.casinos.pageTitle,
      url: pageUrl,
      description: COPY.casinos.pageDescription,
      breadcrumbId: breadcrumbIdFor(pageUrl),
    }),
    // The trail follows the canonical path (Home → Categories → this category),
    // not the /casinos URL the visitor may have typed — that one redirects, and
    // a breadcrumb pointing through a redirect wastes the signal.
    buildBreadcrumbSchema(
      [
        { name: 'Home', url: SITE_URL },
        { name: COPY.nav.categories, url: `${SITE_URL}/categories` },
        { name: category.name, url: `${SITE_URL}${basePath}` },
      ],
      pageUrl,
    ),
    listSchema,
  ]

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(graph) }} />
      <main className="px-4 py-6 sm:py-16">
        <div className="mx-auto max-w-[1200px]">
          <header className="mb-4 sm:mb-8">
            <h1 className="font-display text-[38px] leading-none text-ink sm:text-[56px]">{COPY.casinos.pageTitle}</h1>
            <p className="mt-3 max-w-[560px] text-muted">{COPY.casinos.pageDescription}</p>
          </header>

          {/* Category menu — top of the casinos list */}
          <div className="mb-4"><CategoryNav categories={cats} selected={selected} /></div>

          {/* Currency and game provider, from the operator profiles. UNDER the
              category chips because they are the inner filter: the category
              decides which catalogue is being read, these narrow it. Renders
              nothing until some casino here carries the data — see the API's
              facet rule — so it costs an untouched site nothing. */}
          <CasinoFilters className="mb-5 sm:mb-8" facets={facets} selected={facetFilters} basePath="/casinos" />

          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="font-display text-[26px] text-ink sm:text-[34px]">{category.name}</h2>
            <span className="text-sm text-faint">{meta.total} casinos</span>
          </div>

          {casinos.length === 0 ? (
            <p className="text-muted">{COPY.casinos.noResults}</p>
          ) : (
            <ol className={CASINO_GRID}>
              {casinos.map((casino, i) => (
                <CasinoCard key={casino.id} casino={casino} rank={(meta.current_page - 1) * meta.per_page + i + 1} />
              ))}
            </ol>
          )}

          <Pagination basePath={basePath} current={meta.current_page} last={meta.last_page} />
        </div>
      </main>
    </>
  )
}
