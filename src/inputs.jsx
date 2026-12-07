import React, { useEffect, useState } from 'react';
import { PALETTES, MONTHS, placeSpans, placeColorMap, placeKey, otherSpans, rowsOf, colorOf, ymToNum, endNum, nowNum, nowYear, yearNum, uid, nextStart } from './lib.js';

// ---------- chapter types as tiles ----------
const ICONS = {
  place: (c) => <><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></>,
  job: () => <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5h6v2" /><path d="M3 13h18" /></>,
  school: () => <><path d="M2 9l10-5 10 5-10 5z" /><path d="M6 11v5c3 2 9 2 12 0v-5" /></>,
  relationship: () => <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  moment: () => <><circle cx="12" cy="8" r="4" /><path d="M12 12v9" /></>,
  other: () => <><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></>,
};
export const TILES = [
  { id: 'place', label: 'Place', big: 'Moved', sub: 'Somewhere new', color: '#B9502F' },
  { id: 'job', label: 'Work', big: 'Work', sub: 'A job started', color: '#4F6B7A' },
  { id: 'school', label: 'School', big: 'School', sub: 'Started studying', color: '#3F6B4E' },
  { id: 'relationship', label: 'Love', big: 'Love', sub: 'Someone came in', color: '#8C5A3C' },
  { id: 'moment', label: 'Moment', big: 'A moment', sub: 'One day that mattered', color: '#161616' },
  { id: 'other', label: 'Other', big: 'Something else', sub: 'Name it yourself', color: '#5F5F5F' },
];
export const TypeIcon = ({ type, size = 22 }) => {
  const t = TILES.find((x) => x.id === type) || TILES[5];
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={t.color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[t.id]()}</svg>;
};

export function TypeTiles({ value, onPick, disabled, big }) {
  return (
    <div className={`tiles ${big ? 'big' : ''}`} role="radiogroup" aria-label="What kind of chapter">
      {TILES.map((t) => (
        <button type="button" key={t.id} role="radio" aria-checked={value === t.id} className={`tile ${value === t.id ? 'on' : ''}`} disabled={disabled && value !== t.id} onClick={() => onPick(t.id)}>
          <TypeIcon type={t.id} size={big ? 28 : 22} />
          {big ? <span className="tile-txt"><b>{t.big}</b><small>{t.sub}</small></span> : t.label}
        </button>
      ))}
    </div>
  );
}

// ---------- drafts ----------
export const hasEnd = (type) => type !== 'place' && type !== 'moment';
export const newDraft = (type, start) => ({ type: type || 'place', title: '', customLabel: '', start: start || '', approx: false, end: '', endApprox: false, still: false, note: '' });
export const draftFrom = (ch) => ({
  id: ch.id, type: ch.type || 'place', title: ch.title || '', customLabel: ch.customLabel || '',
  start: ch.start || '', approx: !!ch.approx,
  end: hasEnd(ch.type) ? ch.end || '' : '', endApprox: !!ch.endApprox,
  still: !!ch.id && hasEnd(ch.type) && !ch.end, note: ch.note || '',
});
export function chapterFrom(d, birth) {
  // never let a chapter sort before birth (a year-only start in the birth year would)
  const start = birth && ymToNum(d.start) < ymToNum(birth) ? birth : d.start;
  const ch = { id: d.id || uid(), type: d.type, title: d.title.trim(), start, note: (d.note || '').trim() };
  if (d.approx) ch.approx = true;
  if (d.type === 'other' && d.customLabel.trim()) ch.customLabel = d.customLabel.trim();
  if (hasEnd(d.type)) {
    ch.end = d.still ? null : d.end || null;
    if (!d.still && d.endApprox) ch.endApprox = true;
  }
  return ch;
}
export function draftError(d, data) {
  if (!d.title.trim()) return 'Add a name.';
  if (!d.start) return 'Add a year.';
  if (hasEnd(d.type) && !d.still) {
    if (!d.end) return `Add an end year, or turn on “${STILL[d.type]}”.`;
    if (ymToNum(d.end) < ymToNum(d.start)) return 'It ends before it starts.';
  }
  return null;
}
export function applyDraft(data, ch) {
  const cs = data.chapters || [];
  return { ...data, chapters: cs.some((c) => c.id === ch.id) ? cs.map((c) => (c.id === ch.id ? ch : c)) : [...cs, ch] };
}
// where "Save & add next" should start the next one
export const startAfter = (data, ch) => (hasEnd(ch.type) && ch.end ? String(yearNum(ch.end)) : nextStart(data));

