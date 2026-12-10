-- MOD VAULT: RSW REBUILT collection structure and preserved 42-position load order.
-- Run once in Supabase SQL Editor after the existing schema and security migrations.
-- This migration does not call Nexus or claim creator verification. Metadata remains pending
-- until the approved Nexus API integration is configured.

alter table public.collections
  add column if not exists slug text,
  add column if not exists subtitle text,
  add column if not exists game_version text,
  add column if not exists dlc text,
  add column if not exists curator_handle text not null default '@RSWaqar';

create unique index if not exists collections_slug_unique
  on public.collections(slug) where slug is not null;

create table if not exists public.collection_entries (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections(id) on delete cascade,
  position integer not null check (position > 0),
  entry_type text not null check (entry_type in ('mod','official')),
  title text not null,
  group_name text not null,
  curator_description text not null default '',
  install_note text,
  nexus_game_domain text,
  nexus_mod_id bigint,
  source_type text not null check (source_type in ('nexus','official','google_drive')),
  source_url text,
  original_author text,
  original_author_url text,
  nexus_summary text,
  nexus_description text,
  nexus_version text,
  metadata_status text not null default 'not_checked'
    check (metadata_status in ('not_checked','pending','verified','unavailable','error','manual_review')),
  metadata_checked_at timestamptz,
  metadata_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(collection_id, position),
  check (
    (entry_type='official' and source_type='official' and source_url is null)
    or
    (entry_type='mod' and source_type in ('nexus','google_drive'))
  )
);

create index if not exists collection_entries_collection_order
  on public.collection_entries(collection_id, position);

create index if not exists collection_entries_nexus_lookup
  on public.collection_entries(nexus_game_domain, nexus_mod_id)
  where nexus_mod_id is not null;

alter table public.collection_entries enable row level security;

drop policy if exists collection_entries_public_read on public.collection_entries;
create policy collection_entries_public_read on public.collection_entries
for select to anon, authenticated
using (
  exists (
    select 1 from public.collections c
    where c.id = collection_id and c.published = true
  )
  or (select public.is_mod_vault_admin_unlocked())
);

drop policy if exists collection_entries_admin_manage on public.collection_entries;
create policy collection_entries_admin_manage on public.collection_entries
for all to authenticated
using ((select public.is_mod_vault_admin_unlocked()))
with check ((select public.is_mod_vault_admin_unlocked()));

revoke all on public.collection_entries from anon, authenticated;
grant select on public.collection_entries to anon, authenticated;
grant insert, update, delete on public.collection_entries to authenticated;

do $$
declare
  v_collection_id uuid;
