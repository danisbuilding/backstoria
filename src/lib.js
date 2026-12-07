// Palettes: [accent1, accent2, dark, light, extra1, extra2]
export const PALETTES = {
  earth: { name: 'Earth', c: ['#B9502F', '#7E9C8E', '#22303A', '#E3B458', '#8C5A3C', '#4F6B7A'] },
  graphite: { name: 'Graphite + orange', c: ['#FF5A1F', '#9A9A9A', '#111111', '#D6D6D6', '#5C5C5C', '#FFB38A'] },
  forest: { name: 'Forest', c: ['#3F6B4E', '#A3B18A', '#1F2A24', '#DDA15E', '#6B4E2E', '#7FA7A0'] },
  harbor: { name: 'Harbor', c: ['#34507A', '#D4A24C', '#1C2433', '#C9CED6', '#8FA9C4', '#9B3D2E'] },
  desert: { name: 'Desert', c: ['#D08C60', '#9B4F35', '#3A2E26', '#E8D5B5', '#C9A66B', '#6E7F6A'] },
  plum: { name: 'Plum & sage', c: ['#6E4A5E', '#93A392', '#262626', '#D8CFC4', '#B0868F', '#4F5B4E'] },
  lilac: { name: 'Lilac haze', c: ['#9B7EDE', '#F4A6C8', '#2E2640', '#E8E0F7', '#7FC8C0', '#FFC9A8'] },
  cherry: { name: 'Cherry soda', c: ['#E23E6B', '#FF9EBB', '#2B1420', '#FFD6E0', '#8C1C3E', '#FFB86B'] },
  mermaid: { name: 'Mermaid', c: ['#6FD3C8', '#C59BE8', '#1F2B3A', '#F7D6E6', '#3E8FB0', '#FFD6A5'] },
  berry: { name: 'Berry smoothie', c: ['#A23B72', '#E58FB4', '#2A1530', '#F6D3E3', '#6C3D8F', '#F2A5A0'] },
  dustyrose: { name: 'Dusty rose', c: ['#C97B84', '#7D8BA6', '#3A2A2E', '#F2E6E3', '#A9B8A0', '#E3B7A0'] },
  cottoncandy: { name: 'Cotton candy', c: ['#7FB3FF', '#FF8FB1', '#222233', '#FFE38A', '#B79CFF', '#7FE0C4'] },
  champagne: { name: 'Champagne', c: ['#B89B72', '#8A8178', '#2B2622', '#EDE4D8', '#D9C6A5', '#5E5148'] },
  velvet: { name: 'Midnight velvet', c: ['#2C3A63', '#9C8AA5', '#12141F', '#DCD6E2', '#5B6FA8', '#B48C6E'] },
  oxblood: { name: 'Oxblood', c: ['#6B2430', '#B79A86', '#1F1416', '#E9E1D7', '#9E4A54', '#5C4A3E'] },
  grayscale: { name: 'Grayscale', c: ['#4A4A4A', '#8C8C8C', '#111111', '#D0D0D0', '#2E2E2E', '#B0B0B0'] },
};
export const PALETTE_KEYS = Object.keys(PALETTES);

