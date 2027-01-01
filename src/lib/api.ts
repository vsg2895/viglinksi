import type { ApiResponse, PaginatedResponse } from '@shared/types/api'
import type { CasinoWithAttachment } from '@shared/types/casino'
import type { Category } from '@shared/types/category'
import type { CmsPage } from '@shared/types/cmsPage'
import type { SiteChromeCopy, SpecialOffer, SpecialOfferListingCopy } from '@shared/types/specialOffer'
import type { SocialLink } from '@shared/types/socialLink'
import type { PublicCasinoReviewsResponse } from '@shared/types/casinoReview'
import type { Facet } from '@shared/types/facet'
import { API_URL } from './config'

const SITE = process.env.NEXT_PUBLIC_SITE_SLUG
const API = API_URL
const KEY = process.env.API_SITE_KEY

if (!KEY) {
  throw new Error('API_SITE_KEY is required (server-side env)')
}

if (!SITE) {
  throw new Error('NEXT_PUBLIC_SITE_SLUG is required')
}

if (!API) {
  throw new Error('API_URL is required')
}

async function publicFetch<T>(path: string, tags: string[] = []): Promise<T> {
  const res = await fetch(`${API}/sites/${SITE}${path}`, {
    headers: {
      'X-Site-Key': KEY as string,
      Accept: 'application/json',
    },
    next: { revalidate: 3600, tags: [`site:${SITE}`, ...tags] },
  })

  if (!res.ok) {
    throw new Error(`API ${path} failed: ${res.status}`)
  }

  return res.json() as Promise<T>
}

/**
 * A fetch that tolerates a 404.
 *
 * The reviews endpoints 404 when the SITE has that feature switched off, which
 * is a normal state rather than an error — so those callers need "not
 * available" instead of a thrown exception.
 */
async function optionalFetch<T>(path: string, tags: string[] = []): Promise<T | null> {
  const res = await fetch(`${API}/sites/${SITE}${path}`, {
    headers: { 'X-Site-Key': KEY as string, Accept: 'application/json' },
    next: { revalidate: 3600, tags: [`site:${SITE}`, ...tags] },
  })

  if (res.status === 404) return null

  if (!res.ok) {
    throw new Error(`API ${path} failed: ${res.status}`)
  }

  return res.json() as Promise<T>
}

// ── Casinos ──────────────────────────────────────────────────────────────────
export const getCasinos = (): Promise<ApiResponse<CasinoWithAttachment[]>> =>
  publicFetch('/casinos', ['casinos'])

export const getCasino = (slug: string): Promise<ApiResponse<CasinoWithAttachment>> =>
  publicFetch(`/casinos/${slug}`, [`casino:${slug}`])

// ── Categories ───────────────────────────────────────────────────────────────
export const getCategories = (): Promise<ApiResponse<Category[]>> =>
  publicFetch('/categories', ['categories'])

export interface CategoryCasinosMeta {
  current_page: number
  last_page: number
  per_page: number
  total: number
}

export interface CategoryWithCasinos {
  category: Category
  casinos: CasinoWithAttachment[]
  meta: CategoryCasinosMeta
}

export const getCategory = (
  slug: string,
  page = 1,
  /**
   * Profile filters — `currency`, `provider`, and any other facet key.
   *
   * They narrow the PAGINATED query server-side, which is the whole point: the
   * first attempt at this filtered through /casinos, an unpaginated endpoint,
   * so the whole matching set came back at once and the paginator had to be
   * hidden. A filtered category is still a real category — page 1, 2, 3 of the
   * casinos in it that match.
   */
  filters: Record<string, string | undefined> = {},
): Promise<ApiResponse<CategoryWithCasinos>> =>
  publicFetch(`/categories/${slug}?page=${page}` + facetQuery(filters), [`category:${slug}`])

// ── Casino listing facets ────────────────────────────────────────────────────

/**
 * The filters this listing should render, with their available values.
 *
 * Returns [] on failure rather than throwing: a listing that loses its filters
 * is degraded, one that fails to render is broken.
 *
 * `category` scopes the VALUES to one category, and makes the API drop the
 * Category facet from the answer. Unscoped is right for the whole catalogue and
 * wrong inside a category: it would offer a currency no casino on that page
 * banks in, and the reader who picked it would get an empty list. The counts
 * are the promise this control makes, so they are counted over the set it
 * searches.
 */
export const getCasinoFacets = async (category?: string): Promise<Facet[]> => {
  try {
    const res = await publicFetch<ApiResponse<Facet[]>>(
      `/casinos/facets${category ? `?category=${encodeURIComponent(category)}` : ''}`,
      ['casinos'],
    )
    return res.data
  } catch {
    return []
  }
}

/**
 * Selected facets as a query-string tail, `&key=value` each, or ''.
 *
 * Sorted by key so one set of filters is always one string: the fetch cache is
 * keyed by URL, and `?currency=EUR&provider=NetEnt` arriving in the other order
 * would be a second entry for the same page.
 */
function facetQuery(filters: Record<string, string | undefined>): string {
  return Object.entries(filters)
    .filter((entry): entry is [string, string] => Boolean(entry[1]))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `&${key}=${encodeURIComponent(value)}`)
    .join('')
}

