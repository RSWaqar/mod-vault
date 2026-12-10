-- MOD VAULT modpack-first architecture.
-- Additive migration. Keeps existing accounts, admin security, collections and entries intact.
-- Run after supabase-schema.sql, supabase-admin-security.sql,
-- supabase-author-admin-sync.sql and supabase-rsw-rebuilt.sql.

create table if not exists public.modpacks (
  id uuid primary key default gen_random_uuid(),
  creator_profile_id uuid not null references public.author_profiles(id) on delete restrict,
  title text not null,
  slug text not null,
  game_title text not null,
  game_domain text,
  game_version text not null,
  dlc text[] not null default '{}',
  summary text not null default '',
  description text not null default '',
  compatibility_notes text not null default '',
  installation_guide text not null default '',
  troubleshooting text not null default '',
  status text not null default 'draft'
    check (status in ('draft','pending','published','rejected','archived')),
  reviewer_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (creator_profile_id, slug)
);

create table if not exists public.modpack_entries (
  id uuid primary key default gen_random_uuid(),
  modpack_id uuid not null references public.modpacks(id) on delete cascade,
  position integer not null check (position > 0),
  entry_type text not null default 'nexus_mod'
    check (entry_type in ('nexus_mod','official_module','manual_link')),
  title text not null,
  nexus_game_domain text,
  nexus_mod_id bigint,
  source_url text,
  group_name text not null default 'General',
  creator_notes text not null default '',
  install_note text not null default '',
  compatibility_note text not null default '',
  optional boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (modpack_id, position),
  check (
    (entry_type='nexus_mod' and nexus_game_domain is not null and nexus_mod_id is not null
      and source_url ~* '^https://(www\.)?nexusmods\.com/')
    or
    (entry_type='official_module')
    or
    (entry_type='manual_link' and source_url ~* '^https://')
  )
);

create index if not exists modpacks_public_listing
  on public.modpacks(status, game_title, game_version);
create index if not exists modpacks_creator_listing
  on public.modpacks(creator_profile_id, updated_at desc);
create index if not exists modpack_entries_order
  on public.modpack_entries(modpack_id, position);
create index if not exists modpack_entries_nexus_id
  on public.modpack_entries(nexus_game_domain, nexus_mod_id)
  where nexus_mod_id is not null;

alter table public.modpacks enable row level security;
alter table public.modpack_entries enable row level security;

drop policy if exists modpacks_public_read on public.modpacks;
create policy modpacks_public_read on public.modpacks
for select to anon, authenticated
using (
  status='published'
  or creator_profile_id in (
    select ap.id from public.author_profiles ap where ap.user_id=(select auth.uid())
  )
  or (select public.is_mod_vault_admin_unlocked())
);

drop policy if exists modpacks_creator_insert on public.modpacks;
create policy modpacks_creator_insert on public.modpacks
for insert to authenticated
with check (
  status in ('draft','pending')
  and creator_profile_id in (
    select ap.id from public.author_profiles ap where ap.user_id=(select auth.uid())
  )
);

drop policy if exists modpacks_creator_update on public.modpacks;
create policy modpacks_creator_update on public.modpacks
for update to authenticated
using (
  creator_profile_id in (
    select ap.id from public.author_profiles ap where ap.user_id=(select auth.uid())
  )
  or (select public.is_mod_vault_admin_unlocked())
)
with check (
  (creator_profile_id in (
    select ap.id from public.author_profiles ap where ap.user_id=(select auth.uid())
  ) and status in ('draft','pending','rejected'))
  or (select public.is_mod_vault_admin_unlocked())
);

drop policy if exists modpacks_creator_delete on public.modpacks;
create policy modpacks_creator_delete on public.modpacks
for delete to authenticated
using (
  (creator_profile_id in (
    select ap.id from public.author_profiles ap where ap.user_id=(select auth.uid())
  ) and status in ('draft','rejected'))
  or (select public.is_mod_vault_admin_unlocked())
);

drop policy if exists modpack_entries_public_read on public.modpack_entries;
create policy modpack_entries_public_read on public.modpack_entries
for select to anon, authenticated
using (
  exists (
    select 1 from public.modpacks mp
    where mp.id=modpack_id and (
      mp.status='published'
      or mp.creator_profile_id in (
        select ap.id from public.author_profiles ap where ap.user_id=(select auth.uid())
      )
      or (select public.is_mod_vault_admin_unlocked())
    )
  )
);

