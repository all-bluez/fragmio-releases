// Web addresses and email senders, all set in the admin (the same file is in the hub, the admin and app websites):
//   Settings → Site addresses   the hub and the admin (Main and Fallback), and "Use fallback for links"
//   Settings → Email            the hub's sender address
//   Profile → Contact email     where replies go (the Reply button on every email), the same address as on the
//                               Contact pages
//   Apps → each app             the app's website (Main and Fallback) and the address its own emails come from
//   Portfolio                   the portfolio's website (Main and Fallback)
//   Profile                     your initials and studio, for how emails sign off
// Order everywhere: what you set in the admin → the old Vercel setting, if there is one → the built-in .vercel.app address.
// Read at most once a minute per server. If the database can't be reached, the last answer (or the built-in) is used,
// so nothing ever breaks because of an empty box or a database hiccup.
const db = require("./db");

const BUILT_IN = {
  hub: "https://allbluez-hub.vercel.app",
  admin: "https://allbluez-admin.vercel.app",
  apps: { fragmio: "https://fragmio.vercel.app" },
};

const HOST = /^https:\/\/[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(:\d+)?(\/[^\s"'<>]*)?$/i;
/** A safe https address without the slash at the end, or "". */
const https = (u) => {
  const s = String(u || "").trim().replace(/\/+$/, "");
  return HOST.test(s) ? s : "";
};
const fromEnv = (k) => {
  const v = String(process.env[k] || "").trim();
  return v ? https(/^https?:\/\//i.test(v) ? v.replace(/^http:/i, "https:") : "https://" + v) : "";
};
const EMAIL = /^[^\s@<>",;]+@[^\s@<>",;]+\.[a-z]{2,}$/i;
/** A plain email address (also taken out of "Name <a@b.c>"), or "". */
const mailbox = (e) => {
  const s = String(e || "").trim();
  const m = s.match(/<([^>]+)>/);
  const a = (m ? m[1] : s).trim().toLowerCase();
  return EMAIL.test(a) ? a : "";
};

let cached = null;
let at = 0;
async function read() {
  if (cached && Date.now() - at < 60e3) return cached;
  let next = null;
  if (db.ready()) {
    try {
      const [rows, apps] = await Promise.all([
        db.select("settings", "key=in.(sites,email,portfolio,profile)&select=key,value"),
        // "*" so this keeps working before the new columns are added (supabase/sites.sql).
        db.select("apps", "select=*"),
      ]);
      const v = (k) => (rows.find((r) => r.key === k) || {}).value || {};
      next = { sites: v("sites"), email: v("email"), portfolio: v("portfolio"), profile: v("profile"), apps: Array.isArray(apps) ? apps : [] };
    } catch (e) {
      console.error("site addresses failed:", e.message);
    }
  }
  if (next) {
    cached = next;
    at = Date.now();
  }
  return cached || { sites: {}, email: {}, portfolio: {}, profile: {}, apps: [] };
}

/** { main, fallback }: an empty main uses the fallback, an empty fallback uses the built-in (or the main). */
function pair(main, fallback, builtIn) {
  const f = https(fallback) || https(builtIn);
  const m = https(main) || f;
  return { main: m, fallback: f || m };
}

/** Every address, as set in the admin. */
async function all() {
  const c = await read();
  const s = c.sites || {};
  const hub = pair((s.hub || {}).main || fromEnv("HUB_URL"), (s.hub || {}).fallback, BUILT_IN.hub);
  const admin = pair((s.admin || {}).main || fromEnv("ADMIN_URL"), (s.admin || {}).fallback, BUILT_IN.admin);
  const portfolio = pair(c.portfolio.site_url, c.portfolio.site_url_fallback, "");
  const apps = {};
  for (const a of c.apps) {
    if (!a || !a.slug) continue;
    // Fragmio's old Vercel settings still count until its Website box is filled in.
    const old = a.slug === "fragmio" ? fromEnv("FRAGMIO_URL") || fromEnv("SITE_URL") : "";
    apps[a.slug] = Object.assign(pair(a.url || old, a.url_fallback, BUILT_IN.apps[a.slug]), { name: a.name || a.slug, from: mailbox(a.email_from) });
  }
  for (const slug of Object.keys(BUILT_IN.apps)) if (!apps[slug]) apps[slug] = Object.assign(pair(fromEnv("SITE_URL"), "", BUILT_IN.apps[slug]), { name: slug, from: "" });
  const e = c.email || {};
  return {
    hub,
    admin,
    portfolio,
    apps,
    useFallback: !!s.use_fallback,
    // Replies go to your contact email (Admin → Profile), the address on the Contact pages; the old Settings box
    // counts only while that's empty.
    email: { from: mailbox(e.from) || mailbox(process.env.MAIL_FROM), replyTo: mailbox((c.profile || {}).contact_email) || mailbox(e.reply_to) },
  };
}

/** The address for links in emails and pages: the main one, or the fallback while "Use fallback for links" is on. */
const pick = (p, useFallback) => (p ? (useFallback ? p.fallback : p.main) || p.main || p.fallback : "");
async function link(which, slug) {
  const a = await all();
  if (which === "app") return pick(a.apps[slug], a.useFallback);
  return pick(a[which], a.useFallback);
}

/**
 * Who an email comes from. Payments and books come from the hub; an app's own emails (its Pro codes, its invites)
 * come from the app's address when one is set. Replies go to your contact email in Profile (empty = your inbox).
 */
async function sender(slug) {
  const a = await all();
  const app = slug ? a.apps[slug] : null;
  return { from: (app && app.from) || a.email.from, replyTo: a.email.replyTo };
}

/** What app websites and the apps themselves are told (only addresses, nothing private). */
async function forApps(slug) {
  const a = await all();
  const app = slug ? a.apps[slug] : null;
  return {
    hub: { main: a.hub.main, fallback: a.hub.fallback },
    site: app ? { main: app.main, fallback: app.fallback } : null,
    portfolio: a.portfolio.main ? { main: a.portfolio.main, fallback: a.portfolio.fallback } : null,
    use_fallback: a.useFallback,
  };
}

/** How emails sign off: your initials and studio from Admin → Profile (e.g. "ZAK", "AllBlueZ"). */
async function signature() {
  const p = (await read()).profile || {};
  const name = String(p.name || "").trim();
  const initials = String(p.initials || "").trim() || name.split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase()).join("") || "ZAK";
  return { initials: initials.slice(0, 6), studio: String(p.studio || "").trim() || "AllBlueZ", name };
}

module.exports = { all, link, sender, forApps, signature, https, mailbox, BUILT_IN };
