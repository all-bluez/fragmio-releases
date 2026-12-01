// Fragmio's content from the allbluez. hub (Admin → Apps → Fragmio): its pages (Privacy, Terms, anything you
// add), its switches (pricing, invite-only, support, downloads), its plans and your contact details.
// Fetched once per visit; the last answer is kept so the next visit draws straight away.
import { useEffect, useState } from 'react'

export type HubPage = { path: string; title: string; description?: string; updated?: string; footer?: boolean; body: string }
export type HubProduct = {
  slug: string
  name: string
  kind?: string
  price_paise: number
  months: number | null
  badge?: string
  active?: boolean
  features?: string[]
  // An offer (Admin → Products): a crossed-out price and a line like "Launch offer", while it lasts.
  was_paise?: number | null
  offer?: string
  offer_until?: string | null
}
export type HubApp = {
  // Logos and icons uploaded in Admin → Apps → Fragmio (addresses of the files).
  assets?: { mark?: string; logo?: string }
  pages: HubPage[]
  switches: { pricing?: boolean; invite?: boolean; support?: boolean; downloads?: boolean }
  products: HubProduct[]
  owner: { name?: string; initials?: string; studio?: string; email?: string; phone?: string; address?: string; location?: string; github?: string; linkedin?: string; youtube?: string }
  hub: { url?: string }
  // True once Fragmio's own Razorpay keys are set (in the hub's Vercel settings): the Buy page then takes payments.
  selling?: boolean
  // Your tips link (Admin → Profile), shown on the Support page while Support is on (Admin → Apps → Fragmio).
  tips?: string
  // Your portfolio's address (Admin → Portfolio), for the footer.
  portfolio?: string
}

// ── Where the hub is ──
// Set in the admin (Settings → Site addresses: the hub's Main and Fallback). This website's own server tells the
// pages (/api/addresses); the pages then use the hub's main address, or its fallback whenever the main doesn't answer.
// The built-in .vercel.app address is only for the very first visit before anything has answered.
type Pair = { main: string; fallback: string }
export type Addresses = { hub: Pair; site: Pair | null; portfolio: Pair | null; use_fallback?: boolean }
const BUILT_IN_HUB = 'https://allbluez-hub.vercel.app'
const ADDR_KEY = 'fr-addr'
const isHttps = (u: unknown): u is string => typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(u)

function keptAddr(): Addresses | null {
  try {
    const x = JSON.parse(localStorage.getItem(ADDR_KEY) || 'null') as Addresses | null
    return x && x.hub && isHttps(x.hub.main) ? x : null
  } catch {
    return null
  }
}
let addr: Addresses | null = keptAddr()
function keepAddr(a: unknown): void {
  const x = a as Addresses | null
  if (!x || !x.hub || !isHttps(x.hub.main)) return
  addr = x
  try {
    localStorage.setItem(ADDR_KEY, JSON.stringify(x))
  } catch {
    /* not kept */
  }
}
let addrLoading: Promise<void> | null = null
const loadAddr = (): Promise<void> =>
  (addrLoading ??= fetch('/api/addresses', { cache: 'no-store' })
    .then((r) => r.json())
    .then((d: { ok?: boolean } & Addresses) => (d.ok ? keepAddr(d) : undefined))
    .catch(() => undefined))

/** The addresses from the admin (null until this website's server first answers on this browser). */
export const addresses = (): Addresses | null => addr
/** A Main/Fallback pair → the address for links (the fallback while "Use fallback for links" is on). */
export const linkOf = (p: Pair | null | undefined): string => (p ? ((addr?.use_fallback ? p.fallback : p.main) || p.main || '').replace(/\/+$/, '') : '')

/** fetch(hub + path): the hub's main address, or its fallback (then the built-in) when that doesn't answer. */
export async function hubFetch(path: string, init: RequestInit = {}): Promise<Response> {
  await loadAddr()
  const list = [addr?.hub.main, addr?.hub.fallback, BUILT_IN_HUB].filter(isHttps).map((u) => u.replace(/\/+$/, ''))
  let last: unknown = null
  for (const base of list.filter((u, i) => list.indexOf(u) === i)) {
    const stop = new AbortController()
    const timer = setTimeout(() => stop.abort(), 7000)
    try {
      const r = await fetch(base + path, { ...init, signal: stop.signal })
      if (r.status < 500) return r
      last = new Error(`${base} answered ${r.status}`)
    } catch (e) {
      last = e
    } finally {
      clearTimeout(timer)
    }
  }
  throw last ?? new Error('No hub address')
}

const KEY = 'fr-hub'

function kept(): HubApp | null {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) || 'null') as HubApp | null
    return x && Array.isArray(x.pages) ? x : null
  } catch {
    return null
  }
}

let data: HubApp | null = kept()
let done = false
const listeners = new Set<() => void>()
let loading: Promise<void> | null = null

function load(): Promise<void> {
  loading ??= hubFetch('/api/app?slug=fragmio')
    .then((r) => r.json())
    .then((d: { ok?: boolean; app?: { assets?: HubApp['assets'] }; addresses?: Addresses } & HubApp) => {
      if (!d.ok) return
      if (d.addresses) keepAddr(d.addresses) // the hub's answer is the newest
      data = {
        portfolio: d.portfolio || '',
        assets: d.app?.assets ?? {},
        pages: d.pages ?? [],
        switches: d.switches ?? {},
        products: d.products ?? [],
        owner: d.owner ?? {},
        hub: d.hub ?? {},
        selling: !!d.selling,
        tips: d.tips || ''
      }
      try {
        localStorage.setItem(KEY, JSON.stringify(data))
      } catch {
        /* not kept */
      }
    })
    .catch(() => undefined)
    .finally(() => {
      done = true
      listeners.forEach((f) => f())
    })
  return loading
}

/** The hub's data now (null until it first answers on this browser). */
export const hubData = (): HubApp | null => data

/** Re-draws the caller when the hub answers. `ready` is true once it has (or failed). */
export function useHubApp(): { app: HubApp | null; ready: boolean } {
  const [, tick] = useState(0)
  useEffect(() => {
    const f = (): void => tick((n) => n + 1)
    listeners.add(f)
    void load()
    return () => void listeners.delete(f)
  }, [])
  return { app: data, ready: done || !!data }
}
