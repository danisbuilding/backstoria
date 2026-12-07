import React, { useEffect, useRef, useState } from 'react';
import { overlaps, PALETTES, rowsOf, placeSpans, otherSpans, colorOf, textOn, ymToNum, numToYm, nowNum, endNum, fmtYm, fmtRange, yearOf, typeLabel, placeKey, fmtYear } from './lib.js';

export function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function ticks(t0, t1, px) {
  const span = t1 - t0;
  const step = px / span > 28 ? 5 : px / span > 10 ? 10 : 20;
  const out = [];
  for (let y = Math.ceil(t0 / step) * step; y < t1; y += step) out.push(y);
  return out;
}

function Axis({ t0, t1, w, age }) {
  return (
    <div className="axis">
      {ticks(t0, t1, w).map((y) => (
        <span key={y} style={{ left: `${((y - t0) / (t1 - t0)) * 100}%` }}>{age ? y - Math.floor(t0) : y}</span>
      ))}
    </div>
  );
}

// ---------- Strata (editor) ----------
export function Strata({ data, editable, selected, onSelect, onMove }) {
  const [ref, w] = useWidth();
  const t0 = ymToNum(data.birth), t1 = nowNum();
  const pct = (n) => ((n - t0) / (t1 - t0)) * 100;
  const rows = rowsOf(data);
  const places = placeSpans(data);
  const drag = useRef(null);

  const onDown = (e, ch, prev, next) => {
    if (!editable) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: ch.id, lo: ymToNum(prev.start) + 1 / 12, hi: (next ? ymToNum(next.start) : nowNum()) - 1 / 12 };
  };
  const onMoveP = (e) => {
    if (!drag.current || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    let n = t0 + ((e.clientX - r.left) / r.width) * (t1 - t0);
    n = Math.max(drag.current.lo, Math.min(drag.current.hi, n));
    onMove && onMove(drag.current.id, numToYm(n));
  };
  const onUp = () => (drag.current = null);

  const moments = otherSpans(data, 'moment');
  return (
    <div className="strata" ref={ref}>
      {moments.length > 0 && (
        <div className="moments">
          {moments.map((m) => (
            <button key={m.id} className={`pin ${selected === m.id ? 'sel' : ''}`} style={{ left: `${pct(ymToNum(m.start))}%` }}
              onClick={() => onSelect && onSelect(m.id)} aria-label={`${m.title}, ${fmtRange(m)}`} title={`${m.title} · ${fmtRange(m)}`}><i /></button>
          ))}
        </div>
      )}
      {rows.map((row) => (
        <div key={row.type} className="strata-row-wrap">
          {row.type !== 'place' && <div className="row-label">{typeLabel(row.type)}</div>}
          <div className={`strata-row ${row.type === 'place' ? 'tall' : 'thin'}`}>
            {row.items.map((ch, i) => {
              const a = ymToNum(ch.start), b = row.type === 'place' ? (ch.end ? ymToNum(ch.end) : nowNum()) : endNum(ch);
              const bg = colorOf(data, ch, i);
              const px = ((b - a) / (t1 - t0)) * w;
              const isSel = selected === ch.id;
              const title = ch.type === 'other' && ch.customLabel ? `${ch.title}` : ch.title;
              return (
                <button key={ch.id} className={`block ${isSel ? 'sel' : ''}`} style={{ left: `${pct(a)}%`, width: `calc(${pct(b) - pct(a)}% - 4px)`, background: bg, color: textOn(bg) }}
                  onClick={() => onSelect && onSelect(ch.id)} aria-label={`${title}, ${fmtRange(ch)}`}>
                  {px > 54 && (
                    <span className="block-in">
                      <b>{title}</b>
                      {row.type === 'place' && px > 70 && <i>{yearOf(ch.start)}–{ch.end ? yearOf(ch.end) : 'now'}</i>}
                      {row.type === 'place' && px > 120 && ch.note && w > 500 && <em>{ch.note}</em>}
                    </span>
                  )}
                </button>
              );
            })}
            {row.type === 'place' && editable && places.slice(1).map((ch, i) => (
              <div key={'h' + ch.id} className="handle" style={{ left: `${pct(ymToNum(ch.start))}%` }}
                onPointerDown={(e) => onDown(e, ch, places[i], places[i + 2])} onPointerMove={onMoveP} onPointerUp={onUp} onPointerCancel={onUp}
                role="slider" aria-label={`Move start of ${ch.title}`} aria-valuetext={fmtYm(ch.start)} tabIndex={0}>
                <span />
              </div>
            ))}
          </div>
        </div>
      ))}
      <Axis t0={t0} t1={t1} w={w} />
    </div>
  );
}

