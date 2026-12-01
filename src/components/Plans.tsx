// Pricing: plans, names, prices, badges and offers come live from the hub (you change them in Admin → Products).
// The numbers written in the page are shown until the hub answers, or if it can't be reached.
import { useEffect, useState, type JSX } from 'react'
import { hubData, hubFetch, useHubApp, type HubProduct } from '../hub'
import { buyLink, site } from '../site'

type Product = { slug: string; name: string; price_paise: number; months: number | null; badge?: string }
let loading: Promise<Record<string, Product>> | null = null
function hubProducts(): Promise<Record<string, Product>> {
  loading ??= hubFetch('/api/public')
    .then((r) => r.json())
    .then((d: { ok?: boolean; products?: Product[] }) => Object.fromEntries((d.ok ? (d.products ?? []) : []).map((p) => [p.slug, p])))
    .catch(() => ({}))
  return loading
}
const rupees = (p: number): string => '₹' + (p / 100).toLocaleString('en-IN', { maximumFractionDigits: 0 })

export function BuyButton({ plan, className }: { plan: string; className?: string }): JSX.Element {
  const b = buyLink(plan)
  return (
    <a className={className} href={b.href}>
      {b.label}
    </a>
  )
}

type Fallback = { name: string; price: string; per: string; badge: string }
export function PlanCard({
  slug,
  className,
  buttonClass,
  fallback
}: {
  slug: string
  className?: string
  buttonClass?: string
  fallback: Fallback
}): JSX.Element {
  const [live, setLive] = useState<Product | null>(null)
  useEffect(() => {
    let on = true
    void hubProducts().then((all) => on && setLive(all[slug] ?? null))
    return () => {
      on = false
    }
  }, [slug])
  const name = live?.name ? live.name.replace(/^Fragmio Pro\s*[·:-]?\s*/i, '') || live.name : fallback.name
  const price = live ? rupees(live.price_paise) : fallback.price
  const per = live?.months ? `${rupees(Math.round(live.price_paise / live.months / 100) * 100)} a month` : fallback.per
  const badge = live ? (live.badge ?? '') : fallback.badge
  return (
    <div className={className}>
      {badge && <span className="badge">{badge}</span>}
      <h3>{name}</h3>
      <div className="pr">{price}</div>
      <p className="per">{per}</p>
      <BuyButton plan={slug} className={buttonClass} />
    </div>
  )
}

/** Fragmio's Pro plans that are on sale in Admin → Products, in their order there (empty until the hub answers). */
export function livePlans(): HubProduct[] {
  return (hubData()?.products ?? []).filter((p) => p.active !== false && (p.kind ?? 'licence') === 'licence')
}

const ends = (iso: string): string => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })

/**
 * Every plan you have on sale in Admin → Products, with its price, badge, "was" price and offer. Add, remove or
 * reorder plans there and this follows. Until the hub answers (or if it can't), `children` (the written cards) show.
 */
export function PlanList({ children }: { children: JSX.Element }): JSX.Element {
  const { ready } = useHubApp()
  const list = livePlans()
  if (!hubData()?.products.length) return children
  if (!list.length) return <p className="muted center">{ready ? 'Pro plans are coming soon.' : ''}</p>
  const pop = list.find((p) => /popular/i.test(p.badge ?? '')) ?? null
  return (
    <>
      {list.map((p) => {
        const was = p.was_paise && p.was_paise > p.price_paise ? p.was_paise : null
        return (
          <div key={p.slug} className={`plan${p === pop ? ' pop' : ''}`}>
            {p.badge && <span className="badge">{p.badge}</span>}
            <h3>{p.name.replace(/^Fragmio Pro\s*[·:-]?\s*/i, '') || p.name}</h3>
            <div className="pr">
              {was && <s className="was">{rupees(was)}</s>} {rupees(p.price_paise)}
            </div>
            <p className="per">{p.months ? `${rupees(Math.round(p.price_paise / p.months / 100) * 100)} a month` : 'pay once, every future update'}</p>
            {p.offer && (
              <p className="offer">
                {p.offer}
                {p.offer_until ? `, until ${ends(p.offer_until)}` : ''}
              </p>
            )}
            <BuyButton plan={p.slug} className={p === pop ? 'btn' : 'btn ghost'} />
          </div>
        )
      })}
    </>
  )
}

/** "Every Pro plan includes": the features you wrote on the plans in Admin → Products (the ones all plans share). */
export function ProIncludes({ fallback }: { fallback: string[] }): JSX.Element {
  useHubApp()
  const list = livePlans()
  const shared = list.length ? (list[0].features ?? []).filter((f) => list.every((p) => (p.features ?? []).includes(f))) : []
  const items = shared.length ? shared : fallback
  return (
    <ul>
      {items.map((f) => (
        <li key={f}>{f}</li>
      ))}
    </ul>
  )
}

/** "Free, or Pro from ₹… (once for life ₹…)", from the plans on sale in Admin → Products. */
export function PriceLine({ fallback }: { fallback: string }): JSX.Element {
  useHubApp()
  const list = livePlans()
  if (!list.length) return <>{fallback}</>
  const timed = list.filter((p) => p.months)
  const life = list.find((p) => !p.months)
  const from = Math.min(...(timed.length ? timed : list).map((p) => p.price_paise))
  return (
    <>
      Free, or Pro from {rupees(from)}
      {life && timed.length ? ` (once for life ${rupees(life.price_paise)})` : ''}
    </>
  )
}
