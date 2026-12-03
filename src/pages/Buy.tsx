// Buy Fragmio Pro: right here on Fragmio's website, with Fragmio's own Razorpay account (Razorpay approves one
// website per account; the hub sells e-books only). Everything comes from the admin:
//   the plans, prices, offers and features   Admin → Products (Fragmio's plans)
//   whether it's on sale                     Admin → Apps → Fragmio → "Show pricing", plus Fragmio's Razorpay keys
//                                            in the hub's Vercel settings (Admin → Apps → Fragmio shows if they're set)
//   the policies linked below                Admin → Apps → Fragmio → Pages (Terms, Privacy, Refunds, Shipping, Contact)
// The hub's server makes the order, checks the payment and emails the receipt and the Pro code.
//   /buy               choose a plan
//   /buy?plan=<slug>   that plan chosen
import { useState, type FormEvent, type JSX } from 'react'
import { livePlans } from '../components/Plans'
import { hubData, hubFetch, useHubApp, type HubProduct } from '../hub'
import { usePageMeta, usePlace } from '../router'
import { site } from '../site'

declare global {
  interface Window {
    Razorpay?: new (o: Record<string, unknown>) => { open: () => void; on: (ev: string, f: (r: { error?: { description?: string } }) => void) => void }
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const rupees = (p: number): string => '₹' + (p / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })
const per = (p: HubProduct): string => (p.months ? (p.months === 1 ? 'for 1 month' : `for ${p.months} months`) : 'pay once, yours for life')
type Say = { text: string; bad?: boolean }

let checkout: Promise<void> | null = null
function loadCheckout(): Promise<void> {
  checkout ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://checkout.razorpay.com/v1/checkout.js'
    s.onload = () => resolve()
    s.onerror = () => {
      checkout = null
      reject(new Error("Couldn't load Razorpay. Check your connection and try again."))
    }
    document.head.appendChild(s)
  })
  return checkout
}

const post = (path: string, body: unknown): Promise<Record<string, unknown>> =>
  hubFetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json())

/** Order (on the hub's server) → Razorpay checkout → check the payment. True once paid. */
async function pay(product: string, email: string, name: string, say: (s: Say) => void): Promise<boolean> {
  say({ text: 'Opening secure payment…' })
  const [o] = await Promise.all([post('/api/pay/order', { product, email, name }), loadCheckout()])
  if (!o.ok) throw new Error(String(o.error || "Couldn't start the payment."))
  const colour = getComputedStyle(document.documentElement).getPropertyValue('--a').trim() || '#D6336C'
  return new Promise((resolve) => {
    const rzp = new window.Razorpay!({
      key: o.key,
      order_id: o.order,
      amount: o.amount,
      currency: 'INR',
      name: String(o.merchant || 'Fragmio'), // Admin → Apps → Fragmio → Name
      description: `Fragmio Pro · ${String(o.description || '')}`,
      prefill: { email, name },
      theme: { color: colour },
      modal: {
        ondismiss: () => {
          say({ text: 'Payment cancelled. You can try again.' })
          resolve(false)
        }
      },
      handler: (r: unknown) => {
        say({ text: 'Confirming…' })
        post('/api/pay/verify', r)
          .then((v) => {
            if (v.ok) resolve(true)
            else {
              say({ text: String(v.error || "Couldn't confirm the payment."), bad: true })
              resolve(false)
            }
          })
          .catch(() => resolve(true)) // paid; Razorpay tells the hub by itself (webhook) and the emails still go out
      }
    })
    rzp.on('payment.failed', (r) => {
      say({ text: r.error?.description || 'The payment failed. No money was taken. Please try again.', bad: true })
      resolve(false)
    })
    rzp.open()
  })
}

/** Who you're paying and every policy, under the form (Razorpay checks these). */
function Facts(): JSX.Element {
  const o = hubData()?.owner ?? {}
  const pages = new Set((hubData()?.pages ?? []).map((p) => p.path))
  const links: [string, string][] = (
    [
      ['terms', 'Terms'],
      ['privacy', 'Privacy'],
      ['refunds', 'Refunds and cancellations'],
      ['shipping', 'Delivery'],
      ['contact', 'Contact']
    ] as [string, string][]
  ).filter(([p]) => pages.has(p))
  return (
    <div className="buy-facts muted small">
      <p>
        Payments are processed securely by Razorpay (UPI, cards, netbanking and wallets). We never see your card or UPI details. Prices are in Indian rupees
        (₹) and never renew by themselves.
      </p>
      <p>
        You&apos;re paying <b>{o.studio || 'AllBlueZ'}</b>
        {o.name ? <>, owned and run by {o.name}</> : null}, the maker of Fragmio. Your Pro code is emailed to you straight after payment.
        {o.email && (
          <>
            {' '}
            Questions: <a href={`mailto:${o.email}`}>{o.email}</a>
            {o.phone ? <> · {o.phone}</> : null}
          </>
        )}
      </p>
      {links.length > 0 && (
        <p className="buy-links">
          {links.map(([p, label]) => (
            <a key={p} href={`/${p}`}>
              {label}
            </a>
          ))}
        </p>
      )}
    </div>
  )
}

