'use client'

import { openCookieSettings } from './CookieConsent'
import { useSiteCopy } from './SiteCopy'

// Footer link that reopens the cookie consent banner so visitors can review or
// withdraw consent at any time (GDPR best practice).
export default function CookieSettingsButton({ className = 'inline-flex min-h-11 min-w-11 items-center text-xs text-faint transition-colors hover:text-brand' }: { className?: string }) {
  const siteCopy = useSiteCopy()
  return (
    <button
      type="button"
      onClick={openCookieSettings}
      className={className}
    >
      {siteCopy.footer_cookie_settings ?? 'Cookie Settings'}
    </button>
  )
}
