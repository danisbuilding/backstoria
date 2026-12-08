import React, { useEffect, useMemo, useState, useCallback, Suspense, lazy } from 'react';
const MapView = lazy(() => import('./MapView.jsx'));
import { TimePlayer, useTimePlayback, useFollow } from './TimePlayer.jsx';
import { FullScreen, FsButton } from './FullScreen.jsx';
import { asOfData, PALETTES, PALETTE_KEYS, typeLabel, newTimeline, normalizeShare, placeSpans, uid, fmtYm, fmtRange, byStart, nextStart, yearNum, ymToNum, nowNum, placeKey, overlaps, fmtYear } from './lib.js';
import { ChapterSheet, ChapterFields, DateField, MiniPreview, TypeTiles, TypeIcon, TILES, newDraft, draftError, chapterFrom, applyDraft } from './inputs.jsx';
import { countView, setPending, getPending, sb, SITE, localTimelines, findLocal, createLocal, upsertLocal, removeLocal, track, sendCode, verifyCode, signOut, pushTimeline, syncMine, deleteRemote, getShared, fetchSaved, saveOther, unsaveOther, saveCount } from './api.js';
import { Strata, MiniStrip, Months, Places, River, Spiral, Ring, CompareRows } from './views.jsx';
import { Icon, IconBtn, TopBar, TitleBlock, ViewSwitcher, BottomNav, Menu, goBack, canGoBack } from './ui.jsx';
import Landing from './Landing.jsx';
import { WORDMARK_VIEWBOX, WORDMARK_PATH } from './wordmark.js';

// ---------- tiny router ----------
const parse = () => {
  const p = window.location.pathname.replace(/\/+$/, '') || '/';
  const q = new URLSearchParams(window.location.search);
  let m;
  if ((m = p.match(/^\/s\/([a-z0-9-]+)$/))) return { name: 'shared', slug: m[1], view: q.get('v') || 'strata' };
  if ((m = p.match(/^\/t\/([a-z0-9]+)$/))) return { name: 'edit', lid: m[1], view: q.get('v') || 'strata' };
  if (p === '/compare') return { name: 'compare', ids: (q.get('p') || '').split(',').filter(Boolean) };
  if (p === '/new') return { name: 'new', mine: q.get('mine') !== '0', then: q.get('then') };
  return { name: 'home' };
};
export const go = (path) => { window.history.pushState({ i: ((window.history.state && window.history.state.i) || 0) + 1 }, '', path); window.dispatchEvent(new PopStateEvent('popstate')); window.scrollTo(0, 0); };

const Logo = () => (
  <a href="/" className="logo" onClick={(e) => { e.preventDefault(); go('/'); }}>
    <svg width="22" height="22" viewBox="-0.5 4 92 92" aria-hidden="true"><defs><clipPath id="bs-logo-clip"><path d="M14 8 H50 A21 21 0 0 1 50 50 H56 A21 21 0 0 1 56 92 H14 Z" /></clipPath></defs><g clipPath="url(#bs-logo-clip)"><rect x="0" y="8" width="100" height="26" fill="#22303A" /><rect x="0" y="38" width="100" height="24" fill="#7E9C8E" /><rect x="0" y="66" width="100" height="26" fill="#E3B458" /></g></svg>
    <span className="logo-word"><svg height="19" width="74" viewBox={WORDMARK_VIEWBOX} role="img" aria-label="Backstoria"><path d={WORDMARK_PATH} fill="currentColor" /></svg></span>
  </a>
);

function Sheet({ title, onClose, children }) {
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head"><h2>{title}</h2><button className="link" onClick={onClose}>Close</button></div>
        {children}
      </div>
    </div>
  );
}

// ---------- login ----------
function Login({ onClose, onDone, reason }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState('email');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    const { error } = await sendCode(email.trim());
    setBusy(false);
    if (error) setErr(error.message); else setStep('code');
  };
  const verify = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    const { data, error } = await verifyCode(email.trim(), code.trim());
    setBusy(false);
    if (error) setErr('That code didn’t work. Try again or resend.'); else onDone && onDone(data.session);
  };
  return (
    <Sheet title={step === 'email' ? 'Save' : 'Check your email'} onClose={onClose}>
      {step === 'email' ? (
        <form onSubmit={send} className="stack">
          {reason && <p className="muted">{reason}</p>}
          <label className="field"><span>Email</span><input type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" /></label>
          <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send sign-in link'}</button>
          <p className="muted small">No password. We email you a sign-in link.</p>
        </form>
      ) : (
        <form onSubmit={verify} className="stack">
          <p>We sent a sign-in link to <b>{email}</b>.</p>
          <p className="muted">Open it on this device, in this browser. You’ll come right back here, saved.</p>
          <details>
            <summary className="muted small">Got a 6-digit code instead?</summary>
            <div className="stack" style={{ marginTop: 10 }}>
              <label className="field"><span>Code</span><input inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className="code-input" /></label>
              <button className="btn" disabled={busy || code.length < 6}>{busy ? 'Checking…' : 'Save'}</button>
            </div>
          </details>
          <button type="button" className="link" onClick={() => setStep('email')}>Change email · Resend</button>
        </form>
      )}
      {err && <p className="error">{err}</p>}
    </Sheet>
  );
}

// ---------- palette picker ----------
function PalettePicker({ value, onPick }) {
  return (
    <div className="pal-grid">
      {PALETTE_KEYS.map((k) => {
        const c = PALETTES[k].c;
        return (
          <button key={k} className={`pal ${value === k ? 'on' : ''}`} onClick={() => onPick(k)} aria-pressed={value === k}>
            <span className="pal-name">{PALETTES[k].name}</span>
            <span className="pal-bar">{[[8, 0], [4, 1], [6, 4], [5, 2], [6, 5], [8, 3]].map(([f, i], j) => <i key={j} style={{ flex: f, background: c[i] }} />)}</span>
          </button>
        );
      })}
    </div>
  );
}