export const TYPES = [
  { id: 'place', label: 'Place' },
  { id: 'job', label: 'Job' },
  { id: 'school', label: 'School' },
  { id: 'relationship', label: 'Relationship' },
  { id: 'moment', label: 'Moment' },
  { id: 'other', label: 'Other' },
];
export const typeLabel = (id) => (TYPES.find((t) => t.id === id) || {}).label || id;

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const ymToNum = (ym) => {
  if (!ym) return nowNum();
  const [y, m] = ym.split('-').map(Number);
  return y + ((m || 1) - 1) / 12;
};
export const numToYm = (n) => {
  const y = Math.floor(n + 1e-6);
  const m = Math.min(12, Math.max(1, Math.round((n - y) * 12) + 1));
  return `${y}-${String(m).padStart(2, '0')}`;
};
export const nowYm = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
export const nowNum = () => ymToNum(nowYm()) + 1 / 12;
export const fmtYm = (ym, approx) => {
  if (!ym) return 'now';
  const [y, m] = ym.split('-').map(Number);
  // dates can be a year only ("1979") or year-month ("1979-02"); shared links carry birth as a year only
  return (approx ? '~' : '') + (m ? `${MON[m - 1]} ${y}` : String(y));
};
export const MONTHS = MON;
export const fmtRange = (c) => (c.type === 'moment' ? fmtYm(c.start, c.approx) : `${fmtYm(c.start, c.approx)} – ${c.end ? fmtYm(c.end, c.endApprox) : 'now'}`);
export const yearNum = (ym) => (ym ? Number(ym.slice(0, 4)) : null);
export const nowYear = () => new Date().getFullYear();
export const byStart = (a, b) => ymToNum(a.start) - ymToNum(b.start);
// End of a span as a number. A year-only end on a job/school/etc. means "through that year".
export const endNum = (c) => (!c.end ? nowNum() : c.type !== 'place' && c.end.length === 4 ? Math.min(nowNum(), ymToNum(c.end) + 11 / 12) : ymToNum(c.end));
// Best guess for where the next chapter starts: the latest date already on the timeline.
export function nextStart(data) {
  const cs = data.chapters || [];
  let best = yearNum(data.birth), placeAtBest = false;
  cs.forEach((c) => {
    const y = yearNum(c.end || c.start);
    if (y > best) { best = y; placeAtBest = false; }
    if (y === best && c.type === 'place' && !c.end) placeAtBest = true;
  });
  return String(Math.min(nowYear(), best + (placeAtBest ? 1 : 0)));
}
export const yearOf = (ym) => (ym ? ym.slice(0, 4) : 'now');

export const uid = () => Math.random().toString(36).slice(2, 10);
export const placeKey = (name) => (name || '').split(',')[0].trim().toLowerCase();
// Share links: 14 random chars (a-z0-9), ~72 bits. No name, so links can't be guessed
// from someone's name and don't reveal it in chat previews.
export const randomSlug = (len = 14) => {
  const a = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(len * 2));
  let out = '';
  for (const b of bytes) { if (b < 252) out += a[b % 36]; if (out.length === len) break; }
  return out.length === len ? out : randomSlug(len);
};

// Share settings. v2 hides schools and relationships unless the owner turns them on.
// Older timelines (no v) get those defaults too; get_shared applies the same rule.
export const DEFAULT_HIDDEN = ['school', 'relationship', 'moment'];
export function normalizeShare(share) {
  const s = share || {};
  const hidden = s.hiddenTypes || [];
  if (s.v >= 2) return { showNotes: s.showNotes !== false, hiddenTypes: hidden, v: 2 };
  return { showNotes: s.showNotes !== false, hiddenTypes: [...new Set([...hidden, ...DEFAULT_HIDDEN])], v: 2 };
}

