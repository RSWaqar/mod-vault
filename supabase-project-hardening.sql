-- MOD VAULT project hardening
-- Applied to Supabase project fwjsrquadpcajzdrllzh on 2026-12-11.
-- Adds indexes for previously unindexed foreign keys.
-- Disables the retired individual-mod submission RPCs.
-- Removes direct Data API execution from trigger-only functions and the legacy unlock RPC.
-- Extends the public author directory with the verification flag.

create index if not exists idx_admin_audit_log_actor_user_id
  on public.admin_audit_log (actor_user_id);
create index if not exists idx_modpacks_reviewed_by
  on public.modpacks (reviewed_by);
create index if not exists idx_site_content_revisions_created_by
  on public.site_content_revisions (created_by);
create index if not exists idx_site_media_assets_uploaded_by
  on public.site_media_assets (uploaded_by);
create index if not exists idx_site_page_drafts_created_by
  on public.site_page_drafts (created_by);
create index if not exists idx_site_page_drafts_updated_by
  on public.site_page_drafts (updated_by);
create index if not exists idx_site_setting_drafts_updated_by
  on public.site_setting_drafts (updated_by);

revoke all on function public.guard_modpack_creator_fields() from public, anon, authenticated;
revoke all on function public.sync_author_profile_admin_flag() from public, anon, authenticated;
revoke all on function public.author_submit_mod(text,text,text,text,text,text,text,text,text[],text,text) from public, anon, authenticated;
revoke all on function public.admin_review_submission(uuid,text,text) from public, anon, authenticated;
revoke all on function public.unlock_mod_vault_admin(text) from public, anon, authenticated;

-- Retired individual-mod tables are empty and no longer used by the modpack-only frontend.
revoke all on table public.mods, public.author_submissions from anon, authenticated;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

create or replace function private.is_mod_vault_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()));
$$;

create or replace function private.is_mod_vault_admin_unlocked()
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_mod_vault_admin() and exists (
    select 1 from public.admin_security_sessions s
    where s.user_id = (select auth.uid()) and s.unlocked_until > now()
  );
$$;

revoke all on function private.is_mod_vault_admin() from public;
revoke all on function private.is_mod_vault_admin_unlocked() from public;
grant execute on function private.is_mod_vault_admin() to anon, authenticated;
grant execute on function private.is_mod_vault_admin_unlocked() to anon, authenticated;

create or replace function public.is_mod_vault_admin()
returns boolean language sql stable security invoker set search_path = ''
as $$ select private.is_mod_vault_admin(); $$;

create or replace function public.is_mod_vault_admin_unlocked()
returns boolean language sql stable security invoker set search_path = ''
as $$ select private.is_mod_vault_admin_unlocked(); $$;

revoke all on function public.is_mod_vault_admin() from public;
revoke all on function public.is_mod_vault_admin_unlocked() from public;
grant execute on function public.is_mod_vault_admin() to anon, authenticated;
grant execute on function public.is_mod_vault_admin_unlocked() to anon, authenticated;

create or replace view public.author_directory
with (security_invoker = true)
as
select id,handle,display_name,bio,avatar_url,created_at,is_admin,is_verified
from public.author_profiles
where is_public=true;

-- Keep the legacy RSW collection tables available for public read-only fallback.
revoke insert, update, delete on table public.collections, public.collection_entries from anon, authenticated;
drop policy if exists collections_admin_manage on public.collections;
drop policy if exists collection_entries_admin_manage on public.collection_entries;

-- Retired individual-mod tables remain inaccessible and no longer have admin write policies.
drop policy if exists mods_admin_manage on public.mods;
drop policy if exists author_submissions_admin_manage on public.author_submissions;

-- Separate CMS read policies from admin write policies to avoid duplicate permissive SELECT checks.
drop policy if exists site_pages_admin_manage on public.site_pages;
drop policy if exists site_pages_admin_insert on public.site_pages;
drop policy if exists site_pages_admin_update on public.site_pages;
drop policy if exists site_pages_admin_delete on public.site_pages;
create policy site_pages_admin_insert on public.site_pages
  for insert to authenticated
  with check ((select public.is_mod_vault_admin_unlocked()));
create policy site_pages_admin_update on public.site_pages
  for update to authenticated
  using ((select public.is_mod_vault_admin_unlocked()))
  with check ((select public.is_mod_vault_admin_unlocked()));
create policy site_pages_admin_delete on public.site_pages
  for delete to authenticated
  using ((select public.is_mod_vault_admin_unlocked()));

