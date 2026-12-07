import React, { useEffect, useRef, useState } from 'react';
import { WORDMARK_VIEWBOX, WORDMARK_PATH } from './wordmark.js';
import { ensureFont, FONT_LANDING } from './fonts.js';
import './landing.css';

// ---------- sample life (illustration only) ----------
const INK = '#1F2A24', MUT = '#59625C', RULE = '#E4E7E3', TRACK = '#EEF0ED';
const PLACES = ['Atlanta', 'London', 'Brooklyn', 'São Paulo', 'Brisbane'];
const LEN = [18, 4, 5, 3, 6];
const START = [1990, 2008, 2012, 2017, 2020];
const SPANS = ['1990–2008', '2008–2012', '2012–2017', '2017–2020', '2020–now'];
const COL = ['#3F6B4E', '#DDA15E', '#A3B18A', '#6B4E2E', '#3F6B4E'];
const TOT = 36;
const OFF = LEN.map((_, i) => LEN.slice(0, i).reduce((a, b) => a + b, 0));
const pct = (n) => `${(n / TOT) * 100}%`;

// compare band (on dark)
const CR = '#F4F2EC', CM = '#B9C2BB', DSAGE = '#A3B18A', DOCHRE = '#DDA15E', DTEAL = '#7FA7A0';
const MAYA = [[0, 18.2, DTEAL], [18.2, 36.4, DSAGE], [36.4, 59.1, CR], [59.1, 72.7, DOCHRE], [72.7, 100, DSAGE]];
const THEO = [[0, 27.3, DSAGE], [27.3, 54.5, DTEAL], [54.5, 68.2, CR], [68.2, 100, DOCHRE]];
const OVERLAPS = [[54.5, 4.6], [68.2, 4.5]];

const STEPS = [
  ['Add your places', 'Input key dates.'],
  ['Send one link', 'Hide what you want. They see the rest.'],
  ['Line them up', 'Real dates or by age. See where you overlapped.'],
];
const ROTATE_MS = 4500;

// ---------- brand ----------
const Mark = ({ size = 26 }) => (
  <svg width={size} height={size} viewBox="-0.5 4 92 92" aria-hidden="true"><defs><clipPath id="lp-logo-clip"><path d="M14 8 H50 A21 21 0 0 1 50 50 H56 A21 21 0 0 1 56 92 H14 Z" /></clipPath></defs><g clipPath="url(#lp-logo-clip)"><rect x="0" y="8" width="100" height="26" fill="#22303A" /><rect x="0" y="38" width="100" height="24" fill="#7E9C8E" /><rect x="0" y="66" width="100" height="26" fill="#E3B458" /></g></svg>
);
const Wordmark = ({ height = 24 }) => {
  const [w, h] = WORDMARK_VIEWBOX.split(' ').slice(2).map(Number);
  return <svg height={height} width={(height * w) / h} viewBox={WORDMARK_VIEWBOX} role="img" aria-label="backstoria"><path d={WORDMARK_PATH} fill={INK} /></svg>;
};