drop policy if exists modpack_entries_creator_insert on public.modpack_entries;
create policy modpack_entries_creator_insert on public.modpack_entries
for insert to authenticated
with check (
  exists (
    select 1 from public.modpacks mp
    where mp.id=modpack_id and (
      mp.creator_profile_id in (
        select ap.id from public.author_profiles ap where ap.user_id=(select auth.uid())
      )
      or (select public.is_mod_vault_admin_unlocked())
    )
  )
);

drop policy if exists modpack_entries_creator_update on public.modpack_entries;
create policy modpack_entries_creator_update on public.modpack_entries
for update to authenticated
using (
  exists (
    select 1 from public.modpacks mp
    where mp.id=modpack_id and (
      mp.creator_profile_id in (
        select ap.id from public.author_profiles ap where ap.user_id=(select auth.uid())
      )
      or (select public.is_mod_vault_admin_unlocked())
    )
  )
)
with check (
  exists (
    select 1 from public.modpacks mp
    where mp.id=modpack_id and (
      mp.creator_profile_id in (
        select ap.id from public.author_profiles ap where ap.user_id=(select auth.uid())
      )
      or (select public.is_mod_vault_admin_unlocked())
    )
  )
);

drop policy if exists modpack_entries_creator_delete on public.modpack_entries;
create policy modpack_entries_creator_delete on public.modpack_entries
for delete to authenticated
using (
  exists (
    select 1 from public.modpacks mp
    where mp.id=modpack_id and (
      mp.creator_profile_id in (
        select ap.id from public.author_profiles ap where ap.user_id=(select auth.uid())
      )
      or (select public.is_mod_vault_admin_unlocked())
    )
  )
);

revoke all on public.modpacks, public.modpack_entries from anon, authenticated;
grant select on public.modpacks, public.modpack_entries to anon, authenticated;
grant insert, update, delete on public.modpacks, public.modpack_entries to authenticated;

drop trigger if exists modpacks_updated_at on public.modpacks;
create trigger modpacks_updated_at before update on public.modpacks
for each row execute function public.set_mod_vault_updated_at();

drop trigger if exists modpack_entries_updated_at on public.modpack_entries;
create trigger modpack_entries_updated_at before update on public.modpack_entries
for each row execute function public.set_mod_vault_updated_at();

-- Convert the existing RSW REBUILT collection into the new modpack tables.
-- Existing hand-written notes and positions are preserved. No Nexus API metadata
-- is fetched or copied by this migration.
do $$
declare
  v_collection_id uuid;
  v_creator_id uuid;
  v_pack_id uuid;
begin
  select id into v_collection_id
  from public.collections
  where slug='rsw-rebuilt'
  limit 1;

  select id into v_creator_id
  from public.author_profiles
  where handle ilike 'RSWaqar'
  limit 1;

  if v_collection_id is not null and v_creator_id is not null then
    insert into public.modpacks(
      creator_profile_id,title,slug,game_title,game_domain,game_version,dlc,
      summary,description,compatibility_notes,installation_guide,status,published_at
    )
    values(
      v_creator_id,'RSW REBUILT','rsw-rebuilt',
      'Mount & Blade II: Bannerlord','mountandblade2bannerlord','1.4.8',
      array['War Sails'],
      'Vanilla+ Gore, Physics, Gear & Diplomacy Build',
      'A curated Bannerlord setup focused on gore, ragdoll physics, equipment, character customisation and diplomacy.',
      'Targets Bannerlord v1.4.8 with War Sails. Check every original Nexus page for current compatibility and dependencies.',
      'Follow the numbered load order. Review each entry note before installing. Keep the official TaleWorlds modules in their listed positions.',
      'published',now()
    )
    on conflict (creator_profile_id,slug) do update set
      title=excluded.title,
      game_title=excluded.game_title,
      game_domain=excluded.game_domain,
      game_version=excluded.game_version,
      dlc=excluded.dlc,
      summary=excluded.summary,
      description=excluded.description,
      compatibility_notes=excluded.compatibility_notes,
      installation_guide=excluded.installation_guide
    returning id into v_pack_id;

    insert into public.modpack_entries(
      modpack_id,position,entry_type,title,nexus_game_domain,nexus_mod_id,
      source_url,group_name,creator_notes,install_note
    )
    select
      v_pack_id,ce.position,
      case when ce.entry_type='official' then 'official_module' else 'nexus_mod' end,
      ce.title,
      ce.nexus_game_domain,
      ce.nexus_mod_id,
      ce.source_url,
      ce.group_name,
      ce.curator_description,
      coalesce(ce.install_note,'')
    from public.collection_entries ce
    where ce.collection_id=v_collection_id
    on conflict (modpack_id,position) do update set
      entry_type=excluded.entry_type,
      title=excluded.title,
      nexus_game_domain=excluded.nexus_game_domain,
      nexus_mod_id=excluded.nexus_mod_id,
      source_url=excluded.source_url,
      group_name=excluded.group_name,
      creator_notes=excluded.creator_notes,
      install_note=excluded.install_note;
  end if;
