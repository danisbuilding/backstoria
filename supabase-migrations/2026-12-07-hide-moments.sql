-- 2026-12-07 share defaults: timelines without share.v 2 also hide moments (matches the app).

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
