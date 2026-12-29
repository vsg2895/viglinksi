import { NextRequest, NextResponse } from 'next/server'
import { API_URL } from '@/lib/config'

// Wraps the upstream newsletter subscribe endpoint so API_SITE_KEY stays
// server-side only. Called by the client NewsletterForm component.
const SITE = process.env.NEXT_PUBLIC_SITE_SLUG
// Resolved through the same helper lib/api.ts uses. Reading process.env.API_URL
// directly made this route the ONLY thing in the app that hard-required that
// variable: config.ts treats it as an optional override with a real fallback, so
// an environment without it served every page fine and 500'd on every subscribe.
const API = API_URL
const KEY = process.env.API_SITE_KEY

/**
 * The headers the upstream call carries, INCLUDING who the visitor is.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * THE VISITOR'S ADDRESS TRAVELS AS `X-Visitor-IP`, AND THAT IS NOT ARBITRARY.
 *
 * `API_URL` is the API's PUBLIC hostname, which is itself behind Cloudflare, so
 * this request leaves this server and enters Cloudflare a second time — and
 * Cloudflare re-states `CF-Connecting-IP` and `CF-IPCountry` for whoever called
 * it. That is this server. Forwarding either one verbatim therefore files every
 * subscriber under the hosting provider's address and the datacentre's country,
 * silently and indistinguishably from a correct answer.
 *
 * So both are resolved HERE, from the request the browser actually made, and
 * sent under names no proxy in the path claims. Laravel gives them top priority
 * and records which claim it used — see VisitorIpResolver and the newsletters
 * geo migration. It is trusted because this call is authenticated with the site
 * key, which only this server holds.
 *
 * This is the same mechanism `api/offer-visit/route.ts` uses, for the same
 * reason; the two have to agree or the admin gets a country for a bonus click
 * and none for the signup it led to.
 * ────────────────────────────────────────────────────────────────────────────
 */
function upstreamHeaders(req: NextRequest, key: string): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Site-Key': key,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }

  // Cloudflare sets these on the way IN, where they are correct and describe
  // the visitor; only the outbound hop re-states them. Read them while they
  // still mean what they say.
  const direct = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-real-ip')
  // Leftmost entry of the chain is the originating client.
  const chain = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  const ip = direct?.trim() || chain

  if (ip) headers['X-Visitor-IP'] = ip

  const country = req.headers.get('cf-ipcountry')?.trim()

  if (country) headers['X-Visitor-Country'] = country

  /*
   * WHAT the visitor's browser is — the other half of `X-Visitor-IP`.
   *
   * The API cannot read this itself. By the time the call arrives, the
   * `User-Agent` header is NODE'S, because this server is the one making it —
   * exactly the trap the address headers above exist for. So the browser's own
   * is forwarded under a name no proxy in the path claims, and believed on the
   * same terms: the call carries the site key, which only this server holds.
   */
  const ua = req.headers.get('user-agent')?.trim()

  if (ua) headers['X-Visitor-UA'] = ua

  return headers
}

export async function POST(req: NextRequest) {
  if (!KEY || !SITE || !API) {
    return NextResponse.json({ ok: false }, { status: 500 })
  }

  let email: string
  // What the browser is. Optional in every part: a client with
  // JavaScript off simply sends nothing and subscribes normally.
  let device: unknown
  let website: string
  // The country the visitor CHOSE on the form. Optional at every step: an
  // untouched picker posts '' and the upstream Form Request treats that as
  // "not stated" rather than refusing the signup.
  let countryCode: string
  // The page the form was on. Optional at every step: a client that sends
  // nothing subscribes exactly as before.
  let sourcePath: string
  try {
    const body = await req.json()
    email = String(body.email ?? '')
    device = body.device
    // Honeypot. Forwarded verbatim so the SERVER decides — a proxy that
    // silently dropped it would disable the trap for every site at once.
    website = String(body.website ?? '')
    // Forwarded as typed. App\Support\Countries is the one place that decides
    // whether 'de' and 'DE' are the same country and whether a code exists at
    // all, so normalising here would be a second opinion to keep in step.
    countryCode = String(body.country_code ?? '').trim()
    /*
     * WHICH PAGE the visitor subscribed from. Forwarded as stated — the API's
     * App\Support\SignupSource is the one place that strips the origin, the
     * query string and the fragment and decides what gets stored, so trimming
     * or rewriting it here would be a second opinion to keep in step.
     *
     * Whitelisted like every other field: this handler drops anything it does
     * not name.
     */
    sourcePath = String(body.source_path ?? '').trim()
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 })
  }

  const res = await fetch(`${API}/sites/${SITE}/newsletter`, {
    method: 'POST',
    headers: upstreamHeaders(req, KEY),
    body: JSON.stringify({
      email,
      ...(website ? { website } : {}),
      ...(countryCode ? { country_code: countryCode } : {}),
      ...(sourcePath ? { source_path: sourcePath } : {}),
      // Forwarded verbatim: App\Support\DeviceProfile is the one place
      // that trims, bounds and drops, so a second opinion here would be
      // a second definition to keep in step.
      ...(device && typeof device === 'object' ? { device } : {}),
    }),
  })

  // Forward the upstream status + body so the client can surface validation
  // messages (e.g. 422 "You are already subscribed.").
  const data = await res.json().catch(() => ({}))
  // The upstream body is forwarded verbatim, which now includes `suggestion`
  // and `suggested_email` on a 422 — the only validation detail a visitor is
  // ever shown, because it is about their own address and turns a dead form
  // into a corrected signup.
  return NextResponse.json(data, { status: res.status })
}