// ---------- the line (hero + view) ----------
function LineSvg({ animated }) {
  const W = 342, x0 = 8, x1 = 334, y = 96;
  const X = (yr) => x0 + ((x1 - x0) * (yr - 1990)) / TOT;
  const anchor = ['start', 'end', 'middle', 'start', 'end'];
  return (
    <svg width="100%" viewBox={`0 0 ${W} 164`} role="img" aria-label="Line view of a sample life" style={{ display: 'block', overflow: 'visible' }}>
      {LEN.map((f, i) => {
        const a = X(1990 + OFF[i]), b = X(1990 + OFF[i] + f);
        const mx = [a + 4, b, (a + b) / 2, a, b - 2][i];
        return (
          <g key={i}>
            <line className="lp-seg" pathLength="1" x1={a} y1={y} x2={b} y2={y} stroke={COL[i]} strokeWidth="8"
              style={animated ? { animationDelay: `${0.25 + (1.2 * OFF[i]) / TOT}s`, animationDuration: `${(1.2 * f) / TOT}s` } : undefined} />
            <text className="lp-lab" style={animated ? { animationDelay: `${1.35 + i * 0.08}s` } : undefined} x={mx} y={i % 2 === 0 ? y - 30 : y + 38}
              textAnchor={anchor[i]} fontFamily="'Inter Tight', Inter, sans-serif" fontSize="15" fontWeight="700" fill={INK}>{PLACES[i]}</text>
          </g>
        );
      })}
      {START.map((yr) => (
        <line key={yr} className="lp-bar" style={animated ? { animationDelay: `${0.25 + (1.2 * (yr - 1990)) / TOT}s` } : undefined}
          x1={X(yr)} y1={y - 18} x2={X(yr)} y2={y + 18} stroke={INK} strokeWidth="2" />
      ))}
      <text className="lp-lab" style={animated ? { animationDelay: '1.6s' } : undefined} x={x0} y={y + 56} fontFamily="'JetBrains Mono', monospace" fontSize="10" fill={MUT}>b. 1990</text>
      <text className="lp-lab" style={animated ? { animationDelay: '1.6s' } : undefined} x={x1} y={y + 56} textAnchor="end" fontFamily="'JetBrains Mono', monospace" fontSize="10" fill={MUT}>now</text>
    </svg>
  );
}

// ---------- the other five views ----------
function Legend() {
  return (
    <div className="lp-legend">
      {[4, 3, 2, 1, 0].map((i) => (
        <div key={i} className="lp-legend-row">
          <i style={{ background: COL[i] }} />
          <div><b>{PLACES[i]}</b><span>{SPANS[i]}</span></div>
        </div>
      ))}
    </div>
  );
}
function StrataView() {
  const rows = [['School', [[14, 4, COL[3]], [18, 4, COL[1]]]], ['Work', [[24, 3, COL[2]], [27, 9, COL[3]]]], ['Love', [[23, 3, COL[0]], [31, 5, COL[0]]]]];
  const tiers = [[0, 1], [50, 2], [61.1, 1], [75, 2], [83.3, 1]];
  return (
    <div className="lp-strata">
      <div className="lp-srow"><span className="lp-slabel">PLACE</span>
        <div className="lp-band">{LEN.map((f, i) => <span key={i} style={{ left: pct(OFF[i]), width: pct(f), background: COL[i] }} />)}</div>
      </div>
      <div className="lp-srow"><span className="lp-slabel" />
        <div className="lp-tiers">
          {tiers.map(([l, t], i) => (
            <div key={i} className={i === 4 ? 'lp-tier r' : 'lp-tier'} style={{ ...(i === 4 ? { right: 0 } : { left: `${l}%` }), top: t === 1 ? 0 : 30 }}>
              <b>{PLACES[i]}</b><span>{START[i]}</span>
            </div>
          ))}
        </div>
      </div>
      {rows.map(([name, segs]) => (
        <div key={name} className="lp-srow thin"><span className="lp-slabel">{name.toUpperCase()}</span>
          <div className="lp-thin">{segs.map(([a, b, c], j) => <span key={j} style={{ left: pct(a), width: pct(b), background: c }} />)}</div>
        </div>
      ))}
    </div>
  );
}
function spiralPoints(size, from, len) {
  const c = size / 2, r0 = size * 0.07, r1 = size * 0.44, tm = 6 * Math.PI;
  const pts = [];
  for (let k = 0; k <= 50; k++) {
    const yv = from + (len * k) / 50, th = (yv / TOT) * tm, r = r0 + ((r1 - r0) * th) / tm;
    pts.push(`${(c + r * Math.cos(th - Math.PI / 2)).toFixed(1)},${(c + r * Math.sin(th - Math.PI / 2)).toFixed(1)}`);
  }
  return 'M' + pts.join(' L');
}
function SpiralView() {
  const s = 180;
  return (
    <div className="lp-withlegend">
      <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} aria-hidden="true" style={{ flex: 'none' }}>
        {LEN.map((f, i) => <path key={i} d={spiralPoints(s, OFF[i], f)} fill="none" stroke={COL[i]} strokeWidth="12" />)}
      </svg>
      <Legend />
    </div>
  );
}
function RingView() {
  const r = 66, C = 2 * Math.PI * r;
  return (
    <div className="lp-withlegend">
      <svg width="180" height="180" viewBox="0 0 180 180" aria-hidden="true" style={{ flex: 'none' }}>
        {LEN.map((f, i) => (
          <circle key={i} cx="90" cy="90" r={r} fill="none" stroke={COL[i]} strokeWidth="30"
            strokeDasharray={`${(C * f) / TOT - 2} ${C}`} strokeDashoffset={-(C * OFF[i]) / TOT} transform="rotate(-90 90 90)" />
        ))}
        <text x="90" y="88" textAnchor="middle" fontFamily="'Inter Tight', Inter, sans-serif" fontWeight="700" fontSize="18" fill={INK}>Maya</text>
        <text x="90" y="104" textAnchor="middle" fontFamily="'JetBrains Mono', monospace" fontSize="9" fill={MUT}>1990 — now</text>
      </svg>
      <Legend />
    </div>
  );
}
function YearsView() {
  const ys = LEN.flatMap((f, i) => Array(f).fill(COL[i]));
  return (
    <div>
      <div className="lp-years">{ys.map((c, i) => <span key={i} style={{ background: c }} />)}</div>
      <div className="lp-axis"><span>1990</span><span>each square = 1 year</span><span>2025</span></div>
    </div>
  );
}
function PlacesView() {
  return (
    <div>
      {LEN.map((f, i) => (
        <div key={i} className="lp-lane"><b>{PLACES[i]}</b><div><span style={{ left: pct(OFF[i]), width: pct(f), background: COL[i] }} /></div></div>
      ))}
      <div className="lp-axis lp-axis-lanes"><span>1990</span><span>now</span></div>
    </div>
  );
}
const VIEWS = [
  ['Line', () => <LineSvg />], ['Strata', StrataView], ['Spiral', SpiralView],
  ['Ring', RingView], ['Years', YearsView], ['Places', PlacesView],
];

