-- MOD VAULT CMS foundation. Published content is separated from private drafts
-- so public reads can never expose unpublished editor data.

create table if not exists public.site_pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]*$'),
  title text not null,
  content jsonb not null default '{}'::jsonb,
  version integer not null default 1 check (version > 0),
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.site_page_drafts (
  page_slug text primary key check (page_slug ~ '^[a-z0-9][a-z0-9-]*$'),
  title text not null,
  content jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.site_settings (
  setting_key text primary key check (setting_key ~ '^[a-z0-9][a-z0-9_.-]*$'),
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.site_setting_drafts (
  setting_key text primary key check (setting_key ~ '^[a-z0-9][a-z0-9_.-]*$'),
  value jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.site_media_assets (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null default 'mod-vault-media',
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp','image/avif')),
  byte_size bigint not null check (byte_size > 0 and byte_size <= 10485760),
  alt_text text not null default '',
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.site_content_revisions (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('page','setting','media')),
  entity_key text not null,
  snapshot jsonb not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists site_content_revisions_entity_idx
  on public.site_content_revisions(entity_type, entity_key, created_at desc);

alter table public.site_pages enable row level security;
alter table public.site_page_drafts enable row level security;
alter table public.site_settings enable row level security;
alter table public.site_setting_drafts enable row level security;
alter table public.site_media_assets enable row level security;
alter table public.site_content_revisions enable row level security;

drop policy if exists site_pages_public_read on public.site_pages;
create policy site_pages_public_read on public.site_pages
  for select to anon, authenticated using (true);
drop policy if exists site_pages_admin_manage on public.site_pages;
create policy site_pages_admin_manage on public.site_pages
  for all to authenticated
  using ((select public.is_mod_vault_admin_unlocked()))
  with check ((select public.is_mod_vault_admin_unlocked()));

drop policy if exists site_page_drafts_admin_manage on public.site_page_drafts;
create policy site_page_drafts_admin_manage on public.site_page_drafts
  for all to authenticated
  using ((select public.is_mod_vault_admin_unlocked()))
  with check ((select public.is_mod_vault_admin_unlocked()));

drop policy if exists site_settings_public_read on public.site_settings;
create policy site_settings_public_read on public.site_settings
  for select to anon, authenticated using (true);
drop policy if exists site_settings_admin_manage on public.site_settings;
create policy site_settings_admin_manage on public.site_settings
  for all to authenticated
  using ((select public.is_mod_vault_admin_unlocked()))
  with check ((select public.is_mod_vault_admin_unlocked()));

drop policy if exists site_setting_drafts_admin_manage on public.site_setting_drafts;
create policy site_setting_drafts_admin_manage on public.site_setting_drafts
  for all to authenticated
  using ((select public.is_mod_vault_admin_unlocked()))
  with check ((select public.is_mod_vault_admin_unlocked()));

drop policy if exists site_media_assets_admin_manage on public.site_media_assets;
create policy site_media_assets_admin_manage on public.site_media_assets
  for all to authenticated
  using ((select public.is_mod_vault_admin_unlocked()))
  with check ((select public.is_mod_vault_admin_unlocked()));

drop policy if exists site_content_revisions_admin_manage on public.site_content_revisions;
create policy site_content_revisions_admin_manage on public.site_content_revisions
  for all to authenticated
  using ((select public.is_mod_vault_admin_unlocked()))
  with check ((select public.is_mod_vault_admin_unlocked()));

grant select on public.site_pages, public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_pages, public.site_settings to authenticated;
grant select, insert, update, delete on
  public.site_page_drafts,
  public.site_setting_drafts,
  public.site_media_assets,
  public.site_content_revisions
to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'mod-vault-media',
  'mod-vault-media',
  true,
  10485760,
  array['image/jpeg','image/png','image/webp','image/avif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists mod_vault_media_public_read on storage.objects;
create policy mod_vault_media_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'mod-vault-media');

drop policy if exists mod_vault_media_admin_insert on storage.objects;
create policy mod_vault_media_admin_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'mod-vault-media'
    and (select public.is_mod_vault_admin_unlocked())
  );

drop policy if exists mod_vault_media_admin_update on storage.objects;
create policy mod_vault_media_admin_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'mod-vault-media'
    and (select public.is_mod_vault_admin_unlocked())
  )
  with check (
    bucket_id = 'mod-vault-media'
    and (select public.is_mod_vault_admin_unlocked())
  );

drop policy if exists mod_vault_media_admin_delete on storage.objects;
create policy mod_vault_media_admin_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'mod-vault-media'
    and (select public.is_mod_vault_admin_unlocked())
  );