// ── Special Offers ───────────────────────────────────────────────────────────
/**
 * The admin's wording for the /special-offers LISTING page, or `{}`.
 *
 * FAIL-SOFT, unlike publicFetch above, which throws. This is the page's
 * headings, not its content: a listing that 500s because a copy endpoint
 * hiccuped is a worse page than one showing the headings it already ships.
 * `{}` is also what an untouched site returns, so the two are handled by the
 * same `??` at the call site and there is nothing extra to get wrong.
 */
export async function getOfferListingCopy(): Promise<SpecialOfferListingCopy> {
  try {
    const body = await publicFetch<ApiResponse<SpecialOfferListingCopy>>(
      '/special-offers/page-copy',
      ['special-offers'],
    )

    return body.data ?? {}
  } catch {
    return {}
  }
}

/**
 * The admin's wording for the HEADER, NEWSLETTER BAR and FOOTER, or `{}`.
 *
 * Read by the root layout, so it reaches every page on this site — which is
 * why it is its own endpoint and not part of the special-offers payload.
 *
 * FAIL-SOFT, unlike publicFetch above, which throws. These are the strings
 * around the page rather than the page itself: a site whose every route 500s
 * because a copy endpoint hiccuped is far worse than one showing the header it
 * already ships. `{}` is also what an untouched site returns, so "nothing
 * overridden" and "could not reach it" are handled by the same `??` at the
 * call site and there is nothing extra to get wrong.
 */
export async function getSiteCopy(): Promise<SiteChromeCopy> {
  try {
    const body = await publicFetch<ApiResponse<SiteChromeCopy>>('/site-copy', ['site-copy'])

    return body.data ?? {}
  } catch {
    return {}
  }
}

export const getSpecialOffers = (
  category?: string,
  limit?: number,
): Promise<ApiResponse<SpecialOffer[]>> => {
  const params = new URLSearchParams()
  if (category) params.set('category', category)
  if (limit && limit > 0) params.set('limit', String(limit))
  const qs = params.toString()
  return publicFetch(`/special-offers${qs ? `?${qs}` : ''}`, ['special-offers'])
}

export const getSpecialOffer = (slug: string): Promise<ApiResponse<SpecialOffer>> =>
  publicFetch(`/special-offers/${slug}`, [`special-offer:${slug}`])

/**
 * Does this site have at least one visible special offer?
 *
 * Drives the "Special Offers" nav item: with nothing to show, the link would
 * lead to an empty page, so the layout drops it from the header and footer.
 * Asks for a single row and shares the `special-offers` cache tag, so it costs
 * next to nothing and flips back the moment an offer is published.
 *
 * Fails open — a transient API error must not silently strip navigation.
 */
export const hasSpecialOffers = async (): Promise<boolean> => {
  try {
    return (await getSpecialOffers(undefined, 1)).data.length > 0
  } catch {
    return true
  }
}

// ── Social links (footer) ────────────────────────────────────────────────────
export const getSocialLinks = (): Promise<ApiResponse<SocialLink[]>> =>
  publicFetch('/social-links', ['social-links'])

// ── Newsletter unsubscribe (RFC 8058 one-click, token-based) ──────────────────
// Server-side only; never cached. Hits the keyless one-click endpoint, so it
// needs no site key and works no matter which site serves this page — the opaque
// token is the credential. The backend is idempotent (unknown tokens resolve ok).
export const unsubscribe = async (token: string): Promise<boolean> => {
  // API is e.g. http://localhost:8000/api/v1/public → drop the trailing /public.
  const base = API.replace(/\/public\/?$/, '')
  const res = await fetch(`${base}/unsubscribe/${encodeURIComponent(token)}`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  })
  return res.ok
}

/**
 * What that unsubscribe token would actually stop — read-only, records nothing.
 *
 * The bonus stream's opt-out is per CASINO: it stops one brand's offers and
 * leaves the newsletter running. This page cannot tell from the token alone,
 * and a page promising "stop receiving these emails" when the button does
 * something narrower is how a reader presses it, keeps hearing from us, and
 * reports the next message as spam instead of pressing it again.
 *
 * Answers the same generic shape for an unknown token, so it reveals nothing,
 * and never throws — the page must still render if the API is unreachable.
 */
export const unsubscribeContext = async (
  token: string,
): Promise<{ scope: 'all' | 'casino'; casino: string | null }> => {
  const generic = { scope: 'all' as const, casino: null }

  try {
    const base = API.replace(/\/public\/?$/, '')
    const res = await fetch(`${base}/unsubscribe/${encodeURIComponent(token)}/context`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    })

    if (!res.ok) return generic

    const json = (await res.json()) as { scope?: string; casino?: string | null }

    return json.scope === 'casino' && json.casino
      ? { scope: 'casino', casino: json.casino }
      : generic
  } catch {
    return generic
  }
}