// ---------- step drawings ----------
const StepArt = ({ i }) => {
  const p = { width: 72, height: 56, viewBox: '0 0 72 56', 'aria-hidden': true, className: 'lp-stepart' };
  if (i === 0) return (
    <svg {...p}><line x1="4" y1="26" x2="30" y2="26" stroke={DSAGE} strokeWidth="5" /><line x1="30" y1="26" x2="50" y2="26" stroke={DOCHRE} strokeWidth="5" /><line x1="50" y1="26" x2="68" y2="26" stroke={CR} strokeOpacity=".35" strokeWidth="5" strokeDasharray="3 3" /><line x1="4" y1="14" x2="4" y2="38" stroke={CR} strokeWidth="2" /><line x1="30" y1="14" x2="30" y2="38" stroke={CR} strokeWidth="2" /><line x1="50" y1="14" x2="50" y2="38" stroke={CR} strokeWidth="2" /><circle cx="50" cy="45" r="4.5" fill={CR} /><path d="M39 45 l3 -3 M39 45 l3 3 M61 45 l-3 -3 M61 45 l-3 3" stroke={CR} strokeWidth="1.6" strokeLinecap="round" fill="none" /></svg>
  );
  if (i === 1) return (
    <svg {...p}><rect x="5" y="12" width="46" height="34" rx="6" fill="none" stroke={CR} strokeWidth="1.5" /><line x1="12" y1="23" x2="24" y2="23" stroke={DSAGE} strokeWidth="4" /><line x1="24" y1="23" x2="34" y2="23" stroke={DOCHRE} strokeWidth="4" /><line x1="34" y1="23" x2="44" y2="23" stroke={DTEAL} strokeWidth="4" /><rect x="12" y="31" width="22" height="2.5" rx="1" fill={CR} fillOpacity=".45" /><rect x="12" y="37" width="14" height="2.5" rx="1" fill={CR} fillOpacity=".45" /><path d="M55 16 L67 5 M60 5 H67 V12" stroke={DOCHRE} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" /></svg>
  );
  return (
    <svg {...p}><line x1="4" y1="20" x2="38" y2="20" stroke={DSAGE} strokeWidth="5" /><line x1="38" y1="20" x2="68" y2="20" stroke={CR} strokeWidth="5" /><line x1="14" y1="36" x2="44" y2="36" stroke={DTEAL} strokeWidth="5" /><line x1="44" y1="36" x2="68" y2="36" stroke={CR} strokeWidth="5" /><rect x="36.5" y="11" width="10" height="34" rx="3" fill="none" stroke={DOCHRE} strokeWidth="2" /></svg>
  );
};

