// /pricing: Fragmio Pro's plans and prices (Razorpay asks for a pricing page on the website that sells).
// The words come from Admin → Apps → Fragmio → Pages → "pricing" (a line {plans} shows the plans there); the plans,
// prices and offers from Admin → Products.
import type { JSX } from 'react'
import { PlanList, ProIncludes } from '../components/Plans'
import { Rich } from '../components/Rich'
import { useHubApp } from '../hub'
import { usePageMeta } from '../router'
import { site } from '../site'

const FALLBACK = 'Fragmio is free to download and use. Fragmio Pro adds more, for a fixed time or for life. All prices are in Indian rupees (₹) and are one-time payments: nothing renews automatically.\n\n{plans}'

export function Pricing(): JSX.Element {
  const { app } = useHubApp()
  const page = app?.pages.find((p) => p.path === 'pricing')
  usePageMeta(page ? `${page.title} · Fragmio` : 'Pricing · Fragmio', page?.description || 'Fragmio Pro plans and prices.')
  const [before, after = ''] = (page?.body || FALLBACK).split(/^\s*\{plans\}\s*$/m)
  return (
    <section className="page w doc">
      <header className="doc-head">
        <h1>{page?.title || 'Pricing'}</h1>
        {page?.updated && <p className="muted">Last updated {page.updated}</p>}
      </header>
      <div className="doc-body">
        <Rich text={before} />
      </div>
      {site.stable && site.showPricing ? (
        <>
          <div className="plans">
            <PlanList>
              <p className="muted">Loading the plans…</p>
            </PlanList>
          </div>
          <div className="pro-all">
            <h3>Every Pro plan includes</h3>
            <ProIncludes fallback={[]} />
          </div>
        </>
      ) : (
        <p className="note">{site.stable ? 'Pro plans are coming soon.' : 'Fragmio is free during the beta. Pro plans and prices will appear here with the stable release.'}</p>
      )}
      <div className="doc-body">
        <Rich text={after} />
      </div>
    </section>
  )
}