end;
$$;


-- Tighten creator permissions. Published packs are read-only for their creators.
drop policy if exists modpacks_creator_update on public.modpacks;
create policy modpacks_creator_update on public.modpacks
for update to authenticated
using (
  (creator_profile_id in (select ap.id from public.author_profiles ap where ap.user_id=(select auth.uid()))
   and status in ('draft','pending','rejected'))
  or (select public.is_mod_vault_admin_unlocked())
)
with check (
  (creator_profile_id in (select ap.id from public.author_profiles ap where ap.user_id=(select auth.uid()))
   and status in ('draft','pending','rejected'))
  or (select public.is_mod_vault_admin_unlocked())
);

drop policy if exists modpack_entries_creator_insert on public.modpack_entries;
create policy modpack_entries_creator_insert on public.modpack_entries
for insert to authenticated
with check (exists (
  select 1 from public.modpacks mp where mp.id=modpack_id and (
    (mp.creator_profile_id in (select ap.id from public.author_profiles ap where ap.user_id=(select auth.uid()))
     and mp.status in ('draft','pending','rejected'))
    or (select public.is_mod_vault_admin_unlocked())
  )
));

drop policy if exists modpack_entries_creator_update on public.modpack_entries;
create policy modpack_entries_creator_update on public.modpack_entries
for update to authenticated
using (exists (
  select 1 from public.modpacks mp where mp.id=modpack_id and (
    (mp.creator_profile_id in (select ap.id from public.author_profiles ap where ap.user_id=(select auth.uid()))
     and mp.status in ('draft','pending','rejected'))
    or (select public.is_mod_vault_admin_unlocked())
  )
))
with check (exists (
  select 1 from public.modpacks mp where mp.id=modpack_id and (
    (mp.creator_profile_id in (select ap.id from public.author_profiles ap where ap.user_id=(select auth.uid()))
     and mp.status in ('draft','pending','rejected'))
    or (select public.is_mod_vault_admin_unlocked())
  )
));

drop policy if exists modpack_entries_creator_delete on public.modpack_entries;
create policy modpack_entries_creator_delete on public.modpack_entries
for delete to authenticated
using (exists (
  select 1 from public.modpacks mp where mp.id=modpack_id and (
    (mp.creator_profile_id in (select ap.id from public.author_profiles ap where ap.user_id=(select auth.uid()))
     and mp.status in ('draft','pending','rejected'))
    or (select public.is_mod_vault_admin_unlocked())
  )
));

create or replace function public.guard_modpack_creator_fields()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  if not public.is_mod_vault_admin_unlocked() then
    if new.creator_profile_id is distinct from old.creator_profile_id
       or new.reviewer_note is distinct from old.reviewer_note
       or new.reviewed_by is distinct from old.reviewed_by
       or new.reviewed_at is distinct from old.reviewed_at
       or new.published_at is distinct from old.published_at
       or new.status not in ('draft','pending','rejected') then
      raise exception 'Only an unlocked admin can change ownership or review fields';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists modpacks_guard_creator_fields on public.modpacks;
create trigger modpacks_guard_creator_fields
before update on public.modpacks
for each row execute function public.guard_modpack_creator_fields();

-- The public read policies call this helper. It safely returns false for anonymous users.
grant execute on function public.is_mod_vault_admin_unlocked() to anon, authenticated;
