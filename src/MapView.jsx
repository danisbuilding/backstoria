import React, { useEffect, useMemo, useRef, useState } from 'react';
import { feature } from 'topojson-client';
import landTopo from 'world-atlas/land-110m.json';
import { placeSpans, ymToNum, nowNum, colorOf, fmtYear } from './lib.js';
import { draw, fitProjection, stateAt, MOVE_YEARS } from './mapdraw.js';
import { knownGeo, geocode, geoKey } from './geo.js';
import { useWidth } from './views.jsx';
import { track } from './api.js';
import { SpeedChip, RATES, PlayLink, CloseBtn } from './TimePlayer.jsx';

const LAND = feature(landTopo, landTopo.objects.land);
const SPEED = 1.6; // timeline years per second
const SLOW = 0.22; // speed factor while someone is moving
const reduced = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// people: [{ label, color, data }]; mode: 'real' | 'age'
export default function MapView({ people, mode = 'real', editable, onGeo }) {
  const [ref, w] = useWidth();
  const canvas = useRef(null);
  const [tick, setTick] = useState(0); // bumps when a lookup lands
  const [fixing, setFixing] = useState(null);
  const [fixText, setFixText] = useState('');
  const [pending, setPending] = useState(true);
  const touched = useRef(false);

  const offset = (p) => (mode === 'age' ? ymToNum(p.data.birth) : 0);
  const plan = useMemo(() => people.map((p) => {
    const spans = placeSpans(p.data);
    const stops = [], missing = [];
    spans.forEach((s) => {
      const g = knownGeo(p.data, s.title);
      if (g) stops.push({ lat: g[0], lon: g[1], t0: ymToNum(s.start) - offset(p), name: s.title.split(',')[0].trim(), ch: s, color: people.length === 1 ? colorOf(p.data, s) : null });
      else missing.push(s.title);
    });
    return { ...p, stops, missing: [...new Set(missing)], spans };
  }), [people, mode, tick]);

  // look up anything we don't know yet, one at a time
  useEffect(() => {
    let alive = true;
    const todo = [];
    plan.forEach((p, pi) => p.missing.forEach((m) => todo.push([pi, m])));
    if (!todo.length) { setPending(false); return; }
    setPending(true);
    (async () => {
      const found = {};
      for (const [pi, m] of todo) {
        const g = await geocode(m);
        if (!alive) return;
        if (g) (found[pi] = found[pi] || {})[geoKey(m)] = g;
      }
      if (editable && onGeo && found[0]) onGeo(found[0]);
      setTick((x) => x + 1);
      setPending(false);
    })();
    return () => { alive = false; };
  }, [plan.map((p) => p.missing.join('|')).join('/')]);

  const t0 = Math.min(...plan.map((p) => (mode === 'age' ? 0 : ymToNum(p.data.birth))));
  const t1 = mode === 'age' ? Math.max(...plan.map((p) => nowNum() - ymToNum(p.data.birth))) : nowNum();
  const firstMove = Math.min(...plan.flatMap((p) => p.stops.slice(1).map((s) => s.t0)), t1);
  const [t, setT] = useState(t1);
  const [playing, setPlaying] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!open) setT(t1); }, [t1, mode]);
  const [pulse, setPulse] = useState(0.5);
  const [rate, setRate] = useState(1);

  // playback loop
  useEffect(() => {
    if (!playing) return;
    let raf, prev = performance.now();
    const step = (now) => {
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      setPulse(0.5 + 0.5 * Math.sin(now / 260));
      setT((cur) => {
        const moving = plan.some((p) => p.stops.some((s, i) => i > 0 && cur >= s.t0 && cur < s.t0 + MOVE_YEARS));
        if (!Number.isFinite(cur)) return t0;
        const nt = cur + dt * SPEED * rate * (moving ? SLOW : 1);
        if (nt >= t1) { setPlaying(false); setOpen(false); return t1; }
        return nt;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, plan, t1, rate]);

  const h = Math.round(Math.min(Math.max(w * 0.7, 240), 440));
  const drawn = plan.map((p) => ({ color: p.color, stops: p.stops }));
  const proj = useMemo(() => (w ? fitProjection(drawn, w, h) : null), [w, h, JSON.stringify(drawn.map((d) => d.stops.map((s) => [s.lat, s.lon])))]);
  useEffect(() => {
    const c = canvas.current; if (!c || !proj) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    draw(c.getContext('2d'), { w, h, dpr, land: LAND, people: drawn, t, proj, pulse, style: 'dots' });
  });

  const scrub = (v) => { touched.current = true; setPlaying(false); setT(+v); };
  const ended = !playing && t >= t1 - 0.01;
  const play = () => { touched.current = true; if (ended) { setT(t0); setPlaying(true); return; } setPlaying(!playing); };
  const start = () => { track('playback_started', people.length > 1 ? 'compare_map' : 'map'); touched.current = true; setOpen(true); setT(t0); setPlaying(true); };
  const close = () => { setPlaying(false); setOpen(false); setT(t1); };
  const x = (v) => `${((v - t0) / (t1 - t0)) * 100}%`;
  const missingAll = plan.flatMap((p) => p.missing);
  const yearLabel = mode === 'age' ? `age ${Math.max(0, Math.floor(t))}` : Math.floor(t);

  return (
    <div className="mapview" ref={ref}>
      {open && <div className="map-year mono">{yearLabel}</div>}
      {!open ? <PlayLink onClick={start} text="Watch timeline" /> : (<>
      <div className="map-ctrl">
        <span className="mono small muted">{mode === 'age' ? 'age 0' : Math.floor(t0)}</span>
        <button className="map-play" onClick={play} aria-label={playing ? 'Pause' : ended ? 'Replay from the start' : 'Play'}>
          {ended ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4v4.5h4.5" /></svg>
            : playing ? <svg width="14" height="16" viewBox="0 0 14 16"><rect x="1" y="1" width="4" height="14" rx="1" fill="#fff" /><rect x="9" y="1" width="4" height="14" rx="1" fill="#fff" /></svg>
            : <svg width="14" height="16" viewBox="0 0 14 16"><path d="M2 1.5v13l11-6.5z" fill="#fff" /></svg>}
        </button>
        <span className="map-ctrl-r"><span className="mono small muted">{mode === 'age' ? `age ${Math.floor(t1)}` : fmtYear(t1)}</span><SpeedChip rate={rate} onClick={() => setRate((r) => RATES[(RATES.indexOf(r) + 1) % RATES.length])} /><CloseBtn onClick={close} /></span>
      </div>
      <div className="map-track">
        {plan.map((p, i) => (
          <div key={i} className="map-strip">
            {p.spans.map((s) => {
              const a = Math.max(ymToNum(s.start) - offset(p), t0), b = Math.min((s.end ? ymToNum(s.end) : nowNum()) - offset(p), t1);
              if (b <= a) return null;
              return <span key={s.id} style={{ left: x(a), width: `calc(${x(b)} - ${x(a)} - 2px)`, background: people.length > 1 ? p.color : colorOf(p.data, s), opacity: people.length > 1 ? 0.35 + 0.65 * ((p.spans.indexOf(s) % 3) / 2) : 1 }} />;
            })}
          </div>
        ))}
        <div className="map-head" style={{ left: x(t) }} />
        <input type="range" min={t0} max={t1} step={1 / 24} value={t} onChange={(e) => scrub(e.target.value)} aria-label="Year" />
      </div>
      </>)}
      <canvas ref={canvas} style={{ width: '100%', height: h, display: 'block' }} aria-label="Map of places over time" />
      <div className="map-who">
        {plan.map((p, i) => {
          const st = proj && p.stops.length ? stateAt(p, t, proj) : null;
          const here = st ? p.stops[st.i] : null;
          return (
            <div key={i} className="map-who-row">
              <i style={{ background: p.color, boxShadow: `0 0 8px ${p.color}` }} />
              {people.length > 1 && <b>{p.label}</b>}
              <span className="muted">{!here ? (pending ? 'finding places…' : p.stops.length ? 'not born yet' : 'no places on the map yet') : st.moving ? `${p.stops[st.i - 1].name} → ${here.name}` : here.name}</span>
            </div>
          );
        })}
      </div>
      {!pending && missingAll.length > 0 && (
        <div className="map-missing small">
          <span className="muted">Not on the map yet: </span>
          {[...new Set(missingAll)].map((m) => (editable ? <button key={m} className="link" onClick={() => { setFixing(m); setFixText(m); }}>{m}</button> : <span key={m}>{m} </span>))}
          {fixing && (
            <form className="map-fix" onSubmit={async (e) => { e.preventDefault(); const g = await geocode(fixText, geoKey(fixing)); if (g) { onGeo && onGeo({ [geoKey(fixing)]: g }); setFixing(null); setTick((x) => x + 1); } else setFixText(fixText + ' '); }}>
              <input value={fixText} onChange={(e) => setFixText(e.target.value)} placeholder="City, country" autoFocus />
              <button className="btn small">Find</button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