const TITLE = {
  place: ['Where?', 'City, Country'], job: ['What job?', 'e.g. Nurse, Kaiser'], school: ['Which school?', 'e.g. UNAM'],
  relationship: ['With who?', 'First name is fine'], moment: ['What happened?', 'e.g. Got married, Lucía born'], other: ['What?', ''],
};
const START = { place: 'Moved in', moment: 'When', job: 'Started', school: 'Started', relationship: 'Started', other: 'Started' };
const STILL = { job: 'Still doing this', school: 'Still studying', relationship: 'Still together', other: 'Still going' };
const NOTE = { place: 'What was going on?', job: 'What was it like?', school: 'What do you remember?', relationship: 'How did you meet?', moment: 'Any details?', other: 'What was going on?' };

// ---------- date: type it, step it, or pick a month ----------
export function DateField({ label, value, onChange, birth, approx, onApprox, disabled, autoFocus, minYear, help, showAge = true }) {
  const by = birth ? yearNum(birth) : null;
  const lo = minYear ?? by ?? 1900, ny = nowYear();
  const [mode, setMode] = useState('year');
  const y = value ? yearNum(value) : null;
  const m = value && value.length > 4 ? Number(value.slice(5, 7)) : 0;
  const shown = y == null ? '' : mode === 'age' && by != null ? String(y - by) : String(y);
  const [text, setText] = useState(shown);
  const [focus, setFocus] = useState(false);
  useEffect(() => { if (!focus) setText(shown); }, [shown, focus]);
  const put = (yy, mm = m) => { yy = Math.max(lo, Math.min(ny, yy)); onChange(mm ? `${yy}-${String(mm).padStart(2, '0')}` : String(yy)); };
  const age = mode === 'age' && by != null;
  const typed = (raw) => {
    const t = raw.replace(/\D/g, '').slice(0, age ? 3 : 4);
    setText(t);
    const n = Number(t);
    if (age) { if (t && by + n >= lo && by + n <= ny) put(by + n); }
    else if (t.length === 4 && n >= lo && n <= ny) put(n);
  };
  const n = Number(text);
  const outOfRange = text && (age ? by + n < lo || by + n > ny : text.length === 4 && (n < lo || n > ny));
  const hint = outOfRange ? (age ? `Age ${Math.max(0, lo - by)}–${ny - by}` : `Between ${lo} and ${ny}`)
    : y == null ? help : [age ? String(y) : by != null && y >= by ? `age ${y - by}` : null, help].filter(Boolean).join(' · ');
  return (
    <div className={`datefield ${disabled ? 'off' : ''}`}>
      <div className="df-head">
        <span className="df-label">{label}</span>
        {showAge && by != null && !disabled && (
          <div className="seg sm" role="group" aria-label="Enter as">
            <button type="button" className={!age ? 'on' : ''} onClick={() => setMode('year')}>Year</button>
            <button type="button" className={age ? 'on' : ''} onClick={() => setMode('age')}>Age</button>
          </div>
        )}
      </div>
      <div className="df-row">
        <div className="stepper">
          <button type="button" aria-label="One year earlier" disabled={disabled || (y != null && y <= lo)} onClick={() => put((y ?? lo + 1) - 1)}>−</button>
          <input inputMode="numeric" pattern="[0-9]*" autoFocus={autoFocus} disabled={disabled} value={text} placeholder={age ? 'age' : 'year'}
            aria-label={`${label}, ${age ? 'age' : 'year'}`} onFocus={(e) => { setFocus(true); e.target.select(); }} onBlur={() => setFocus(false)} onChange={(e) => typed(e.target.value)} />
          <button type="button" aria-label="One year later" disabled={disabled || (y != null && y >= ny)} onClick={() => put(y == null ? lo : y + 1)}>+</button>
        </div>
        <select className="df-month" aria-label={`${label}, month (optional)`} value={m || ''} disabled={disabled || y == null} onChange={(e) => put(y, Number(e.target.value))}>
          <option value="">Month</option>
          {MONTHS.map((mn, i) => <option key={mn} value={i + 1}>{mn}</option>)}
        </select>
        {onApprox && !disabled && <label className="check"><input type="checkbox" checked={!!approx} onChange={(e) => onApprox(e.target.checked)} />About</label>}
      </div>
      {hint && !disabled && <span className={`df-hint ${outOfRange ? 'bad' : ''}`}>{hint}</span>}
    </div>
  );
}

