-- MOD VAULT Supabase foundation
-- Run once in Supabase SQL Editor after creating the project.
-- This keeps the existing public catalogue and adds author submissions,
-- private Nexus identity records, and admin review support.
-- Never place Supabase secret keys or Nexus API keys in this file.

create extension if not exists pgcrypto;

-- Core catalogue. Existing catalogue fields are preserved.
create table if not exists public.mods (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  author_handle text not null default '@author',
  game text not null,
  category text not null default 'Other',
  description text not null,
  nexus_url text not null,
  version text,
  image_url text,
  tags text[] not null default '{}',
  requirements text,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.mods
  add column if not exists original_author text,
  add column if not exists nexus_mod_id bigint;

create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  game text default 'Multiple games',
  count integer not null default 0,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

-- Admins are allow-listed manually by the project owner.
-- No browser-side insert or update policy exists for this table.
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Public author profiles. Nexus verification data is deliberately stored
-- separately so authors cannot mark themselves as verified.
create table if not exists public.author_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  handle text not null unique,
  display_name text not null,
  bio text not null default '',
  avatar_url text,
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint author_profiles_handle_format
    check (handle ~ '^[A-Za-z0-9_]{3,24}$')
);

-- Author-submitted entries remain pending until an admin reviews them.
create table if not exists public.author_submissions (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.author_profiles(id) on delete cascade,
  title text not null,
  game text not null,
  category text not null default 'Other',
  description text not null,
  nexus_url text not null,
  version text,
  image_url text,
  tags text[] not null default '{}',
  requirements text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'needs_changes')),
  author_note text,
  reviewer_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint author_submissions_nexus_url
    check (nexus_url ~* '^https://(www\.)?nexusmods\.com/')
);

-- Nexus identity records are private. Only trusted server-side code should
-- write verification results. Do not expose Nexus tokens or API keys here.
create table if not exists public.author_nexus_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nexus_username text not null,
  nexus_member_id bigint,
  verified_at timestamptz,
  verification_method text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Admin action history. Server-side workflows will write audit events.
create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Link approved catalogue records to an author profile when appropriate.
alter table public.mods
  add column if not exists author_profile_id uuid
    references public.author_profiles(id) on delete set null;

-- Shared helper. SECURITY DEFINER avoids recursive RLS checks on admin_users.
create or replace function public.is_mod_vault_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users au
    where au.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_mod_vault_admin() from public;
grant execute on function public.is_mod_vault_admin() to anon, authenticated;

create or replace function public.set_mod_vault_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists author_profiles_updated_at on public.author_profiles;
create trigger author_profiles_updated_at
before update on public.author_profiles
for each row execute function public.set_mod_vault_updated_at();

drop trigger if exists author_submissions_updated_at on public.author_submissions;
create trigger author_submissions_updated_at
before update on public.author_submissions
for each row execute function public.set_mod_vault_updated_at();

drop trigger if exists author_nexus_accounts_updated_at on public.author_nexus_accounts;
create trigger author_nexus_accounts_updated_at
before update on public.author_nexus_accounts
for each row execute function public.set_mod_vault_updated_at();

-- Enable row-level security on every exposed table.
alter table public.mods enable row level security;
alter table public.collections enable row level security;
alter table public.admin_users enable row level security;
alter table public.author_profiles enable row level security;
alter table public.author_submissions enable row level security;
alter table public.author_nexus_accounts enable row level security;
alter table public.admin_audit_log enable row level security;

-- Remove old policies from the original starter schema before recreating them.
drop policy if exists "Anyone can read published mods" on public.mods;
drop policy if exists "Admins manage mods" on public.mods;
drop policy if exists "Anyone can read published collections" on public.collections;
drop policy if exists "Admins manage collections" on public.collections;
drop policy if exists "Admins can read admin list" on public.admin_users;

-- Catalogue: public reads published rows. Admins manage all rows.
drop policy if exists mods_public_read on public.mods;
create policy mods_public_read on public.mods
for select to anon, authenticated
using (published = true or (select public.is_mod_vault_admin()));

drop policy if exists mods_admin_manage on public.mods;
create policy mods_admin_manage on public.mods
for all to authenticated
using ((select public.is_mod_vault_admin()))
with check ((select public.is_mod_vault_admin()));

