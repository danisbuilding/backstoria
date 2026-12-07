// Gossip for Backstoria: the owner's dashboard at gossip-backstoria.danisbuilding.cc.
//
// Served by functions/_middleware.js, only on that hostname, and only to a
// request carrying a valid Cloudflare Access token for an allowed email. Every
// figure is an aggregate: no names, places, notes, slugs or links.

// Filled in from the Access application once it exists. Until both are set,
// every request to the dashboard is refused, so it can never be open.
export const ACCESS_TEAM_DOMAIN = "polished-night-9763.cloudflareaccess.com";
export const ACCESS_AUD = "20c8112fad8f3e0da6799c0f455ffdd1931c94317c8b242b9b2d3cf70278cccf";
export const ALLOWED_EMAILS = ["code@danielstringer.com"];
export const ALLOWED_SERVICE_TOKENS = [];

export const GOSSIP_HOST = "gossip-backstoria.danisbuilding.cc";

/* ---- Access token check ------------------------------------------------- */

const b64url = (s) => {
  const pad = s.length % 4 ? "=".repeat(4 - (s.length % 4)) : "";
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
const b64urlJson = (s) => JSON.parse(new TextDecoder().decode(b64url(s)));

let certCache = { at: 0, team: "", keys: [] };

async function accessKeys(team, force) {
  if (!force && certCache.team === team && Date.now() - certCache.at < 3600e3) return certCache.keys;
  const res = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`certs ${res.status}`);
  const { keys } = await res.json();
  certCache = { at: Date.now(), team, keys: keys || [] };
  return certCache.keys;
}

function tokenFrom(request) {
  const header = request.headers.get("cf-access-jwt-assertion");
  if (header) return header;
  const cookie = request.headers.get("cookie") || "";
  const m = cookie.match(/(?:^|;\s*)CF_Authorization=([^;]+)/);
  return m ? m[1] : null;
}

// Returns the signed-in email (or "service:<client id>" for an allowed service
// token), or null. Fails closed on anything unexpected.
export async function verifyAccess(request, env = {}) {
  const team = env.ACCESS_TEAM_DOMAIN || ACCESS_TEAM_DOMAIN;
  const aud = env.ACCESS_AUD || ACCESS_AUD;
  if (!team || !aud) return null;
  const jwt = tokenFrom(request);
  if (!jwt) return null;
  try {
    const [h, p, sig] = jwt.split(".");
    if (!h || !p || !sig) return null;
    const header = b64urlJson(h);
    const claims = b64urlJson(p);
    if (header.alg !== "RS256") return null;
    if (claims.iss !== `https://${team}`) return null;
    const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!auds.includes(aud)) return null;
    if (!claims.exp || claims.exp * 1000 < Date.now()) return null;
    let jwk = (await accessKeys(team)).find((k) => k.kid === header.kid);
    if (!jwk) jwk = (await accessKeys(team, true)).find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey(
      "jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]
    );
    const ok = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5", key, b64url(sig), new TextEncoder().encode(`${h}.${p}`)
    );
    if (!ok) return null;
    const email = String(claims.email || "").toLowerCase();
    if (email) return ALLOWED_EMAILS.includes(email) ? email : null;
    const service = String(claims.common_name || "");
    const services = env.ALLOWED_SERVICE_TOKENS
      ? String(env.ALLOWED_SERVICE_TOKENS).split(",").map((x) => x.trim()).filter(Boolean)
      : ALLOWED_SERVICE_TOKENS;
    return service && services.includes(service) ? `service:${service}` : null;
  } catch {
    return null;
  }
}

/* ---- figures ------------------------------------------------------------ */

const RANGES = { "24h": 1, "7d": 7, "30d": 30 };
// Everything before this was the owner testing. Older rows stay in the
// database; move this date back to show them.
export const COUNTING_FROM = "2026-12-07T22:30:00.000Z"; // Dec 7, 4:30 pm Mexico City
const pct = (a, b) => (b ? a / b : null);