export function MiniStrip({ data, h = 22 }) {
  const t0 = ymToNum(data.birth), t1 = nowNum();
  return (
    <div className="mini" style={{ height: h }}>
      {placeSpans(data).map((ch) => {
        const a = ymToNum(ch.start), b = ch.end ? ymToNum(ch.end) : nowNum();
        return <span key={ch.id} style={{ left: `${((a - t0) / (t1 - t0)) * 100}%`, width: `calc(${((b - a) / (t1 - t0)) * 100}% - 2px)`, background: colorOf(data, ch) }} />;
      })}
    </div>
  );
}

// ---------- Months ----------
export function Months({ data, onSelect }) {
  const pal = PALETTES[data.palette].c;
  const t0 = ymToNum(data.birth), now = nowNum();
  const spans = placeSpans(data).map((c) => ({ c, a: ymToNum(c.start), b: c.end ? ymToNum(c.end) : now }));
  const blocks = [];
  const fk = data.asOf != null ? Math.floor((data.asOf - t0) * 12) : -1;
  for (let d = 0; d < 8; d++) {
    const cells = [];
    for (let i = 0; i < 120; i++) {
      const t = t0 + (d * 120 + i + 0.5) / 12;
      const s = spans.find((x) => t >= x.a && t < x.b);
      cells.push(s ? { bg: colorOf(data, s.c), id: s.c.id, title: s.c.title } : null);
    }
    blocks.push(cells);
  }
  return (
    <div className="months">
      {blocks.map((cells, d) => (
        <div key={d} className="decade">
          <div className="decade-grid">
            {cells.map((c, i) => {
              const fr = d * 120 + i === fk ? { 'data-frontier': '' } : {};
              return c
                ? <button key={i} {...fr} className="cell" style={{ background: c.bg }} title={c.title} aria-label={c.title} onClick={() => onSelect && onSelect(c.id)} />
                : <span key={i} {...fr} className="cell empty" />;
            })}
          </div>
          <span className="mono small">{d * 10}–{d * 10 + 9}</span>
        </div>
      ))}
      <div className="legend">{[...new Set(placeSpans(data).map((c) => c.title))].map((t) => {
        const c = placeSpans(data).find((x) => x.title === t);
        return <span key={t}><i style={{ background: colorOf(data, c) }} />{t.split(',')[0]}</span>;
      })}<span><i className="empty" />to age 80</span></div>
    </div>
  );
}

// ---------- Places ----------
export function Places({ data, onSelect }) {
  const t0 = ymToNum(data.birth), t1 = nowNum();
  const [ref, w] = useWidth();
  const spans = placeSpans(data);
  const keys = [...new Set(spans.map((c) => placeKey(c.title)))];
  const pct = (n) => ((n - t0) / (t1 - t0)) * 100;
  return (
    <div className="places">
      {keys.map((k) => {
        const items = spans.filter((c) => placeKey(c.title) === k);
        const yrs = items.reduce((s, c) => s + ((c.end ? ymToNum(c.end) : t1) - ymToNum(c.start)), 0);
        return (
          <div key={k} className="lane">
            <div className="lane-label"><b>{items[0].title.split(',')[0]}</b><span className="mono small">{Math.round(yrs)} yrs{items.length > 1 ? ` · ${items.length} stays` : ''}</span></div>
            <div className="lane-track" ref={k === keys[0] ? ref : undefined}>
              {items.map((c) => {
                const a = ymToNum(c.start), b = c.end ? ymToNum(c.end) : t1;
                return <button key={c.id} className="lane-bar" style={{ left: `${pct(a)}%`, width: `calc(${pct(b) - pct(a)}% - 2px)`, background: colorOf(data, c) }} onClick={() => onSelect && onSelect(c.id)} aria-label={`${c.title} ${fmtYm(c.start)} to ${fmtYm(c.end)}`} />;
              })}
            </div>
          </div>
        );
      })}
      <div className="lane"><div className="lane-label" /><div className="lane-track noline"><Axis t0={t0} t1={t1} w={w} /></div></div>
    </div>
  );
}

