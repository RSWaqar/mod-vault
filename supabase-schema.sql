-- MOD VAULT database setup for Supabase
-- Run this in Supabase Dashboard > SQL Editor.
create extension if not exists pgcrypto;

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

create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  game text default 'Multiple games',
  count integer not null default 0,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

-- Admin accounts are explicitly allow-listed here.
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);

alter table public.mods enable row level security;
alter table public.collections enable row level security;
alter table public.admin_users enable row level security;

create or replace function public.is_mod_vault_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;

drop policy if exists "Anyone can read published mods" on public.mods;
create policy "Anyone can read published mods" on public.mods
for select using (published = true or public.is_mod_vault_admin());

drop policy if exists "Admins manage mods" on public.mods;
create policy "Admins manage mods" on public.mods
for all using (public.is_mod_vault_admin()) with check (public.is_mod_vault_admin());

drop policy if exists "Anyone can read published collections" on public.collections;
create policy "Anyone can read published collections" on public.collections
for select using (published = true or public.is_mod_vault_admin());

drop policy if exists "Admins manage collections" on public.collections;
create policy "Admins manage collections" on public.collections
for all using (public.is_mod_vault_admin()) with check (public.is_mod_vault_admin());

drop policy if exists "Admins can read admin list" on public.admin_users;
create policy "Admins can read admin list" on public.admin_users
for select using (public.is_mod_vault_admin());

-- After creating your account in Supabase Authentication > Users,
-- replace YOUR_AUTH_USER_UUID below and run this insert:
-- insert into public.admin_users (user_id) values ('YOUR_AUTH_USER_UUID');
