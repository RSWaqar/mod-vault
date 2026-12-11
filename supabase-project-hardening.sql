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

create or replace view public.author_directory as
select id,handle,display_name,bio,avatar_url,created_at,is_admin,is_verified
from public.author_profiles
where is_public=true;
