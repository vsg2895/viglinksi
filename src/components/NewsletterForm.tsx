'use client'

import { useState } from 'react'
import { collectDeviceReport } from '@/lib/deviceReport'
import { COPY } from '@/constants/copy'
import CountrySelect, { PICKER_PAD } from '@/components/CountrySelect'
import { useSiteCopy } from '@/components/SiteCopy'
import { useToast } from '@/components/ToastProvider'
import { isValidEmail } from '@/lib/email'

export default function NewsletterForm() {
  const siteCopy = useSiteCopy()
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [website, setWebsite] = useState('')
  // The country the visitor chose, or '' for not stated. Preselected from
  // their own address by CountrySelect, which owns that detection.
  const [country, setCountry] = useState('')
  // A domain-typo correction from SendGrid, e.g. user@gmial.com -> gmail.com.
  // The ONLY validation detail ever shown to a visitor: it is about their own
  // address, and it turns a dead form into a corrected signup.
  const [suggestedEmail, setSuggestedEmail] = useState<string | null>(null)
  const toast = useToast()

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (loading) return
    if (!isValidEmail(email)) {
      toast('Please enter a valid email address.', 'error')
      return
    }
    setLoading(true)
    setSuggestedEmail(null)
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          website,
          country_code: country,
          device: collectDeviceReport(),
          /*
           * WHICH PAGE this subscription came from.
           *
           * This form is mounted from `layout.tsx`, so it is on every page and
           * knows nothing about which — the path is all it can say, and it is all
           * the API asks for. The backend parses `/special-offers/{slug}` out of
           * it, loads that offer and derives the free-spin data itself, so nothing
           * here ever states what a visitor was promised.
           *
           * Read at SUBMIT time, not at render: reading `window` during render
           * would differ between the server pass and the client one. This runs
           * only after a click, where `window` always exists — the guard is for a
           * non-browser caller, not for SSR.
           */
          source_path: typeof window === 'undefined' ? '' : window.location.pathname,
        }),
      })
      if (!res.ok) {
        // Surface backend validation (e.g. 422 "You are already subscribed.").
        const data = (await res.json().catch(() => ({}))) as {
          message?: string
          errors?: { email?: string[] }
          suggested_email?: string | null
        }

        setSuggestedEmail(data.suggested_email ?? null)
        toast(data.errors?.email?.[0] ?? data.message ?? (siteCopy.newsletter_error ?? COPY.newsletter.error), 'error')
        return
      }
      // The API reports whether a verification email is actually going out
      // (`email_sent` mirrors the site's newsletter_emails_enabled switch).
      // Telling someone to watch their inbox — and dig through spam — for mail
      // this site is not sending would be a worse failure than not collecting
      // the address at all.
      const { email_sent: emailSent } = (await res.json().catch(() => ({}))) as { email_sent?: boolean }

      // Keep the form in place; confirm via a top-corner toast.
      toast(emailSent === false ? (siteCopy.newsletter_success_no_email ?? COPY.newsletter.successNoEmail) : (siteCopy.newsletter_success ?? COPY.newsletter.success), 'success')
      setEmail('')
    } catch {
      toast((siteCopy.newsletter_error ?? COPY.newsletter.error), 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0 flex-[1_1_360px]">
        <p className="font-display text-[21px] leading-[1.1] text-ink">{(siteCopy.newsletter_title ?? COPY.newsletter.title)}</p>
        <p className="mt-0.5 text-[13px] text-muted">{(siteCopy.newsletter_subtitle ?? COPY.newsletter.subtitle)}</p>
      </div>

      <div className="w-full min-w-0 flex-[0_1_430px]">
        {/* One pill holding the field and the button; the pill takes the focus ring. */}
        <form onSubmit={onSubmit} className="relative flex rounded-full border border-line-soft bg-ground-2 p-1 focus-within:border-gold">

          {/* HONEYPOT. Never shown, never focusable, never autofilled — a human
              cannot reach it, a naive bot fills every field it finds. The server
              rejects any request that carries a value, before the site is
              touched and long before a paid validation credit could be spent.
              Positioned off-screen rather than display:none, which some bots
              skip. */}
          <input
            type="text"
            name="website"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            // Hidden by an INLINE STYLE, deliberately not by a Tailwind class.
            // The class was a real bug: utility CSS can load late, fail, or be
            // purged, and for as long as it is missing this renders as an
            // ordinary focusable text input sitting in the middle of the
            // subscribe form. A person who types into it gets their signup
            // rejected as a bot — an anti-bot measure silently turning away the
            // humans it exists to protect. An inline style travels inside the
            // HTML, so it cannot desync from the markup that carries it.
            //
            // Still off-screen rather than display:none or the hidden
            // attribute: a honeypot only works while a bot believes the field
            // is real, and the obvious ways of hiding it are the ways a bot
            // checks for. pointer-events:none means that even a rendering
            // accident cannot let a human click into it.
            style={{
              position: 'absolute',
              left: '-9999px',
              width: 1,
              height: 1,
              opacity: 0,
              pointerEvents: 'none',
            }}
          />
          {/* min-h-11 (44px), NOT the 42px this pill shipped with: a field is a
              tap target, and 42px is under the 44px floor the rest of the
              network holds to. The pill grows to 52px with its `p-1`, which is
              the same shape two pixels taller. `min-h` rather than `h` so the
              16px font this site forces on form fields below 1024px — to stop
              iOS zooming the page on focus — cannot crush it back. */}

          {/* The country picker sits INSIDE this field, so the field
              keeps its own border and the picker is not a stray control
              floating beside it. The wrapper carries the width the field
              used to carry; the field now fills the wrapper. */}
          <span className="relative flex items-center min-w-0 flex-1">
            <CountrySelect value={country} onChange={setCountry} />
            <input
                        type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={(siteCopy.newsletter_placeholder ?? COPY.newsletter.placeholder)}
              aria-label={(siteCopy.newsletter_email_label ?? COPY.newsletter.emailLabel)}
              className="min-h-11 w-full bg-transparent px-4 text-sm text-ink placeholder:text-faint focus:outline-none"
              style={{ paddingLeft: PICKER_PAD }}
            />
          </span>
          <button
            type="submit"
            disabled={loading}
            className="btn-gold min-h-[42px] shrink-0 px-5 text-sm font-bold disabled:opacity-60"
          >
            {loading ? (siteCopy.newsletter_checking ?? COPY.newsletter.checking) : (siteCopy.newsletter_button ?? COPY.newsletter.button)}
          </button>
        </form>

        {/* One click swaps the address in and resubmits. The corrected address
            is a DIFFERENT cache key upstream, so it gets its own validation
            call rather than reusing the typo's verdict. */}
        {suggestedEmail && (
          <p className="mt-2 text-sm">
            Did you mean{' '}
            <button
              type="button"
              onClick={() => { setEmail(suggestedEmail); setSuggestedEmail(null) }}
              className="font-semibold underline underline-offset-2"
            >
              {suggestedEmail}
            </button>
            ?
          </p>
        )}
      </div>
    </div>
  )
}
