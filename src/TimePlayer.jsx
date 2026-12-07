import React, { useEffect, useState } from 'react';
import { track } from './api.js';

const SPEED = 2.4; // years per second

// t === null means "show everything" (the normal, finished state)
export const RATES = [0.5, 1, 2, 4];
export function useTimePlayback(t0, t1, speed = SPEED) {
  const [t, setT] = useState(null);
  const [rate, setRate] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [played, setPlayed] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!playing) return;
    let raf, prev = performance.now();
    const step = (now) => {
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      setT((cur) => {
        const nt = (cur == null ? t0 : cur) + dt * speed * rate;
        if (nt >= t1) { setPlaying(false); setOpen(false); return null; }
        return nt;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, t0, t1, speed, rate]);
  const toggle = () => {
    if (playing) { setPlaying(false); return; }
    if (t == null) setT(t0);
    setPlayed(true);
    setPlaying(true);
  };
  const start = () => { setOpen(true); setPlayed(true); setT(t0); setPlaying(true); };
  const close = () => { setPlaying(false); setT(null); setOpen(false); };
  const scrub = (v) => { setPlaying(false); setT(v >= t1 - 1 / 24 ? null : v); };
  const nextRate = () => setRate((r) => RATES[(RATES.indexOf(r) + 1) % RATES.length]);
  return { t, playing, toggle, scrub, played, rate, nextRate, open, start, close };
}

const PlayIcon = () => <svg width="13" height="15" viewBox="0 0 14 16"><path d="M2 1.5v13l11-6.5z" fill="#fff" /></svg>;
const PauseIcon = () => <svg width="13" height="15" viewBox="0 0 14 16"><rect x="1" y="1" width="4" height="14" rx="1" fill="#fff" /><rect x="9" y="1" width="4" height="14" rx="1" fill="#fff" /></svg>;
const ReplayIcon = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4v4.5h4.5" /></svg>;

export function TimePlayer({ t0, t1, pb, label, tag, cta = 'Watch timeline' }) {
  if (!pb.open) return <PlayLink onClick={() => { track('playback_started', tag); pb.start(); }} text={cta} />;
  const cur = pb.t == null ? t1 : pb.t;
  const pct = ((cur - t0) / (t1 - t0)) * 100;
  const fresh = pb.t == null && !pb.playing;
  return (
    <div className="tplayer">
      <button className="tp-btn" onClick={pb.toggle} aria-label={pb.playing ? 'Pause' : fresh ? 'Play from the start' : 'Play'}>
        {pb.playing ? <PauseIcon /> : fresh ? <ReplayIcon /> : <PlayIcon />}
      </button>
      <div className="tp-track">
        <div className="tp-fill" style={{ width: `${pct}%` }} />
        <div className="tp-head" style={{ left: `${pct}%` }} />
        <input type="range" min={t0} max={t1} step={1 / 24} value={cur} onChange={(e) => pb.scrub(+e.target.value)} aria-label="Year" />
      </div>
      <span className="tp-year mono">{label ? label(cur, pb.t == null) : Math.floor(cur)}</span>
      <SpeedChip rate={pb.rate} onClick={pb.nextRate} />
      <CloseBtn onClick={pb.close} />
    </div>
  );
}

export const fmtRate = (r) => (r === 0.5 ? '½×' : `${r}×`);
export function SpeedChip({ rate, onClick }) {
  return <button className="tp-rate mono" onClick={onClick} aria-label={`Speed ${rate} times. Tap to change`}>{fmtRate(rate)}</button>;
}

// keep the growing edge of a long view on screen while it plays
export function useFollow(t, playing) {
  useEffect(() => {
    if (!playing || t == null) return;
    const all = document.querySelectorAll('section.view [data-frontier]');
    const el = all[all.length - 1];
    if (!el) return;
    const box = el.closest('.fs-body');
    const r = el.getBoundingClientRect();
    const top = box ? box.getBoundingClientRect().top : 0, vh = box ? box.clientHeight : window.innerHeight;
    const by = (dy) => (box ? box.scrollBy(0, dy) : window.scrollBy(0, dy));
    const y0 = r.top - top, y1 = r.bottom - top;
    if (y1 > vh * 0.72) by(y1 - vh * 0.62);
    else if (y0 < (box ? 70 : 190)) by(y0 - vh * 0.45);
  }, [t, playing]);
}

export function PlayLink({ onClick, text }) {
  return (
    <button className="play-link" onClick={onClick}>
      <svg width="10" height="11" viewBox="0 0 14 16" aria-hidden="true"><path d="M2 1.5v13l11-6.5z" fill="currentColor" /></svg>{text}
    </button>
  );
}
export function CloseBtn({ onClick }) {
  return <button className="tp-close" onClick={onClick} aria-label="Hide player"><svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg></button>;
}