drop policy if exists collections_public_read on public.collections;
create policy collections_public_read on public.collections
for select to anon, authenticated
using (published = true or (select public.is_mod_vault_admin()));

drop policy if exists collections_admin_manage on public.collections;
create policy collections_admin_manage on public.collections
for all to authenticated
using ((select public.is_mod_vault_admin()))
with check ((select public.is_mod_vault_admin()));

-- Admin allow-list is readable by admins only. No client write policy.
drop policy if exists admin_users_admin_read on public.admin_users;
create policy admin_users_admin_read on public.admin_users
for select to authenticated
using ((select public.is_mod_vault_admin()));

-- Author directory profile visibility and account ownership.
drop policy if exists author_profiles_read on public.author_profiles;
create policy author_profiles_read on public.author_profiles
for select to anon, authenticated
using (
  is_public = true
  or user_id = (select auth.uid())
  or (select public.is_mod_vault_admin())
);

drop policy if exists author_profiles_insert_own on public.author_profiles;
create policy author_profiles_insert_own on public.author_profiles
for insert to authenticated
with check (user_id = (select auth.uid()));

drop policy if exists author_profiles_update_own on public.author_profiles;
create policy author_profiles_update_own on public.author_profiles
for update to authenticated
using (user_id = (select auth.uid()) or (select public.is_mod_vault_admin()))
with check (user_id = (select auth.uid()) or (select public.is_mod_vault_admin()));

-- Authors can submit and view their own entries. They cannot change review
-- status, reviewer notes, or delete submissions from the browser.
drop policy if exists author_submissions_read_own_or_admin on public.author_submissions;
create policy author_submissions_read_own_or_admin on public.author_submissions
for select to authenticated
using (
  exists (
    select 1 from public.author_profiles ap
    where ap.id = author_id and ap.user_id = (select auth.uid())
  )
  or (select public.is_mod_vault_admin())
);

drop policy if exists author_submissions_insert_own on public.author_submissions;
create policy author_submissions_insert_own on public.author_submissions
for insert to authenticated
with check (
  status = 'pending'
  and exists (
    select 1 from public.author_profiles ap
    where ap.id = author_id and ap.user_id = (select auth.uid())
  )
);

drop policy if exists author_submissions_admin_manage on public.author_submissions;
create policy author_submissions_admin_manage on public.author_submissions
for all to authenticated
using ((select public.is_mod_vault_admin()))
with check ((select public.is_mod_vault_admin()));

-- Private Nexus identity and audit records. Admins can inspect them.
drop policy if exists author_nexus_accounts_admin_read on public.author_nexus_accounts;
create policy author_nexus_accounts_admin_read on public.author_nexus_accounts
for select to authenticated
using ((select public.is_mod_vault_admin()));

drop policy if exists admin_audit_log_admin_read on public.admin_audit_log;
create policy admin_audit_log_admin_read on public.admin_audit_log
for select to authenticated
using ((select public.is_mod_vault_admin()));

-- Explicit browser privileges. RLS still decides which rows are visible.
revoke all on public.mods, public.collections, public.admin_users,
  public.author_profiles, public.author_submissions,
  public.author_nexus_accounts, public.admin_audit_log from anon, authenticated;

grant select on public.mods, public.collections to anon, authenticated;
grant insert, update, delete on public.mods, public.collections to authenticated;
grant select on public.admin_users to authenticated;

grant select on public.author_profiles to anon, authenticated;
grant insert (user_id, handle, display_name, bio, avatar_url, is_public)
  on public.author_profiles to authenticated;
grant update (handle, display_name, bio, avatar_url, is_public)
  on public.author_profiles to authenticated;

grant select, update, delete on public.author_submissions to authenticated;
grant insert (
  author_id, title, game, category, description, nexus_url,
  version, image_url, tags, requirements, author_note
) on public.author_submissions to authenticated;

grant select on public.author_nexus_accounts, public.admin_audit_log to authenticated;

-- Public directory view exposes profile fields only, never private Nexus data.
create or replace view public.author_directory
with (security_invoker = true)
as
select id, handle, display_name, bio, avatar_url, created_at
from public.author_profiles
where is_public = true;

grant select on public.author_directory to anon, authenticated;

-- IMPORTANT: After you create your own account under Authentication > Users,
-- add its UUID to admin_users using the SQL Editor. Do not expose admin access
-- through a public signup form. The exact insert will be done in a later step.
