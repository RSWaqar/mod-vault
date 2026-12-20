-- MOD VAULT security and data fixes, 2026-12-20.
-- Safe to run more than once. Applied to project fwjsrquadpcajzdrllzh as migration
-- "security_and_rsw_rebuilt_data_fixes_2026_12_20".
--
-- 1. Links in modpack entries must be https:// (blocks javascript: and other unsafe links).
-- 2. Only verified creators, admins, or an unlocked admin can move a pack to "pending".
-- 3. Adds original_author / original_author_url to modpack entries.
-- 4. Corrects RSW REBUILT entries checked against nexusmods.com on 2026-12-20:
--    - 28 GT_CarbonBody:        4193 (a helmet, "closed burgonet") -> 13428
--    - 31 Hairstyles DLX:       3787 (hidden on Nexus)             -> 4762
--    - 33 Perfect Fire Arrows:  1778 ("Hallow Plate Armor")        -> 3303
--    - 38 Bellum Civile:        11066 ("not available")            -> 10609
--    - 30 title "Character Reload" -> "Character Reload Fix" (matches the Nexus page)
--    - 25-27 descriptions still described the mods they replaced; now describe the correct mods.
--    - Original creator ("Created by" on Nexus) for every Nexus entry except 28,
--      whose page Nexus hides from signed-out visitors.

-- 1. Safe links ---------------------------------------------------------------
alter table public.modpack_entries
  drop constraint if exists modpack_entries_source_url_https;
alter table public.modpack_entries
  add constraint modpack_entries_source_url_https
  check (source_url is null or source_url ~* '^https://[^[:space:]]+$');

-- 3. Original author columns --------------------------------------------------
alter table public.modpack_entries
  add column if not exists original_author text,
  add column if not exists original_author_url text;
alter table public.modpack_entries
  drop constraint if exists modpack_entries_original_author_url_https;
alter table public.modpack_entries
  add constraint modpack_entries_original_author_url_https
  check (original_author_url is null or original_author_url ~* '^https://[^[:space:]]+$');

-- 2. Verified-only submission -------------------------------------------------
create or replace function public.guard_modpack_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'pending'
     and (tg_op = 'INSERT' or old.status is distinct from 'pending') then
    -- Server-side maintenance (SQL editor, migrations) has no signed-in user.
    if (select auth.uid()) is null then
      return new;
    end if;
    if private.is_mod_vault_admin_unlocked() then
      return new;
    end if;
    if not exists (
      select 1 from public.author_profiles ap
      where ap.id = new.creator_profile_id
        and ap.user_id = (select auth.uid())
        and (ap.is_verified or ap.is_admin)
    ) then
      raise exception 'Only verified creators can submit modpacks for review';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_modpack_submission() from public, anon, authenticated;

drop trigger if exists modpacks_guard_submission on public.modpacks;
create trigger modpacks_guard_submission
before insert or update of status on public.modpacks
for each row execute function public.guard_modpack_submission();

-- 4. RSW REBUILT data ---------------------------------------------------------
do $$
declare
  v_pack uuid;
  v_count integer;
