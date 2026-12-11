-- MOD VAULT verified creator control.
alter table public.author_profiles
  add column if not exists is_verified boolean not null default false;

drop policy if exists author_profiles_update_own on public.author_profiles;
create policy author_profiles_update_own on public.author_profiles
  for update to authenticated
  using ((user_id = (select auth.uid())) or (select public.is_mod_vault_admin_unlocked()))
  with check ((user_id = (select auth.uid())) or (select public.is_mod_vault_admin_unlocked()));

grant select, update on public.author_profiles to authenticated;
