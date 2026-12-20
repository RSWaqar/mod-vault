-- MOD VAULT: Studio and Admin upgrades (2026-12-20)
-- 1. Load-order moves and deletes become single all-or-nothing actions.
-- 2. Each modpack can have its own cover picture.
-- 3. Creators may upload cover pictures into their own folder only.
-- Run after supabase-audit-log-2026-12-20.sql.

-- The position rule is checked at the end of each save, so a whole new order
-- can be written in one go without temporary "parking" positions.
alter table public.modpack_entries drop constraint if exists modpack_entries_modpack_id_position_key;
alter table public.modpack_entries
  add constraint modpack_entries_modpack_id_position_key unique (modpack_id, position) deferrable initially immediate;

-- Rewrite a pack's whole order at once. Runs with the caller's own rights, so the
-- normal row rules decide who may change which pack.
create or replace function public.reorder_modpack_entries(p_modpack_id uuid, p_entry_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_total integer;
  v_count integer := coalesce(array_length(p_entry_ids, 1), 0);
  v_needed integer;
  v_changed integer;
begin
  select count(*) into v_total from public.modpack_entries where modpack_id = p_modpack_id;
  if v_count = 0 or v_count <> v_total
     or (select count(distinct x) from unnest(p_entry_ids) as x) <> v_count
     or exists (
       select 1 from unnest(p_entry_ids) as x
       where not exists (select 1 from public.modpack_entries e where e.id = x and e.modpack_id = p_modpack_id)
     ) then
    raise exception 'The new order must list every entry of this modpack exactly once.';
  end if;

  set constraints public.modpack_entries_modpack_id_position_key deferred;

  select count(*) into v_needed
  from public.modpack_entries e
  join unnest(p_entry_ids) with ordinality as o(id, ord) on o.id = e.id
  where e.position <> o.ord;

  update public.modpack_entries e
  set position = o.ord
  from unnest(p_entry_ids) with ordinality as o(id, ord)
  where e.id = o.id and e.modpack_id = p_modpack_id and e.position <> o.ord;
  get diagnostics v_changed = row_count;

  if v_changed <> v_needed then
    raise exception 'You do not have permission to reorder this modpack.';
  end if;
end;
$$;

-- Delete one entry and close the gap it leaves, in one action.
create or replace function public.delete_modpack_entry(p_entry_id uuid)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_pack uuid;
  v_deleted integer;
begin
  select modpack_id into v_pack from public.modpack_entries where id = p_entry_id;
  if v_pack is null then
    raise exception 'That load-order entry no longer exists.';
  end if;

  delete from public.modpack_entries where id = p_entry_id;
  get diagnostics v_deleted = row_count;
  if v_deleted = 0 then
    raise exception 'You do not have permission to change this modpack.';
  end if;

  set constraints public.modpack_entries_modpack_id_position_key deferred;
  update public.modpack_entries e
  set position = r.new_position
  from (
    select id, row_number() over (order by position) as new_position
    from public.modpack_entries where modpack_id = v_pack
  ) r
  where e.id = r.id and e.position <> r.new_position;
end;
$$;

revoke all on function public.reorder_modpack_entries(uuid, uuid[]) from public, anon;
revoke all on function public.delete_modpack_entry(uuid) from public, anon;
grant execute on function public.reorder_modpack_entries(uuid, uuid[]) to authenticated;
grant execute on function public.delete_modpack_entry(uuid) to authenticated;

-- Per-pack cover picture: a file in this project's media storage, or one of the
-- site's own images. Nothing else is accepted.
alter table public.modpacks add column if not exists cover_image_url text;
alter table public.modpacks drop constraint if exists modpacks_cover_image_url_safe;
alter table public.modpacks add constraint modpacks_cover_image_url_safe check (
  cover_image_url is null
  or cover_image_url ~ '^https://fwjsrquadpcajzdrllzh\.supabase\.co/storage/v1/object/public/mod-vault-media/[^[:space:]]+$'
  or cover_image_url ~ '^assets/images/[^[:space:]/]+$'
);

-- Creators (anyone with a creator profile) may manage pictures only inside
-- mod-vault-media/pack-covers/<their user id>/. Admin rules are unchanged.
drop policy if exists mod_vault_media_creator_cover_insert on storage.objects;
drop policy if exists mod_vault_media_creator_cover_update on storage.objects;
drop policy if exists mod_vault_media_creator_cover_delete on storage.objects;

create policy mod_vault_media_creator_cover_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'mod-vault-media'
    and (storage.foldername(name))[1] = 'pack-covers'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and exists (select 1 from public.author_profiles ap where ap.user_id = (select auth.uid()))
  );

create policy mod_vault_media_creator_cover_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'mod-vault-media'
    and (storage.foldername(name))[1] = 'pack-covers'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'mod-vault-media'
    and (storage.foldername(name))[1] = 'pack-covers'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

create policy mod_vault_media_creator_cover_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'mod-vault-media'
    and (storage.foldername(name))[1] = 'pack-covers'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );
