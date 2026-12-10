-- MOD VAULT admin-author sync and direct publishing.
-- Run once in Supabase SQL Editor after the existing admin security migration.

alter table public.author_profiles
  add column if not exists is_admin boolean not null default false;

alter table public.author_submissions
  add column if not exists source_type text not null default 'nexus';

alter table public.mods
  add column if not exists source_type text not null default 'nexus';

alter table public.author_submissions
  drop constraint if exists author_submissions_nexus_url;
alter table public.author_submissions
  drop constraint if exists author_submissions_source_link_check;
alter table public.author_submissions
  add constraint author_submissions_source_link_check check (
    (source_type = 'nexus' and nexus_url ~* '^https://(www\.)?nexusmods\.com/')
    or
    (source_type = 'google_drive' and nexus_url ~* '^https://(drive|docs)\.google\.com/')
  );

alter table public.author_submissions
  drop constraint if exists author_submissions_source_type_check;
alter table public.author_submissions
  add constraint author_submissions_source_type_check
  check (source_type in ('nexus','google_drive'));

alter table public.mods
  drop constraint if exists mods_source_type_check;
alter table public.mods
  add constraint mods_source_type_check
  check (source_type in ('nexus','google_drive'));

-- Keep the ADMIN marker controlled by the admin allowlist, never by profile form input.
create or replace function public.sync_author_profile_admin_flag()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'admin_users' then
    if tg_op = 'DELETE' then
      update public.author_profiles set is_admin = false where user_id = old.user_id;
      return old;
    end if;
    update public.author_profiles set is_admin = true where user_id = new.user_id;
    return new;
  end if;

  new.is_admin := exists (
    select 1 from public.admin_users au where au.user_id = new.user_id
  );
  return new;
end;
$$;

drop trigger if exists author_profiles_sync_admin_flag on public.author_profiles;
create trigger author_profiles_sync_admin_flag
before insert or update of user_id on public.author_profiles
for each row execute function public.sync_author_profile_admin_flag();

drop trigger if exists admin_users_sync_author_profile on public.admin_users;
create trigger admin_users_sync_author_profile
after insert or update of user_id or delete on public.admin_users
for each row execute function public.sync_author_profile_admin_flag();

update public.author_profiles ap
set is_admin = exists (
  select 1 from public.admin_users au where au.user_id = ap.user_id
);

create or replace view public.author_directory
with (security_invoker = true)
as
select id, handle, display_name, bio, avatar_url, created_at, is_admin
from public.author_profiles
where is_public = true;

grant select on public.author_directory to anon, authenticated;

-- One account, one profile. An allow-listed admin gets direct publishing only
-- while the separate database-enforced admin unlock remains active.
create or replace function public.author_submit_mod(
  p_title text,
  p_game text,
  p_category text,
  p_description text,
  p_source_url text,
  p_source_type text,
  p_version text default null,
  p_image_url text default null,
  p_tags text[] default '{}',
  p_requirements text default null,
  p_author_note text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_author public.author_profiles%rowtype;
  v_is_admin boolean;
  v_direct_publish boolean;
  v_submission_id uuid;
begin
  if v_user is null then
    raise exception 'Sign in before submitting a mod';
  end if;

  select * into v_author
  from public.author_profiles
  where user_id = v_user;

  if not found then
    raise exception 'Create your author profile before submitting a mod';
  end if;

  if length(trim(coalesce(p_title,''))) = 0
     or length(trim(coalesce(p_game,''))) = 0
     or length(trim(coalesce(p_description,''))) = 0 then
    raise exception 'Title, game and description are required';
  end if;

  v_is_admin := public.is_mod_vault_admin();
  v_direct_publish := v_is_admin and public.is_mod_vault_admin_unlocked();

  if p_source_type not in ('nexus','google_drive') then
    raise exception 'Choose a supported mod link type';
  end if;

  if p_source_type = 'nexus'
     and coalesce(p_source_url,'') !~* '^https://(www\.)?nexusmods\.com/' then
    raise exception 'Enter a valid HTTPS Nexus Mods URL';
  end if;

  if p_source_type = 'google_drive' then
    if not v_direct_publish then
      raise exception 'Google Drive publishing requires your unlocked admin account';
    end if;
    if coalesce(p_source_url,'') !~* '^https://(drive|docs)\.google\.com/' then
      raise exception 'Enter a valid HTTPS Google Drive link';
    end if;
  end if;

  if v_is_admin and not v_direct_publish and p_source_type = 'google_drive' then
    raise exception 'Unlock Admin Control before publishing Google Drive links';
  end if;

  insert into public.author_submissions(
    author_id,title,game,category,description,nexus_url,source_type,
    version,image_url,tags,requirements,status,author_note,reviewed_by,reviewed_at
  )
  values(
    v_author.id,trim(p_title),trim(p_game),coalesce(nullif(trim(p_category),''),'Other'),
    trim(p_description),trim(p_source_url),p_source_type,
    nullif(trim(coalesce(p_version,'')),''),nullif(trim(coalesce(p_image_url,'')),''),
    coalesce(p_tags,'{}'),nullif(trim(coalesce(p_requirements,'')),''),
    case when v_direct_publish then 'approved' else 'pending' end,
    nullif(trim(coalesce(p_author_note,'')),''),
    case when v_direct_publish then v_user else null end,
    case when v_direct_publish then now() else null end
  )
  returning id into v_submission_id;

  if v_direct_publish then
    insert into public.mods(
      title,author_handle,original_author,game,category,description,nexus_url,
      source_type,version,image_url,tags,requirements,published,author_profile_id,nexus_mod_id
    )
    values(
      trim(p_title),'@'||v_author.handle,'@'||v_author.handle,trim(p_game),
      coalesce(nullif(trim(p_category),''),'Other'),trim(p_description),
      trim(p_source_url),p_source_type,nullif(trim(coalesce(p_version,'')),''),
      nullif(trim(coalesce(p_image_url,'')),''),coalesce(p_tags,'{}'),
      nullif(trim(coalesce(p_requirements,'')),''),true,v_author.id,
      case when p_source_type='nexus' and p_source_url ~* '/mods/[0-9]+'
        then substring(p_source_url from '/mods/([0-9]+)')::bigint else null end
    );

    insert into public.admin_audit_log(actor_user_id,action,entity_type,entity_id,details)
    values(v_user,'direct_publish','author_submission',v_submission_id::text,
      jsonb_build_object('title',trim(p_title),'source_type',p_source_type));

    return 'published';
  end if;

  return 'pending';
end;
$$;

revoke all on function public.author_submit_mod(text,text,text,text,text,text,text,text,text[],text,text) from public;
grant execute on function public.author_submit_mod(text,text,text,text,text,text,text,text,text[],text,text) to authenticated;
