import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getSpecialOffer, getBonusCategory } from '@/lib/api'
import { buildBreadcrumbSchema, buildWebPageSchema, breadcrumbIdFor, jsonLdScript, SHARE_IMAGES } from '@/lib/seo'
import { resolveImageUrl } from '@/lib/images'
import BonusTerms from '@/components/BonusTerms'
import { Stars } from '@/components/CasinoCard'
import { OfferTrack } from '@/components/BonusShelves'
import { COPY } from '@/constants/copy'
import { SITE_URL } from '@/lib/config'
import OfferVisitTracker from '@/components/OfferVisitTracker'

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? ''

/** `sizes` for the page-wide banner: the 1200px container less its 16px gutters. */
const BANNER_SIZES = '(min-width: 1232px) 1168px, calc(100vw - 2rem)'

type Props = { params: Promise<{ slug: string }> }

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
 * The offer's own prose, as plain text — the field an editor actually writes.
 *
 * Measured on the live data before this existed: 18 of 29 offers carry no
 * `bonuses` value, and `bonuses` is a column on the GLOBAL `special_offers`
 * row — identical across every domain in the network, with only 8 distinct
 * values across 29 offers. Composed from it, every thin offer's meta
 * description came out as its title plus one sentence repeated on every sibling
 * page. `description` is the only one of the three that is unique per offer.
 */
