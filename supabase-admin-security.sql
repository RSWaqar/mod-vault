-- MOD VAULT second admin password and database-enforced unlock.
-- IMPORTANT: Replace the sample password in the INSERT before running this file.
-- Use a new password that is different from your Supabase account password.
-- The database stores only a bcrypt hash, never the plaintext password.

create extension if not exists pgcrypto;

create table if not exists public.admin_security_settings (
  id boolean primary key default true check (id = true),
  password_hash text not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.admin_security_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
create table if not exists public.admin_security_sessions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  unlocked_until timestamptz not null,
  updated_at timestamptz not null default now()
);
alter table public.admin_security_settings enable row level security;
alter table public.admin_security_attempts enable row level security;
alter table public.admin_security_sessions enable row level security;
revoke all on public.admin_security_settings,public.admin_security_attempts,public.admin_security_sessions from anon,authenticated;

-- CHANGE THE TEXT BELOW to your own separate admin password before execution.
insert into public.admin_security_settings(id,password_hash)
values(true,extensions.crypt('REPLACE_WITH_YOUR_OWN_LONG_UNIQUE_ADMIN_PASSWORD',extensions.gen_salt('bf',12)))
on conflict(id) do update set password_hash=excluded.password_hash,updated_at=now();

create or replace function public.is_mod_vault_admin_unlocked()
returns boolean language sql stable security definer set search_path=''
as $$
 select public.is_mod_vault_admin() and exists(
   select 1 from public.admin_security_sessions s
   where s.user_id=(select auth.uid()) and s.unlocked_until>now()
 );
$$;
revoke all on function public.is_mod_vault_admin_unlocked() from public;
grant execute on function public.is_mod_vault_admin_unlocked() to authenticated;

create or replace function public.unlock_mod_vault_admin(p_password text)
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_hash text; v_attempts integer; v_locked timestamptz; v_user uuid;
begin
 v_user:=(select auth.uid());
 if v_user is null or not public.is_mod_vault_admin() then raise exception 'Admin account required'; end if;
 select failed_attempts,locked_until into v_attempts,v_locked from public.admin_security_attempts where user_id=v_user;
 if v_locked is not null and v_locked>now() then return false; end if;
 select password_hash into v_hash from public.admin_security_settings where id=true;
 if v_hash is null then raise exception 'Admin security password is not configured'; end if;
 if p_password is not null and extensions.crypt(p_password,v_hash)=v_hash then
   insert into public.admin_security_sessions(user_id,unlocked_until,updated_at)
   values(v_user,now()+interval '30 minutes',now())
   on conflict(user_id) do update set unlocked_until=excluded.unlocked_until,updated_at=now();
   insert into public.admin_security_attempts(user_id,failed_attempts,locked_until,updated_at)
   values(v_user,0,null,now())
   on conflict(user_id) do update set failed_attempts=0,locked_until=null,updated_at=now();
   return true;
 end if;
 insert into public.admin_security_attempts(user_id,failed_attempts,locked_until,updated_at)
 values(v_user,1,null,now())
 on conflict(user_id) do update set
   failed_attempts=case when public.admin_security_attempts.locked_until is not null and public.admin_security_attempts.locked_until<=now() then 1 else public.admin_security_attempts.failed_attempts+1 end,
   locked_until=case when (case when public.admin_security_attempts.locked_until is not null and public.admin_security_attempts.locked_until<=now() then 1 else public.admin_security_attempts.failed_attempts+1 end)>=5 then now()+interval '15 minutes' else null end,
   updated_at=now();
 return false;
end;
$$;
revoke all on function public.unlock_mod_vault_admin(text) from public;
grant execute on function public.unlock_mod_vault_admin(text) to authenticated;

-- Require the second password unlock for all sensitive admin table access.
drop policy if exists mods_public_read on public.mods;
create policy mods_public_read on public.mods for select to anon,authenticated
using (published=true or (select public.is_mod_vault_admin_unlocked()));
drop policy if exists mods_admin_manage on public.mods;
create policy mods_admin_manage on public.mods for all to authenticated
using ((select public.is_mod_vault_admin_unlocked()))
with check ((select public.is_mod_vault_admin_unlocked()));
drop policy if exists collections_public_read on public.collections;
create policy collections_public_read on public.collections for select to anon,authenticated
using (published=true or (select public.is_mod_vault_admin_unlocked()));
drop policy if exists collections_admin_manage on public.collections;
create policy collections_admin_manage on public.collections for all to authenticated
using ((select public.is_mod_vault_admin_unlocked()))
with check ((select public.is_mod_vault_admin_unlocked()));
drop policy if exists author_submissions_admin_manage on public.author_submissions;
create policy author_submissions_admin_manage on public.author_submissions for all to authenticated
using ((select public.is_mod_vault_admin_unlocked()))
with check ((select public.is_mod_vault_admin_unlocked()));
drop policy if exists author_nexus_accounts_admin_read on public.author_nexus_accounts;
create policy author_nexus_accounts_admin_read on public.author_nexus_accounts for select to authenticated
using ((select public.is_mod_vault_admin_unlocked()));
drop policy if exists admin_users_admin_read on public.admin_users;
create policy admin_users_admin_read on public.admin_users for select to authenticated
using ((select public.is_mod_vault_admin_unlocked()));
drop policy if exists admin_audit_log_admin_read on public.admin_audit_log;
create policy admin_audit_log_admin_read on public.admin_audit_log for select to authenticated
using ((select public.is_mod_vault_admin_unlocked()));

create or replace function public.admin_review_submission(
 p_submission_id uuid,p_status text,p_reviewer_note text default null
) returns void language plpgsql security definer set search_path=''
as $$
declare v_submission public.author_submissions%rowtype; v_handle text;
begin
 if not public.is_mod_vault_admin_unlocked() then raise exception 'Admin second-password unlock required'; end if;
 if p_status not in ('approved','rejected','needs_changes') then raise exception 'Invalid review status'; end if;
 select * into v_submission from public.author_submissions where id=p_submission_id for update;
 if not found then raise exception 'Submission not found'; end if;
 if v_submission.status in ('approved','rejected') then raise exception 'This submission has already been closed'; end if;
 if p_status='approved' then
  select handle into v_handle from public.author_profiles where id=v_submission.author_id;
  insert into public.mods(title,author_handle,original_author,game,category,description,nexus_url,version,image_url,tags,requirements,published,author_profile_id,nexus_mod_id)
  values(v_submission.title,'@'||v_handle,'@'||v_handle,v_submission.game,v_submission.category,v_submission.description,v_submission.nexus_url,v_submission.version,v_submission.image_url,v_submission.tags,v_submission.requirements,true,v_submission.author_id,
   case when v_submission.nexus_url ~* '/mods/[0-9]+' then substring(v_submission.nexus_url from '/mods/([0-9]+)')::bigint else null end);
 end if;
 update public.author_submissions set status=p_status,reviewer_note=p_reviewer_note,reviewed_by=auth.uid(),reviewed_at=now() where id=p_submission_id;
 insert into public.admin_audit_log(actor_user_id,action,entity_type,entity_id,details)
 values(auth.uid(),p_status,'author_submission',p_submission_id::text,jsonb_build_object('reviewer_note',p_reviewer_note));
end;
$$;
revoke all on function public.admin_review_submission(uuid,text,text) from public;
grant execute on function public.admin_review_submission(uuid,text,text) to authenticated;
