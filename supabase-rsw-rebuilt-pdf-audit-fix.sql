-- RSW REBUILT PDF audit and content restoration.
-- Safe to run more than once. Restores pack-level guidance and per-entry setup
-- details from the four-page Bannerlord v1.4.8 PDF.
do $$
declare v_pack_id uuid;
begin
  select id into v_pack_id
  from public.modpacks
  where slug='rsw-rebuilt'
  order by created_at asc
  limit 1;

  if v_pack_id is null then
    raise exception 'RSW REBUILT modpack was not found. Run the modpack migration first.';
  end if;

  update public.modpacks
  set
    summary='Vanilla+ Gore, Physics, Gear & Diplomacy Build',
    description=
      E'A 42-position Bannerlord load order with 36 downloadable mods and 6 official TaleWorlds modules. The build keeps its five gore, ragdoll-physics and equipment pillars while preserving vanilla combat, troop composition and AI behaviour. It adds diplomacy, civil wars, espionage, equipment, mounts and character customisation.\n\n' ||
      E'LOAD-ORDER GROUPS\n' ||
      E'A. Mandatory Core Frameworks, positions 1-6. Load these at the very top in the listed order.\n' ||
      E'B. Official TaleWorlds Modules, positions 7-12. Keep Native, SandBox Core, CustomBattle, Sandbox, StoryMode and War Sails in their native order.\n' ||
      E'C. Gore, Ragdoll Physics & Gear, positions 13-20. Use v1.4.x files and apply the Stagger And Ragdoll configuration below.\n' ||
      E'D. Extra Armor, Clothing & Mounts, positions 21-27. These are item additions intended to preserve vanilla combat formulas.\n' ||
      E'E. Body Mesh, Hair & Character Customisation, positions 28-31. Cosmetic tools only, with vanilla troop compositions unchanged.\n' ||
      E'F. Graphics, Lighting & Battlefield Atmosphere, positions 32-35. Visual additions that do not intentionally change combat rules or AI behaviour.\n' ||
      'G. Diplomacy, Politics & Kingdom Overhauls, positions 36-42. Political, espionage and fief-management systems.',
    compatibility_notes=
      E'TARGET: Mount & Blade II: Bannerlord v1.4.8 with War Sails DLC. The PDF locks this version because DismembermentPlus v2.0.8.8 and Realistic Blood v1.1.8 target the v1.4.x branch. Recheck each original Nexus Files tab before installing, because mod releases can change.\n\n' ||
      'DO NOT INSTALL: Realistic Battle Mod (RBM), My Little Warband, Calradia at War, Xorberax''s Legacy or Serve as Soldier. The build intentionally keeps vanilla combat, troop and AI behaviour.\n' ||
      'DO NOT INSTALL RBM PATCHES: Exclude the optional RBM patches for Open Source Armory, Open Source Weaponry, Open Source Saddlery, Swadian Armoury and Bahamut''s Armory. The PDF warns these patches can overwrite armour stats and alter vanilla damage values when RBM is absent.\n' ||
      E'DO NOT ADD BANNER KINGS OR EXTRA TROOP MODS: The PDF identifies conflicts with Bellum Civile and War Sails naval mechanics. Keep the political stack to Diplomacy, Separatism, Bellum Civile and Fourberie.\n' ||
      'Keep the listed official TaleWorlds modules in their native order at positions 7-12.',
    installation_guide=
      E'Install and enable the modules in the exact numbered order shown below. Keep positions 1-6 at the top, followed by the six official TaleWorlds modules at positions 7-12. Download the v1.4.x or v1.4.8 main files specified in each entry. Do not install excluded compatibility patches.\n\n' ||
      E'BLSE: Extract its files directly into bin\\Win64_Shipping_Client\\ and launch using Bannerlord.BLSE.LauncherEx.exe. The PDF identifies this as essential for non-Steam/repack builds.\n\n' ||
      E'WINDOWS DLL UNBLOCK: Before first launch, open PowerShell in the Bannerlord root folder and run exactly:\n' ||
      E'dir -Path "Modules" -Recurse | Unblock-File\n\n' ||
      'After installation, apply the required Mod Configuration Menu settings listed in the relevant load-order entries. Back up saves before testing a changed load order.',
    troubleshooting=
      'If you encounter crashes after changing the list, first confirm Bannerlord v1.4.8 and War Sails, restore the exact load order, and remove excluded RBM patches or extra combat/troop overhauls. For Windows DLL loading problems, run the PowerShell Unblock-File command in the installation guide. Better Exception Window is included at position 5 to help identify the module involved. The PDF does not provide a universal crash fix, so check the original mod page and logs for version-specific issues.',
    updated_at=now()
  where id=v_pack_id;

  -- Preserve the source descriptions and add PDF-specific mandatory setup rules.
  update public.modpack_entries set
    install_note='Extract directly into bin\\Win64_Shipping_Client\\. Launch using Bannerlord.BLSE.LauncherEx.exe. The PDF marks this as essential for non-Steam/repack builds.'
  where modpack_id=v_pack_id and position=6;

  update public.modpack_entries set
    install_note='Must load below Delirium Body Physics at position 16. In Mod Options > Stagger And Ragdoll, disable Death Ragdoll overrides. Delirium handles fatal falls. Stagger handles live hit flinches, 22-zone wounds and knockdowns.'
  where modpack_id=v_pack_id and position=17;

  update public.modpack_entries set
    install_note='Install the main v1.4.x file only. Do not install the optional RBM compatibility patch.'
  where modpack_id=v_pack_id and position in (18,19,20);

  update public.modpack_entries set
    install_note=coalesce(nullif(install_note,''),'') ||
      case when coalesce(install_note,'')='' then '' else E'\n' end ||
      'Do not install any separate RBM compatibility patch.'
  where modpack_id=v_pack_id and position in (21,22);

  update public.modpack_entries set
    install_note='Install the main female body mesh framework. Do not install competing body mesh frameworks.'
  where modpack_id=v_pack_id and position=28;

  update public.modpack_entries set
    install_note=coalesce(nullif(install_note,''),'') ||
      case when coalesce(install_note,'')='' then '' else E'\n' end ||
      'MCM rule: Set Non-Aggression Pact Duration to 0 so AI treaties do not block Bellum Civile scripted civil wars.'
  where modpack_id=v_pack_id and position=36;

  update public.modpack_entries set
    install_note=coalesce(nullif(install_note,''),'') ||
      case when coalesce(install_note,'')='' then '' else E'\n' end ||
      'MCM rule: Set Chaos Start to OFF so the campaign map starts normally instead of immediately fragmenting.'
  where modpack_id=v_pack_id and position=37;

  -- Make the MCM dependency explicit without changing its original Nexus URL.
  update public.modpack_entries set
    compatibility_note='Required configuration for this pack: also configure Stagger And Ragdoll at position 17, Diplomacy at position 36 and Separatism at position 37 as described in their entries.'
  where modpack_id=v_pack_id and position=4;

  -- Confirm the migrated list has all 42 positions before considering the repair complete.
  if (select count(*) from public.modpack_entries where modpack_id=v_pack_id) <> 42
     or (select count(distinct position) from public.modpack_entries where modpack_id=v_pack_id) <> 42
     or (select min(position) from public.modpack_entries where modpack_id=v_pack_id) <> 1
     or (select max(position) from public.modpack_entries where modpack_id=v_pack_id) <> 42 then
    raise exception 'RSW REBUILT does not contain exactly 42 unique ordered entries. No repair validation passed.';
  end if;
end $$;
