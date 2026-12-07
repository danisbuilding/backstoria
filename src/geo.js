// City lookup for the Map view: OpenStreetMap Nominatim, one request at a time, cached on device.
const KEY = 'bs.geo.v1';
export const geoKey = (title) => (title || '').trim().toLowerCase().replace(/\s+/g, ' ');
let cache = {};
try { cache = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch {} };

// coords for a place title: timeline's own stored coords win, then device cache
export function knownGeo(data, title) {
  const k = geoKey(title);
  return (data.geo && data.geo[k]) || cache[k] || null;
}

let chain = Promise.resolve();
let last = 0;
const misses = new Set();
export function geocode(query, key = geoKey(query)) {
  if (cache[key]) return Promise.resolve(cache[key]);
  if (misses.has(geoKey(query))) return Promise.resolve(null);
  const run = async () => {
    const wait = Math.max(0, last + 1100 - Date.now());
    if (wait) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    try {
      const u = `https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=en&q=${encodeURIComponent(query)}`;
      const r = await fetch(u, { headers: { Accept: 'application/json' } });
      const j = await r.json();
      if (!j || !j[0]) { misses.add(geoKey(query)); return null; }
      const g = [Math.round(+j[0].lat * 100) / 100, Math.round(+j[0].lon * 100) / 100];
      cache[key] = g; save();
      return g;
    } catch { return null; }
  };
  const p = chain.then(run);
  chain = p.catch(() => null);
  return p;
}
