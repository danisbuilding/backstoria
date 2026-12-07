import React, { useEffect } from 'react';

export const openFullScreen = () => window.dispatchEvent(new Event('bs:fullscreen'));

const ExpandIcon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />
  </svg>
);

export function FsButton({ text, className = '' }) {
  return (
    <button className={`fs-btn ${text ? 'with-text' : ''} ${className}`} onClick={openFullScreen} aria-label="Full screen" title="Full screen">
      <ExpandIcon size={text ? 15 : 18} />{text && <span>{text}</span>}
    </button>
  );
}

export function FullScreen({ title, label, onClose, children }) {
  useEffect(() => {
    const el = document.documentElement;
    try { el.requestFullscreen && el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); } catch {}
    const onKey = (e) => e.key === 'Escape' && onClose();
    const onFs = () => { if (!document.fullscreenElement) onClose(); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFs);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFs);
      document.body.style.overflow = '';
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);
  return (
    <div className="fs-overlay" role="dialog" aria-modal="true" aria-label={`${title} · ${label}, full screen`}>
      <div className="fs-head">
        <div className="fs-title"><b>{title}</b><span className="mono small muted">{label}</span></div>
        <button className="fs-close" onClick={onClose} aria-label="Exit full screen">
          <svg width="16" height="16" viewBox="0 0 18 18"><path d="M3 3l12 12M15 3L3 15" stroke="#161616" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
      </div>
      <div className="fs-body">{children}</div>
    </div>
  );
}