export function lum(hex) {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const textOn = (hex) => (lum(hex) < 0.22 ? '#FFFFFF' : '#161616');

export function newTimeline({ name, birth, palette, mine }) {
  // new timelines also keep moments (weddings, losses) off share links until the owner turns them on
  return { v: 1, name, birth, palette: palette || 'earth', mine: !!mine, placeColors: {}, chapters: [], share: { showNotes: true, hiddenTypes: [...DEFAULT_HIDDEN], v: 2 } };
}

// Place chapters sorted, with derived end = next start
export function placeSpans(data) {
  const ps = (data.chapters || []).filter((c) => c.type === 'place').sort(byStart);
  return ps.map((c, i) => ({ ...c, end: ps[i + 1] ? ps[i + 1].start : data.asOf != null ? numToYm(data.asOf) : null, endApprox: ps[i + 1] ? !!ps[i + 1].approx : false }));
}
export function otherSpans(data, type) {
  return (data.chapters || []).filter((c) => c.type === type).sort(byStart);
}
export function rowsOf(data) {
  const rows = [{ type: 'place', items: placeSpans(data) }];
  for (const t of ['school', 'job', 'relationship', 'other']) {
    const items = otherSpans(data, t);
    if (items.length) rows.push({ type: t, items });
  }
  return rows;
}

// Place colors are computed from the places on the timeline right now (not stored),
// so renames and deletions never use up colors. Rules:
// 1) distinct places get distinct colors while there are as many colors as places (6);
// 2) beyond that, a place never shares a color with the place right before or after it;
// 3) a user override (data.placeColors[key]) wins when present.
const cache = new WeakMap();
export function placeColorMap(data) {
  if (data.__colorMap) return data.__colorMap;
  if (cache.has(data)) return cache.get(data);
  const spans = placeSpans(data);
  const order = [];
  spans.forEach((c) => { const k = placeKey(c.title); if (!order.includes(k)) order.push(k); });
  const neighbors = {};
  spans.forEach((c, i) => {
    const k = placeKey(c.title);
    neighbors[k] = neighbors[k] || new Set();
    [spans[i - 1], spans[i + 1]].forEach((n) => n && placeKey(n.title) !== k && neighbors[k].add(placeKey(n.title)));
  });
  const N = ((PALETTES[data.palette] || PALETTES.earth).c).length;
  const all = [...Array(N).keys()];
  const map = {}, used = Array(N).fill(0);
  const overrides = data.colorOverrides || {};
  order.forEach((k) => { const o = overrides[k]; if (o != null && o < N) { map[k] = o; used[o]++; } });
  order.forEach((k) => {
    if (map[k] != null) return;
    const blocked = new Set([...neighbors[k]].map((n) => map[n]).filter((v) => v != null));
    const free = all.filter((i) => !blocked.has(i));
    const pool = free.length ? free : all;
    const pick = pool.reduce((best, i) => (used[i] < used[best] ? i : best), pool[0]);
    map[k] = pick; used[pick]++;
  });
  cache.set(data, map);
  return map;
}

export function colorOf(data, ch, idxInRow = 0) {
  const pal = (PALETTES[data.palette] || PALETTES.earth).c;
  if (ch.type === 'place') {
    const i = placeColorMap(data)[placeKey(ch.title)];
    return pal[(i ?? 0) % pal.length];
  }
  return pal[(idxInRow + (ch.type === 'job' ? 0 : ch.type === 'school' ? 1 : 2)) % 4];
}

// kept for older saved data; colors are now computed in placeColorMap
export function assignPlaceColor(data) {
  return data.placeColors || {};
}

export const startNum = (data) => ymToNum(data.birth);

// Overlaps across people: [{place, who:[names], from, to}]
export function overlaps(people) {
  const segs = [];
  people.forEach((p, pi) => {
    placeSpans(p.data).forEach((c) => segs.push({ pi, key: placeKey(c.title), label: c.title.split(',')[0].trim(), a: ymToNum(c.start), b: c.end ? ymToNum(c.end) : nowNum() }));
  });
  const byKey = {};
  segs.forEach((s) => (byKey[s.key] = byKey[s.key] || []).push(s));
  const out = [];
  Object.values(byKey).forEach((list) => {
    if (new Set(list.map((s) => s.pi)).size < 2) return;
    const pts = [...new Set(list.flatMap((s) => [s.a, s.b]))].sort((x, y) => x - y);
    let cur = null;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], mid = (a + b) / 2;
      const who = [...new Set(list.filter((s) => s.a <= mid && s.b > mid).map((s) => s.pi))].sort();
      const sig = who.join(',');
      if (who.length >= 2) {
        if (cur && cur.sig === sig && Math.abs(cur.to - a) < 1e-6) cur.to = b;
        else { cur && out.push(cur); cur = { sig, label: list[0].label, key: list[0].key, who, from: a, to: b }; }
      } else if (cur) { out.push(cur); cur = null; }
    }
    if (cur) out.push(cur);
  });
  return out.filter((o) => o.to - o.from >= 1 / 12).sort((x, y) => x.from - y.from);
}
export const fmtYear = (n) => (n >= nowNum() - 1 / 24 ? 'now' : String(Math.floor(n + 1e-6)));

// The timeline as it stood at fractional year t: later chapters dropped, open ones cut at t. Colours stay as in the full timeline.
export function asOfData(data, t) {
  if (t == null) return data;
  const end = numToYm(t);
  const chapters = (data.chapters || []).filter((c) => ymToNum(c.start) <= t).map((c) => (c.type === 'place' || c.type === 'moment' || endNum(c) <= t ? c : { ...c, end }));
  return { ...data, chapters, asOf: t, __colorMap: placeColorMap(data) };
}
