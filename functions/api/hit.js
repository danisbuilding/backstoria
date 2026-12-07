// The Gossip beacon. POST {t:"view", k:kind, r:referrer} or {t:"act", k:kind, d:detail}.
// Answers at once (204) and records afterwards. Stores a hashed visitor id,
// a page kind or action name, a short label, and Cloudflare's country/region/city.
// Never names, places from timelines, notes, slugs or IPs.

const VIEW_KINDS = new Set(["home", "new", "timeline", "shared", "compare", "people", "other"]);
const ACT_KINDS = new Set([
  "visit", "timeline_started", "chapter_added", "timeline_saved", "share_opened", "link_copied",
  "timeline_followed", "compare_opened", "compare_viewed", "view_opened", "palette_changed",
  "playback_started", "fullscreen_opened",
]);
const NOT_A_PERSON = /bot|crawl|spider|slurp|headless|lighthouse|pingdom|preview|facebookexternalhit|whatsapp|telegram|discord|slack/i;
const isUncounted = (request) => /(?:^|;\s*)backstoria_uncounted=1/.test(request.headers.get("cookie") || "");

let salt = null;
async function saltFor(db) {
  if (salt) return salt;
  const fresh = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
  await db.prepare("INSERT OR IGNORE INTO meta (k, v) VALUES ('visitor_salt', ?)").bind(fresh).run();
  salt = (await db.prepare("SELECT v FROM meta WHERE k = 'visitor_salt'").first()).v;
  return salt;
}
async function visitorId(db, request) {
  const ip = request.headers.get("cf-connecting-ip") || "";
  const ua = request.headers.get("user-agent") || "";
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${await saltFor(db)}|${ip}|${ua}`)));
  return Array.from(digest.slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}
function refHost(raw, request) {
  try {
    const h = new URL(String(raw || "")).hostname.toLowerCase().replace(/^www\./, "");
    const self = new URL(request.url).hostname.toLowerCase().replace(/^www\./, "");
    if (!h || h === self || !/^[a-z0-9.-]{1,60}$/.test(h)) return "";
    return h;
  } catch { return ""; }
}
function placeOf(request) {
  const cf = request.cf || {};
  const tidy = (v, n) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);
  const c = tidy(cf.country, 2);
  return [c && /^[A-Z]{2}$/.test(c) && c !== "XX" && c !== "T1" ? c : null, tidy(cf.region, 60), tidy(cf.city, 60)];
}
const label = (v) => (v == null ? null : String(v).toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 24) || null);

async function record(db, request, body) {
  if (NOT_A_PERSON.test(request.headers.get("user-agent") || "") || isUncounted(request)) return;
  const at = new Date().toISOString();
  const day = at.slice(0, 10);
  const vid = await visitorId(db, request);
  if (body.t === "view") {
    const kind = VIEW_KINDS.has(body.k) ? body.k : "other";
    await db.batch([
      db.prepare("INSERT OR IGNORE INTO visitor_days (day, vid, kind, country, region, city) VALUES (?, ?, ?, ?, ?, ?)").bind(day, vid, kind, ...placeOf(request)),
      db.prepare("INSERT INTO page_views (day, kind, ref, n) VALUES (?, ?, ?, 1) ON CONFLICT(day, kind, ref) DO UPDATE SET n = n + 1").bind(day, kind, refHost(body.r, request)),
    ]);
  } else if (body.t === "act" && ACT_KINDS.has(body.k)) {
    await db.prepare("INSERT INTO activity_log (at, kind, vid, detail) VALUES (?, ?, ?, ?)").bind(at, body.k, vid, label(body.d)).run();
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (env.DB) {
    let body = {};
    try { body = JSON.parse(await request.text()) || {}; } catch {}
    const work = record(env.DB, request, body).catch((err) => console.error("hit", err));
    if (context.waitUntil) context.waitUntil(work); else await work;
  }
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}