begin
  insert into public.collections(name, description, game, count, published, slug, subtitle, game_version, dlc, curator_handle)
  values (
    'RSW REBUILT',
    'A curated Vanilla+ Bannerlord build focused on gore, ragdoll physics, gear, character customisation and diplomacy. Curated and assembled by @RSWaqar. Individual mod creators retain authorship of their respective work.',
    'Mount & Blade II: Bannerlord',
    42,
    true,
    'rsw-rebuilt',
    'Vanilla+ Gore, Physics, Gear & Diplomacy Build',
    '1.4.8',
    'War Sails',
    '@RSWaqar'
  )
  on conflict (slug) where slug is not null
  do update set
    name=excluded.name,
    description=excluded.description,
    game=excluded.game,
    count=excluded.count,
    subtitle=excluded.subtitle,
    game_version=excluded.game_version,
    dlc=excluded.dlc,
    curator_handle=excluded.curator_handle
  returning id into v_collection_id;

  insert into public.collection_entries(
    collection_id, position, entry_type, title, group_name,
    curator_description, install_note, nexus_mod_id, nexus_game_domain,
    source_url, source_type
  )
  values
  (v_collection_id, 1, 'mod', 'Bannerlord.Harmony', 'Core Frameworks', 'Core runtime code-injection library. Required at the absolute top of the load order.', 'Latest v1.4.x compatible build.', 2006, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/2006', 'nexus'),
  (v_collection_id, 2, 'mod', 'Bannerlord.ButterLib', 'Core Frameworks', 'Shared utility library for save-game data handling, UI hooks and crash diagnostics.', 'Latest v1.4.x compatible build.', 2018, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/2018', 'nexus'),
  (v_collection_id, 3, 'mod', 'Bannerlord.UIExtenderEx', 'Core Frameworks', 'Allows diplomacy and management mods to inject buttons and tabs into vanilla menus cleanly.', 'Latest v1.4.x compatible build.', 2102, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/2102', 'nexus'),
  (v_collection_id, 4, 'mod', 'Mod Configuration Menu (MCM v5)', 'Core Frameworks', 'Adds Mod Options under Escape → Options so you can tune gore, ragdolls and diplomacy rules in-game.', 'Latest v1.4.x compatible build.', 612, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/612', 'nexus'),
  (v_collection_id, 5, 'mod', 'Better Exception Window', 'Core Frameworks', 'Replaces silent desktop crashes with a readable diagnostic window naming the exact mod responsible.', 'Use a v1.4.x compatible build.', 404, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/404', 'nexus'),
  (v_collection_id, 6, 'mod', 'Bannerlord Software Extender (BLSE)', 'Core Frameworks', 'Essential for non-Steam/repack builds. Extract into bin\Win64_Shipping_Client\ and launch through Bannerlord.BLSE.LauncherEx.exe.', 'Extract directly into the specified game folder.', 1, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/1', 'nexus'),
  (v_collection_id, 7, 'official', 'Native', 'Official TaleWorlds Modules', 'Official TaleWorlds module.', null, null, null, null, 'official'),
  (v_collection_id, 8, 'official', 'SandBox Core', 'Official TaleWorlds Modules', 'Official TaleWorlds module.', null, null, null, null, 'official'),
  (v_collection_id, 9, 'official', 'CustomBattle', 'Official TaleWorlds Modules', 'Official TaleWorlds module.', null, null, null, null, 'official'),
  (v_collection_id, 10, 'official', 'Sandbox', 'Official TaleWorlds Modules', 'Official TaleWorlds module.', null, null, null, null, 'official'),
  (v_collection_id, 11, 'official', 'StoryMode', 'Official TaleWorlds Modules', 'Official TaleWorlds module.', null, null, null, null, 'official'),
  (v_collection_id, 12, 'official', 'War Sails', 'Official TaleWorlds Modules', 'Official TaleWorlds module.', null, null, null, null, 'official'),
  (v_collection_id, 13, 'mod', 'DismembermentPlus (v2.0.8.8)', 'Gore, Ragdoll Physics & Gear', 'Enables head, arm, hand, leg and foot severing on lethal cut blows, with slow-motion triggers and AI dismemberment.', 'Install the main v1.4.8 archive. Leave out other dismemberment or execution mods.', 2190, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/2190', 'nexus'),
  (v_collection_id, 14, 'mod', 'Realistic Blood (v1.1.8)', 'Gore, Ragdoll Physics & Gear', 'Dynamically scales blood splatters and arterial sprays based on weapon type and armor material.', 'Install the main v1.1.8 file.', 8328, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/8328', 'nexus'),
  (v_collection_id, 15, 'mod', 'BloodMod - More Blood and Gore', 'Gore, Ragdoll Physics & Gear', 'Pairs with Realistic Blood to make ground blood pools persist throughout long sieges instead of fading away.', 'Install the main archive.', 1591, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/1591', 'nexus'),
  (v_collection_id, 16, 'mod', 'Delirium Body Physics', 'Gore, Ragdoll Physics & Gear', 'Restores Euphoria death weight, 3D wall and parapet collisions, ship deck physics and weapon-in-hand retention on death.', 'Install the main v1.4.x release. Unofficial Euphoria Ragdoll.', 14802, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/14802', 'nexus'),
  (v_collection_id, 17, 'mod', 'Stagger And Ragdoll', 'Gore, Ragdoll Physics & Gear', 'Handles live hit flinches, 22-zone wounds and knockdowns.', 'Must load below Delirium Body Physics. In Mod Options, disable Death Ragdoll overrides so Delirium handles fatal falls.', 14998, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/14998', 'nexus'),
  (v_collection_id, 18, 'mod', 'Open Source Armory (OSA v2.0.1)', 'Gore, Ragdoll Physics & Gear', 'Adds 1,500+ lore-friendly helmets, body armors, capes and pauldrons across Calradian cultures.', 'Install the main v1.4.x file only. Leave out the OSA RBM patch.', 2829, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/2829', 'nexus'),
  (v_collection_id, 19, 'mod', 'Open Source Weaponry (OSW v2.0.1)', 'Gore, Ragdoll Physics & Gear', 'Adds historically inspired swords, polearms, axes, bows and shields.', 'Install the main v1.4.x file only. Leave out the OSW RBM patch.', 2829, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/2829', 'nexus'),
  (v_collection_id, 20, 'mod', 'Open Source Saddlery (OSS v2.0.1)', 'Gore, Ragdoll Physics & Gear', 'Adds 80+ custom horse saddles, heavy cataphract barding and camel armors.', 'Install the main v1.4.x file only. Leave out the OSS RBM patch.', 2829, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/2829', 'nexus'),
  (v_collection_id, 21, 'mod', 'Swadian Armoury', 'Armor, Clothing & Mounts', 'Adds late-medieval gothic plate armor, sallets and visored helmets.', 'Leave out any separate RBM patch.', 2349, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/2349', 'nexus'),
  (v_collection_id, 22, 'mod', 'Bahamut''s Armory', 'Armor, Clothing & Mounts', 'Adds ornate dark-fantasy knight plate sets, pauldrons and closed helms.', 'Leave out any separate RBM patch.', 4512, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/4512', 'nexus'),
  (v_collection_id, 23, 'mod', 'Vaegir Armoury', 'Armor, Clothing & Mounts', 'Adds Slavic/Rus lamellar armor, fur-lined coats and gilded war masks.', null, 2698, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/2698', 'nexus'),
  (v_collection_id, 24, 'mod', 'TAOM Mounts (Fantasy Mounts)', 'Armor, Clothing & Mounts', 'Adds rideable War Elephants, War Rams and Wargs to regional horse merchants.', null, 15290, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/15290', 'nexus'),
  (v_collection_id, 25, 'mod', 'More Civilian Clothes', 'Armor, Clothing & Mounts', 'Expands town and castle civilian wardrobes with noble dresses, tunics and cloaks.', null, 3695, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/3695', 'nexus'),
  (v_collection_id, 26, 'mod', 'V''s Royal Armory', 'Armor, Clothing & Mounts', 'Adds crowns, circlets, royal garments and ceremonial outfits.', null, 3185, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/3185', 'nexus'),
  (v_collection_id, 27, 'mod', 'Shoulder Capes & Cloaks Expanded', 'Armor, Clothing & Mounts', 'Adds physics-draped fur pelts, mantles and knight capes to armor shoulder slots.', null, 3505, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/3505', 'nexus'),
  (v_collection_id, 28, 'mod', 'GT_CarbonBody', 'Character Customization', 'Female body mesh framework.', 'Install the main female body mesh framework. Leave out competing body mesh frameworks.', 4193, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/4193', 'nexus'),
  (v_collection_id, 29, 'mod', 'Detailed Character Creation (DCC)', 'Character Customization', 'Unlocks full body-weight, muscle definition, height, age and facial morph sliders for you and all NPCs.', null, 118, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/118', 'nexus'),
  (v_collection_id, 30, 'mod', 'Character Reload', 'Character Customization', 'Lets you edit any lord, lady or companion''s appearance, hair, body sliders and traits mid-campaign.', null, 3700, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/3700', 'nexus'),
  (v_collection_id, 31, 'mod', 'Hairstyles DLX', 'Character Customization', 'Adds dozens of high-poly female and male hairstyles, braids and updos.', null, 3787, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/3787', 'nexus'),
  (v_collection_id, 32, 'mod', 'Dro''s Lighting Improvements', 'Graphics & Battlefield Atmosphere', 'Fixes washed-out vanilla lighting and improves sunlight and shadow contrast with zero FPS loss, according to the pack guide.', 'Leave out optional ReShade presets.', 6, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/6', 'nexus'),
  (v_collection_id, 33, 'mod', 'Perfect Fire Arrows', 'Graphics & Battlefield Atmosphere', 'Adds dynamic point-lighting and ember trails to flaming arrows during night battles and sieges.', null, 1778, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/1778', 'nexus'),
  (v_collection_id, 34, 'mod', 'Raise Your Banner', 'Graphics & Battlefield Atmosphere', 'Gives standard-bearers physical, wind-reactive faction flags inside vanilla formations.', null, 3253, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/3253', 'nexus'),
  (v_collection_id, 35, 'mod', 'Raise Your Torch', 'Graphics & Battlefield Atmosphere', 'Troops carry lit torches during night battles and sieges, casting dynamic light across armor.', null, 3289, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/3289', 'nexus'),
  (v_collection_id, 36, 'mod', 'Diplomacy', 'Diplomacy, Politics & Kingdom Overhauls', 'Adds alliances, non-aggression pacts, war exhaustion and messenger pigeons.', 'MCM rule: Set Non-Aggression Pact Duration to 0 so AI treaties do not block Bellum Civile''s scripted civil wars.', 832, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/832', 'nexus'),
  (v_collection_id, 37, 'mod', 'Separatism', 'Diplomacy, Politics & Kingdom Overhauls', 'Causes unhappy vassals and rebel clans to splinter off into new independent kingdoms.', 'MCM rule: Set Chaos Start to OFF so the map starts normally instead of shattering every town on Day 1.', 968, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/968', 'nexus'),
  (v_collection_id, 38, 'mod', 'Bellum Civile', 'Diplomacy, Politics & Kingdom Overhauls', 'Adds Loyalist, Separatist and Pretender factions, coup plots and structured civil wars over succession or unpopular laws.', null, 11066, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/11066', 'nexus'),
  (v_collection_id, 39, 'mod', 'Fourberie (Cunning)', 'Diplomacy, Politics & Kingdom Overhauls', 'Adds covert political and underworld gameplay, including assassinations, prison breaks, sabotage and smuggling networks.', null, 2969, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/2969', 'nexus'),
  (v_collection_id, 40, 'mod', 'Improved Garrisons', 'Diplomacy, Politics & Kingdom Overhauls', 'Manage towns and castles remotely, automate garrison recruitment templates and dispatch AI guard patrols.', null, 688, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/688', 'nexus'),
  (v_collection_id, 41, 'mod', 'Marry Anyone', 'Diplomacy, Politics & Kingdom Overhauls', 'Removes marriage restrictions so you can marry faction rulers, clan leaders and companions, or have multiple spouses for dynastic alliances.', null, 1483, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/1483', 'nexus'),
  (v_collection_id, 42, 'mod', 'Better Time', 'Diplomacy, Politics & Kingdom Overhauls', 'Adds 4x and 8x fast-forward buttons on the campaign map so political cycles, wars and treaties play out smoothly.', null, 2849, 'mountandblade2bannerlord', 'https://www.nexusmods.com/mountandblade2bannerlord/mods/2849', 'nexus')
  on conflict (collection_id, position) do update set
    entry_type=excluded.entry_type,
    title=excluded.title,
    group_name=excluded.group_name,
    curator_description=excluded.curator_description,
    install_note=excluded.install_note,
    nexus_mod_id=excluded.nexus_mod_id,
    nexus_game_domain=excluded.nexus_game_domain,
    source_url=excluded.source_url,
    source_type=excluded.source_type;
end;
$$;