// ── Newsletter double opt-in verify (token-based) ─────────────────────────────
// Server-side only; never cached. Keyless like unsubscribe — the opaque token is
// the credential, so it works from any site. Marks the subscriber verified; the
// backend is idempotent (unknown/already-verified tokens still resolve ok).
export interface VerifyResult {
  /** Whether the request reached the API at all. */
  ok: boolean
  /**
   * Whether a bonus email is genuinely on its way to this subscriber.
   *
   * The API returns true ONLY when this click is the one that verified them AND
   * the post-verification promotion is switched on — so the landing page never
   * promises an email that will not arrive, on a second visit or while the
   * feature is disabled.
   */
  bonusEmailExpected: boolean
}

export const verifyEmail = async (token: string): Promise<VerifyResult> => {
  const base = API.replace(/\/public\/?$/, '')
  const res = await fetch(`${base}/verify/${encodeURIComponent(token)}`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  })

  if (!res.ok) return { ok: false, bonusEmailExpected: false }

  // A body that will not parse must not promise a bonus.
  const data = (await res.json().catch(() => ({}))) as { bonus_email_expected?: unknown }

  return { ok: true, bonusEmailExpected: data.bonus_email_expected === true }
}

// ── CMS / Legal pages (site-scoped, published only) ──────────────────
export const getPage = async (slug: string): Promise<CmsPage | null> => {
  const res = await fetch(`${API}/sites/${SITE}/pages/${slug}`, {
    headers: { 'X-Site-Key': KEY as string, Accept: 'application/json' },
    next: { revalidate: 3600, tags: [`site:${SITE}`, `page:${slug}`] },
  })
  if (res.status === 404) return null
  if (!res.ok) {
    throw new Error(`API /pages/${slug} failed: ${res.status}`)
  }
  const json = (await res.json()) as { data: CmsPage }
  return json.data
}


// ── Casino reviews ───────────────────────────────────────────────────────────
// Published reviews only — anything awaiting moderation never reaches the API.
// Null means this site has reviews switched off (Sites → Visitor reviews), which
// is why the whole section can gate itself on this one call rather than asking
// a separate features endpoint first.

export const getCasinoReviews = (
  casinoSlug: string,
  page = 1,
): Promise<ApiResponse<PublicCasinoReviewsResponse> | null> =>
  optionalFetch(`/casinos/${casinoSlug}/reviews?page=${page}`, ['reviews', `casino:${casinoSlug}`])

export type { PaginatedResponse }


// ── Bonus area ───────────────────────────────────────────────────────────────
//
// The bonus TYPES (Welcome Bonuses, Free Spins, Cashback …), which the home
// page shows as a row of chips under the hero and which each have a page of
// their own. Gated server-side on the site's `bonus_enabled` switch: the
// endpoint 404s without it, and both fetchers below fail closed, so a site that
// does not publish the area simply renders nothing.

/** One bonus type, with a preview of the offers filed under it. */
export interface BonusSection {
  id: number
  name: string
  slug: string
  description: string | null
  /**
   * The type's SVG mark on the API's storage disk, or null.
   *
   * Resolve with `resolveImageUrl()` — the same path shape as a casino
   * category's `logo_path`.
   */
  icon_path: string | null
  position: number
  /**
   * Every bonus filed under this type that is visible on THIS site.
   *
   * NOT `offers.length`: that array is capped by the `limit` the caller asked
   * for, so counting it would report "1" for a type holding sixteen. The server
   * counts the unlimited set with the same visibility rule it builds the list
   * with.
   */
  offers_count: number
  offers: SpecialOffer[]
}

/** One bonus type with a page of its offers — what /bonuses/[slug] renders. */
export interface BonusCategoryPage {
  category: {
    id: number
    name: string
    slug: string
    description: string | null
    icon_path: string | null
    position: number
  }
  offers: SpecialOffer[]
  meta: { current_page: number; last_page: number; per_page: number; total: number }
}

/**
 * Every bonus type that holds at least one visible offer on this site.
 *
 * `limit` caps the offers loaded per type. The chip row needs none of them —
 * only the name, the mark and the count — so it asks for 1 rather than 0,
 * which means "no cap" and would drag the whole catalogue across for a number
 * the server has already counted.
 *
 * Fails CLOSED: an empty array means "this site publishes no Bonus area", and
 * the strip renders nothing rather than an empty band.
 */
export const getBonusArea = async (limit = 1): Promise<BonusSection[]> => {
  try {
    const res = await publicFetch<ApiResponse<BonusSection[]>>(
      `/bonus?limit=${limit}`,
      ['bonus', 'special-offers'],
    )
    return res.data
  } catch {
    return []
  }
}

/**
 * A single bonus type, paginated — the page behind each chip.
 *
 * Returns null rather than throwing on a 404 so the route can render
 * `notFound()` for an unknown or unpublished slug instead of a 500.
 */
export const getBonusCategory = async (
  slug: string,
  page = 1,
): Promise<BonusCategoryPage | null> => {
  try {
    const res = await publicFetch<ApiResponse<BonusCategoryPage>>(
      `/bonus/${slug}?page=${page}`,
      ['bonus', 'special-offers', `bonus:${slug}`],
    )
    return res.data
  } catch {
    return null
  }
}