// ---------- River ----------
export function River({ data, onSelect }) {
  const [ref, w] = useWidth();
  const t0 = ymToNum(data.birth), t1 = nowNum();
  const PY = 26, top = 24;
  const H = top * 2 + (t1 - t0) * PY;
  const cx = Math.min(130, w * 0.33), amp = Math.min(60, w * 0.15);
  const X = (y) => cx + amp * Math.sin((2 * Math.PI * (y - top)) / 300);
  const Y = (t) => top + (t - t0) * PY;
  const spans = placeSpans(data);
  const noteX = cx + amp + 30;
  return (
    <div className="river" ref={ref} style={{ height: H }}>
      {w > 0 && (
        <svg width={w} height={H} aria-hidden="true">
          {spans.map((c) => {
            const a = Y(ymToNum(c.start)), b = Y(c.end ? ymToNum(c.end) : t1);
            const pts = [];
            for (let y = a; y < b; y += 3) pts.push(`${X(y).toFixed(1)},${y.toFixed(1)}`);
            pts.push(`${X(b).toFixed(1)},${b.toFixed(1)}`);
            const m = (a + b) / 2;
            return (
              <g key={c.id}>
                <polyline points={pts.join(' ')} fill="none" stroke={colorOf(data, c)} strokeWidth="13" />
                <line x1={X(m) + 12} y1={m} x2={noteX - 8} y2={m} stroke="#161616" strokeWidth="1" strokeDasharray="2 3" />
              </g>
            );
          })}
          {spans.slice(1).map((c) => <circle key={c.id} cx={X(Y(ymToNum(c.start)))} cy={Y(ymToNum(c.start))} r="7" fill="#fff" stroke="#161616" strokeWidth="2.5" />)}
          <circle cx={X(Y(data.asOf != null ? data.asOf : t1))} cy={Y(data.asOf != null ? data.asOf : t1)} r="7" fill="#161616" />
          {data.asOf != null && <circle data-frontier="" cx={X(Y(data.asOf))} cy={Y(data.asOf)} r="10" fill="none" />}
        </svg>
      )}
      {spans.map((c) => {
        const a = Y(ymToNum(c.start)), b = Y(c.end ? ymToNum(c.end) : t1);
        return (
          <button key={c.id} className="river-note" style={{ left: noteX, top: (a + b) / 2 - 22 }} onClick={() => onSelect && onSelect(c.id)}>
            <b>{c.title.split(',')[0]}</b>
            <span className="mono small">{fmtYm(c.start)} – {fmtYm(c.end)}</span>
            {c.note && <span className="note">{c.note}</span>}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Spiral ----------
export function Spiral({ data }) {
  const t0 = ymToNum(data.birth), t1 = nowNum();
  const span = t1 - t0;
  const turns = Math.max(1, span / 10);
  const S = 700, c = S / 2, r0 = 40, gap = (c - r0 - 30) / turns;
  const P = (t) => { const th = (2 * Math.PI * t) / 10 - Math.PI / 2; const r = r0 + (gap * t) / 10; return [c + r * Math.cos(th), c + r * Math.sin(th)]; };
  const spans = placeSpans(data);
  return (
    <div className="spiral">
      <svg viewBox={`0 0 ${S} ${S}`} role="img" aria-label="Life as a spiral, one turn per decade">
        <line x1={c} y1={c} x2={c} y2={c - r0 - gap * turns - 10} stroke="#161616" strokeDasharray="3 4" opacity=".35" />
        {spans.map((ch) => {
          const a = ymToNum(ch.start) - t0, b = (ch.end ? ymToNum(ch.end) : t1) - t0;
          const pts = [];
          for (let t = a; t < b; t += 0.04) pts.push(P(t).map((v) => v.toFixed(1)).join(','));
          pts.push(P(b).map((v) => v.toFixed(1)).join(','));
          return <polyline key={ch.id} points={pts.join(' ')} fill="none" stroke={colorOf(data, ch)} strokeWidth={Math.min(20, gap * 0.45)} />;
        })}
        {[10, 20, 30, 40, 50, 60, 70].filter((a) => a < span).map((a) => {
          const [x, y] = P(a);
          return <text key={a} x={x + 8} y={y - 12} className="svg-mono">{a}</text>;
        })}
        {spans.map((ch) => {
          const a = ymToNum(ch.start) - t0, b = (ch.end ? ymToNum(ch.end) : t1) - t0;
          if (b - a < 2) return null;
          const [x, y] = P((a + b) / 2);
          const label = ch.title.split(',')[0];
          const tw = label.length * 8 + 20;
          return (
            <g key={'l' + ch.id}>
              <rect x={x - tw / 2} y={y - 13} width={tw} height="26" rx="13" fill="#fff" stroke="#161616" strokeWidth="1.5" />
              <text x={x} y={y + 4.5} textAnchor="middle" className="svg-label">{label}</text>
            </g>
          );
        })}
      </svg>
      <div className="mono small center">1 turn = 10 years</div>
    </div>
  );
}

// ---------- Ring ----------
export function Ring({ data }) {
  const t0 = ymToNum(data.birth), t1 = nowNum();
  const S = 600, c = 300, r1 = 170, r2 = 220;
  const A = (t) => 10 + ((t - t0) / (t1 - t0)) * 340;
  const pt = (r, a) => [c + r * Math.sin((a * Math.PI) / 180), c - r * Math.cos((a * Math.PI) / 180)];
  const arc = (a1, a2) => {
    const lg = a2 - a1 > 180 ? 1 : 0;
    const [p1, p2, p3, p4] = [pt(r2, a1), pt(r2, a2), pt(r1, a2), pt(r1, a1)];
    return `M${p1}A${r2} ${r2} 0 ${lg} 1 ${p2}L${p3}A${r1} ${r1} 0 ${lg} 0 ${p4}Z`;
  };
  const spans = placeSpans(data);
  return (
    <div className="ring">
      <svg viewBox={`-90 -10 ${S + 180} ${S + 20}`} role="img" aria-label="Life as a ring from birth to now">
        {spans.map((ch) => {
          const a1 = A(ymToNum(ch.start)), a2 = A(ch.end ? ymToNum(ch.end) : t1);
          return <path key={ch.id} d={arc(a1, a2)} fill={colorOf(data, ch)} stroke="#fff" strokeWidth="3" />;
        })}
        {spans.map((ch) => {
          const a1 = A(ymToNum(ch.start)), a2 = A(ch.end ? ymToNum(ch.end) : t1);
          if (a2 - a1 < 10) return null;
          const am = (a1 + a2) / 2;
          const [x, y] = pt(r2 + 22, am);
          const s = Math.sin((am * Math.PI) / 180);
          return <text key={'t' + ch.id} x={x} y={y + 4} textAnchor={s > 0.15 ? 'start' : s < -0.15 ? 'end' : 'middle'} className="svg-label">{ch.title.split(',')[0]}</text>;
        })}
        <text x={c + 16} y={c - r2 - 12} className="svg-mono">born →</text>
        <text x={c - 16} y={c - r2 - 12} textAnchor="end" className="svg-mono">← now</text>
        <text x={c} y={c + 10} textAnchor="middle" className="svg-big">{Math.floor((data.asOf != null ? data.asOf : t1) - t0)}</text>
        <text x={c} y={c + 40} textAnchor="middle" className="svg-mono">years · {Math.max(0, spans.length - 1)} moves</text>
      </svg>
    </div>
  );
}

// ---------- Compare ----------
export function CompareRows({ people, mode, range, sharedColors }) {
  const [ref, w] = useWidth();
  const [t0, t1] = range;
  const pct = (n) => ((n - t0) / (t1 - t0)) * 100;
  const byPerson = people.some((p) => p.color);
  const ov = byPerson ? overlaps(people) : [];
  const tint = (hex, k) => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * k)); return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`; };
  const shared = (pi, key, a, b) => ov.some((o) => o.key === key && o.who.includes(pi) && o.from < b && o.to > a);
  return (
    <div className="cmp" ref={ref}>
      {people.map((p, i) => {
        const shift = mode === 'age' ? ymToNum(p.data.birth) : 0;
        const birth = ymToNum(p.data.birth) - shift;
        return (
          <div key={i} className="cmp-row">
            <span className="cmp-name">{p.color && <i className="cmp-dot" style={{ background: p.color }} />}{p.label}</span>
            <div className="cmp-track">
              {birth > t0 && <div className="prebirth" style={{ width: `${Math.min(100, pct(birth))}%` }} />}
              {placeSpans(p.data).map((c) => {
                let a = ymToNum(c.start) - shift, b = (c.end ? ymToNum(c.end) : nowNum()) - shift;
                a = Math.max(a, t0); b = Math.min(b, t1);
                if (b <= a) return null;
                const sh = byPerson && shared(i, placeKey(c.title), ymToNum(c.start), c.end ? ymToNum(c.end) : nowNum());
                const bg = byPerson ? (sh ? p.color : tint(p.color, 0.72)) : sharedColors[placeKey(c.title)] || '#E4E1DC';
                const px = ((b - a) / (t1 - t0)) * (w - 56);
                return (
                  <div key={c.id} className="cmp-block" style={{ left: `${pct(a)}%`, width: `calc(${pct(b) - pct(a)}% - 2px)`, background: bg, color: textOn(bg), fontWeight: byPerson && !sh ? 500 : undefined }} title={c.title}>
                    {px > 50 && <span>{c.title.split(',')[0]}</span>}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      <div className="cmp-row"><span className="cmp-name" /><div className="cmp-track noline"><Axis t0={t0} t1={t1} w={w - 56} age={mode === 'age'} /></div></div>
    </div>
  );
}
