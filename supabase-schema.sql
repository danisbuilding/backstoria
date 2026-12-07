-- Backstoria schema (Supabase). Run once in the SQL editor.
create table public.timelines (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,60}$'),
  is_shared boolean not null default true,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index timelines_owner_idx on public.timelines(owner_id);

create table public.saves (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  timeline_id uuid not null references public.timelines(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, timeline_id)
);
create index saves_timeline_idx on public.saves(timeline_id);

create table public.events (
  id bigint generated always as identity primary key,
  name text not null check (name in ('visit','timeline_started','chapter_added','timeline_saved','share_opened','compare_opened','timeline_followed','view_opened','palette_changed')),
  detail text check (char_length(detail) <= 40),
  created_at timestamptz not null default now()
);

alter table public.timelines enable row level security;
alter table public.saves enable row level security;
alter table public.events enable row level security;

-- Owners only. Savers see shared timelines through get_shared, which strips hidden content.
create policy "own timelines read" on public.timelines for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "own timelines insert" on public.timelines for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "own timelines update" on public.timelines for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "own timelines delete" on public.timelines for delete to authenticated using (owner_id = (select auth.uid()));
create policy "own saves" on public.saves for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "anyone logs events" on public.events for insert to anon, authenticated with check (true);

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end; $$;
create trigger timelines_touch before update on public.timelines for each row execute function public.touch_updated_at();
revoke execute on function public.touch_updated_at() from public, anon, authenticated;

-- Friend-written timelines aren't shared; birth is year-only; pre-v2 share settings hide school, relationship, moment.
create or replace function public.get_shared(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t public.timelines; d jsonb; hidden jsonb; show_notes boolean; birth text; birth_year text;
begin
  select * into t from public.timelines where slug = p_slug and is_shared;
  if not found then return null; end if;
  d := t.data;
  if coalesce((d->>'mine')::boolean, false) is not true then return null; end if;
  hidden := coalesce(d->'share'->'hiddenTypes', '[]'::jsonb);
  if coalesce((d->'share'->>'v')::int, 1) < 2 then
    hidden := hidden || '["school","relationship","moment"]'::jsonb;
  end if;
  show_notes := coalesce((d->'share'->>'showNotes')::boolean, true);
  birth := d->>'birth';
  birth_year := left(coalesce(birth, ''), 4);
  d := jsonb_set(d, '{chapters}', coalesce((
    select jsonb_agg(
      (case when show_notes then c else c - 'note' end)
      || (case when birth is not null and c->>'start' = birth then jsonb_build_object('start', birth_year) else '{}'::jsonb end)
    )
    from jsonb_array_elements(coalesce(d->'chapters','[]'::jsonb)) c
    where not (hidden ? (c->>'type'))
  ), '[]'::jsonb));
  if birth is not null then d := jsonb_set(d, '{birth}', to_jsonb(birth_year)); end if;
  return jsonb_build_object('id', t.id, 'slug', t.slug, 'updated_at', t.updated_at, 'data', d);
end; $$;
revoke all on function public.get_shared(text) from public;
grant execute on function public.get_shared(text) to anon, authenticated;

create or replace function public.my_saved()
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select public.get_shared(t.slug) || jsonb_build_object('saved_at', s.created_at)
  from public.saves s join public.timelines t on t.id = s.timeline_id
  where s.user_id = (select auth.uid()) and t.is_shared
  order by s.created_at desc;
$$;
revoke all on function public.my_saved() from public, anon;
grant execute on function public.my_saved() to authenticated;

create or replace function public.save_count(p_timeline uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.saves s join public.timelines t on t.id = s.timeline_id
  where s.timeline_id = p_timeline and t.owner_id = (select auth.uid());
$$;
revoke all on function public.save_count(uuid) from public, anon;
grant execute on function public.save_count(uuid) to authenticated;