function dayList(fromDay, toDay) {
  const out = [];
  const d = new Date(`${fromDay}T00:00:00Z`);
  const end = new Date(`${toDay}T00:00:00Z`);
  while (d <= end && out.length < 400) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export async function gossipStats(db, rangeKey = "all", { countingFrom = COUNTING_FROM } = {}) {
  const nowMs = Date.now();
  const today = new Date(nowMs).toISOString().slice(0, 10);
  const days = RANGES[rangeKey];
  const range = days ? rangeKey : "all";
  const asked = days ? new Date(nowMs - days * 864e5).toISOString() : "0000";
  const since = asked > countingFrom ? asked : countingFrom;
  const sinceDay = since.slice(0, 10);

  const one = async (sql, ...args) => (await db.prepare(sql).bind(...args).first()) || {};
  const all = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results || [];
  // People who did something at least once in range (by visitor id).
  const who = (kind) => one(`SELECT COUNT(DISTINCT vid) AS n FROM activity_log WHERE kind = ? AND at >= ?`, kind, since);
  const times = (kind) => one(`SELECT COUNT(*) AS n FROM activity_log WHERE kind = ? AND at >= ?`, kind, since);
  const byDetail = (kind) => all(`SELECT COALESCE(detail, '') AS k, COUNT(*) AS n FROM activity_log
                                  WHERE kind = ? AND at >= ? GROUP BY k ORDER BY n DESC LIMIT 12`, kind, since);

  const [visitors, views, linkVisitors, started, added, saved, shared, followed, compared,
         startedN, chaptersN, comparesN, linkViews] = await Promise.all([
    one("SELECT COUNT(DISTINCT vid) AS n FROM visitor_days WHERE day >= ?", sinceDay),
    one("SELECT COALESCE(SUM(n), 0) AS n FROM page_views WHERE day >= ?", sinceDay),
    one("SELECT COUNT(DISTINCT vid) AS n FROM visitor_days WHERE kind = 'shared' AND day >= ?", sinceDay),
    who("timeline_started"), who("chapter_added"), who("timeline_saved"), who("link_copied"),
    who("timeline_followed"), who("compare_viewed"),
    times("timeline_started"), times("chapter_added"), times("compare_viewed"),
    one("SELECT COALESCE(SUM(n), 0) AS n FROM page_views WHERE kind = 'shared' AND day >= ?", sinceDay),
  ]);

  const [views_, playback, fullscreen, compareSizes, chapterTypes, palettes, sources, kinds, countries, cities, log] = await Promise.all([
    byDetail("view_opened"), byDetail("playback_started"), byDetail("fullscreen_opened"),
    byDetail("compare_viewed"), byDetail("chapter_added"), byDetail("palette_changed"),
    all("SELECT ref, SUM(n) AS n FROM page_views WHERE day >= ? GROUP BY ref ORDER BY n DESC LIMIT 6", sinceDay),
    all("SELECT kind, SUM(n) AS n FROM page_views WHERE day >= ? GROUP BY kind ORDER BY n DESC", sinceDay),
    all(`SELECT country, COUNT(DISTINCT vid) AS n FROM visitor_days WHERE day >= ?
         GROUP BY country ORDER BY n DESC, country LIMIT 12`, sinceDay),
    all(`SELECT country, region, city, COUNT(DISTINCT vid) AS n FROM visitor_days
         WHERE day >= ? AND city IS NOT NULL GROUP BY country, region, city ORDER BY n DESC, city LIMIT 12`, sinceDay),
    all(`SELECT at, kind, detail FROM activity_log WHERE at >= ? ORDER BY at DESC, id DESC LIMIT 100`, since),
  ]);

  const fromDay = days ? sinceDay : sinceDay;
  const [dVisitors, dAct] = await Promise.all([
    all("SELECT day, COUNT(DISTINCT vid) AS n FROM visitor_days WHERE day >= ? GROUP BY day", fromDay),
    all(`SELECT substr(at, 1, 10) AS day, kind, COUNT(*) AS n FROM activity_log
         WHERE at >= ? AND kind IN ('timeline_started', 'chapter_added', 'compare_viewed') GROUP BY day, kind`, since),
  ]);
  const dLinks = await all("SELECT day, COUNT(DISTINCT vid) AS n FROM visitor_days WHERE kind = 'shared' AND day >= ? GROUP BY day", fromDay);
  const series = dayList(fromDay, today).map((day) => {
    const act = (k) => (dAct.find((r) => r.day === day && r.kind === k) || {}).n || 0;
    return {
      day,
      visitors: (dVisitors.find((r) => r.day === day) || {}).n || 0,
      links: (dLinks.find((r) => r.day === day) || {}).n || 0,
      started: act("timeline_started"),
      chapters: act("chapter_added"),
      compares: act("compare_viewed"),
    };
  });

  const v = visitors.n || 0, vw = views.n || 0;
  return {
    range,
    generated: new Date(nowMs).toISOString(),
    countingFrom,
    since,
    funnel: { visitors: v, started: started.n || 0, added: added.n || 0, saved: saved.n || 0, shared: shared.n || 0 },
    friends: { linkVisitors: linkVisitors.n || 0, linkViews: linkViews.n || 0, followed: followed.n || 0, compared: compared.n || 0 },
    totals: { timelines: startedN.n || 0, chapters: chaptersN.n || 0, compares: comparesN.n || 0 },
    use: { views: views_, playback, fullscreen, compareSizes, chapterTypes, palettes },
    reach: {
      visitors: v, views: vw, byKind: kinds,
      sources: sources.map((r) => ({ ref: r.ref || "direct", n: r.n, share: pct(r.n, vw) })),
      countries: countries.map((r) => ({ country: r.country || null, n: r.n, share: pct(r.n, v) })),
      cities: cities.map((r) => ({ country: r.country || null, region: r.region || null, city: r.city, n: r.n, share: pct(r.n, v) })),
    },
    series,
    log,
  };
}
