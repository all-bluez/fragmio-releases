// The addresses this website needs, as set in the admin: the hub (Settings → Site addresses), this website
// (Apps → Fragmio) and the portfolio, each with its Main and Fallback. Public and read-only, cached for a minute.
// The pages ask this first, then load plans and prices from the hub's main address, or its fallback if that doesn't answer.
const sites = require("./_lib/sites");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();
  try {
    const a = await sites.forApps("fragmio");
    res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=600");
    return res.status(200).json(Object.assign({ ok: true }, a));
  } catch (err) {
    console.error("addresses failed:", err.message);
    return res.status(200).json({ ok: true, hub: { main: sites.BUILT_IN.hub, fallback: sites.BUILT_IN.hub }, site: null, portfolio: null, use_fallback: false });
  }
};