// ---------- start flow: who → born where → "And then…" loop (concept A) → look ----------
function Start({ route, onCreated }) {
  const [step, setStep] = useState('who'); // who | born | then | detail | look
  const [mine, setMine] = useState(route.mine !== false);
  const [name, setName] = useState('');
  const [birth, setBirth] = useState('');
  const [place, setPlace] = useState('');
  const [t, setT] = useState(null);
  const [draft, setDraft] = useState(null);
  const [tried, setTried] = useState(false);
  const first = name.trim().split(' ')[0] || 'them';
  const data = t && t.data;
  const top = () => window.scrollTo(0, 0);
  const goStep = (s) => { setStep(s); top(); };
  const createTimeline = (e) => {
    e.preventDefault();
    const d = newTimeline({ name: name.trim(), birth, palette: 'earth', mine });
    d.chapters = [{ id: uid(), type: 'place', title: place.trim(), start: birth, note: '' }];
    setT(createLocal(d));
    track('timeline_started');
    goStep('then');
  };
  const pick = (type) => { setDraft(newDraft(type, nextStart(data))); setTried(false); goStep('detail'); };
  const err = draft && draftError(draft, data);
  const save = (then) => {
    if (err) { setTried(true); return; }
    const ch = chapterFrom(draft, data.birth);
    setT(upsertLocal({ ...t, data: applyDraft(data, ch) }));
    track('chapter_added', ch.type);
    goStep(then);
  };
  const setPalette = (k) => setT(upsertLocal({ ...t, data: { ...data, palette: k } }));
  const latest = data && [...data.chapters].filter((c) => c.type !== 'moment').sort((a, b) => ymToNum(b.start) - ymToNum(a.start))[0];
  const n = data ? data.chapters.length + 1 : 1;
  const back = step === 'who' ? () => goBack('/', go) : step === 'born' ? () => goStep('who') : step === 'detail' ? () => goStep('then') : step === 'look' ? () => goStep('then') : null;
  const done = data ? <button className="link" onClick={() => onCreated(t)}>Done</button> : null;
  return (
    <main className="narrow start">
      <TopBar back={back ? { label: 'Back', onClick: back } : null} left={<Logo />} right={step === 'then' || step === 'look' ? done : null} />

      {step === 'who' && (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (name.trim() && birth) goStep('born'); }}>
          <h1>Whose backstory?</h1>
          <div className="radios">
            <button type="button" className={`radio ${mine ? 'on' : ''}`} onClick={() => setMine(true)}><i />Mine<small>Your own life</small></button>
            <button type="button" className={`radio ${!mine ? 'on' : ''}`} onClick={() => setMine(false)}><i />Someone else’s<small>Write one for a friend</small></button>
          </div>
          <label className="field"><span>{mine ? 'Your name' : 'Their name'}</span><input required value={name} onChange={(e) => setName(e.target.value)} autoFocus /></label>
          <DateField label="Born" value={birth} onChange={setBirth} minYear={1900} showAge={false} help={!mine ? 'Month is optional' : null} />
          <button className="btn" disabled={!name.trim() || !birth}>Next</button>
          <p className="muted small center">No account needed to start</p>
        </form>
      )}

      {step === 'born' && (
        <form className="stack" onSubmit={createTimeline}>
          <span className="step-k">CHAPTER 1 · {yearNum(birth)}</span>
          <h1 className="big-q">{mine ? 'Where were you born?' : `Where was ${first} born?`}</h1>
          <label className="field"><span>Place</span><input required value={place} onChange={(e) => setPlace(e.target.value)} placeholder="City, Country" autoFocus enterKeyHint="next" /></label>
          <p className="muted small">City is enough, no street addresses. It fills the line until the next move.</p>
          <button className="btn" disabled={!place.trim()}>Next</button>
        </form>
      )}

      {step === 'then' && data && (
        <div className="stack">
          <MiniPreview data={data} />
          <span className="step-k">CHAPTER {n}</span>
          <h1 className="big-q">And then…</h1>
          <p className="lead-q">After {latest ? latest.title.split(',')[0] : 'that'}, what changed?</p>
          <TypeTiles big value={null} onPick={pick} />
          <button className="btn ghost" onClick={() => goStep('look')}>That’s all for now</button>
          <p className="muted small center">Add more anytime from your timeline.</p>
        </div>
      )}

      {step === 'detail' && draft && (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); save('then'); }} onKeyDown={(e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault(); }}>
          <MiniPreview data={data} draft={draft} />
          <div className="type-row">
            <span className="chip-type"><TypeIcon type={draft.type} size={20} />{TILES.find((x) => x.id === draft.type).big}</span>
            <button type="button" className="link" onClick={() => goStep('then')}>Change</button>
          </div>
          <ChapterFields data={data} draft={draft} set={(p) => setDraft((d) => ({ ...d, ...p }))} autoFocus />
          {tried && err && <p className="error">{err}</p>}
          <button className="btn">Save · and then…</button>
          <button type="button" className="btn ghost" onClick={() => save('look')}>Save and finish</button>
        </form>
      )}

      {step === 'look' && data && (
        <div className="stack">
          <h1>Pick a look</h1>
          <MiniPreview data={data} />
          <PalettePicker value={data.palette} onPick={setPalette} />
          <p className="muted small">Change it anytime from the ⋯ menu.</p>
          <button className="btn" onClick={() => onCreated(t)}>See {mine ? 'your' : `${first}’s`} timeline</button>
        </div>
      )}
    </main>
  );
}