function plainDescription(html: string | null | undefined): string {
  return (html ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Trimmed at a word boundary to the ~155 characters Google renders. */
function metaLength(text: string): string {
  return text.length <= 155 ? text : `${text.slice(0, 155).replace(/\s+\S*$/, '')}…`
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  try {
    const { data: offer } = await getSpecialOffer(slug)
    // This site's meta title / description, when the admin or the SEO seeder
    // set one (the API already resolves the site's own override over the
    // offer's default); otherwise the composed fallbacks below.
    const title = offer.meta_title?.trim() || offer.title
    /*
     * The written description first; the `bonuses` composition only as a
     * fallback for an offer nobody has written up yet — a content gap this file
     * cannot close, not something to paper over with longer boilerplate.
     */
    const prose = plainDescription(offer.description)
    const metaDescription = offer.meta_description?.trim() ?? ''
    const description = metaDescription !== ''
      ? metaLength(metaDescription)
      : prose !== ''
        ? metaLength(prose)
        : offer.bonuses
          ? `${offer.bonuses} — ${COPY.specialOffers.offerMetaSuffix}`
          : `${offer.title} — ${COPY.specialOffers.offerMetaSuffix}`
    return {
      title,
      description,
      alternates: { canonical: `/special-offers/${slug}` },
      openGraph: { type: 'article', url: `/special-offers/${slug}`, siteName: SITE_NAME, title, description, images: SHARE_IMAGES },
      // A hidden offer stays reachable by direct link so it can be reviewed,
      // but it must never enter the index. It is already absent from every
      // listing and from the sitemap; this stops a crawler that finds the URL
      // some other way (a shared link, a referrer) from indexing it.
      /*
       * TWO distinct gates.
       *
       * `!active` is the hard one: the offer is withdrawn, the page exists only
       * so an old link does not 404, and `follow: false` keeps it from passing
       * anything onward.
       *
       * `is_indexable` is the editorial one (SpecialOffer::isIndexable): true
       * unless an admin set noindex on this offer. Every other offer page is
       * indexed. `follow` stays true on a noindexed one: its casino and
       * category links are still worth following.
       *
       * The same flag filters the sitemap, so the two can never disagree.
       */
      ...(!offer.active
        ? { robots: { index: false, follow: false } }
        : offer.is_indexable === false
          ? { robots: { index: false, follow: true } }
          : {}),
    }
  } catch {
    return { title: COPY.errors.notFound }
  }
}

export default async function SpecialOfferDetailPage({ params }: Props) {
  const { slug } = await params

  let offer
  try {
    offer = (await getSpecialOffer(slug)).data
  } catch {
    notFound()
  }

  const banner = resolveImageUrl(offer.banner_image ?? offer.image_path)
  // EVERY bonus type carries a Claim. It used to be the Special Offers type
  // alone, which meant a Free Spins or Cashback bonus with a perfectly good
  // link rendered no way to take it. Where the button GOES is decided below:
  // the offer's own link when it has one, else the offer's page, where the
  // terms and the operator are.
  const claimable = true
  const pageUrl = `${SITE_URL}/special-offers/${slug}`
  const breadcrumb = buildBreadcrumbSchema(
    [
      { name: 'Home', url: SITE_URL },
      { name: 'Special Offers', url: `${SITE_URL}/special-offers` },
      { name: offer.title, url: pageUrl },
    ],
    pageUrl,
  )
  /*
   * `Offer`, and deliberately NOT `SpecialAnnouncement`.
   *
   * SpecialAnnouncement is scoped to public-health and emergency notices;
   * applying it to a casino bonus is schema misuse that risks a manual action
   * rather than a rich result. `Offer` is the type that describes a promotion.
   *
   * ONLY FIELDS WE ACTUALLY HOLD. No `price`, no `priceCurrency`, no
   * `availabilityEnds` — this API exposes none of them, and an Offer carrying an
   * invented figure is worse than no Offer at all. `bonuses` gets no property of
   * its own either: it reads like "100% up to €500", and the Offer properties
   * that take a figure expect a number or a PriceSpecification, not a sentence.
   */
  const offerProse = plainDescription(offer.description)
  const offerSchema = {
    '@context': 'https://schema.org',
    '@type': 'Offer',
    name: offer.title,
    url: pageUrl,
    ...(offerProse !== ''
      ? { description: offerProse }
      : offer.bonuses
        ? { description: offer.bonuses }
        : {}),
    ...(offer.casino?.name
      ? { offeredBy: { '@type': 'Organization', name: offer.casino.name } }
      : {}),
    ...(offer.bonus_category_name ? { category: offer.bonus_category_name } : {}),
  }

  const graph = [
    buildWebPageSchema({
      name: offer.title,
      url: pageUrl,
      // The prose, not the shared `bonuses` line that is identical network-wide.
      description: offerProse !== '' ? offerProse : (offer.bonuses ?? undefined),
      breadcrumbId: breadcrumbIdFor(pageUrl),
      dateModified: offer.updated_at,
    }),
    breadcrumb,
    offerSchema,
  ]

  // Only an offer that is not expired, of the claimable type and with its own
  // link gets the Claim button — the same rule as before, in one place.
  const showClaim = !offer.terms?.expired && claimable && !!offer.affiliate_url


  // "More <type>": other offers of the same bonus type, from the same cached
  // endpoint /bonuses/<slug> renders. A failure only drops the section.
  const moreOffers = offer.bonus_category_slug
    ? ((await getBonusCategory(offer.bonus_category_slug))?.offers ?? []).filter((o) => o.id !== offer.id).slice(0, 3)
    : []

  const kicker = [offer.casino?.name, offer.bonus_category_name].filter(Boolean).join(' · ')

  /**
   * A claim button says WHAT IT GIVES, and no more: "Claim 100 Free Spins"
   * (owner's call, 2026-12-19). It can only come from `bonuses`, which is a sentence an
   * editor wrote and not a field with a shape: its first clause, and only
   * while that is short enough to stay on one line inside a button. Anything
   * longer falls back to this site's own standing claim label.
   */
  /**
   * The strings an admin may have rewritten for this site, or for THIS casino
   * on this site.
   *
   * `page_copy` carries only the keys somebody actually overrode, already
   * resolved: the casino's wording over the site's, every token substituted,
   * and the third step already picked by whether this offer has a bonus code.
   * Every `??` below therefore falls back to the sentence this page has always
   * shipped — which is why an unreachable API, an API deployed before this
   * field existed, and "nobody has changed anything" all render identically.
   *
   * It is declared HERE, above the first `??` that reads it, because several
   * of them — the claim label, the line under the button — are computed long
   * before the claim block further down.
   */
  const copy = offer.page_copy

  /**
   * The ticked line under the artwork: the offer's own `bonuses` sentence,
   * unless an admin wrote one for this site or for this casino. Both empty
   * means the line does not render at all.
   */
  const bonusLine = copy?.bonus_line ?? offer.bonuses

  const bonusHeadline = (offer.bonuses ?? '')
    .split(/[.·|]/)[0]
    // Everything from here on is a CONDITION, not the prize — "for
    // Registration", "on your first deposit" — and it is what pushed the
    // button onto two lines.
    .split(/\s+(?:for|on|upon|after|when|with)\s+/i)[0]
    .trim()
  const claimLabel = bonusHeadline !== '' && bonusHeadline.length <= 28
    ? `Claim ${bonusHeadline}`
    : COPY.specialOffers.claim

  /**
   * The line under the button. Only facts we hold.
   *
   * The mockup reads "No deposit · takes about 2 minutes · T&Cs apply · 18+".
   * "No deposit" and "two minutes" are claims about an operator's signup flow
   * this API cannot support — `min_deposit` null means NOT STATED, which is
   * not the same as none — so the deposit clause appears only when there is a
   * figure to print, and the invented timing never does.
   */
  const microcopy = [
    offer.terms?.min_deposit?.trim() ? (copy?.microcopy_deposit ?? `Min deposit ${offer.terms.min_deposit.trim()}`) : null,
    copy?.microcopy_tail ?? 'T&Cs apply · 18+',
  ].filter((p): p is string => p !== null).join(' · ')

  const bonusCode = offer.terms?.bonus_code?.trim() ?? ''

  /** "Claim it in 3 steps" — written from the operator's name and whether a
      bonus code exists; everything else is true of every offer here. */
  const defaultSteps: Array<{ title: string; body: string }> = [
    {
      title: `Open ${offer.casino?.name ?? 'the casino'}`,
      body: 'Use the button above, so the offer is tied to the account you create.',
    },
    {
      title: 'Register and verify your email',
      body: 'The casino confirms the address before it credits anything.',
    },
    bonusCode !== ''
      ? {
          title: `Enter the code ${bonusCode}`,
          body: 'Add it where the casino asks for a bonus code, before you finish the claim.',
        }
      : {
          title: 'Claim it in your account',
          body: 'The bonus appears in your account once the casino has approved the claim.',
        },
  ]

  const claimHeading = copy?.claim_heading ?? 'Claim it in 3 steps'
  const steps = [
    { title: copy?.step_one_title ?? defaultSteps[0].title, body: copy?.step_one_body ?? defaultSteps[0].body },
    { title: copy?.step_two_title ?? defaultSteps[1].title, body: copy?.step_two_body ?? defaultSteps[1].body },
    { title: copy?.step_three_title ?? defaultSteps[2].title, body: copy?.step_three_body ?? defaultSteps[2].body },
  ]

  /** Whether Key terms has anything to put in it — a heading over an empty
      card reads as terms withheld rather than terms never stated. */
  const hasTerms = !!offer.terms && (
    !!offer.terms.wagering_requirement?.trim() ||
    !!offer.terms.min_deposit?.trim() ||
    !!offer.terms.max_cashout?.trim() ||
    !!offer.terms.bonus_code?.trim() ||
    !!offer.terms.terms_url ||
    !!offer.terms.expires_at
  )

  return (
    <>
      {/* Records this visit, but only if the visitor accepted in the
          cookie banner. Renders nothing and never blocks the page. */}
      <OfferVisitTracker specialOfferId={offer.id} />

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(graph) }} />

      <main className="mx-auto max-w-[1200px] px-4 pb-4">
        <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2 pt-[22px] text-[13px] text-faint">
          <Link href="/" className="-my-3 inline-block py-3 hover:text-gold">{copy?.breadcrumb_home ?? 'Home'}</Link>/<Link href="/special-offers" className="-my-3 inline-block py-3 hover:text-gold">{copy?.breadcrumb_offers ?? 'Special Offers'}</Link>/<b className="font-semibold text-muted">{offer.title}</b>
        </nav>

        {/* ── HERO ───────────────────────────────────────────────────────────
            CENTRED, and the button is the whole point of it (owner's mockup,
            2026-12-19): kicker, headline, ONE giant claim, the microcopy — and
            the artwork BELOW it rather than above, which is the order this
            page carried until today. A reader arriving from a listing has
            already seen the artwork; what they came for is the headline and a
            way to take it, and neither should be below the fold.

            The column is narrower than the page on purpose. A centred headline
            running the full measure is unreadable, and a centred button in the
            middle of a 1200px row has nothing to sit against. */}
        <section className="mx-auto max-w-[780px] pt-6 text-center sm:pt-8">
          {kicker && <p className="text-xs font-bold uppercase tracking-[0.16em] text-gold">{kicker}</p>}

          <h1 className="font-display mt-4 text-[clamp(30px,5vw,48px)] leading-[1.05] text-ink [overflow-wrap:anywhere]">{offer.title}</h1>

          {/* An EXPIRED offer keeps its page — the URL stays valid and the
              terms stay readable — but is never presented as claimable. */}
          {offer.terms?.expired ? (
            <p className="mx-auto mt-7 max-w-[560px] rounded-[20px] border border-line-soft bg-paper px-5 py-4 text-sm text-muted">
              {copy?.expired_note ?? (
                <>
                  This offer ended
                  {offer.terms.expires_at ? (
                    <> on <time dateTime={offer.terms.expires_at}>{offer.terms.expires_at}</time></>
                  ) : null}
                  . It is no longer available to claim.
                </>
              )}{' '}
              <Link href="/special-offers" className="underline underline-offset-4">
                {copy?.expired_link ?? 'See current offers'}
              </Link>
            </p>
          ) : showClaim ? (
            <>
              <a
                href={offer.affiliate_url!}
                target="_blank"
                rel="nofollow sponsored noopener"
                className="btn-gold mt-6 inline-flex min-h-[60px] w-full items-center justify-center px-10 text-[18px] font-bold sm:w-auto"
              >
                {copy?.claim_cta ?? claimLabel} <span aria-hidden className="ml-2">→</span>
              </a>
              <p className="mt-3 text-[13px] text-faint">{microcopy}</p>
            </>
          ) : copy?.no_link_note ? (
            /* An offer with NO affiliate link renders nothing here by
                default — the page simply has no button. The note appears only
                once an editor writes one, so wiring this field cannot put a
                sentence on a page that never had it. */
            <p className="mx-auto mt-7 max-w-[560px] rounded-[20px] border border-line-soft bg-paper px-5 py-4 text-sm text-muted">{copy.no_link_note}</p>
          ) : null}

          <p className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm font-semibold text-muted">
            <Stars rating={offer.rating} />
            {offer.rating.toFixed(1)}
            {offer.casino && (
              <>
                {` · ${copy?.hero_offer_by ?? 'Offer by'} `}
                <Link href={`/casinos/${offer.casino.slug}`} className="text-gold hover:text-brand-soft">{offer.casino.name}</Link>
              </>
            )}
          </p>
        </section>

        {banner && (
          <div className="relative mx-auto mt-7 aspect-[16/7] max-w-[1000px] overflow-hidden rounded-[20px]">
            {/* `preload` + `fetchPriority`, not `priority`: in Next 16
                `priority` emits the preload at the browser's default Low
                priority, and this image is the mobile LCP. */}
            <Image src={banner} alt={offer.title} fill className="object-contain object-center" sizes={BANNER_SIZES} preload fetchPriority="high" />
          </div>
        )}

        {/* The bonus headline, confirming under the artwork what the button
            promised above it. The mockup's "✓ No deposit needed · just register
            and verify" is the offer's own `bonuses` field — an editor's
            sentence — and never a claim this page composes. The admin may
            rewrite it for this site or this casino (`bonus_line`), which
            changes this line and nothing else that reads `bonuses`. */}
        {bonusLine && (
          <p className="mx-auto mt-6 flex max-w-[640px] items-center justify-center gap-2.5 rounded-[20px] border border-line-soft bg-paper px-5 py-4 text-center text-[17px] font-bold text-ink">
            <span aria-hidden className="text-gold">✓</span>
            {bonusLine}
          </p>
        )}

        {/* ── CLAIM IT IN 3 STEPS ─────────────────────────────────────────── */}
        {showClaim && (
          <section className="mt-12" aria-labelledby="how-to-claim">
            <h2 id="how-to-claim" className="font-display mb-[18px] text-[32px] leading-[1.05] text-ink sm:text-[38px]">{claimHeading}</h2>
            <ol className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-3" role="list">
              {steps.map((step, i) => (
                <li key={step.title} className="rounded-[20px] border border-line-soft bg-paper p-5">
                  <span aria-hidden className="font-display flex h-10 w-10 items-center justify-center rounded-full bg-gold text-[18px] text-brand-ink">{i + 1}</span>
                  <h3 className="font-display mt-4 text-[20px] text-ink">{step.title}</h3>
                  <p className="mt-2 text-[15px] leading-[1.6] text-muted">{step.body}</p>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* ── KEY TERMS ────────────────────────────────────────────────────
            Unchanged content, given the heading the mockup gives it. */}
        {hasTerms && offer.terms && (
          <section className="mt-12" aria-labelledby="key-terms">
            <h2 id="key-terms" className="font-display mb-[18px] text-[32px] leading-[1.05] text-ink sm:text-[38px]">{copy?.terms_heading ?? 'Key terms'}</h2>
            <BonusTerms terms={offer.terms} copy={copy} />
          </section>
        )}

        {offer.description && (
          <section className="mt-12" aria-labelledby="about-offer">
            <h2 id="about-offer" className="font-display mb-[18px] text-[32px] leading-[1.05] text-ink sm:text-[38px]">{copy?.about_heading ?? 'About this offer'}</h2>
            <div className="drop-cap prose max-w-[68ch] prose-p:text-[17px] prose-p:leading-[1.85] prose-p:text-muted prose-headings:text-ink prose-strong:text-ink prose-a:text-gold prose-li:text-muted" dangerouslySetInnerHTML={{ __html: offer.description }} />
          </section>
        )}

        {/* The second button of the old pair, as the mockup has it: a link,
            under the terms it belongs with. */}
        {offer.casino && (
          <p className="mt-10">
            <Link
              href={`/casinos/${offer.casino.slug}`}
              className="-my-3 inline-flex min-h-11 items-center py-3 text-[17px] font-bold text-gold underline underline-offset-4 hover:text-brand-soft"
            >
              {copy?.review_link ?? `Read the full ${offer.casino.name} review`}
            </Link>
          </p>
        )}

        {moreOffers.length > 0 && offer.bonus_category_slug && (
          <section className="mt-12" aria-labelledby="more-offers">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="more-offers" className="font-display text-[32px] leading-[1.05] text-ink sm:text-[40px]">{copy?.more_heading ?? `More ${offer.bonus_category_name ?? 'offers'}`}</h2>
              <Link href={`/bonuses/${offer.bonus_category_slug}`} className="inline-flex min-h-11 items-center font-bold text-gold hover:text-brand-soft">{copy?.more_show_all ?? 'View all →'}</Link>
            </div>
            <OfferTrack offers={moreOffers} className="mt-2" cta={copy?.more_card_cta} />
          </section>
        )}


        {/* The 18+ line CLOSES the page, and names the commission — the
            mockup's own footnote, and the disclosure an affiliate page owes
            its reader whether or not a mockup asks for it. */}
        {/* The closing 18+ line, which an admin may replace outright.
            ONE key for the whole sentence, not a bold lead plus a body: the two
            halves are markup that differs per site, and an override of one half
            would render against a half it was never written for. */}
        <p className="mt-10 text-xs leading-relaxed text-faint">
          {copy?.footer_note ?? (
            <>
              <b>18+ only.</b> Gambling can be addictive — set limits and stop when it stops being fun. T&amp;Cs apply;
              read the full conditions on the operator&apos;s own site before depositing. We earn a commission if you
              sign up through our links.
            </>
          )}
        </p>
      </main>
    </>
  )
}