export const Switch = ({ label, on, onChange }) => (
  <button type="button" className="toggle" role="switch" aria-checked={on} onClick={() => onChange(!on)}><span>{label}</span><i className={on ? 'on' : ''} /></button>
);

// ---------- the fields every chapter input shares (sheet + start flow) ----------
export function ChapterFields({ data, draft, set, lockStart, autoFocus }) {
  const d = draft;
  const [tl, ph] = TITLE[d.type];
  const placeNames = [...new Set(placeSpans(data).map((c) => c.title))].filter((n) => n !== d.title);
  return (
    <>
      {d.type === 'other' && (
        <label className="field"><span>Kind</span><input value={d.customLabel} onChange={(e) => set({ customLabel: e.target.value })} placeholder="e.g. Band, Sabbatical" /></label>
      )}
      <label className="field"><span>{tl}</span>
        <input value={d.title} onChange={(e) => set({ title: e.target.value })} placeholder={ph} autoFocus={autoFocus} enterKeyHint="next" />
      </label>
      {d.type === 'place' && placeNames.length > 0 && (
        <div className="chips"><span className="muted small">Or back to</span>{placeNames.map((n) => <button type="button" key={n} className="chip" onClick={() => set({ title: n })}>{n.split(',')[0]}</button>)}</div>
      )}
      <DateField label={lockStart ? 'Born there' : START[d.type]} value={d.start} onChange={(v) => set({ start: v })} birth={data.birth}
        approx={d.approx} onApprox={(v) => set({ approx: v })} disabled={lockStart}
        help={d.type === 'place' && !lockStart ? 'Lasts until the next move' : null} />
      {hasEnd(d.type) && (
        <>
          <Switch label={STILL[d.type]} on={d.still} onChange={(v) => set({ still: v })} />
          {!d.still && (
            <DateField label="Ended" value={d.end} onChange={(v) => set({ end: v })} birth={data.birth} minYear={d.start ? yearNum(d.start) : undefined}
              approx={d.endApprox} onApprox={(v) => set({ endApprox: v })} />
          )}
        </>
      )}
      {d.type === 'place' && <p className="muted small">City is enough, no street addresses.</p>}
      <label className="field"><span>Note</span><input value={d.note} onChange={(e) => set({ note: e.target.value })} placeholder={`${NOTE[d.type]} (optional)`} /></label>
    </>
  );
}

// ---------- live preview: the strip with the chapter being written ----------
export function MiniPreview({ data, draft }) {
  let d2 = data, hi = null;
  if (draft && draft.start) {
    const ch = chapterFrom({ ...draft, title: draft.title || '·', still: draft.still || !draft.end }, data.birth);
    ch.id = draft.id || '__draft';
    d2 = applyDraft(data, ch); hi = ch.id;
  }
  const t0 = ymToNum(d2.birth), t1 = nowNum();
  const pct = (n) => `${Math.max(0, Math.min(100, ((n - t0) / (t1 - t0)) * 100))}%`;
  const moments = otherSpans(d2, 'moment');
  const rows = rowsOf(d2);
  return (
    <div className="mp" aria-hidden="true">
      {moments.length > 0 && <div className="mp-moments">{moments.map((c) => <i key={c.id} className={c.id === hi ? 'on' : ''} style={{ left: pct(ymToNum(c.start)) }} />)}</div>}
      {rows.map((r) => (
        <div key={r.type} className={`mp-row ${r.type === 'place' ? 'tall' : 'thin'}`}>
          {r.items.map((c, i) => {
            const a = ymToNum(c.start), b = r.type === 'place' ? (c.end ? ymToNum(c.end) : t1) : endNum(c);
            return <span key={c.id} className={c.id === hi ? 'on' : ''} style={{ left: pct(a), width: `max(3px, calc(${pct(b)} - ${pct(a)} - 2px))`, background: colorOf(d2, c, i) }} />;
          })}
        </div>
      ))}
      <div className="mp-axis"><span>{yearNum(d2.birth)}</span><span>now</span></div>
    </div>
  );
}

