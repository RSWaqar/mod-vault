-- MOD VAULT verified creator authorization.
alter table public.author_profiles
  add column if not exists is_verified boolean not null default false;

drop policy if exists author_profiles_update_own on public.author_profiles;
create policy author_profiles_update_own on public.author_profiles
  for update to authenticated
  using ((user_id = (select auth.uid())) or (select public.is_mod_vault_admin_unlocked()))
  with check ((user_id = (select auth.uid())) or (select public.is_mod_vault_admin_unlocked()));

revoke insert, update on table public.author_profiles from authenticated;
grant insert(user_id, handle, display_name, bio, is_public)
  on table public.author_profiles to authenticated;
grant update(handle, display_name, bio, avatar_url, is_public)
  on table public.author_profiles to authenticated;

create or replace function public.set_mod_vault_author_verified(
  p_profile_id uuid,
  p_is_verified boolean
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null
     or not (select public.is_mod_vault_admin_unlocked()) then
    raise exception 'Admin unlock required';
  end if;
  update public.author_profiles
    set is_verified = p_is_verified
    where id = p_profile_id;
  return found;
end;
$$;

revoke all on function public.set_mod_vault_author_verified(uuid, boolean) from public;
grant execute on function public.set_mod_vault_author_verified(uuid, boolean) to authenticated;