begin
  select id into v_pack from public.modpacks where slug = 'rsw-rebuilt' order by created_at limit 1;
  if v_pack is null then
    raise exception 'RSW REBUILT not found; nothing changed';
  end if;

  update public.modpack_entries e
  set nexus_mod_id = f.mod_id,
      source_url = 'https://www.nexusmods.com/mountandblade2bannerlord/mods/' || f.mod_id
  from (values (28, 13428::bigint), (31, 4762::bigint), (33, 3303::bigint), (38, 10609::bigint)) as f(pos, mod_id)
  where e.modpack_id = v_pack and e.position = f.pos and e.entry_type = 'nexus_mod';
  get diagnostics v_count = row_count;
  if v_count <> 4 then raise exception 'Expected 4 link fixes, got %', v_count; end if;

  update public.modpack_entries
  set title = 'Character Reload Fix'
  where modpack_id = v_pack and position = 30 and title in ('Character Reload', 'Character Reload Fix');
  get diagnostics v_count = row_count;
  if v_count <> 1 then raise exception 'Expected 1 title fix, got %', v_count; end if;

  update public.modpack_entries e
  set creator_notes = f.notes
  from (values
    (25, 'Allows armor, capes and weapons from the base game, War Sails and other mods to be equipped in civilian and stealth slots at runtime. It applies item compatibility without editing XML files.'),
    (26, 'Adds 21 Gondorian jerkin variants, including male and female versions, noble and commoner styles, and long and shortened designs. The items have armor stats.'),
    (27, 'Enables cloth simulation in campaign-map conversations, the banner editor, character creation, education screens and character previews. It can also extend cape simulation distance in battles through an optional MCM setting.')
  ) as f(pos, notes)
  where e.modpack_id = v_pack and e.position = f.pos;
  get diagnostics v_count = row_count;
  if v_count <> 3 then raise exception 'Expected 3 description fixes, got %', v_count; end if;

  update public.modpack_entries e
  set original_author = f.author, original_author_url = f.url
  from (values
    (1, 'Aragas', 'https://www.nexusmods.com/mountandblade2bannerlord/users/2355906'),
    (2, 'BUTR Team', null),
    (3, 'BUTR Team', null),
    (4, 'Aragas', 'https://www.nexusmods.com/mountandblade2bannerlord/users/2355906'),
    (5, 'admiralnelson', null),
    (6, 'BUTR Team', null),
    (13, 'TheSchwarz1', 'https://www.nexusmods.com/mountandblade2bannerlord/users/88529678'),
    (14, 'Ulfkarl', 'https://www.nexusmods.com/mountandblade2bannerlord/users/60967781'),
    (15, 'thenewking1', 'https://www.nexusmods.com/mountandblade2bannerlord/users/85959683'),
    (16, 'Linden', null),
    (17, 'HeavyWeaponsPerson', 'https://www.nexusmods.com/mountandblade2bannerlord/users/8874714'),
    (18, 'The Open Source Armory Team', null),
    (19, 'The Open Source Armory Team', null),
    (20, 'The Open Source Armory Team', null),
    (21, 'ADamnSexyName', 'https://www.nexusmods.com/mountandblade2bannerlord/users/12035653'),
    (22, 'Nemerius', 'https://www.nexusmods.com/mountandblade2bannerlord/users/3472589'),
    (23, 'ADamnSexyName', 'https://www.nexusmods.com/mountandblade2bannerlord/users/12035653'),
    (24, 'Ogorth', 'https://www.nexusmods.com/mountandblade2bannerlord/users/29954870'),
    (25, 'REGG1E', 'https://www.nexusmods.com/mountandblade2bannerlord/users/244089950'),
    (26, 'kattharsis', 'https://www.nexusmods.com/mountandblade2bannerlord/users/131390258'),
    (27, 'Ulfkarl', 'https://www.nexusmods.com/mountandblade2bannerlord/users/60967781'),
    (29, 'PoPoWanObi - Maintained by Designer225', null),
    (30, 'cnedwin _ Ko4evnik', null),
    (31, 'Dlxxx', null),
    (32, 'Drogean', 'https://www.nexusmods.com/mountandblade2bannerlord/users/79933'),
    (33, 'ShutUpMalfoy', 'https://www.nexusmods.com/mountandblade2bannerlord/users/1095933'),
    (34, 'ShutUpMalfoy', 'https://www.nexusmods.com/mountandblade2bannerlord/users/1095933'),
    (35, 'ShutUpMalfoy', 'https://www.nexusmods.com/mountandblade2bannerlord/users/1095933'),
    (36, 'Diplomacy Team', null),
    (37, 'SK', null),
    (38, 'Vonbalt', 'https://www.nexusmods.com/mountandblade2bannerlord/users/52716651'),
    (39, 'Spinozart1', 'https://www.nexusmods.com/mountandblade2bannerlord/users/112246098'),
    (40, 'Sidies', null),
    (41, 'RoGreat', 'https://www.nexusmods.com/mountandblade2bannerlord/users/8059785'),
    (42, 'Shemiroth', null)
  ) as f(pos, author, url)
  where e.modpack_id = v_pack and e.position = f.pos and e.entry_type = 'nexus_mod';
  get diagnostics v_count = row_count;
  if v_count <> 35 then raise exception 'Expected 35 author rows, got %', v_count; end if;
end;
$$;
