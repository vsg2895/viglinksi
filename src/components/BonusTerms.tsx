import type { SpecialOfferTerms, SpecialOfferPageCopy } from '@shared/types/specialOffer'

/**
 * The terms a player needs before depositing, as labelled figures.
 *
 * A Server Component — pure rendering of already-fetched data, and it is
 * exactly the kind of content that must be in the initial HTML.
 *
 * Every row is conditional. An offer with no confirmed terms renders nothing at
 * all rather than a row of dashes: blanks in a table of figures read as zeros,
 * and "min deposit: —" is worse than no answer, because it looks like one.
 *
 * The full-terms link is rendered HERE, next to the numbers, rather than in a
 * footnote. That is a compliance choice, not a layout one — a wagering
 * requirement stated without a route to the operator's own terms is the pattern
 * regulators object to.
 *
 * Styled from this site's own tokens, never a sibling's literals: the panel is
 * the same component on every domain and must not make two of them look alike.
 *
 * It renders inside the detail page's "Before you claim" panel (the page owns
 * the panel and its heading) — see special-offers/[slug]/page.tsx.
 */
export default function BonusTerms(
  { terms, copy }: { terms: SpecialOfferTerms; copy?: SpecialOfferPageCopy },
) {
  const rows: Array<[string, string]> = []

  const push = (label: string, value: string | null) => {
    const trimmed = (value ?? '').trim()
    if (trimmed !== '') rows.push([label, trimmed])
  }

  // `copy` is OPTIONAL: this component also renders on casino pages, which
  // never fetch an offer's copy. Those keep the shipped labels.
  push(copy?.terms_label_wagering ?? 'Wagering', terms.wagering_requirement)
  push(copy?.terms_label_min_deposit ?? 'Min deposit', terms.min_deposit)
  push(copy?.terms_label_max_cashout ?? 'Max cashout', terms.max_cashout)
  push(copy?.terms_label_bonus_code ?? 'Bonus code', terms.bonus_code)

  if (rows.length === 0 && !terms.terms_url && !terms.expires_at) return null

  return (
    <>
      {rows.length > 0 && (
        <dl>
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3 border-b border-line py-3 text-[15px]">
              <dt className="text-faint">{label}</dt>
              {/* Tabular figures so the numbers line up between one offer and
                  the next and can be compared down a page. */}
              <dd className="text-right font-semibold tabular-nums text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {(terms.terms_url || (terms.expires_at && !terms.expired)) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line py-1.5 text-[13px]">
          {terms.expires_at && !terms.expired && (
            <span className="text-faint">
              Offer ends{' '}
              <time dateTime={terms.expires_at} className="font-semibold text-ink">
                {new Date(terms.expires_at).toLocaleDateString('en-GB', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </time>
            </span>
          )}
          {terms.terms_url && (
            <a
              href={terms.terms_url}
              target="_blank"
              rel="nofollow sponsored noopener"
              className="inline-flex min-h-11 items-center font-bold text-gold underline underline-offset-4 transition-colors hover:text-brand-soft"
            >
              T&amp;Cs apply — read the full terms
            </a>
          )}
        </div>
      )}
    </>
  )
}