// ---------- share sheet ----------
function ShareSheet({ t, user, onUpdate, onClose, onLogin, view }) {
  const [count, setCount] = useState(0);
  const [linkView, setLinkView] = useState(view || 'strata');
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');
  const [tries, setTries] = useState(0);
  useEffect(() => { track('share_opened'); }, []);
  useEffect(() => { if (t.rid) saveCount(t.rid).then(setCount); }, [t.rid]);
  useEffect(() => {
    if (!user || t.rid || !t.data.mine) return;
    setErr('');
    pushTimeline(t, user.id).then((nt) => nt && nt.rid && onUpdate(nt)).catch((e) => setErr(e.message || 'Could not save. Try again.'));
  }, [user, t.rid, tries]);
  if (!t.data.mine) {
    return (
      <Sheet title="Share" onClose={onClose}>
        <div className="stack">
          <p>Links are off for timelines you write about someone else.</p>
          <p className="muted">{t.data.name.split(' ')[0]} hasn’t seen or agreed to what’s on it. You can still keep it here and compare it with yours.</p>
          <button className="btn ghost" onClick={onClose}>OK</button>
        </div>
      </Sheet>
    );
  }
  if (!user) {
    return (
      <Sheet title="Share" onClose={onClose}>
        <div className="stack"><p className="muted">Save first to get a link. Takes 20 seconds.</p><button className="btn" onClick={onLogin}>Save</button></div>
      </Sheet>
    );
  }
  if (!t.rid) {
    return (
      <Sheet title="Share" onClose={onClose}>
        <div className="stack">
          {err ? <><p className="error">{err}</p><button className="btn" onClick={() => setTries(tries + 1)}>Try again</button></> : <p className="muted">Making your link…</p>}
        </div>
      </Sheet>
    );
  }
  const url = `${SITE}/s/${t.slug}${linkView !== 'strata' ? `?v=${linkView}` : ''}`;
  const share = normalizeShare(t.data.share);
  const setShare = (s) => onUpdate({ ...t, data: { ...t.data, share: { ...share, ...s } } });
  const toggleType = (ty) => setShare({ hiddenTypes: share.hiddenTypes.includes(ty) ? share.hiddenTypes.filter((x) => x !== ty) : [...share.hiddenTypes, ty] });
  const copy = async () => { track('link_copied'); try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {} };
  const send = async () => { if (navigator.share) { track('link_copied', 'native'); try { await navigator.share({ title: `${t.data.name} · Backstoria`, url }); } catch {} } else copy(); };
  return (
    <Sheet title="Share" onClose={onClose}>
      <div className="stack">
        <div className="copy-row"><input readOnly value={t.isShared === false ? 'Link off' : url} aria-label="Share link" className="mono" /><button className="btn sm" onClick={copy} disabled={t.isShared === false}>{copied ? 'Copied' : 'Copy'}</button></div>
        <div className="field"><span>Opens on</span><ViewSwitcher views={VIEWS} value={linkView} onChange={setLinkView} /></div>
        <button className="btn" onClick={send} disabled={t.isShared === false}>Send…</button>
        <div className="toggles">
          <Toggle label="Link on" on={t.isShared !== false} onChange={(v) => onUpdate({ ...t, isShared: v })} />
          <Toggle label="Show notes" on={share.showNotes !== false} onChange={(v) => setShare({ showNotes: v })} />
          {[['job', 'jobs'], ['school', 'schools'], ['relationship', 'relationships'], ['moment', 'moments'], ['other', 'other chapters']].map(([ty, lbl]) => <Toggle key={ty} label={`Show ${lbl}`} on={!share.hiddenTypes.includes(ty)} onChange={() => toggleType(ty)} />)}
        </div>
        <p className="muted small">Shared links show birth year only. Schools, relationships and moments are off unless you turn them on.</p>
        <p className="muted small">Saved by {count} {count === 1 ? 'person' : 'people'}</p>
      </div>
    </Sheet>
  );
}
const Toggle = ({ label, on, onChange }) => (
  <button className="toggle" role="switch" aria-checked={on} onClick={() => onChange(!on)}><span>{label}</span><i className={on ? 'on' : ''} /></button>
);

// ---------- timeline screen ----------
const VIEWS = [['strata', 'Strata'], ['months', 'Months'], ['places', 'Places'], ['river', 'River'], ['spiral', 'Spiral'], ['ring', 'Ring'], ['map', 'Map']];
const MAP_COLORS = ['#B9502F', '#4F6B7A', '#E3B458', '#7E9C8E', '#8C5A3C', '#22303A'];
const MAX_COMPARE = 4;
const mapColor = (data) => (PALETTES[data.palette || 'earth'] || PALETTES.earth).c[0];
const MapLoading = () => <p className="muted small">Loading map…</p>;

