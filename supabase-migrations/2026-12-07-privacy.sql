-- 2026-12-07 privacy fixes. Run once in the Supabase SQL editor (project ruqlfrsbkhrmgyeqiqnb).
-- supabase-schema.sql already includes these changes for fresh installs.

-- 1. Savers no longer read timeline rows directly. Before, a saver could select the
--    raw row and see notes and chapter types the owner hid. Now they only get what
--    get_shared returns.
drop policy if exists "own timelines read" on public.timelines;
create policy "own timelines read" on public.timelines for select to authenticated
  using (owner_id = (select auth.uid()));

-- 2. Replace name + 4-char links with 20 random characters. Old links stop working;
--    saves are kept (they point at the timeline id, not the slug).
update public.timelines
  set slug = substr(replace(gen_random_uuid()::text, '-', ''), 1, 20)
  where slug !~ '^[a-z0-9]{14,}$';

-- 3. get_shared:
--    - friend-written timelines (data.mine is not true) are not shared for now
--    - birth is returned as a year only, and so is any chapter that starts at birth
--    - timelines without share settings v2 hide schools and relationships by default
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
    hidden := hidden || '["school","relationship"]'::jsonb;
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

-- Check: should list your timelines with their new links
select slug, data->>'name' as name, data->>'mine' as mine, is_shared from public.timelines order by created_at;
