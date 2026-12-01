// Support the maker: your tips link (Admin → Profile → Tips link), shown while Support is on (Admin → Apps → Fragmio).
// Tips go through that outside service; Fragmio's website itself only sells Fragmio Pro.
import type { JSX } from 'react'
import { usePageMeta } from '../router'
import { site } from '../site'
import { hubData } from '../hub'

export function Support(): JSX.Element {
  usePageMeta('Support Fragmio', 'Ways to support the maker of Fragmio.')
  const tips = site.showSupport ? site.tipsUrl : ''
  return (
    <section className="page w">
      <h1>Support Fragmio</h1>
      <p className="lead">Hi, I&apos;m {hubData()?.owner.initials || 'ZAK'}. I build Fragmio on my own. If it saves you time, here&apos;s how you can help me keep it going and make it better.</p>
      <div className="two">
        {tips && (
          <div className="panel support-pay">
            <h2 style={{ fontSize: '20px' }}>Leave a tip</h2>
            <p className="muted" style={{ margin: '4px 0 16px' }}>
              Any amount, on a separate tips page. It&apos;s a thank-you, not a purchase.
            </p>
            <a className="btn" href={tips} target="_blank" rel="noopener">
              Leave a tip ↗
            </a>
          </div>
        )}
        <div className="stack">
          <div className="note">
            <b>Share Fragmio</b> with a friend who makes videos, or{' '}
            <a href="/feedback" style={{ color: 'var(--a)' }}>
              send feedback
            </a>
            . It helps just as much.
          </div>
          {site.stable && site.showPricing && site.selling && (
            <div className="note">
              Need more? <a href="/pricing">Fragmio Pro</a> adds Auto clips, AI captions and 4K export.
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