function TimelineScreen({ data, editable, view, setView, onChange, header, footer }) {
  const [sel, setSel] = useState(null);
  const [editing, setEditing] = useState(null);
  const chapters = data.chapters || [];
  const selCh = chapters.find((c) => c.id === sel) || placeSpans(data).find((c) => c.id === sel);
  const spanOf = (id) => placeSpans(data).find((c) => c.id === id) || chapters.find((c) => c.id === id);
  const saveCh = (ch, color, keepOpen) => {
    let next = { ...data };
    if (ch.type === 'place' && color !== undefined) {
      const ov = { ...(data.colorOverrides || {}) };
      const k = placeKey(ch.title);
      if (color === 'auto') delete ov[k]; else ov[k] = color;
      next.colorOverrides = ov;
    }
    const exists = chapters.some((c) => c.id === ch.id);
    next.chapters = exists ? chapters.map((c) => (c.id === ch.id ? ch : c)) : [...chapters, ch];
    if (!exists) track('chapter_added', ch.type);
    onChange(next); if (!keepOpen) setEditing(null); setSel(ch.id);
  };
  const delCh = (id) => { onChange({ ...data, chapters: chapters.filter((c) => c.id !== id) }); setEditing(null); setSel(null); };
  const move = (id, ym) => onChange({ ...data, chapters: chapters.map((c) => (c.id === id ? { ...c, start: ym } : c)) });
  const open = (id) => { setSel(id); if (editable) setEditing(spanOf(id)); };
  const pt0 = ymToNum(data.birth), pt1 = nowNum();
  const pb = useTimePlayback(pt0, pt1);
  const d = useMemo(() => asOfData(data, pb.t), [data, pb.t == null ? null : Math.round(pb.t * 24)]);
  useFollow(d.asOf, pb.playing);
  const [fs, setFs] = useState(false);
  useEffect(() => { const on = () => { setFs(true); track('fullscreen_opened', view); }; window.addEventListener('bs:fullscreen', on); return () => window.removeEventListener('bs:fullscreen', on); }, [view]);
  const viewLabel = (VIEWS.find(([k]) => k === view) || [])[1] || '';
  const renderView = () => (
    <>
      {view === 'strata' && <Strata data={d} editable={editable && pb.t == null && !fs} selected={sel} onSelect={open} onMove={move} />}
      {view === 'months' && <Months data={d} onSelect={open} />}
      {view === 'places' && <Places data={d} onSelect={open} />}
      {view === 'river' && <River data={d} onSelect={open} />}
      {view === 'spiral' && <Spiral data={d} />}
      {view === 'ring' && <Ring data={d} />}
      {view === 'map' && <Suspense fallback={<MapLoading />}><MapView people={[{ label: data.name, color: mapColor(data), data }]} editable={editable} onGeo={editable && onChange ? (g) => onChange({ ...data, geo: { ...(data.geo || {}), ...g } }) : undefined} /></Suspense>}
    </>
  );
  return (
    <>
      {header}
      <ViewSwitcher views={VIEWS} value={view} onChange={(k) => { setView(k); track('view_opened', k); }} />
      {view !== 'map' && <TimePlayer tag={view} t0={pt0} t1={pt1} pb={pb} label={(v, full) => (full ? 'now' : Math.floor(v))} />}
      <section className="view">
        {!fs && renderView()}
      </section>
      {fs && (
        <FullScreen title={data.name} label={viewLabel} onClose={() => setFs(false)}>
          {view !== 'map' && <TimePlayer tag={view} t0={pt0} t1={pt1} pb={pb} label={(v, full) => (full ? 'now' : Math.floor(v))} />}
          <section className="view">{renderView()}</section>
        </FullScreen>
      )}
      {!editable && selCh && (
        <div className="note-card"><div className="note-head"><b>{selCh.title}</b><span className="mono small">{fmtRange(selCh)}</span></div>{selCh.note && <p>{selCh.note}</p>}</div>
      )}
      {editable && view === 'strata' && (
        <div className="list editable">
          {[...chapters].sort(byStart).map((c) => {
            const s = spanOf(c.id);
            return (
              <button key={c.id} className="list-row" onClick={() => setEditing(s)}>
                <TypeIcon type={c.type} size={20} /><span className="grow">{c.title}</span><span className="mono small">{fmtRange(s)}</span>
              </button>
            );
          })}
        </div>
      )}
      {footer}
      {editable && <button className="fab" aria-label="Add chapter" onClick={() => setEditing({ type: 'place', start: nextStart(data) })}>+</button>}
      {editing && <ChapterSheet data={data} chapter={editing} onSave={saveCh} onDelete={delCh} onClose={() => setEditing(null)} />}
    </>
  );
}

// An edit link (/t/…) opened where that timeline isn't: another device, another
// person, or before logging in.
function EditLinkMissing({ user, onNeedLogin }) {
  return (
    <main className="narrow missing">
      <h1>This is a private edit link</h1>
      {user ? (
        <p>It isn't in your account. It may have been made on another device before it was saved. Open it there and tap Share for a link that works anywhere.</p>
      ) : (
        <p>Edit links only open for the person who made the timeline. If it's yours, log in to open it here. If someone sent it to you, ask them for their share link.</p>
      )}
      <div className="missing-actions">
        {!user && <button className="btn" onClick={() => onNeedLogin('Log in to open your timeline on this device.')}>Log in</button>}
        <button className={user ? 'btn' : 'btn ghost'} onClick={() => go('/')}>Home</button>
      </div>
    </main>
  );
}

