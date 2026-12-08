// Framework-free map renderer for Backstoria's Map view.
import { geoNaturalEarth1, geoPath, geoContains, geoBounds } from 'd3-geo';

const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const MOVE_YEARS = 0.6; // how much timeline time an arc takes

// people: [{ color, stops: [{ lat, lon, t0, name }] }]  (t0 = fractional year, sorted)
export function fitProjection(people, w, h, pad = 22) {
  const pts = [];
  people.forEach((p) => p.stops.forEach((s) => pts.push([s.lon, s.lat])));
  if (!pts.length) return geoNaturalEarth1().fitExtent([[pad, pad], [w - pad, h - pad]], { type: 'Sphere' });
  if (pts.length === 1) pts.push([pts[0][0] + 0.5, pts[0][1] + 0.5]);
  const proj = geoNaturalEarth1().fitExtent([[pad, pad], [w - pad, h - pad]], { type: 'MultiPoint', coordinates: pts });
  const world = geoNaturalEarth1().fitExtent([[pad, pad], [w - pad, h - pad]], { type: 'Sphere' }).scale();
  const sc = Math.max(world, Math.min(proj.scale() * 0.62, world * 14));
  const [cx, cy] = proj.invert([w / 2, h / 2]);
  return centerOn(sc, cx, cy, w, h);
}
function centerOn(sc, lon, lat, w, h) {
  const p = geoNaturalEarth1().scale(sc).rotate([-lon, 0]).translate([w / 2, h / 2]);
  const [, y] = p([lon, lat]);
  p.translate([w / 2, h / 2 + (h / 2 - y)]);
  // never show empty sky above the pole line or below the south edge
  const top = p([lon, 89.9])[1], bot = p([lon, -58])[1];
  let dy = 0;
  if (top > 0) dy = -top;
  else if (bot < h) dy = Math.min(-top, h - bot);
  const t = p.translate();
  return p.translate([t[0], t[1] + dy]);
}

function arcPoint(a, b, k) {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
  const lift = Math.min(0.32 * d, 140);
  const cx = mx, cy = my - lift; // arc bows upward
  const u = 1 - k;
  return [u * u * a[0] + 2 * u * k * cx + k * k * b[0], u * u * a[1] + 2 * u * k * cy + k * k * b[1]];
}

export function stateAt(person, t, proj) {
  const s = person.stops;
  let i = -1;
  for (let j = 0; j < s.length; j++) if (s[j].t0 <= t) i = j;
  if (i < 0) return null;
  const here = proj([s[i].lon, s[i].lat]);
  if (i > 0 && t < s[i].t0 + MOVE_YEARS) {
    const from = proj([s[i - 1].lon, s[i - 1].lat]);
    const k = ease((t - s[i].t0) / MOVE_YEARS);
    if (Math.hypot(from[0] - here[0], from[1] - here[1]) < 3) return { i, pos: here, moving: false };
    return { i, from, to: here, k, pos: arcPoint(from, here, k), moving: true };
  }
  return { i, pos: here, moving: false };
}

// Land dots, worked out with geometry rather than by reading pixels back from a
// canvas: Brave (and other anti-fingerprinting browsers) scramble canvas
// read-backs, which left the map almost empty there.
const STEP = 7;
let polyCache = null;
function landPolys(land) {
  if (polyCache && polyCache.land === land) return polyCache.polys;
  const feats = land.type === 'FeatureCollection' ? land.features : [land];
  const polys = [];
  feats.forEach((f) => {
    const g = f.geometry || f;
    const rings = g.type === 'MultiPolygon' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates] : [];
    rings.forEach((coords) => {
      const poly = { type: 'Polygon', coordinates: coords };
      polys.push({ poly, b: geoBounds(poly) });
    });
  });
  polyCache = { land, polys };
  return polys;
}
const inBounds = ([lon, lat], [[x0, y0], [x1, y1]]) => lat >= y0 - 0.5 && lat <= y1 + 0.5 && (x0 <= x1 ? lon >= x0 - 0.5 && lon <= x1 + 0.5 : lon >= x0 - 0.5 || lon <= x1 + 0.5);
let dotCache = { key: '', dots: [] };
function landDots(land, proj, w, h) {
  const key = `${w}x${h}:${proj.scale().toFixed(2)}:${proj.translate().map((v) => v.toFixed(1))}:${proj.rotate().map((v) => v.toFixed(1))}`;
  if (dotCache.key === key) return dotCache.dots;
  const polys = landPolys(land), dots = [];
  for (let y = STEP / 2; y < h; y += STEP) for (let x = (Math.round(y / STEP) % 2) * STEP / 2 + STEP / 2; x < w; x += STEP) {
    const ll = proj.invert([x, y]);
    if (!ll || !Number.isFinite(ll[0]) || !Number.isFinite(ll[1])) continue;
    const back = proj(ll); // outside the globe's outline, invert wraps round
    if (!back || Math.abs(back[0] - x) > 1 || Math.abs(back[1] - y) > 1) continue;
    if (polys.some((p) => inBounds(ll, p.b) && geoContains(p.poly, ll))) dots.push(x, y);
  }
  dotCache = { key, dots };
  return dots;
}