const CompareRow = ({ name, segs }) => (
  <div className="lp-crow">
    <span>{name}</span>
    <div>
      {segs.map(([a, b, c], i) => <i key={i} style={{ left: `${a}%`, width: `${b - a}%`, background: c }} />)}
      {segs.map(([a], i) => <em key={'t' + i} style={{ left: `${a}%` }} />)}
    </div>
  </div>
);

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- page ----------
export default function Landing({ onStart, onLogin }) {
  const [play, setPlay] = useState(true);
  const [v, setV] = useState(0);
  const [auto, setAuto] = useState(true);   // stops for good once someone picks a tab
  const [held, setHeld] = useState(false);  // paused while a finger or pointer is on the views
  const [cycle, setCycle] = useState(0);    // restarts the tab progress bar after a pause
  const [cmp, setCmp] = useState(false);
  const cmpRef = useRef(null);
  const reduce = useRef(reducedMotion()).current;

  useEffect(() => { ensureFont(FONT_LANDING); }, []);

  useEffect(() => {
    if (!auto || held || reduce) return undefined;
    const t = setInterval(() => setV((x) => (x + 1) % VIEWS.length), ROTATE_MS);
    return () => clearInterval(t);
  }, [auto, held, reduce, cycle]);

  useEffect(() => {
    if (reduce || !('IntersectionObserver' in window) || !cmpRef.current) { setCmp(true); return undefined; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setCmp(true); io.disconnect(); } }, { threshold: 0.45 });
    io.observe(cmpRef.current);
    return () => io.disconnect();
  }, [reduce]);

  const pick = (i) => { setV(i); setAuto(false); };
  const hold = () => setHeld(true);
  const release = () => { setHeld(false); setCycle((c) => c + 1); };
  const replay = () => { setPlay(false); setTimeout(() => setPlay(true), 40); };
  const replayCmp = () => { setCmp(false); setTimeout(() => setCmp(true), 700); };
  const rotating = auto && !reduce;

  return (
    <div className="lp">
      <header className="lp-head lp-wrap">
        <a href="/" className="lp-brand" aria-label="Backstoria home" onClick={(e) => e.preventDefault()}><Mark /><Wordmark /></a>
        <button className="lp-login" onClick={onLogin}>Log in</button>
      </header>

      <section className={`lp-hero lp-wrap ${play ? 'play' : ''}`}>
        <div className="lp-hero-text">
          <h1 className="lp-fx">Your life,<br />in layers.</h1>
          <p className="lp-fx lp-sub" style={{ animationDelay: '.12s' }}>Every place you’ve lived, studied, worked and loved. Share one link. Compare lives side by side.</p>
          <div className="lp-cta-desk">
            <button className="lp-btn" onClick={onStart}>Start mine →</button>
            <p className="lp-small">No sign-up to start.</p>
          </div>
        </div>
        <div className="lp-hero-art">
          <LineSvg animated />
          <div className="lp-lab lp-note" style={{ animationDelay: '1.8s' }}>
            <div><b>Brooklyn</b><span>2012–2017</span></div>
            <p>Learned to cook. Adopted a dog. Started a very bad band.</p>
          </div>
          <div className="lp-replay-row"><button className="lp-replay" onClick={replay}>↺ Replay</button></div>
        </div>
        <div className="lp-cta-mob">
          <button className="lp-btn" onClick={onStart}>Start mine →</button>
          <p className="lp-small">No sign-up to start.</p>
        </div>
      </section>

      <section className="lp-dark lp-steps">
        <div className="lp-wrap">
          <h2 className="lp-h2">Three steps.</h2>
          <div className="lp-steplist">
            {STEPS.map(([t, d], i) => (
              <div key={t} className="lp-step"><StepArt i={i} /><div><h3>{t}</h3><p>{d}</p></div></div>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-views lp-wrap">
        <div className="lp-views-text">
          <h2 className="lp-h2">Six ways to see it.</h2>
          <p className="lp-sub2">Same life. Tap to switch.</p>
          <div role="tablist" aria-label="Views" className="lp-tabs">
            {VIEWS.map(([name], i) => (
              <button key={name} role="tab" aria-selected={i === v} className={`lp-tab ${i === v ? 'on' : ''}`} onClick={() => pick(i)}>
                {name}<i />{i === v && <b key={`${v}-${cycle}`} className={rotating ? (held ? 'run held' : 'run') : 'full'} style={{ animationDuration: `${ROTATE_MS}ms` }} />}
              </button>
            ))}
          </div>
        </div>
        <div className="lp-stage" onMouseEnter={hold} onMouseLeave={release} onTouchStart={hold} onTouchEnd={release} onTouchCancel={release}>
          {VIEWS.map(([name, View], i) => (
            <div key={name} className={`lp-view ${i === v ? 'on' : ''}`} aria-hidden={i !== v}><View /></div>
          ))}
        </div>
      </section>

      <section ref={cmpRef} className={`lp-dark lp-cmp ${cmp ? 'in' : ''}`}>
        <div className="lp-wrap lp-cmp-grid">
          <div>
            <h2 className="lp-serif">Where you<br />crossed.</h2>
            <p className="lp-cmp-sub">Open a friend’s link and tap Compare: both lives line up on the same real calendar, and every place you overlapped lights up.</p>
          </div>
          <div>
            <div className="lp-cchart">
              {OVERLAPS.map(([l, w], i) => <span key={i} className="lp-ov" style={{ left: `calc(52px + (100% - 52px) * ${l / 100})`, width: `calc((100% - 52px) * ${w / 100})` }} />)}
              <CompareRow name="Maya" segs={MAYA} />
              <div className="lp-theo"><CompareRow name="Theo" segs={THEO} /></div>
            </div>
            <div className="lp-caxis"><span>2004</span><span>2015</span><span>now</span></div>
            <div className="lp-chips">
              <div className="lp-chip"><span><b>New York</b> · both there</span><span className="m">2016–17</span></div>
              <div className="lp-chip"><span><b>São Paulo</b> · both there</span><span className="m">2019–20</span></div>
            </div>
            <button className="lp-replay dark" onClick={replayCmp}>↺ Replay</button>
          </div>
        </div>
      </section>

      <section className="lp-faq lp-wrap">
        <div><h3>Who can see it?</h3><p>Only you, until you share a link. Hide notes or chapter types. Turn the link off anytime.</p></div>
        <div><h3>Do I need an account?</h3><p>No. It saves on this device. Add an email when you want it everywhere.</p></div>
      </section>

      <section className="lp-close lp-wrap">
        <h2 className="lp-serif">What’s your<br />backstory?</h2>
        <button className="lp-btn" onClick={onStart}>Start mine →</button>
      </section>

      <footer className="lp-foot lp-wrap">
        <Wordmark height={18} />
        <span>A DIB Works product · © 2026 LVT8 Technical LLC</span>
      </footer>
    </div>
  );
}
