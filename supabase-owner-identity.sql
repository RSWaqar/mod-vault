-- MOD VAULT exclusive owner identity marker.
-- Run once in Supabase SQL Editor. The marker is stored in the database,
-- not inferred from a display name or hardcoded in frontend components.

alter table public.author_profiles
  add column if not exists is_owner boolean not null default false;

-- Mark the existing owner profile once. Future rendering uses only is_owner.
update public.author_profiles
set is_owner = true
where lower(handle) = 'rswaqar'
  and is_admin = true;

-- Prevent browser clients from assigning or changing the owner marker.
revoke update (is_owner) on public.author_profiles from anon, authenticated;

create or replace view public.author_directory
with (security_invoker = true)
as
select id, handle, display_name, bio, avatar_url, created_at,
       is_admin, is_verified, is_owner
from public.author_profiles
where is_public = true;

grant select on public.author_directory to anon, authenticated;
