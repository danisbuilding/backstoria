import React, { useEffect, useRef, useState } from 'react';

const INK = '#161616';
const PATHS = {
  back: (c, sw) => <path d="M14 5l-7 7 7 7" fill="none" stroke={c} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />,
  share: (c, sw) => <path d="M12 4v11M7.5 8.5L12 4l4.5 4.5M5 13v6h14v-6" fill="none" stroke={c} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />,
  more: (c) => <><circle cx="5" cy="12" r="1.7" fill={c} /><circle cx="12" cy="12" r="1.7" fill={c} /><circle cx="19" cy="12" r="1.7" fill={c} /></>,
  mine: (c, sw) => <><circle cx="12" cy="8" r="3.5" fill="none" stroke={c} strokeWidth={sw} /><path d="M5 20c1-4 4-6 7-6s6 2 7 6" fill="none" stroke={c} strokeWidth={sw} strokeLinecap="round" /></>,
  people: (c, sw) => <><circle cx="9" cy="8.5" r="3" fill="none" stroke={c} strokeWidth={sw} /><circle cx="16.5" cy="9.5" r="2.4" fill="none" stroke={c} strokeWidth={sw} /><path d="M3.5 19c.8-3.4 3-5 5.5-5s4.7 1.6 5.5 5M15 14.2c2.4 0 4.3 1.4 5 4.8" fill="none" stroke={c} strokeWidth={sw} strokeLinecap="round" /></>,
  compare: (c, sw) => <path d="M4 8h12M4 16h16M4 8l3-3M4 8l3 3M20 16l-3-3M20 16l-3 3" fill="none" stroke={c} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />,
  strata: (c) => <><rect x="3" y="6" width="7" height="12" rx="1.5" fill={c} /><rect x="11.5" y="6" width="4" height="12" rx="1.5" fill={c} opacity=".55" /><rect x="17" y="6" width="4" height="12" rx="1.5" fill={c} opacity=".3" /></>,
  months: (c) => <>{Array.from({ length: 12 }, (_, i) => <rect key={i} x={4 + (i % 4) * 4.4} y={5 + Math.floor(i / 4) * 4.6} width="3.2" height="3.2" rx=".7" fill={c} />)}</>,
  places: (c) => <><rect x="3" y="5" width="11" height="3.2" rx="1.2" fill={c} /><rect x="8" y="10.4" width="13" height="3.2" rx="1.2" fill={c} opacity=".6" /><rect x="5" y="15.8" width="7" height="3.2" rx="1.2" fill={c} opacity=".35" /></>,
  river: (c) => <path d="M12 3c-6 3 6 6 0 9s6 6 0 9" fill="none" stroke={c} strokeWidth="2.6" strokeLinecap="round" />,
  spiral: (c) => <path d="M12 12m0-1.5a1.5 1.5 0 1 1-1.5 1.5a3.5 3.5 0 0 1 3.5-3.5a5 5 0 0 1 5 5a7 7 0 0 1-7 7a8 8 0 0 1-8-8" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" />,
  map: (c) => <g fill="none" stroke={c} strokeWidth="1.8"><circle cx="12" cy="12" r="8" /><ellipse cx="12" cy="12" rx="3.6" ry="8" /><path d="M4.5 9.5h15M4.5 14.5h15" /></g>,
  ring: (c) => <circle cx="12" cy="12" r="7" fill="none" stroke={c} strokeWidth="3.4" strokeDasharray="30 4 9 4" />,
};
export const Icon = ({ name, size = 22, color = INK, sw = 1.8 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{PATHS[name](color, sw)}</svg>
);

export const IconBtn = ({ name, label, onClick }) => (
  <button className="iconbtn" aria-label={label} title={label} onClick={onClick}><Icon name={name} /></button>
);

// ---------- back navigation ----------
export const canGoBack = () => ((window.history.state && window.history.state.i) || 0) > 0;
export const goBack = (fallback, go) => { if (canGoBack()) window.history.back(); else go(fallback); };

// ---------- top bar with shrinking title ----------
export function TopBar({ back, title, titleVisible, left, right }) {
  return (
    <div className="topbar">
      <div className="tb-left">
        {back ? (
          <button className="backbtn" onClick={back.onClick} aria-label={`Back to ${back.label}`}><Icon name="back" />{back.label}</button>
        ) : left}
      </div>
      <div className={`tb-title ${titleVisible ? 'on' : ''}`} aria-hidden={!titleVisible}>{title}</div>
      <div className="tb-right">{right}</div>
    </div>
  );
}

export function TitleBlock({ title, sub, onHidden }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current || !onHidden) return;
    const io = new IntersectionObserver(([e]) => onHidden(!e.isIntersecting), { rootMargin: '-60px 0px 0px 0px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return (
    <div className="titleblock" ref={ref}>
      <h1>{title}</h1>
      {sub && <div className="sub">{sub}</div>}
    </div>
  );
}

// ---------- view switcher (icons, all visible) ----------
export function ViewSwitcher({ views, value, onChange }) {
  const cur = views.find((v) => v[0] === value);
  const row = useRef(null);
  const [edge, setEdge] = useState({ l: false, r: false });
  const measure = () => {
    const el = row.current; if (!el) return;
    setEdge({ l: el.scrollLeft > 4, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };
  useEffect(() => {
    const el = row.current; if (!el) return;
    const on = el.querySelector('button.on');
    if (on && (on.offsetLeft + on.offsetWidth > el.scrollLeft + el.clientWidth || on.offsetLeft < el.scrollLeft)) el.scrollTo({ left: on.offsetLeft - 3, behavior: 'smooth' });
    measure();
    const ro = new ResizeObserver(measure); ro.observe(el);
    return () => ro.disconnect();
  }, [value]);
  const nudge = (dir) => row.current && row.current.scrollBy({ left: dir * row.current.clientWidth * 0.6, behavior: 'smooth' });
  return (
    <div className="vswitch">
      <div className={`vs-wrap${edge.l ? ' fade-l' : ''}${edge.r ? ' fade-r' : ''}`}>
        <div className="vs-row" role="tablist" aria-label="Views" ref={row} onScroll={measure}>
          {views.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={value === k} aria-label={l} title={l} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>
              <Icon name={k} size={20} color={value === k ? INK : 'rgba(22,22,22,.5)'} />
            </button>
          ))}
        </div>
        {edge.l && <button className="vs-more l" aria-label="More views" onClick={() => nudge(-1)}><Icon name="back" size={16} /></button>}
        {edge.r && <button className="vs-more r" aria-label="More views" onClick={() => nudge(1)}><span style={{ display: 'inline-flex', transform: 'scaleX(-1)' }}><Icon name="back" size={16} /></span></button>}
      </div>
      <div className="vs-label">{cur ? cur[1] : ''}</div>
    </div>
  );
}

// ---------- bottom tabs ----------
export function BottomNav({ active, onMine, onPeople, onCompare }) {
  const item = (key, label, icon, fn) => (
    <button className={active === key ? 'on' : ''} onClick={fn} aria-current={active === key ? 'page' : undefined}>
      <Icon name={icon} size={24} color={active === key ? INK : 'rgba(22,22,22,.55)'} />
      <span>{label}</span>
    </button>
  );
  return (
    <nav className="bottomnav" aria-label="Main">
      <div className="bn-in">
        {item('mine', 'Mine', 'mine', onMine)}
        {item('people', 'People', 'people', onPeople)}
        {item('compare', 'Compare', 'compare', onCompare)}
      </div>
    </nav>
  );
}

export function Menu({ items, onClose }) {
  useEffect(() => {
    const f = () => onClose();
    setTimeout(() => window.addEventListener('click', f), 0);
    return () => window.removeEventListener('click', f);
  }, [onClose]);
  return (
    <div className="menu" role="menu">
      {items.filter(Boolean).map(([label, fn, danger]) => <button key={label} role="menuitem" className={danger ? 'danger' : ''} onClick={fn}>{label}</button>)}
    </div>
  );
}