drop policy if exists site_settings_admin_manage on public.site_settings;
drop policy if exists site_settings_admin_insert on public.site_settings;
drop policy if exists site_settings_admin_update on public.site_settings;
drop policy if exists site_settings_admin_delete on public.site_settings;
create policy site_settings_admin_insert on public.site_settings
  for insert to authenticated
  with check ((select public.is_mod_vault_admin_unlocked()));
create policy site_settings_admin_update on public.site_settings
  for update to authenticated
  using ((select public.is_mod_vault_admin_unlocked()))
  with check ((select public.is_mod_vault_admin_unlocked()));
create policy site_settings_admin_delete on public.site_settings
  for delete to authenticated
  using ((select public.is_mod_vault_admin_unlocked()));

-- Keep privileged admin RPC implementations in the non-exposed private schema.
create or replace function private.set_mod_vault_author_verified(p_profile_id uuid, p_is_verified boolean)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not (select private.is_mod_vault_admin_unlocked()) then
    raise exception 'Admin unlock required';
  end if;
  update public.author_profiles set is_verified = p_is_verified where id = p_profile_id;
  return found;
end;
$$;

create or replace function public.set_mod_vault_author_verified(p_profile_id uuid, p_is_verified boolean)
returns boolean language sql security invoker set search_path = ''
as $$ select private.set_mod_vault_author_verified($1, $2); $$;

revoke all on function private.set_mod_vault_author_verified(uuid, boolean) from public;
grant execute on function private.set_mod_vault_author_verified(uuid, boolean) to authenticated;
revoke all on function public.set_mod_vault_author_verified(uuid, boolean) from public;
grant execute on function public.set_mod_vault_author_verified(uuid, boolean) to authenticated;

create or replace function private.unlock_mod_vault_admin_for_duration(p_password text, p_duration_minutes integer)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_hash text;
  v_attempts integer;
  v_locked timestamptz;
  v_user uuid;
begin
  v_user := (select auth.uid());
  if v_user is null or not private.is_mod_vault_admin() then
    raise exception 'Admin account required';
  end if;
  if p_duration_minutes not in (10, 30, 60, 360) then
    raise exception 'Invalid admin unlock duration';
  end if;
  select failed_attempts, locked_until into v_attempts, v_locked
    from public.admin_security_attempts where user_id = v_user;
  if v_locked is not null and v_locked > now() then return false; end if;
  select password_hash into v_hash from public.admin_security_settings where id = true;
  if v_hash is null then raise exception 'Admin security password is not configured'; end if;
  if p_password is not null and extensions.crypt(p_password, v_hash) = v_hash then
    insert into public.admin_security_sessions(user_id, unlocked_until, updated_at)
    values (v_user, now() + make_interval(mins => p_duration_minutes), now())
    on conflict (user_id) do update
      set unlocked_until = excluded.unlocked_until, updated_at = now();
    insert into public.admin_security_attempts(user_id, failed_attempts, locked_until, updated_at)
    values (v_user, 0, null, now())
    on conflict (user_id) do update
      set failed_attempts = 0, locked_until = null, updated_at = now();
    return true;
  end if;
  insert into public.admin_security_attempts(user_id, failed_attempts, locked_until, updated_at)
  values (v_user, 1, null, now())
  on conflict (user_id) do update
    set failed_attempts = case
      when public.admin_security_attempts.locked_until is not null
       and public.admin_security_attempts.locked_until <= now() then 1
      else public.admin_security_attempts.failed_attempts + 1
    end,
    locked_until = case
      when (case
        when public.admin_security_attempts.locked_until is not null
         and public.admin_security_attempts.locked_until <= now() then 1
        else public.admin_security_attempts.failed_attempts + 1
      end) >= 5 then now() + interval '15 minutes'
      else null
    end,
    updated_at = now();
  return false;
end;
$$;

create or replace function public.unlock_mod_vault_admin_for_duration(p_password text, p_duration_minutes integer)
returns boolean language sql security invoker set search_path = ''
as $$ select private.unlock_mod_vault_admin_for_duration($1, $2); $$;

revoke all on function private.unlock_mod_vault_admin_for_duration(text, integer) from public;
grant execute on function private.unlock_mod_vault_admin_for_duration(text, integer) to authenticated;
revoke all on function public.unlock_mod_vault_admin_for_duration(text, integer) from public;
grant execute on function public.unlock_mod_vault_admin_for_duration(text, integer) to authenticated;
