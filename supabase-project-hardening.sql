-- MOD VAULT project hardening
-- Applied to Supabase project fwjsrquadpcajzdrllzh on 2026-12-11.
-- Adds indexes for previously unindexed foreign keys.
-- Disables the retired individual-mod submission RPCs.
-- Removes direct Data API execution from trigger-only functions and the legacy unlock RPC.
-- Extends the public author directory with the verification flag.

create index if not exists idx_admin_audit_log_actor_user_id
  on public.admin_audit_log (actor_user_id);
create index if not exists idx_author_submissions_author_id
  on public.author_submissions (author_id);
create index if not exists idx_author_submissions_reviewed_by
  on public.author_submissions (reviewed_by);
create index if not exists idx_modpacks_reviewed_by
  on public.modpacks (reviewed_by);
create index if not exists idx_mods_author_profile_id
  on public.mods (author_profile_id);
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
as $
  select exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()));
$;

create or replace function private.is_mod_vault_admin_unlocked()
returns boolean language sql stable security definer set search_path = ''
as $
  select private.is_mod_vault_admin() and exists (
    select 1 from public.admin_security_sessions s
    where s.user_id = (select auth.uid()) and s.unlocked_until > now()
  );
$;

revoke all on function private.is_mod_vault_admin() from public;
revoke all on function private.is_mod_vault_admin_unlocked() from public;
grant execute on function private.is_mod_vault_admin() to anon, authenticated;
grant execute on function private.is_mod_vault_admin_unlocked() to anon, authenticated;

create or replace function public.is_mod_vault_admin()
returns boolean language sql stable security invoker set search_path = ''
as $ select private.is_mod_vault_admin(); $;

create or replace function public.is_mod_vault_admin_unlocked()
returns boolean language sql stable security invoker set search_path = ''
as $ select private.is_mod_vault_admin_unlocked(); $;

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