// ---------- the sheet: add or edit a chapter (concept D) ----------
export function ChapterSheet({ data, chapter, onSave, onDelete, onClose }) {
  const isNew = !chapter.id;
  const isFirstPlace = !isNew && chapter.type === 'place' && placeSpans(data)[0]?.id === chapter.id;
  const [draft, setDraft] = useState(() => (isNew ? newDraft(chapter.type, chapter.start) : draftFrom(chapter)));
  const [tried, setTried] = useState(false);
  const [added, setAdded] = useState(0);
  const set = (p) => setDraft((d) => ({ ...d, ...p }));
  const pal = PALETTES[data.palette].c;
  const key = placeKey(chapter.title || '');
  const [color, setColor] = useState(data.colorOverrides && data.colorOverrides[key] != null ? data.colorOverrides[key] : 'auto');
  const autoIdx = placeColorMap(data)[placeKey(draft.title)];
  const err = draftError(draft, data);
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const save = (next) => {
    if (err) { setTried(true); return; }
    const ch = chapterFrom(draft, data.birth);
    onSave(ch, !isNew && draft.type === 'place' ? color : undefined, next);
    if (next) {
      setDraft(newDraft(draft.type, startAfter(applyDraft(data, ch), ch)));
      setTried(false); setAdded(added + 1);
    }
  };
  return (
    <div className="scrim" onClick={onClose}>
      <form className="sheet csheet" role="dialog" aria-label={isNew ? 'New chapter' : 'Edit chapter'} onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); save(isNew); }}
        onKeyDown={(e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault(); }}>
        <span className="grip" />
        <div className="sheet-head">
          <h2>{isNew ? (added ? `Added ${added} · next one` : 'New chapter') : 'Edit chapter'}</h2>
          <button type="button" className="pill" onClick={onClose}>Close</button>
        </div>
        <div className="stack">
          <MiniPreview data={data} draft={draft} />
          <TypeTiles value={draft.type} onPick={(t) => set({ type: t })} disabled={isFirstPlace} />
          <ChapterFields data={data} draft={draft} set={set} lockStart={isFirstPlace} autoFocus={isNew} />
          {!isNew && draft.type === 'place' && (
            <div className="field"><span>Color{draft.title ? ` · every ${draft.title.split(',')[0]} block` : ''}</span>
              <div className="swatches">
                <button type="button" className={`sw-auto ${color === 'auto' ? 'on' : ''}`} onClick={() => setColor('auto')} aria-pressed={color === 'auto'}><i style={{ background: autoIdx != null ? pal[autoIdx] : pal[0] }} />Auto</button>
                {pal.map((c, i) => <button type="button" key={i} className={`swatch ${color === i ? 'on' : ''}`} style={{ background: c }} onClick={() => setColor(i)} aria-label={`Color ${i + 1}`} aria-pressed={color === i} />)}
              </div>
            </div>
          )}
          {tried && err && <p className="error">{err}</p>}
        </div>
        <div className="sheet-foot">
          {isNew
            ? <><button type="button" className="btn ghost" onClick={() => save(false)}>Save</button><button className="btn">Save &amp; add next</button></>
            : <>{!isFirstPlace ? <button type="button" className="btn ghost" onClick={() => onDelete(chapter.id)}>Delete</button> : <span />}<button className="btn">Done</button></>}
        </div>
      </form>
    </div>
  );
}