export function draw(ctx, { w, h, dpr = 1, land, people, t, style = 'dots', proj, ink = '#CFCFCF', pulse = 0.5 }) {
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  // land
  if (style === 'dots') {
    const dots = landDots(land, proj, w, h);
    ctx.fillStyle = ink;
    ctx.beginPath();
    for (let i = 0; i < dots.length; i += 2) { ctx.moveTo(dots[i] + 1.45, dots[i + 1]); ctx.arc(dots[i], dots[i + 1], 1.45, 0, 7); }
    ctx.fill();
  } else {
    ctx.beginPath(); geoPath(proj, ctx)(land);
    if (style === 'fill') { ctx.fillStyle = '#EEEEEE'; ctx.fill(); }
    else { ctx.strokeStyle = ink; ctx.lineWidth = 0.9; ctx.stroke(); }
  }
  // trails (past moves), faint
  people.forEach((p) => {
    const st = stateAt(p, t, proj); if (!st) return;
    ctx.globalAlpha = 0.3; ctx.lineWidth = 1.3;
    for (let j = 1; j <= st.i; j++) {
      if (j === st.i && st.moving) break;
      ctx.strokeStyle = p.stops[j - 1].color || p.color;
      const a = proj([p.stops[j - 1].lon, p.stops[j - 1].lat]), b = proj([p.stops[j].lon, p.stops[j].lat]);
      ctx.beginPath(); for (let k = 0; k <= 1.0001; k += 0.04) { const q = arcPoint(a, b, k); k === 0 ? ctx.moveTo(...q) : ctx.lineTo(...q); } ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // past places as small rings
    for (let j = 0; j < st.i; j++) { const q = proj([p.stops[j].lon, p.stops[j].lat]); ctx.beginPath(); ctx.arc(q[0], q[1], 2.4, 0, 7); ctx.fillStyle = p.color; ctx.globalAlpha = 0.35; ctx.fill(); ctx.globalAlpha = 1; }
  });
  // live arcs first, then dots (grouped so dots in one city sit in a small ring)
  const dots = [];
  people.forEach((p) => {
    const st = stateAt(p, t, proj); if (!st) return;
    if (st.moving) {
      for (let pass = 0; pass < 2; pass++) {
        ctx.save();
        const ac = p.stops[st.i - 1].color || p.color;
        ctx.strokeStyle = ac; ctx.lineCap = 'round';
        ctx.shadowColor = ac; ctx.shadowBlur = pass ? 0 : 14;
        ctx.lineWidth = pass ? 1.8 : 3.2; ctx.globalAlpha = pass ? 1 : 0.55;
        ctx.beginPath();
        const n = 48;
        for (let m = 0; m <= n; m++) { const k = (m / n) * st.k; const q = arcPoint(st.from, st.to, k); m ? ctx.lineTo(...q) : ctx.moveTo(...q); }
        ctx.stroke(); ctx.restore();
      }
    }
    const [x, y] = st.pos;
    if (Number.isFinite(x) && Number.isFinite(y)) dots.push({ x, y, color: p.color });
  });
  // cluster dots closer than 10px
  const groups = [];
  dots.forEach((d) => {
    const g = groups.find((gr) => Math.hypot(gr.cx - d.x, gr.cy - d.y) < 10);
    if (g) { g.items.push(d); } else groups.push({ cx: d.x, cy: d.y, items: [d] });
  });
  groups.forEach((g) => {
    const n = g.items.length;
    const r = n === 1 ? 0 : n === 2 ? 6.5 : 8;
    g.items.forEach((d, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / n + (n === 2 ? Math.PI / 2 : 0);
      d.x = g.cx + r * Math.cos(a); d.y = g.cy + r * Math.sin(a);
    });
    // one shared halo per group, tinted by the first dot
    const halo = 16 + 2 * n + 4 * pulse;
    ctx.save();
    g.items.forEach((d) => {
      const gr = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, halo);
      gr.addColorStop(0, d.color + (n > 1 ? '66' : 'AA')); gr.addColorStop(1, d.color + '00');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(d.x, d.y, halo, 0, 7); ctx.fill();
    });
    const rad = n > 2 ? 4.6 : 5.5;
    g.items.forEach((d) => {
      ctx.shadowColor = d.color; ctx.shadowBlur = 8;
      ctx.fillStyle = d.color; ctx.beginPath(); ctx.arc(d.x, d.y, rad, 0, 7); ctx.fill();
      ctx.shadowBlur = 0; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8; ctx.stroke();
    });
    ctx.restore();
  });
  ctx.restore();
}