function EditScreen({ route, user, onNeedLogin, mine }) {
  const [t, setT] = useState(() => findLocal(route.lid));
  const [view, setView] = useState(route.view || 'strata');
  const [sheet, setSheet] = useState(null);
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => { setT(findLocal(route.lid)); }, [route.lid, user, mine]);
  useEffect(() => {
    if (!t || !user || t.rid) return;
    pushTimeline(t, user.id).then((nt) => nt && nt.rid && setT(findLocal(route.lid))).catch(console.warn);
  }, [user, t && t.rid]);
  // debounced push
  useEffect(() => {
    if (!t || !user || !t.rid) return;
    const h = setTimeout(() => pushTimeline(t, user.id).catch(console.warn), 900);
    return () => clearTimeout(h);
  }, [t, user]);
  if (!t) return <EditLinkMissing user={user} onNeedLogin={onNeedLogin} />;
  const update = (next) => setT(upsertLocal(next));
  const onChange = (data) => update({ ...t, data });
  const del = async () => { if (t.rid) await deleteRemote(t.rid); removeLocal(t.lid); go('/'); };
  const status = !user
    ? <>Not saved · <button className="link inline" onClick={() => onNeedLogin('Save to keep it, share it, and open it on other devices.')}>Save</button></>
    : !t.rid ? 'Saving…' : 'Saved';
  const header = (
    <>
      <TopBar
        back={t.data.mine ? null : { label: 'People', onClick: () => goBack('/', go) }}
        left={<Logo />}
        title={t.data.name}
        titleVisible={scrolled}
        right={<>
          <FsButton />
          <IconBtn name="share" label="Share" onClick={() => setSheet('share')} />
          <span className="menu-wrap"><IconBtn name="more" label="More" onClick={(e) => { e.stopPropagation(); setMenu(!menu); }} />
            {menu && <Menu onClose={() => setMenu(false)} items={[
              ['Palette', () => { setSheet('palette'); setMenu(false); }],
              ['Name & birth', () => { setSheet('details'); setMenu(false); }],
              user ? ['Log out', () => { signOut(); setMenu(false); }] : ['Log in', () => { onNeedLogin(); setMenu(false); }],
              ['Delete timeline', () => { setSheet('delete'); setMenu(false); }, true],
            ]} />}
          </span>
        </>}
      />
      <TitleBlock title={t.data.name} sub={<>b. {fmtYm(t.data.birth)}{t.data.mine ? '' : ' · written by you'} · {status}</>} onHidden={setScrolled} />
    </>
  );
  const footer = null;
  return (
    <main>
      <TimelineScreen data={t.data} editable view={view} setView={setView} onChange={onChange} header={header} footer={footer} />
      {sheet === 'share' && <ShareSheet view={view} t={t} user={user} onUpdate={update} onClose={() => setSheet(null)} onLogin={() => { setSheet(null); onNeedLogin('Save to get your link.'); }} />}
      {sheet === 'palette' && <Sheet title="Palette" onClose={() => setSheet(null)}><PalettePicker value={t.data.palette} onPick={(k) => { onChange({ ...t.data, palette: k }); track('palette_changed', k); }} /></Sheet>}
      {sheet === 'details' && <DetailsSheet data={t.data} onSave={(d) => { onChange(d); setSheet(null); }} onClose={() => setSheet(null)} />}
      {sheet === 'delete' && <Sheet title="Delete timeline?" onClose={() => setSheet(null)}><div className="stack"><p className="muted">This removes {t.data.name}’s timeline{t.rid ? ' and its share link' : ''}. It can’t be undone.</p><button className="btn danger" onClick={del}>Delete</button></div></Sheet>}
    </main>
  );
}

function DetailsSheet({ data, onSave, onClose }) {
  const [name, setName] = useState(data.name);
  const [birth, setBirth] = useState(data.birth);
  return (
    <Sheet title="Name & birth" onClose={onClose}>
      <form className="stack" onSubmit={(e) => {
        e.preventDefault();
        const ps = placeSpans(data);
        const chapters = data.chapters.map((c) => (ps[0] && c.id === ps[0].id ? { ...c, start: birth } : c));
        onSave({ ...data, name: name.trim(), birth, chapters });
      }}>
        <label className="field"><span>Name</span><input required value={name} onChange={(e) => setName(e.target.value)} /></label>
        <DateField label="Born" value={birth} onChange={setBirth} minYear={1900} showAge={false} help="Month is optional" />
        <button className="btn" disabled={!name.trim() || !birth}>Done</button>
      </form>
    </Sheet>
  );
}

// ---------- shared view ----------
function SharedScreen({ route, user, mine, saved, onNeedLogin, refreshSaved }) {
  const [item, setItem] = useState(undefined);
  const [view, setViewState] = useState(VIEWS.some(([k]) => k === route.view) ? route.view : 'strata');
  const setView = (k) => { setViewState(k); const u = new URL(window.location.href); if (k === 'strata') u.searchParams.delete('v'); else u.searchParams.set('v', k); window.history.replaceState(window.history.state, '', u.pathname + u.search); };
  const [busy, setBusy] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => { getShared(route.slug).then((d) => setItem(d || null)).catch(() => setItem(null)); }, [route.slug]);
  if (item === undefined) return <main className="narrow"><TopBar back={{ label: 'Back', onClick: () => goBack('/', go) }} /><p className="muted">Loading…</p></main>;
  if (item === null) return <main className="narrow stack"><TopBar back={{ label: 'Back', onClick: () => goBack('/', go) }} /><h1>Link not found</h1><p className="muted">It may have been turned off.</p><button className="btn" onClick={() => go('/')}>Make your own</button></main>;
  const isMine = mine.some((t) => t.rid === item.id);
  const isSaved = saved.some((s) => s.id === item.id);
  const save = async () => {
    if (!user) { setPending({ type: 'save', id: item.id }); return onNeedLogin(`Save ${item.data.name.split(' ')[0]} to your People.`, async () => { await saveOther(item.id); setPending(null); await refreshSaved(); }); }
    setBusy(true); try { await saveOther(item.id); await refreshSaved(); } finally { setBusy(false); }
  };
  const compare = () => {
    track('compare_opened');
    const me = mine.find((t) => t.data.mine) || mine[0];
    if (!me) return go(`/new?then=${encodeURIComponent('/compare?p=s:' + route.slug)}`);
    go(`/compare?p=l:${me.lid},s:${route.slug}`);
  };
  const header = (
    <>
      <TopBar back={canGoBack() ? { label: 'Back', onClick: () => window.history.back() } : null} left={<Logo />} title={item.data.name} titleVisible={scrolled}
        right={<><FsButton />{(isMine || !mine.length) && <span className="tb-sep" />}{isMine ? <button className="link" onClick={() => { const t = mine.find((x) => x.rid === item.id); go(t ? `/t/${t.lid}` : '/'); }}>Edit</button> : !mine.length ? <button className="link" onClick={() => go('/new')}>Make yours</button> : null}</>} />
      <TitleBlock title={item.data.name} sub={`b. ${fmtYm(item.data.birth)} · ${isMine ? 'yours' : 'shared with you'}`} onHidden={setScrolled} />
    </>
  );
  const footer = !isMine && (
    <div className="cta-bar">
      <div className="cta-in">
        <button className="btn" onClick={compare}>Compare with mine</button>
        <button className="btn ghost" onClick={save} disabled={isSaved || busy}>{isSaved ? 'Saved' : 'Save'}</button>
      </div>
    </div>
  );
  return <main><TimelineScreen data={item.data} editable={false} view={view} setView={setView} onChange={() => {}} header={header} footer={footer} /></main>;
}