export function Buy(): JSX.Element {
  usePageMeta('Buy Fragmio Pro', 'Buy Fragmio Pro securely with UPI, card or netbanking. Your Pro code arrives by email.')
  const { ready } = useHubApp()
  const want = new URLSearchParams(usePlace().search).get('plan') || ''
  const plans = livePlans()
  const pop = plans.find((p) => /popular/i.test(p.badge ?? ''))
  const [slug, setSlug] = useState('')
  const chosen = plans.find((p) => p.slug === (slug || want)) ?? pop ?? plans[0]
  const [say, setSay] = useState<Say | null>(null)
  const [busy, setBusy] = useState(false)
  const [paid, setPaid] = useState('')

  async function submit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    if (f.get('website')) return // bot trap
    const email = String(f.get('email') || '').trim()
    const name = String(f.get('name') || '').trim()
    if (!chosen) return
    if (!EMAIL.test(email)) return setSay({ text: 'Please enter a valid email address.', bad: true })
    setBusy(true)
    try {
      if (await pay(chosen.slug, email, name, setSay)) {
        setPaid(email)
        setSay(null)
        scrollTo({ top: 0, behavior: 'smooth' })
      }
    } catch (err) {
      setSay({ text: (err as Error).message, bad: true })
    }
    setBusy(false)
  }

  // Not on sale (yet): the beta, pricing switched off, or Fragmio's Razorpay account not set up.
  const closed = !site.stable
    ? 'Fragmio is free during the beta. Everything in it is yours to use, with nothing to buy.'
    : !site.showPricing || !site.selling
      ? 'Fragmio Pro isn’t on sale just yet. Please check back soon.'
      : !plans.length
        ? 'Pro plans are coming soon.'
        : ''

  // While Pro isn't on sale (the beta, or before Fragmio's payments are set up), the page says only that: no prices,
  // no payment details, nothing about buying.
  if (closed && !paid)
    return (
      <section className="page w buy">
        <h1>Fragmio Pro</h1>
        <div className="panel buy-closed">
          {!ready && !hubData() ? (
            <p className="muted">Loading…</p>
          ) : (
            <>
              <p className="lead">{closed}</p>
              <a className="btn" href={site.stable ? '/download' : site.invite ? '/download#access' : '/download'}>
                {site.stable || !site.invite ? 'Download Fragmio free' : 'Get beta access'}
              </a>
            </>
          )}
        </div>
      </section>
    )

  return (
    <section className="page w buy">
      <h1>Buy Fragmio Pro</h1>
      <p className="lead">Pay once for the time you need. Nothing renews by itself, and your Pro code arrives by email in a few minutes.</p>
      <div className="two">
        <div className="panel">
          {!ready && !hubData() ? (
            <p className="muted">Loading…</p>
          ) : paid ? (
            <div className="fb-done" role="status">
              <h3>Thank you!</h3>
              <p className="muted">
                Your receipt and Pro code are on the way to <b>{paid}</b>. Check your spam folder if they haven&apos;t arrived in a few minutes. Then open
                Fragmio → Help → Activate Pro.
              </p>
              <a className="btn ghost" href="/download">
                Download Fragmio
              </a>
            </div>
          ) : (
            <form className="fb-form" noValidate onSubmit={(e) => void submit(e)}>
              <fieldset>
                <legend>Choose a plan</legend>
                <div className="buy-plans" role="radiogroup">
                  {plans.map((p) => (
                    <label key={p.slug} className={`buy-plan${p.slug === chosen?.slug ? ' on' : ''}`}>
                      <input type="radio" name="plan" value={p.slug} checked={p.slug === chosen?.slug} onChange={() => setSlug(p.slug)} />
                      <span className="buy-plan-main">
                        <b>
                          {p.name.replace(/^Fragmio Pro\s*[·:-]?\s*/i, '') || p.name} {p.badge && <span className="badge">{p.badge}</span>}
                        </b>
                        <small>{per(p)}</small>
                      </span>
                      <span className="buy-price">
                        {p.was_paise && p.was_paise > p.price_paise ? <s>{rupees(p.was_paise)}</s> : null} {rupees(p.price_paise)}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="fb-field">
                <span>Email: your receipt and Pro code go here</span>
                <input name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
              </label>
              <label className="fb-field">
                <span>Name on the receipt (optional)</span>
                <input name="name" autoComplete="name" maxLength={80} />
              </label>
              <input type="text" name="website" className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />
              <div className="fb-send">
                <button className="btn" type="submit" disabled={busy || !chosen}>
                  {busy ? 'Opening…' : chosen ? `Pay ${rupees(chosen.price_paise)}` : 'Pay'}
                </button>
                {say && (
                  <p className={`access-msg${say.bad ? ' bad' : ''}`} role="status">
                    {say.text}
                  </p>
                )}
              </div>
            </form>
          )}
          <Facts />
        </div>
        <div className="stack">
          {chosen && (chosen.features ?? []).length > 0 && !paid && (
            <div className="panel">
              <h2 style={{ fontSize: '18px' }}>Included</h2>
              <ul className="buy-feats">
                {(chosen.features ?? []).map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </div>
          )}
          {!paid && (
            <p className="muted small">
              Try it first: Fragmio is free to <a href="/download">download</a> and use, so you can check it works on your PC before buying.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
