import { createClient } from '@supabase/supabase-js';
import { randomSlug, uid } from './lib.js';

const URL = import.meta.env.VITE_SUPABASE_URL || 'https://ruqlfrsbkhrmgyeqiqnb.supabase.co';
const KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_5Zh_UOMKasgVSnBTVFZTmg_9jOet0-o';
export const sb = createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true } });
export const SITE = 'https://backstoria.danisbuilding.cc';

// ---------- local store ----------
const LK = 'bs.timelines.v1';
const SK = 'bs.saved.v1';
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export const localTimelines = () => read(LK, []);
export const setLocalTimelines = (list) => write(LK, list);
export const localSaved = () => read(SK, []);
export const setLocalSaved = (list) => write(SK, list);

export function upsertLocal(t) {
  const list = localTimelines();
  const i = list.findIndex((x) => x.lid === t.lid);
  const next = { ...t, updatedAt: new Date().toISOString() };
  if (i >= 0) list[i] = next; else list.unshift(next);
  setLocalTimelines(list);
  return next;
}
export function removeLocal(lid) { setLocalTimelines(localTimelines().filter((x) => x.lid !== lid)); }
// Find a timeline by its edit id. The id is also saved inside the timeline's
// data (data.lid), so an edit link made on one device works on any device
// signed in to the same account.
export function findLocal(id) {
  const list = localTimelines();
  return list.find((x) => x.lid === id) || list.find((x) => x.data && x.data.lid === id);
}
export const createLocal = (data) => upsertLocal({ lid: uid(), rid: null, slug: null, isShared: true, data });

// ---------- events (Gossip counts only) ----------
// Gossip beacon (functions/api/hit.js). The owner's browsers carry a cookie set
// from the dashboard that turns counting off.
const uncounted = () => /(?:^|;\s*)backstoria_uncounted=1/.test(document.cookie);
function hit(data) {
  if (uncounted()) return;
  try {
    const body = JSON.stringify(data);
    const queued = navigator.sendBeacon && navigator.sendBeacon('/api/hit', new Blob([body], { type: 'application/json' }));
    if (!queued) fetch('/api/hit', { method: 'POST', body, keepalive: true }).catch(() => {});
  } catch {}
}
export function track(name, detail) {
  hit({ t: 'act', k: name, d: detail == null ? null : String(detail).slice(0, 24) });
}
let arrived = false;
export function countView(kind) {
  hit({ t: 'view', k: kind, r: arrived ? '' : document.referrer });
  arrived = true;
}

// ---------- auth ----------
export const sendCode = (email) => sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: (location.origin.includes('localhost') ? SITE : location.origin) + location.pathname + location.search } });
export const setPending = (p) => { try { p ? localStorage.setItem('bs.pending', JSON.stringify(p)) : localStorage.removeItem('bs.pending'); } catch {} };
export const getPending = () => { try { return JSON.parse(localStorage.getItem('bs.pending')); } catch { return null; } };
export const verifyCode = (email, token) => sb.auth.verifyOtp({ email, token, type: 'email' });
export const signOut = () => sb.auth.signOut();

// ---------- sync own timelines ----------
const inflight = new Map();
export function pushTimeline(t, userId) {
  if (!userId) return Promise.resolve(t);
  if (!t.rid) {
    if (inflight.has(t.lid)) return inflight.get(t.lid);
    const p = pushTimelineRaw(t, userId).finally(() => inflight.delete(t.lid));
    inflight.set(t.lid, p);
    return p;
  }
  return pushTimelineRaw(t, userId);
}
async function pushTimelineRaw(t, userId) {
  // re-read: another call may have created it already
  const cur = localTimelines().find((x) => x.lid === t.lid);
  if (cur && cur.rid && !t.rid) t = { ...t, rid: cur.rid, slug: cur.slug };
  // The first edit id a timeline gets travels with it to every device.
  if (!t.data.lid) t = { ...t, data: { ...t.data, lid: t.lid } };
  if (t.rid) {
    const { error } = await sb.from('timelines').update({ data: t.data, is_shared: t.isShared !== false }).eq('id', t.rid);
    if (error) throw error;
    return t;
  }
  const slug = randomSlug();
  const { data, error } = await sb.from('timelines').insert({ slug, data: t.data, is_shared: t.isShared !== false }).select('id, slug').single();
  if (error) throw error;
  track('timeline_saved');
  return upsertLocal({ ...t, rid: data.id, slug: data.slug });
}

export async function syncMine(userId) {
  if (!userId) return localTimelines();
  const local = localTimelines();
  // push unsynced local timelines
  for (const t of local.filter((x) => !x.rid)) { try { await pushTimeline(t, userId); } catch (e) { console.warn(e); } }
  const { data, error } = await sb.from('timelines').select('id, slug, is_shared, data, updated_at').eq('owner_id', userId).order('created_at');
  if (error) return localTimelines();
  const cur = localTimelines();
  const merged = data.map((r) => {
    const l = cur.find((x) => x.rid === r.id);
    if (l && new Date(l.updatedAt) > new Date(r.updated_at)) return { ...l, slug: r.slug };
    return { lid: l ? l.lid : (r.data && r.data.lid) || uid(), rid: r.id, slug: r.slug, isShared: r.is_shared, data: r.data, updatedAt: r.updated_at };
  });
  const unsynced = localTimelines().filter((x) => !x.rid);
  const all = [...merged, ...unsynced];
  // Timelines saved before edit ids travelled: record this device's id once.
  for (const t of merged) {
    if (t.data && !t.data.lid) {
      t.data = { ...t.data, lid: t.lid };
      sb.from('timelines').update({ data: t.data }).eq('id', t.rid).then(({ error }) => error && console.warn(error));
    }
  }
  setLocalTimelines(all);
  return all;
}

export async function deleteRemote(rid) { if (rid) await sb.from('timelines').delete().eq('id', rid); }

// ---------- shared & saved ----------
export async function getShared(slug) {
  const { data, error } = await sb.rpc('get_shared', { p_slug: slug });
  if (error) throw error;
  return data;
}
export async function fetchSaved(userId) {
  if (!userId) return localSaved();
  const { data, error } = await sb.rpc('my_saved');
  if (error) return localSaved();
  const list = (data || []).filter(Boolean);
  setLocalSaved(list);
  return list;
}
export async function saveOther(timelineId) {
  const { error } = await sb.from('saves').insert({ timeline_id: timelineId });
  if (error && error.code !== '23505') throw error;
  track('timeline_followed');
}
export async function unsaveOther(timelineId) { await sb.from('saves').delete().eq('timeline_id', timelineId); }
export async function saveCount(rid) {
  if (!rid) return 0;
  const { data } = await sb.rpc('save_count', { p_timeline: rid });
  return data || 0;
}