// ---------- compare ----------
function CompareScreen({ route, mine, saved }) {
  const [people, setPeople] = useState(null);
  const [mode, setMode] = useState('real');
  const [cview, setCview] = useState('rows');
  const [hidden, setHidden] = useState([]);
  const [range, setRange] = useState(null);
  const [picking, setPicking] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const hasShared = route.ids.some((x) => x.startsWith('s:'));
  useEffect(() => {
    (async () => {
      const out = [];
      for (const id of route.ids.slice(0, MAX_COMPARE)) {
        if (id.startsWith('l:')) { const t = mine.find((x) => x.lid === id.slice(2)); if (t) out.push({ id, label: t.data.mine ? 'You' : t.data.name.split(' ')[0], data: t.data }); }
        else if (id.startsWith('s:')) {
          const s = saved.find((x) => x.slug === id.slice(2)) || (await getShared(id.slice(2)).catch(() => null));
          if (s) out.push({ id, label: s.data.name.split(' ')[0], data: s.data });
        }
      }
      setPeople(out);
      if (out.length < 2) setPicking(true);
      else track('compare_viewed', out.length);
    })();
  }, [route.ids.join(','), mine.length, saved.length]);
  const full = useMemo(() => {
    if (!people || !people.length) return [0, 1];
    if (mode === 'age') return [0, Math.max(...people.map((p) => nowNum() - ymToNum(p.data.birth)))];
    return [Math.min(...people.map((p) => ymToNum(p.data.birth))), nowNum()];
  }, [people, mode]);
  useEffect(() => setRange(full), [full[0], full[1]]);
  const pb = useTimePlayback(full[0], full[1]);
  const [fs, setFs] = useState(false);
  useEffect(() => { const on = () => { setFs(true); track('fullscreen_opened', 'compare'); }; window.addEventListener('bs:fullscreen', on); return () => window.removeEventListener('bs:fullscreen', on); }, []);
  if (!people || !range) return <main className="narrow"><TopBar left={<Logo />} /><p className="muted">Loading…</p></main>;
  const all = people.map((p, i) => ({ ...p, color: MAP_COLORS[i % MAP_COLORS.length] }));
  const shown = all.filter((p) => !hidden.includes(p.id));
  const toggleShown = (id) => setHidden((h) => (h.includes(id) ? h.filter((x) => x !== id) : shown.length > 1 ? [...h, id] : h));
  const ov = overlaps(shown).sort((a, b) => (b.who.length === shown.length) - (a.who.length === shown.length) || a.from - b.from);
  const pal = PALETTES[(people[0] && people[0].data.palette) || 'earth'].c;
  const sharedColors = {};
  [...new Set(ov.map((o) => o.key))].forEach((k, i) => (sharedColors[k] = [pal[0], pal[2], pal[1], pal[4] || pal[3], pal[5] || pal[3], pal[3]][i % 6]));
  const [lo, hi] = range;
  const toggleId = (id) => {
    if (!route.ids.includes(id) && route.ids.length >= MAX_COMPARE) return;
    const ids = route.ids.includes(id) ? route.ids.filter((x) => x !== id) : [...route.ids, id];
    go(`/compare?p=${ids.join(',')}`);
  };
  const candidates = [...mine.map((t) => ({ id: `l:${t.lid}`, name: t.data.mine ? `You (${t.data.name})` : t.data.name, data: t.data })), ...saved.map((s) => ({ id: `s:${s.slug}`, name: s.data.name, data: s.data }))];
  const ageAt = 25;
  const renderChips = () => (
    <>
      {all.length > 1 && (
        <div className="who-chips">
          {all.map((p) => (
            <button key={p.id} className={hidden.includes(p.id) ? '' : 'on'} onClick={() => toggleShown(p.id)} aria-pressed={!hidden.includes(p.id)}>
              <i style={{ background: p.color }} />{p.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
  const renderBody = () => (
    <>
          {cview === 'map' ? (
            <Suspense fallback={<MapLoading />}><MapView people={shown} mode={mode} /></Suspense>
          ) : (
            <>
              <TimePlayer tag="compare" t0={full[0]} t1={full[1]} pb={pb} label={(v, end) => (mode === 'age' ? `age ${Math.floor(v)}` : end ? 'now' : Math.floor(v))} />
              <CompareRows people={pb.t == null ? shown : shown.map((p) => ({ ...p, data: asOfData(p.data, mode === 'age' ? ymToNum(p.data.birth) + pb.t : pb.t) }))} mode={mode} range={range} sharedColors={sharedColors} />
            </>
          )}
    </>
  );
  return (
    <main>
      <TopBar back={hasShared && canGoBack() ? { label: 'Back', onClick: () => goBack('/', go) } : null} left={<Logo />} title="Compare" titleVisible={scrolled} right={<><FsButton /><IconBtn name="people" label="Choose people" onClick={() => setPicking(true)} /></>} />
      <TitleBlock title="Compare" sub={people.length ? people.map((p) => p.label).join(' + ') : 'Pick who to compare'} onHidden={setScrolled} />
      {renderChips()}
      <div className="seg"><button className={mode === 'real' ? 'on' : ''} onClick={() => setMode('real')}>Real dates</button><button className={mode === 'age' ? 'on' : ''} onClick={() => setMode('age')}>By age</button></div>
      {people.length >= 1 && (
        <>
          <div className="range">
            <input type="range" min={full[0]} max={full[1]} step={1 / 12} value={lo} onChange={(e) => setRange([Math.min(+e.target.value, hi - 1), hi])} aria-label="Range start" />
            <input type="range" min={full[0]} max={full[1]} step={1 / 12} value={hi} onChange={(e) => setRange([lo, Math.max(+e.target.value, lo + 1)])} aria-label="Range end" />
            <div className="range-labels mono small"><span>{mode === 'age' ? `age ${Math.floor(lo)}` : Math.floor(lo)}</span><span>{mode === 'age' ? `age ${Math.floor(hi)}` : fmtYear(hi)}</span></div>
          </div>
          <div className="seg small-seg"><button className={cview === 'rows' ? 'on' : ''} onClick={() => setCview('rows')}>Rows</button><button className={cview === 'map' ? 'on' : ''} onClick={() => { setCview('map'); track('view_opened', 'compare_map'); }}>Map</button></div>
          {!fs && renderBody()}
          {mode === 'real' ? (
            <div className="list">
              <h3 className="label">Overlaps</h3>
              {ov.length === 0 && <p className="muted small">No shared places yet.</p>}
              {ov.map((o, i) => (
                <div key={i} className="list-row static"><span className="ov-dots">{o.who.map((w) => <i key={w} style={{ background: shown[w].color }} />)}</span><span className="grow"><b>{o.label}</b> · {o.who.length === shown.length && shown.length > 2 ? `all ${shown.length}` : o.who.map((w) => shown[w].label).join(' + ')}</span><span className="mono small">{Math.floor(o.from)}–{fmtYear(o.to)}</span></div>
              ))}
            </div>
          ) : (
            <AgeCard people={shown} />
          )}
        </>
      )}
      {fs && (
        <FullScreen title={people.map((p) => p.label).join(' + ')} label={cview === 'map' ? 'Map' : mode === 'age' ? 'By age' : 'Real dates'} onClose={() => setFs(false)}>
          {renderChips()}
          {renderBody()}
        </FullScreen>
      )}
      {picking && (
        <Sheet title="Compare who?" onClose={() => setPicking(false)}>
          <div className="stack">
            {candidates.length === 0 && <p className="muted">Nobody saved yet. Open a friend’s link to compare.</p>}
            <p className="muted small">Up to {MAX_COMPARE} people.</p>
            {candidates.map((c) => {
              const on = route.ids.includes(c.id), full = !on && route.ids.length >= MAX_COMPARE;
              return (
              <button key={c.id} className={`pcard ${on ? 'on' : ''}`} disabled={full} style={full ? { opacity: 0.4 } : undefined} onClick={() => toggleId(c.id)}>
                <span className="pcard-top pcard-pick"><i className="pcard-box" aria-hidden="true">{on && <svg viewBox="0 0 16 16" width="12" height="12"><path d="M3 8.5l3 3 7-7" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>}</i>{c.name}</span><MiniStrip data={c.data} h={16} />
              </button>
              );
            })}
            <button className="btn" disabled={route.ids.length < 2} onClick={() => setPicking(false)}>{route.ids.length < 2 ? `Pick ${2 - route.ids.length} more` : `Compare ${route.ids.length} people`}</button>
          </div>
        </Sheet>
      )}
    </main>
  );
}

function AgeCard({ people }) {
  const max = Math.floor(Math.min(...people.map((p) => nowNum() - ymToNum(p.data.birth))));
  const [age, setAge] = useState(Math.min(25, max));
  return (
    <div className="note-card">
      <div className="note-head"><b>At {age}</b><input type="range" min={0} max={max} value={age} onChange={(e) => setAge(+e.target.value)} aria-label="Age" /></div>
      {people.map((p, i) => {
        const t = ymToNum(p.data.birth) + age + 0.5;
        const c = placeSpans(p.data).find((s) => ymToNum(s.start) <= t && (s.end ? ymToNum(s.end) : nowNum()) > t);
        return <div key={i} className="kv"><span>{p.label}</span><b>{c ? c.title.split(',')[0] : '—'} · {Math.floor(t)}</b></div>;
      })}
    </div>
  );
}

// ---------- home / people ----------
function Home({ mine, saved, user, onNeedLogin, refreshSaved }) {
  if (!mine.length && !saved.length) {
    return (
      <main className="narrow hero">
        <TopBar left={<Logo />} right={!user ? <button className="link" onClick={() => onNeedLogin('Log in to see your saved timelines.')}>Log in</button> : null} />
        <h1>Everyone has a backstory.</h1>
        <p className="lead">Map where you’ve lived, studied and worked. Share one link. Compare lives side by side.</p>
        <button className="btn" onClick={() => go('/new')}>Start mine</button>
        <button className="btn ghost" onClick={() => go('/new?mine=0')}>Write one for a friend</button>
      </main>
    );
  }
  const own = mine.filter((t) => t.data.mine);
  const written = mine.filter((t) => !t.data.mine);
  return (
    <main className="narrow">
      <TopBar left={<Logo />} title="People" titleVisible={false} right={user ? <button className="link" onClick={() => signOut()} title={user.email}>Log out</button> : <button className="link" onClick={() => onNeedLogin()}>Log in</button>} />
      <TitleBlock title="People" sub={user ? user.email : 'Not logged in'} />
      <div className="stack">
        {own.map((t) => <PersonCard key={t.lid} name={own.length > 1 ? t.data.name : 'You'} meta={t.rid ? 'Yours · saved' : 'Yours · not saved yet'} data={t.data} onClick={() => go(`/t/${t.lid}`)} />)}
        {!own.length && <button className="btn ghost" onClick={() => go('/new')}>+ Start yours</button>}
        {saved.map((s) => <PersonCard key={s.id} name={s.data.name} meta={`Shared · updates live`} data={s.data} onClick={() => go(`/s/${s.slug}`)} onRemove={async () => { await unsaveOther(s.id); refreshSaved(); }} />)}
        {written.map((t) => <PersonCard key={t.lid} name={t.data.name} meta="Written by you" data={t.data} onClick={() => go(`/t/${t.lid}`)} />)}
        <button className="btn ghost dashed" onClick={() => go('/new?mine=0')}>+ Write one for a friend</button>
        <p className="muted small center">To add a friend’s, open the link they send you.</p>
      </div>
    </main>
  );
}
const PersonCard = ({ name, meta, data, onClick, onRemove }) => (
  <div className="pcard-wrap">
    <button className="pcard" onClick={onClick}><span className="pcard-top"><b>{name}</b><small>{meta}</small></span><MiniStrip data={data} /></button>
    {onRemove && <button className="link small remove" onClick={onRemove}>Remove</button>}
  </div>
);

// ---------- app ----------
export default function App() {
  const [route, setRoute] = useState(parse());
  const [session, setSession] = useState(null);
  const [mine, setMine] = useState(localTimelines());
  const [saved, setSaved] = useState([]);
  const [login, setLogin] = useState(null);
  const user = session?.user || null;
  const myTl = mine.find((t) => t.data.mine) || null;

  useEffect(() => { const f = () => { setRoute(parse()); setMine(localTimelines()); }; window.addEventListener('popstate', f); return () => window.removeEventListener('popstate', f); }, []);
  useEffect(() => { countView({ home: 'home', new: 'new', edit: 'timeline', shared: 'shared', compare: 'compare' }[route.name] || 'other'); }, [route.name, route.slug, route.lid]);
  useEffect(() => {
    if (!sessionStorage.getItem('bs.v')) { sessionStorage.setItem('bs.v', '1'); track('visit'); }
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);
  const refreshSaved = useCallback(async () => setSaved(await fetchSaved(user?.id)), [user?.id]);
  useEffect(() => {
    (async () => {
      if (!user) { setSaved([]); return; }
      setMine(await syncMine(user.id));
      const p = getPending();
      if (p && p.type === 'save') { try { await saveOther(p.id); } catch (e) { console.warn(e); } setPending(null); }
      await refreshSaved();
    })();
  }, [user?.id]);

  const needLogin = (reason, after) => setLogin({ reason, after });
  const onLoggedIn = async (s) => {
    setSession(s);
    const after = login && login.after;
    setLogin(null);
    setMine(await syncMine(s.user.id));
    if (after) await after();
    setSaved(await fetchSaved(s.user.id));
  };

  const landing = route.name === 'home' && !mine.length && !saved.length;
  const loginSheet = login && <Login reason={login.reason} onClose={() => setLogin(null)} onDone={onLoggedIn} />;

  if (landing) {
    return (
      <>
        <Landing onStart={() => go('/new')} onLogin={() => needLogin('Log in to see your saved timelines.')} />
        {loginSheet}
      </>
    );
  }

  return (
    <div className="app">

      {route.name === 'home' && <Home mine={mine} saved={saved} user={user} onNeedLogin={needLogin} refreshSaved={refreshSaved} />}
      {route.name === 'new' && <Start route={route} onCreated={(t) => { setMine(localTimelines()); go(route.then ? decodeURIComponent(route.then).replace('p=', `p=l:${t.lid},`) : `/t/${t.lid}`); }} />}
      {route.name === 'edit' && <EditScreen key={route.lid} route={route} user={user} onNeedLogin={needLogin} mine={mine} />}
      {route.name === 'shared' && <SharedScreen route={route} user={user} mine={mine} saved={saved} onNeedLogin={needLogin} refreshSaved={refreshSaved} />}
      {route.name === 'compare' && <CompareScreen route={route} mine={mine} saved={saved} />}
      {route.name !== 'new' && route.name !== 'shared' && (
        <BottomNav
          active={route.name === 'home' ? 'people' : route.name === 'compare' ? 'compare' : route.name === 'edit' && myTl && route.lid === myTl.lid ? 'mine' : null}
          onMine={() => go(myTl ? `/t/${myTl.lid}` : '/new')}
          onPeople={() => go('/')}
          onCompare={() => go(myTl ? `/compare?p=l:${myTl.lid}` : '/compare')}
        />
      )}
      {loginSheet}
    </div>
  );
}
