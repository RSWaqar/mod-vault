#!/usr/bin/env python3
"""Builds the SQL for the three RSW Red Dead Redemption 2 packs.

Every mod is described once in MODS. Each pack is an ordered list of mod keys,
split into install stages. The order is the install order and the LML priority:
a mod lower in the list wins when two LML mods replace the same file, and
Season Manager is always the last LML mod (its page asks for that).

"Created by" is copied exactly from each Nexus page (checked 20 Dec 2026).
Where a page did not show it, `author` is None and the site shows no credit
rather than a guess.

Run:  python3 scripts/rdr2-packs.py > /tmp/rdr2-packs.sql
"""
import json, sys

N = "https://www.nexusmods.com/reddeadredemption2/mods/"

# key: (title, nexus id or https link, created by, what it does, install note, compatibility note)
MODS = {
 # ---------- Requirements ----------
 "shv2": ("ScriptHookRDR2 V2", 1472, "kepmehz",
   "Loads script (.asi) mods. Built for the current game build 1491.50 and uses the same API as Alexander Blade's original Script Hook.",
   "Copy ScriptHookRDR2.dll and dinput8.dll next to RDR2.exe. dinput8.dll is the ASI loader for every .asi mod in this list. Do not add a version.dll.",
   "Use this hook only. Several mods in the list (Spawns FIX, Period Accurate Currency, Rededrunk's mods, Masked, REM) need V2."),
 "lml": ("Lenny's Mod Loader RDR", "https://www.rdr2mods.com/downloads/rdr2/tools/76-lennys-mod-loader-rdr/", "LMS",
   "Loads file-replacement mods from an lml folder without touching the game archives.",
   "Copy vfs.asi and the lml folder next to RDR2.exe. Every LML mod below goes into the lml folder, in this order. A mod lower in the list wins when two replace the same file.",
   "Hosted on rdr2mods.com, not Nexus."),
 "ocu": ("Online Content Unlocker", 1688, "LeDana",
   "Lets story-mode mods use Red Dead Online clothing, weapons and assets.",
   "Install into the lml folder as its page describes.",
   "Use this unlocker only. LITE - Multiplayer Asset Enabler crashes Bounty Hunting E&E and Jobs E&E, so it is not used."),
 "gytd": ("Graphics.ytd Crash Fix", 5250, "TuffyTown",
   "Stops the crash caused by mods that edit graphics.ytd.",
   "", "Required by Autumn Vegetation 2.0 (its page says the game crashes without it)."),
 # ---------- Fixes ----------
 "spawns": ("Syyyke's RDR2 Spawns FIX", 5495, "Syyyke",
   "Fixes empty towns, missing NPCs and broken ambient spawns.",
   "Remove SpeedUpStuff.asi and Rage-LowPriorityPropsRestore.asi if you have them.",
   "Do not use Rampage Trainer teleports or Instant Travel with it."),
 "oob": ("Disable Out Of Bounds Snipers", 877, "SergeantJoe",
   "Removes the invisible snipers at the map borders.", "",
   "This is the sniper fix the Spawns FIX page asks for (instead of NoInvisibleSnipers)."),
 "corn": ("Corn Sack Fix", 1425, "iAbokai", "Fixes the corn sack prop.", "", ""),
 "micah": ("Micah's Hair Fix", 1689, "iAbokai", "Restores Micah's original 1.00 hair.", "", ""),
 "fur": ("Animal Fur Fix", 5359, "Tahitian Mango", "Fixes animal fur rendering.", "", ""),
 "hats": ("Non-Sticky Hats", 263, "Juliet G", "Hats you drop stay dropped instead of returning to you.", "", ""),
 # ---------- Textures ----------
 "mega": ("Upscaled All-In-One MegaPack", 3805, "garbageman42069",
   "Large upscaled-texture pack for props, items and world assets.",
   "Also install its three update files: Upscaled Wagons Crash Fix, Upscaled Snow and Ice Crash Fix, Upscaled Player Textures Fix.",
   "Vulkan only. Mods lower in this list (Character Textures Overhaul, Improvements In Blood) replace its player and bullet-hole textures on purpose."),
 "hub": ("Upscaled Items Hub", 3642, "garbageman42069", "Upscaled textures for inventory and world items.", "", "Vulkan only, like the MegaPack."),
 "tto": ("Terrain Textures Overhaul - TTO", 2189, "nopoPak",
   "Sharper, higher-detail ground and terrain textures.",
   "Also install Terrain Parallax Unblurred - TPU Enhanced, which TTO 4.x requires.",
   "Do not combine with other terrain texture packs."),
 "dom": ("Dominators RDRII Full Game Overhaul DX12v3.0-Rebirth", 8021, "DominatorGt",
   "Full-game texture overhaul with its own weather and climate changes. INTER used it as the base texture pack of this build.",
   "Set the game to DirectX 12. Set a page file of 18-20 GB. Keep only vfs.asi and dinput8.dll as loaders. Do not replace gameconfig.xml, visualsettings.dat or graphics.ytd with other copies.",
   "DX12 build. Mods below it in this list (Equine Improvements, Character Textures Overhaul) replace its horse and character textures on purpose."),
 "cto": ("Character Textures Overhaul", 4987, "instanity",
   "Hand-made face and clothing textures for the main characters.", "",
   "Do not combine with 4k Improved Story and Side Characters."),
 "hair": ("Higher Resolution Hair Textures", 1840, "LeDana", "Restores the unused high-resolution hair textures.", "", ""),
 "gmr": ("Gun Metal Rework", 648, "TheLastGunslinger9", "More realistic gun metal finishes.", "", ""),
 "wtu": ("Weapon Texture Upscale", 928, "WickedHorseMan",
   "Higher-resolution weapon textures. Pairs with Gun Metal Rework.",
   "Also install the Blue Bow Fix linked on its page.", "Vulkan only."),
 "lanterns": ("Simple Bronze Lanterns", 4876, "xuru", "Recolours the lanterns to a dark bronze.", "", ""),
 # ---------- Visuals and effects ----------
 "vr": ("Visual Redemption", "https://razedmods.com/", "Razed Mods",
   "Lighting, weather and atmosphere overhaul (the preset INTER used in video 1).",
   "Download from Razed's own site.",
   "Use one visual preset only. With Dynamic Seasons, follow the Dynamic Seasons note about visualsettings mods."),
 "vdlv": ("Van der Linde's Vision - A Visual Overhaul (VDLV)", 4439, "averageSE",
   "Realistic, vibrant lighting and weather overhaul (the preset INTER chose in video 2).",
   "Install its Dynamic Seasons merge file, not the Season Manager merge (the page marks that one outdated).",
   "Use one visual preset only."),
 "rse": ("Remove Screen Effects", 1001, "alfabravozapa", "Removes screen filters such as the low-health and Dead Eye tints.", "", ""),
 "nkcf": ("No Kill Cam Filter", 1057, "GetGibbed", "Removes the colour filter from kill cams.",
   "Turn on Dynamic Kill Cams in the camera settings.", "Edits cameras.ymt."),
 "vaxis": ("VAXIS's Longer Kill Cam", 7996, "VAXIS", "Makes kill cams longer and slower.", "", "Edits cameras.ymt."),
 "cine": ("Cinematic Camera 5.3", 677, "Jotrius", "Improves the cinematic camera.", "", ""),
 "dirt": ("Persistent and Natural Dirt", 4610, "black0cs", "Dirt builds up and stays more naturally.",
   "If another mod edits visualsettings.dat, merge its lines as the page explains.", ""),
 "blood": ("Improvements In Blood", 2371, None, "More realistic blood decals and effects.",
   "The Nexus page is behind Nexus's adult-content setting; turn that on to see it.",
   "Sits below the Upscaled packs so its blood decals win over Upscaled Bullet Holes."),
 "particles": ("Particles", 1526, "WhyEm and Friends", "Overhauls particle effects (smoke, dust, sparks).", "", ""),
 "gunfx": ("GunFX", 1186, "WickedHorseMan", "Better muzzle flash, smoke and impact effects.", "", ""),
 "pen": ("Penetration", 2605, "WickedHorseMan", "Bullets penetrate thin materials.", "", ""),
 # ---------- World ----------
 "lod": ("Increased Geometry Level of Detail", 3751, "OmDeHoek", "Pushes out geometry detail so the extra grass and trees hold up at distance.", "", ""),
 "bdf": ("Beta Douglas Fir", 5547, "Team Me", "Restores the beta Douglas fir model.", "",
   "The author now marks it outdated. Dense Forests of The Grizzlies West sits below it and wins where they overlap."),
 "dtt": ("Dense Tall Trees", 5853, "DerekL27", "Restores the dense pre-release look of the Tall Trees forest.", "", ""),
 "bst": ("Beta Swamp Trees", 5733, "Team Me", "Restores beta swamp trees.", "", "The author now marks it outdated."),
 "dfgw": ("Dense Forests of The Grizzlies West - 2.0", 6486, "BigiApra", "Makes the Grizzlies West forests much denser.", "", ""),
 "dfna": ("Dense Forests of New Austin", 7279, "BigiApra", "Adds ponderosa pine forests across Gaptooth Ridge to the Sea of Coronado.", "", ""),
 "annes": ("Annesburg Rainforest", 7111, "klone42", "Replaces the Annesburg trees with rainforest trees.",
   "Install the main file, not the weather version.", "The optional weather version conflicts with visual presets."),
 "cleaned": ("Cleaned Up Streets - Strawberry", 7911, "BigiApra", "Clears manure and debris from Strawberry's streets.", "", ""),
 "xgrass": ("Xtreme Grass - Enhanced Grass and Foliage Density", 5239, "Dick Hertz", "Much denser grass and plants.", "", ""),
 "bigvalley": ("Big Valley - Reforestation Project", 6714, "BigiApra", "Turns Big Valley's dead forest into a dense, living one.", "", ""),
 "wagons": ("Ambient Abandoned Wagons", 6366, "BigiApra", "Adds lootable abandoned wagons; better loot in hidden spots.", "", ""),
 # ---------- People, horses and wildlife ----------
 "toast": ("Toast's Restored Pedestrian Pack", 1862, "AClassySliceOfToast", "Restores cut and 1.00-era townsfolk.",
   "", "Needs Online Content Unlocker."),
 "epa": ("Extended Player Animations", 1420, "iAbokai", "Fixes and improves many player and NPC animations.", "",
   "Recommended by Toast's Restored Pedestrian Pack."),
 "ci": ("Catalogue Improvements", 5440, "iAbokai", "Fixes clothing clipping and adds unused outfits, hats and items to the catalogue.", "", ""),
 "gsi": ("Gunslinger Improvements - A CI Addon", 7242, "xuru", "Restores beta details and improves Arthur's textures, hair and outfits.",
   "Tick overwrite when LML asks.", "Add-on for Catalogue Improvements; it must sit below it."),
 "equine": ("Equine Improvements", 6436, "xuru", "Remade, higher-detail horse textures.",
   "INTER used the optional reduced-fur-shine file. Tick overwrite when LML asks.",
   "Must sit below Catalogue Improvements. Do not add Horse Eye Draw Distance Fix separately."),
 "suhm": ("Super Ultimate Horse Mod", 5187, "g4", "Every horse breed spawns consistently and can be found, tamed or bought.",
   "After Catalogue Improvements and this mod are installed, add the Catalogue Improvements merge from this mod's Optional files as its own mod (next entry).",
   "Shares catalog_sp.ymt with Catalogue Improvements; the official merge file fixes that. Crime and Law Rebalance must sit below it."),
 "suhmci": ("Super Ultimate Horse Mod - Catalogue Improvements merge", 5187, "g4", "The official merge so SUHM and Catalogue Improvements work together.",
   "Download it from SUHM's Optional files and install it as its own LML mod, here.", "Needs both SUHM and Catalogue Improvements."),
 "wildlife": ("Improved Wildlife ALPHA 0.7.1", 1527, "INNX", "More varied and lively wildlife.", "", ""),
 "rededrunk": ("Rededrunk's Ambient World - BETA", 5968, "Rededrunk", "Adds 200+ ambient NPCs, props and vehicles; NPCs walk into shops.", "",
   "Its wagon feature can clash with AMJM Transport; its page lists a workaround."),
 "adw": ("A Dynamic World", 7190, "DickHertz and Tuffy", "Turns on unused world setups: parties, ships, lighthouse, open interiors.", "", ""),
 "ambgang": ("Ambient Gang - RDR Gang Addon", 822, "Blackjack Colver Voltaire", "Adds roaming gangs and hideouts.", "",
   "One hideout (Pikes Basin) needs Project New Austin, which these packs leave out; the rest works without it."),
 # ---------- Combat and animation ----------
 "aem": ("A.E.M (Authentic Euphoria Motions)", 1675, "VolaticWolf", "More realistic ragdoll and euphoria reactions.", "",
   "Use no other euphoria mod with it."),
 "pdo": ("Ped Damage Overhaul", 184, None, "NPCs react to where they are hit, stumble, crawl and can be disarmed.",
   "Use its euphoria-compatible version with A.E.M. The page is behind Nexus's adult-content setting.", ""),
 "rwao": ("R.W.A.O. (Realistic Weapon Audio Overhaul)", 2848, "Oakous", "Realistic gunshot audio.", "", ""),
 "holster": ("Holstering Animation", 876, "alfabravozapa", "Adds proper holstering animations.", "", ""),
 "brawl": ("Enhanced Brawling", 1662, "14N001st", "Eight brawling styles with new grapples and melee moves.", "", ""),
 "roll": ("Combat Roll", 6687, "niel0258", "Adds a combat roll.", "", ""),
 "shove": ("Shove NPCs", 1703, "14N001st", "Lets you shove NPCs.", "", ""),
 "dst": ("Dynamic Shove and Throw", 6357, "14N001st", "Adds dynamic shoves and throws. Works best with Shove NPCs.", "", ""),
 "tricks": ("Gun Tricks", 818, "RampageDev", "Revolver spins and gun tricks.", "", "Needs game build 1355 or later and Online Content Unlocker."),
 "kwld": ("Keep Weapon Loadout Dismounting", 3404, "JerryYOJ", "Keeps your long guns when you get off your horse.", "", ""),
 "noauto": ("No AUTO Horse Holstering", 1954, "Bolmin", "Stops weapons being put back on the horse automatically.", "", ""),
 # ---------- Gameplay ----------
 "currency": ("Period Accurate Currency", 3653, "Oakous", "Period-accurate prices and money.", "", ""),
 "crime": ("Crime and Law Rebalance and Enhancement", 569, "Blackjack Colver Voltaire - Natsu - SgtJoe - Modifiver - Gameroll",
   "Rebalances crime, bounties and lawmen.", "", ""),
 "stash": ("Stash That Lantern 2.8", 333, "Juliet G", "Put the lantern away or hang it on your belt.", "", ""),
 "dog": ("Dog Companion", 725, "Shtivi", "Adopt a dog that follows and helps you.", "", ""),
 "bodyguard": ("BodyguardSpawner", 1050, "crossed99", "Hire bodyguards that ride with you.",
   "Turn its revive option off in the ini.", "Its revive option conflicts with NPC-health mods such as Ped Damage Overhaul."),
 "cats": ("Pet Cats", 6499, "somncoitus", "Pet the cats around the world.", "", ""),
 "whistle": ("Unlimited Horse Whistling Distance", 306, "konstantinos96b", "Your horse hears your whistle from any distance.", "", ""),
 "props": ("Buyable Properties", 820, "Bolmin_and_Dick_Hertz", "Buy and use homes around the map.", "", ""),
 "bank": ("Bank Robberies", 167, "Unlosing and Jedijosh920", "Rob the banks.", "", "Lenny's Trainer can cause lag with it."),
 "sing": ("Sing", 6536, "somncoitus", "Arthur can sing.", "", ""),
 "interiors": ("Open All Interiors", 352, "konstantinos96b", "Opens locked interiors.", "", ""),
 "camp": ("Camp Anywhere", 1117, "crossed99", "Set up camp anywhere.", "", "May break the Chapter 2 mission Spines of America; turn it off for that mission."),
 "rpd": ("Roleplayer's Dream", 3276, "Milferino", "Use NPC-only scenarios: sit, lean, smoke, play piano and more.", "",
   "Do not add Zen, Serenity, Immersive Scenarios, Seats or Survival Mechanics: it already merges them."),
 "is": ("Immersive Scenarios", 1889, "MaybelleElizabethColter", "Use NPC-only scenarios: piano, brooms, poses, chairs and more.", "",
   "Seats and Playable Piano are not needed with it."),
 "smoke": ("Smoking Complete", 2827, "Riyusso", "Smoke while walking, riding or playing poker. Keys: N cigarette, comma cigar, K menu.", "", ""),
 "amjm": ("AMJM Transport", 896, "crossed99", "Hire stagecoaches, trains and boats around the map.", "", ""),
 "greet": ("Automatic Greet Replies 1.1", 452, "Juliet G", "Arthur answers greetings automatically.", "", ""),
 "loot": ("Auto Looting", 3465, "JerryYOJ", "Loots bodies automatically.", "", ""),
 "speed": ("Speed Limit Remover", 5258, "Suika", "Removes the walking speed limit in towns and camp.", "", ""),
 "hto": ("Humidity and Temperature Overhaul Final Cut", 283, "Bolmin", "Rain, snow and cold become a threat; dress for the weather.", "", ""),
 "needs": ("Basic Needs Final Cut", 322, "bolmin", "Adds hunger, thirst and sleep needs.", "", "Same author's survival set as Humidity and Temperature Overhaul."),
 "bounty": ("Bounty Hunting - Expanded and Enhanced", 1073, "Shtivi", "Expanded, replayable bounty hunting.", "", "Needs Online Content Unlocker."),
 "hideouts": ("Bandit Hideouts", 2213, "Crossed Gunter Severloh and LittleBigSmoak", "Adds 105 bandit hideouts and 31 ambush spots.", "Start using it from Chapter 2.", ""),
 "stage": ("Stagecoach Robberies", 869, "Shtivi", "Rob stagecoaches on the roads.", "", ""),
 "contracts": ("Contracts Remastered", 1800, "Shtivi", "Take contract jobs from boards.", "", "Use instead of the older RDR - Contracts."),
 "jobs": ("Jobs - Expanded and Enhanced", 2383, "Bolmin and Shtivi", "Take everyday jobs around the map.", "", "Use instead of the older Jobs mod. Needs Online Content Unlocker."),
 "masked": ("Masked (Bounty and Honor)", 8287, "lczfd", "Wearing a mask protects your honor and bounty.", "", ""),
 "dialogue": ("Cut Dialogue Restoration and Enhancement", 308, "Juliet G", "Restores cut dialogue.", "", ""),
 "huntwagon": ("Hunting Wagon", 133, "Three-Socks", "Use a hunting wagon to carry pelts and carcasses.", "", ""),
 "pelts": ("Perfect Pelts", 984, "MaVeRicK", "Fairer pelt quality rules.", "", ""),
 "rem": ("Random Events Mod (REM)", 9379, "knoxien", "Adds new random events while you travel.", "", ""),
 # ---------- Interface ----------
 "noglow": ("No Glowing Objects or Pickups", 350, "Juliet G", "Removes the glow on pickups.", "", ""),
 "hat": ("So You Lost Your Hat (Hat Map Markers)", 442, "Juliet G", "Marks your lost hat on the map. Works best with No Glowing Objects.", "", ""),
 "loading": ("Colored Loading", 1881, "WickedHorseMan", "Coloured loading screens.", "", ""),
 "icons": ("Colorful Weapon Icons", 1985, "KristianD3", "Coloured weapon icons.", "", ""),
 "minimap": ("Beautiful Dark minimap", 1691, "DocDeft", "A darker, cleaner minimap.", "", ""),
 "skip": ("Intro and Main Menu Screens Skip", 1469, "WesternSpace", "Skips the intro and main menu screens.", "", ""),
 "snappy": ("Snappy UI (QoL)", 971, "WickedHorseMan", "Faster menus and prompts.", "", ""),
 # ---------- Seasons (last) ----------
 "cherry": ("Cherry Blossoms in Saint Denis", 7044, "BigiApra", "Cherry blossom streets in Saint Denis (spring).", "", ""),
 "reworked": ("Reworked Strawberry", 3416, "Ruski", "More plants and fitting props around Strawberry (spring).", "", ""),
 "xmas_val": ("valentine christmas", 3016, "JeremysGaming", "Christmas decorations in Valentine.", "", ""),
 "xmas_bee": ("Christmas At Beecher's", 5365, "SoggyFry", "Christmas decorations at Beecher's Hope.", "Download only ONE of its two files.", ""),
 "xmas_bw": ("Xmas In Blackwater -UPDATE-", 5345, "chicaroo", "Christmas decorations in Blackwater.", "", "Its snowmen need Snow - The Definitive."),
 "xmas_sb": ("strawberry xmas", 3183, "JeremysGaming", "Christmas decorations in Strawberry.", "", ""),
 "xmas_rh": ("Rhodes Xmas map", 3063, "JeremysGaming", "Christmas decorations in Rhodes.", "", ""),
 "snow": ("Snow - The Definitive Singleplayer Snow Mod", 5281, "Dick Hertz and Friends", "Snowy winter map with winter props.",
   "Use its Dynamic Seasons edition.", ""),
 "autumn": ("Autumn Vegetation 2.0 - Singleplayer Fall Experience", 6631, "Autumn Team", "Yellow and dead autumn foliage.", "",
   "Needs Graphics.ytd Crash Fix (in Requirements)."),
 "ds": ("Dynamic Seasons", 1557, "Bolmin", "Seasons that change with the in-game date. Its season widget shows with the extended HUD.", "",
   "Needs Snow - The Definitive and Autumn Vegetation 2.0 (directly above). With a visualsettings mod (the visual preset), remove Dynamic Seasons' visualsettings file or set its ini option to 0. Rockstar Launcher users: run the game as administrator."),
 "sm12": ("Season Manager (add-on) - 12 Stage Seasonal Visuals and Environment", 7522, "Accipiter13Nisus",
   "Seasonal sun height, day length, lighting, shadows, drying and fur.", "", "Needs Season Manager."),
 "herb": ("Dynamic Herbalism - Seasonal Yields", 7523, "Accipiter13Nisus", "Plant yields change with the seasons.", "", "Needs Season Manager."),
 "eco": ("The Dynamic Seasonal Wildlife Ecosystem", 7524, "Accipiter13Nisus", "Animal spawns, grazing and drinking change with the seasons.", "", "Needs Season Manager."),
 "sm": ("Season Manager - 12 Stage Dynamic Weather and Climate Overhaul", 7521, "Accipiter13Nisus",
   "12-stage seasonal climate. Reads the date from Dynamic Seasons and switches the seasonal mods above on and off by season.",
   "Keep it as the very last LML mod, as its page asks.", "Needs Dynamic Seasons."),
}

def stage(name, keys):
    return (name, keys)

# ---------------------------------------------------------------------------
# Pack 1: RSW - RDR2 (OVERHAUL) = video 1, minus its four Mexico map mods.
# ---------------------------------------------------------------------------
OVERHAUL = [
 stage("01 · Requirements", ["shv2", "lml", "ocu", "gytd"]),
 stage("02 · Core Fixes", ["spawns", "corn", "micah", "fur", "hats"]),
 stage("03 · Textures (Vulkan)", ["mega", "hub", "tto", "cto", "gmr", "wtu", "lanterns"]),
 stage("04 · Visuals & Effects", ["vr", "rse", "nkcf", "cine", "dirt", "blood", "particles", "gunfx", "pen"]),
 stage("05 · World & Trees", ["xgrass", "lod", "bdf", "dtt", "bst", "bigvalley", "dfgw", "wagons"]),
 stage("06 · People & Wildlife", ["toast", "wildlife"]),
 stage("07 · Combat & Animation", ["aem", "pdo", "rwao", "holster", "roll", "shove", "dst", "tricks", "kwld", "noauto"]),
 stage("08 · Gameplay", ["currency", "crime", "stash", "dog", "bodyguard", "cats", "whistle", "props", "bank", "sing",
                        "interiors", "camp", "rpd", "amjm", "greet", "loot", "speed"]),
 stage("09 · Interface", ["noglow", "hat", "loading", "icons", "minimap", "skip", "snappy"]),
 stage("10 · Seasons (load last)", ["snow", "autumn", "ds"]),
]

# ---------------------------------------------------------------------------
# Pack 2: RSW - RDR2 (OVERHAUL+) = video 2. Project New Austin 1907 and
# Blackwater Capital Overhaul (map expansions INTER removed) are left out.
# ---------------------------------------------------------------------------
OVERHAUL_PLUS = [
 stage("01 · Requirements", ["shv2", "lml", "ocu", "gytd"]),
 stage("02 · Textures (DX12)", ["dom", "cto"]),
 stage("03 · Visuals & Effects", ["vdlv", "vaxis"]),
 stage("04 · World & Towns", ["cleaned", "annes", "dfna"]),
 stage("05 · Characters, Horses & Catalogue", ["ci", "gsi", "equine", "suhm", "suhmci"]),
 stage("06 · Gameplay & Ambience", ["brawl", "is", "smoke", "hto", "rededrunk", "adw"]),
 stage("07 · Seasons (load last)", ["xgrass", "bigvalley", "wagons", "cherry", "reworked",
                                   "xmas_val", "xmas_bee", "xmas_bw", "xmas_sb", "xmas_rh",
                                   "snow", "autumn", "ds", "sm12", "herb", "eco", "sm"]),
]

# ---------------------------------------------------------------------------
# Pack 3: RSW - RDR2 (OVERHAUL++) = pack 1 unchanged as the base, plus every
# video 2 mod that works with it, plus the best Nexus Top-100 mods that work
# with both. Where two mods clash, the one that keeps the most other mods
# working is used (reasons in COMPATIBILITY below).
# ---------------------------------------------------------------------------
OVERHAUL_PLUSPLUS = [
 stage("01 · Requirements", ["shv2", "lml", "ocu", "gytd"]),
 stage("02 · Core Fixes", ["spawns", "oob", "corn", "micah", "fur", "hats"]),
 stage("03 · Textures (Vulkan)", ["mega", "hub", "tto", "cto", "hair", "gmr", "wtu", "lanterns"]),
 stage("04 · Visuals & Effects", ["vr", "rse", "nkcf", "cine", "dirt", "blood", "particles", "gunfx", "pen"]),
 stage("05 · World & Trees", ["lod", "bdf", "dtt", "bst", "dfgw", "dfna", "annes", "cleaned"]),
 stage("06 · People, Horses & Ambience", ["toast", "epa", "ci", "gsi", "equine", "suhm", "suhmci", "wildlife", "rededrunk", "adw", "ambgang"]),
 stage("07 · Combat & Animation", ["aem", "pdo", "rwao", "holster", "brawl", "roll", "shove", "dst", "tricks", "kwld", "noauto"]),
 stage("08 · Gameplay", ["currency", "crime", "masked", "stash", "dog", "bodyguard", "cats", "whistle", "props", "bank", "sing",
                        "interiors", "camp", "rpd", "smoke", "amjm", "greet", "loot", "speed",
                        "bounty", "hideouts", "stage", "contracts", "jobs", "dialogue", "huntwagon", "pelts", "rem", "hto", "needs"]),
 stage("09 · Interface", ["noglow", "hat", "loading", "icons", "minimap", "skip", "snappy"]),
 stage("10 · Seasons (load last)", ["xgrass", "bigvalley", "wagons", "cherry", "reworked",
                                   "xmas_val", "xmas_bee", "xmas_bw", "xmas_sb", "xmas_rh",
                                   "snow", "autumn", "ds", "sm12", "herb", "eco", "sm"]),
]

# Mods that are only used by some packs, with a pack-specific note added.
EXTRA_NOTES = {
 ("overhaul", "xgrass"): "Always on in this pack (no Season Manager).",
 ("overhaul-plus", "xgrass"): "Season Manager turns it on from late spring to the end of summer.",
 ("overhaul-plus-plus", "xgrass"): "Season Manager turns it on from late spring to the end of summer.",
 ("overhaul-plus", "bigvalley"): "Season Manager shows it in spring and summer.",
 ("overhaul-plus-plus", "bigvalley"): "Season Manager shows it in spring and summer.",
 ("overhaul-plus", "wagons"): "Season Manager shows it in winter only.",
 ("overhaul-plus-plus", "wagons"): "Season Manager shows it in winter only.",
}

PACKS = [
 {"slug": "rsw-rdr2-overhaul", "title": "RSW - RDR2 (OVERHAUL)", "stages": OVERHAUL, "key": "overhaul", "published": "now() + interval '2 seconds'",
  "summary": "The full INTER \"70 mods\" overhaul for Red Dead Redemption 2: upscaled textures, Visual Redemption, dense forests, dynamic seasons, better combat and dozens of gameplay and quality-of-life mods, in a staged install order.",
  "description": "This pack rebuilds the mod list from INTER's video \"I Installed 70 Red Dead Redemption 2 Mods..\" (12 Dec 2025). Every mod from the video is here except the four Mexico map-expansion mods, which this site does not include. Script Hook is the V2 build, because several mods in the list need it on the current game version. Graphics.ytd Crash Fix is added because Autumn Vegetation 2.0 crashes without it. Original creators are credited on every entry; every mod belongs to its creator.",
  "compat": "Game build: 1.0.1491.50 (Steam, Rockstar Launcher or Epic). No downgrade needed.\nGraphics API: Vulkan. The Upscaled packs and Weapon Texture Upscale only work on Vulkan.\nLoaders: ScriptHookRDR2 V2 + dinput8.dll + Lenny's Mod Loader. No version.dll.\nUse only the visual preset in this list (Visual Redemption).\nRoleplayer's Dream already contains Zen, Serenity, Immersive Scenarios and Seats; do not add those.\nPed Damage Overhaul: use its euphoria-compatible version with A.E.M.\nBodyguard Spawner: turn its revive option off.",
  "install": "1. Verify the game files and back up your saves and the game folder.\n2. Set the graphics API to Vulkan in the game settings, then close the game.\n3. Install the entries top to bottom. Script mods (.asi) go next to RDR2.exe. File mods go into the lml folder in the same order as this list, so a mod lower down wins when two change the same file.\n4. Launch and test after each numbered stage (Requirements, Fixes, Textures, and so on). Do not install everything at once.\n5. Tick each entry here as you go; your ticks stay on this device.",
  "trouble": "Game crashes on start: check that only one Script Hook and one dinput8.dll are present, that there is no version.dll, and that Graphics.ytd Crash Fix is installed.\nEmpty towns or missing people: make sure Syyyke's Spawns FIX is installed and that SpeedUpStuff.asi and Rage-LowPriorityPropsRestore.asi are removed.\nThe Chapter 2 mission Spines of America breaks: turn Camp Anywhere off for that mission.\nStill stuck: remove the last stage you installed, test, then add its mods back one at a time."},
 {"slug": "rsw-rdr2-overhaul-plus", "title": "RSW - RDR2 (OVERHAUL+)", "stages": OVERHAUL_PLUS, "key": "overhaul-plus", "published": "now() + interval '1 second'",
  "summary": "INTER's \"made in 2026\" Red Dead Redemption 2 build: Dominators full-game textures, Van der Linde's Vision, a 12-stage season system with Christmas towns, better horses and characters, and new gameplay systems.",
  "description": "This pack rebuilds the mod list from INTER's video \"If Red Dead Redemption 2 was made in 2026..\" (23 Feb 2026), in a staged install order. Project New Austin 1907 and Blackwater Capital Overhaul are left out: they are map expansions, and INTER removed them himself because they were too much for the game engine. INTER also tried FLARE, Natural Light Reworked, VESTIGIA 2.0 and Chelonia Visuals before choosing Van der Linde's Vision, so those are not included. The four Requirements entries and the SUHM Catalogue Improvements merge are not in the video's list, but the mods need them to work together. Original creators are credited on every entry.",
  "compat": "Game build: 1.0.1491.50 (Steam, Rockstar Launcher or Epic). No downgrade needed.\nGraphics API: DirectX 12. Dominators is built for DX12.\nLoaders: ScriptHookRDR2 V2 + dinput8.dll + Lenny's Mod Loader. Dominators asks for only vfs.asi and dinput8.dll, so no version.dll.\nVan der Linde's Vision: use its Dynamic Seasons merge file.\nSuper Ultimate Horse Mod and Catalogue Improvements share a file; the official merge from SUHM's Optional files (included as its own entry) makes them work together.\nSeason Manager must be the last LML mod.",
  "install": "1. Verify the game files and back up your saves and the game folder.\n2. Set the graphics API to DirectX 12, set a page file of 18-20 GB, then close the game.\n3. Install the entries top to bottom. Script mods (.asi) go next to RDR2.exe. File mods go into the lml folder in the same order as this list, so a mod lower down wins when two change the same file.\n4. Launch and test after each numbered stage. Do not install everything at once.\n5. In-game, play through a full in-game week to check the season changes.",
  "trouble": "Game crashes on start: check that only one Script Hook and one dinput8.dll are present and there is no version.dll. Make sure Graphics.ytd Crash Fix is installed.\nSeasons do not change: Season Manager must be the last LML mod, and Dynamic Seasons needs both Snow and Autumn Vegetation.\nNew horse breeds or catalogue items are missing: install the SUHM Catalogue Improvements merge entry.\nStill stuck: remove the last stage you installed, test, then add its mods back one at a time."},
 {"slug": "rsw-rdr2-overhaul-plus-plus", "title": "RSW - RDR2 (OVERHAUL++)", "stages": OVERHAUL_PLUSPLUS, "key": "overhaul-plus-plus", "published": "now()",
  "summary": "The biggest RSW Red Dead Redemption 2 build: the complete OVERHAUL list as the base, plus every video 2 mod that works with it and the best Nexus Top-100 mods, all checked together.",
  "description": "This pack keeps the RSW - RDR2 (OVERHAUL) list unchanged as its base. It then adds every mod from INTER's second video that works with that base, plus the best mods from Nexus's all-time and trending Top 100 lists (as of 20 Dec 2026). Where two mods could not run together, the one that keeps the most other mods working was kept. Map-expansion mods are not included. Original creators are credited on every entry.",
  "compat": "Game build: 1.0.1491.50 (Steam, Rockstar Launcher or Epic). No downgrade needed.\nGraphics API: Vulkan, because the base uses the Upscaled packs and Weapon Texture Upscale.\nLoaders: ScriptHookRDR2 V2 + dinput8.dll + Lenny's Mod Loader. No version.dll.\nKept from the base, and why the video 2 alternative is not added:\n- Visual Redemption stays the only visual preset (Van der Linde's Vision would replace it).\n- The Vulkan texture packs stay (Dominators needs DirectX 12).\n- Roleplayer's Dream stays; it already contains Immersive Scenarios.\n- No Kill Cam Filter stays; VAXIS's Longer Kill Cam edits the same camera file.\n- The original Ped Damage Overhaul stays; Ped Damage Overhaul Reloaded crashes with Auto Looting and AMJM Transport.\nAdded with a fix: Super Ultimate Horse Mod + Catalogue Improvements use SUHM's official merge file. Masked replaces the two older \"masked\" mods. Contracts Remastered and Jobs - Expanded and Enhanced replace their older versions.\nSeason Manager must be the last LML mod.",
  "install": "1. Verify the game files and back up your saves and the game folder.\n2. Set the graphics API to Vulkan in the game settings, then close the game.\n3. Install the entries top to bottom. Script mods (.asi) go next to RDR2.exe. File mods go into the lml folder in the same order as this list, so a mod lower down wins when two change the same file.\n4. Launch and test after each numbered stage. This is a large list: do not install everything at once.\n5. Start a new save or load one from Chapter 2 or later (Bandit Hideouts asks for Chapter 2).",
  "trouble": "Game crashes on start: check that only one Script Hook and one dinput8.dll are present, that there is no version.dll, and that Graphics.ytd Crash Fix is installed.\nEmpty towns or missing people: keep Syyyke's Spawns FIX and remove SpeedUpStuff.asi and Rage-LowPriorityPropsRestore.asi.\nSeasons do not change: Season Manager must be the last LML mod.\nNew horse breeds or catalogue items are missing: install the SUHM Catalogue Improvements merge entry.\nStill stuck: remove the last stage you installed, test, then add its mods back one at a time."},
]

def sql(value):
    if value is None: return "null"
    if isinstance(value, bool): return "true" if value else "false"
    if isinstance(value, int): return str(value)
    return "'" + str(value).replace("'", "''") + "'"

def keys_in(pack):
    return {k for _, ks in pack["stages"] for k in ks}

def name_list(names):
    return names[0] if len(names) == 1 else ", ".join(names[:-1]) + " and " + names[-1]

def pack_note(key, compat, keys):
    """Notes are shared by the three packs, so only name mods that this pack contains."""
    if key == "shv2":
        need = [n for k, n in [("spawns", "Spawns FIX"), ("currency", "Period Accurate Currency"), ("rededrunk", "Rededrunk's Ambient World"), ("masked", "Masked"), ("rem", "REM")] if k in keys]
        return "Use this hook only." + (" " + name_list(need) + (" in this list needs V2." if len(need) == 1 else " in this list need V2.") if need else "")
    if key == "ocu":
        need = [n for k, n in [("toast", "Toast's Restored Pedestrian Pack"), ("tricks", "Gun Tricks"), ("bounty", "Bounty Hunting E&E"), ("jobs", "Jobs E&E")] if k in keys]
        text = "Use this unlocker only. Do not add LITE - Multiplayer Asset Enabler as well"
        text += " (it crashes Bounty Hunting E&E and Jobs E&E)." if "bounty" in keys else "."
        return text + (" Needed by " + name_list(need) + "." if need else "")
    if key == "suhm" and "crime" not in keys:
        return compat.replace(" Crime and Law Rebalance must sit below it.", "")
    if key == "rededrunk" and "amjm" not in keys:
        return ""
    return compat

def rows_for(pack):
    rows, seen = [], set()
    for group, keys in pack["stages"]:
        for key in keys:
            assert key in MODS, key
            assert key not in seen, (pack["slug"], key)
            seen.add(key)
            title, src, author, what, install, compat = MODS[key]
            compat = pack_note(key, compat, keys_in(pack))
            extra = EXTRA_NOTES.get((pack["key"], key))
            if extra: compat = (compat + " " + extra).strip()
            if isinstance(src, int):
                entry = dict(entry_type="nexus_mod", nexus_game_domain="reddeadredemption2", nexus_mod_id=src, source_url=N + str(src))
            else:
                entry = dict(entry_type="manual_link", nexus_game_domain=None, nexus_mod_id=None, source_url=src)
            entry.update(title=title, group_name=group, creator_notes=what, install_note=install, compatibility_note=compat,
                         original_author=author, original_author_url=None, optional=False)
            rows.append(entry)
    for i, row in enumerate(rows, 1): row["position"] = i
    return rows

def main():
    out = ["begin;"]
    owner = "(select id from public.author_profiles where handle = 'RSWaqar' and is_owner)"
    for pack in PACKS:
        out.append(
            "insert into public.modpacks (creator_profile_id,title,slug,game_title,game_domain,game_version,dlc,summary,description,compatibility_notes,installation_guide,troubleshooting,status,published_at) values ("
            + ",".join([owner, sql(pack["title"]), sql(pack["slug"]), sql("Red Dead Redemption 2"), sql("reddeadredemption2"), sql("1.0.1491.50"), "'{}'",
                        sql(pack["summary"]), sql(pack["description"]), sql(pack["compat"]), sql(pack["install"]), sql(pack["trouble"]),
                        sql("published"), pack["published"]]) + ");")
        cols = ["modpack_id","position","entry_type","title","nexus_game_domain","nexus_mod_id","source_url","group_name","creator_notes","install_note","compatibility_note","optional","original_author","original_author_url"]
        values = []
        for r in rows_for(pack):
            values.append("((select id from public.modpacks where slug = " + sql(pack["slug"]) + "),"
                          + ",".join(sql(r[c]) for c in cols[1:]) + ")")
        out.append("insert into public.modpack_entries (" + ",".join(cols) + ") values\n" + ",\n".join(values) + ";")
    out.append("commit;")
    print("\n".join(out))



def compact_sql():
    """Same result as main(), but each mod's text is sent once (smaller query)."""
    mods = {}
    for k, (title, src, author, what, install, compat) in MODS.items():
        mods[k] = [title, src, author, what, install, compat]
    packs = []
    for pack in PACKS:
        order = [[group, key, EXTRA_NOTES.get((pack["key"], key), "")] for group, keys in pack["stages"] for key in keys]
        for _, key, _ in order: assert key in MODS
        packs.append({k: pack[k] for k in ("slug", "title", "summary", "description", "compat", "install", "trouble")} | {"order": order, "offset": {"overhaul": 2, "overhaul-plus": 1, "overhaul-plus-plus": 0}[pack["key"]]})
    payload = json.dumps({"mods": mods, "packs": packs}, ensure_ascii=False, separators=(",", ":"))
    tag = "$rdr2$"
    assert tag not in payload
    return f"""with d as (select {tag}{payload}{tag}::jsonb j),
owner as (select id from public.author_profiles where handle='RSWaqar' and is_owner),
p as (
  insert into public.modpacks (creator_profile_id,title,slug,game_title,game_domain,game_version,dlc,summary,description,compatibility_notes,installation_guide,troubleshooting,status,published_at)
  select (select id from owner), x->>'title', x->>'slug', 'Red Dead Redemption 2', 'reddeadredemption2', '1.0.1491.50', '{{}}',
         x->>'summary', x->>'description', x->>'compat', x->>'install', x->>'trouble', 'published',
         now() + make_interval(secs => (x->>'offset')::int)
  from d, jsonb_array_elements(j->'packs') x
  returning id, slug)
insert into public.modpack_entries (modpack_id,position,entry_type,title,nexus_game_domain,nexus_mod_id,source_url,group_name,creator_notes,install_note,compatibility_note,optional,original_author,original_author_url)
select p.id, o.n::int,
  case when jsonb_typeof(m->1)='number' then 'nexus_mod' else 'manual_link' end,
  m->>0,
  case when jsonb_typeof(m->1)='number' then 'reddeadredemption2' end,
  case when jsonb_typeof(m->1)='number' then (m->>1)::bigint end,
  case when jsonb_typeof(m->1)='number' then 'https://www.nexusmods.com/reddeadredemption2/mods/' || (m->>1) else m->>1 end,
  o.e->>0, m->>3, m->>4, btrim(coalesce(m->>5,'') || ' ' || (o.e->>2)), false, m->>2, null
from d, jsonb_array_elements(j->'packs') x
join p on p.slug = x->>'slug'
cross join lateral jsonb_array_elements(x->'order') with ordinality o(e, n)
cross join lateral (select j->'mods'->(o.e->>1) m) mm;"""



# ---------------------------------------------------------------------------
# Detailed installation guide, built from each pack's own stages so the steps
# always match the list on the page.
# ---------------------------------------------------------------------------
STAGE_CHECKS = {
 "Requirements": "Launch the game, load your story save, walk around for a minute, then quit. If the game reaches your save, the framework works.",
 "Core Fixes": "Load your save and ride into the nearest town. People, horses and wagons should be in the streets.",
 "Textures": "Load your save and ride for about 5 minutes. Look for missing (purple or blurry) textures and watch for a crash. Large texture packs make the first load slower; that is normal.",
 "Visuals": "Load your save and check the lighting by day and by night. Fire a gun and check the kill cam.",
 "World": "Ride through the places these mods change (each entry says where). Trees and grass should be denser, towns cleaner, and nothing should flicker or pop in close to you.",
 "People": "Visit Valentine or Saint Denis and check the townsfolk, your outfits in the wardrobe, and the stable horses.",
 "Characters": "Open the wardrobe and the catalogue, then visit a stable. Check that outfits and horses look right.",
 "Combat": "Start a small fight (a bar brawl or a hostile camp). Check ragdolls, hit reactions, holstering and the combat roll.",
 "Gameplay": "Try two or three of the new features (sit in a chair, smoke, call your horse from far away). Read each mod's page for its key bindings.",
 "Interface": "Check the loading screen, the minimap and the weapon wheel.",
 "Seasons": "Sleep or wait in camp for a few in-game days and check that the season and weather change. In winter the map should be snowy; in autumn the leaves turn yellow.",
}

def stage_check(name):
    for key, text in STAGE_CHECKS.items():
        if key in name: return text
    return "Load your save and play for a few minutes."

def detailed_guide(pack):
    dx12 = pack["key"] == "overhaul-plus"
    api = "DirectX 12" if dx12 else "Vulkan"
    rows = rows_for(pack)
    lines = []
    add = lines.append
    add("This guide takes you from a clean game to the full " + pack["title"] + " build. Follow it in order. Each entry below has its own Setup note and Compatibility note; read them as you reach that entry. If a mod's own page gives different install steps, follow the mod's page for that mod.")
    add("")
    add("PART A - PREPARE THE GAME (once)")
    add("A1. Check the game version. In the game folder, right-click RDR2.exe > Properties > Details. File version should be 1.0.1491.50. This works the same for Steam, Rockstar Games Launcher and Epic.")
    add("A2. Turn off automatic game updates, because a game update stops Script Hook and most mods until they are updated too.")
    add("  - Steam: right-click Red Dead Redemption 2 > Properties > Updates > \"Only update this game when I launch it\".")
    add("  - Rockstar Games Launcher: Settings > My installed games > Red Dead Redemption 2 > turn off automatic updates.")
    add("  - Epic Games: Library > Red Dead Redemption 2 > ... > Manage > turn off Auto-Update.")
    add("A3. Find your game folder (the folder that contains RDR2.exe). Usual places:")
    add("  - Steam: C:\\Program Files (x86)\\Steam\\steamapps\\common\\Red Dead Redemption 2")
    add("  - Rockstar Games Launcher: C:\\Program Files\\Rockstar Games\\Red Dead Redemption 2")
    add("  - Epic Games: C:\\Program Files\\Epic Games\\RedDeadRedemption2")
    add("  This guide calls it the game folder.")
    add("A4. Back up before you install anything:")
    add("  - Your saves: copy Documents\\Rockstar Games\\Red Dead Redemption 2\\Profiles to a safe place.")
    add("  - Your settings: copy Documents\\Rockstar Games\\Red Dead Redemption 2\\Settings\\system.xml.")
    add("A5. If the game was modded before, remove the old mods first: delete any dinput8.dll, version.dll, ScriptHookRDR2.dll, vfs.asi and other .asi files from the game folder, and the old lml folder. Then verify the game files in your launcher.")
    add("A6. Start the game once without mods, load your story save, then quit. This confirms the clean game works.")
    add("A7. In the game, go to Settings > Graphics > Advanced Settings (unlock it) and set Graphics API to " + api + ". Apply, then quit the game.")
    if dx12:
        add("A8. Set a Windows page file of 18-20 GB, as the Dominators page asks: Windows search > \"View advanced system settings\" > Performance > Settings > Advanced > Virtual memory > Change. Untick automatic, pick your game drive, choose Custom size, enter 18432 for initial and 20480 for maximum (MB), click Set, then OK, and restart the PC.")
        add("A9. Install 7-Zip (7-zip.org) so you can open .7z and .rar downloads.")
    else:
        add("A8. Install 7-Zip (7-zip.org) so you can open .7z and .rar downloads.")
    add("Story mode only: never open Red Dead Online with these mods installed. Script Hook closes the game if you try.")
    add("")
    add("PART B - HOW TO INSTALL EACH KIND OF MOD")
    add("Every download is one of these kinds. The mod's page or readme says which.")
    add("B1. Script mods: files ending in .asi, often with an .ini file or a folder of the same name. Copy them into the game folder, next to RDR2.exe. They load through dinput8.dll.")
    add("B2. LML mods: a folder (usually with an install.xml file, or stream/replace folders inside). Copy the whole folder into the game folder's lml folder: <game folder>\\lml\\<mod folder>. Do not copy the files out of the mod's own folder.")
    add("B3. Mods that are both: copy the .asi and .ini next to RDR2.exe, and the mod folder into lml, as the mod's readme shows.")
    add("B4. LML priority: open the LML Mod Manager that comes with Lenny's Mod Loader. Every LML mod shows in its list. Make sure each one is enabled, and use the up and down arrows so the list matches the order on this page. A mod lower in the manager's list overwrites one above it. When a mod's page says to tick Overwrite, tick it for that mod.")
    add("B5. If Windows blocks a downloaded .dll or .asi: right-click the file > Properties > tick Unblock > OK.")
    add("B6. Download the Main file of each mod unless the entry's Setup note names a different file.")
    add("")
    add("PART C - INSTALL THE PACK, ONE STAGE AT A TIME")
    add("Install the entries top to bottom. After each stage, run its check before you start the next stage. If something breaks, you then know which stage caused it. Tick each entry on this page as you finish it; the ticks stay on this device.")
    stages = []
    for row in rows:
        if not stages or stages[-1][0] != row["group_name"]: stages.append([row["group_name"], []])
        stages[-1][1].append(row)
    for n, (name, items) in enumerate(stages, 1):
        first, last = items[0]["position"], items[-1]["position"]
        add("")
        add("STAGE " + str(n) + " - " + name.split(" · ", 1)[-1].upper() + " (entries " + str(first) + "-" + str(last) + ")")
        add("  " + str(len(items)) + (" entry" if len(items) == 1 else " entries") + ", from " + items[0]["title"] + " to " + items[-1]["title"] + ".")
        if name.endswith("Requirements"):
            add("  How: ScriptHookRDR2 V2 - from its download, copy ScriptHookRDR2.dll and dinput8.dll into the game folder. Lenny's Mod Loader - from its download, copy vfs.asi, the lml folder and the LML Mod Manager files into the game folder, then open the LML Mod Manager and point its game folder setting at your game folder. Online Content Unlocker and Graphics.ytd Crash Fix - install as their pages describe.")
        if "Seasons" in name:
            add("  How: install in this exact order. Season Manager must stay the last mod in the LML Mod Manager list." if "sm" in [k for g, ks in pack["stages"] for k in ks] else "  How: install Snow (its Dynamic Seasons edition) and Autumn Vegetation 2.0 before Dynamic Seasons.")
        add("  Check: " + stage_check(name))
    add("")
    add("PART D - FINISH")
    add("D1. Open the LML Mod Manager one last time and compare its list with this page, top to bottom.")
    add("D2. Play for 30 minutes across a few areas. If the game is stable, copy the lml folder and all .asi, .ini and .dll files you added to a backup folder. That is your known-good build.")
    add("D3. To play without mods, move dinput8.dll, ScriptHookRDR2.dll and vfs.asi out of the game folder. Put them back to turn the mods on again.")
    add("D4. After a game update: do not launch the game with mods. Verify the game files, then wait until ScriptHookRDR2 V2 and Lenny's Mod Loader are updated for the new build and re-check the version on this page before playing.")
    return "\n".join(lines)

# The detailed guide is the installation guide shown on each pack page.
for _pack in PACKS:
    _pack["install"] = detailed_guide(_pack)

if __name__ == "__main__":
    if "--summary" in sys.argv:
        for pack in PACKS:
            rows = rows_for(pack)
            print(pack["title"], len(rows), "entries")
            for g, keys in pack["stages"]: print("  ", g, len(keys))
    elif "--compact" in sys.argv:
        print(compact_sql())
    elif "--guides" in sys.argv:
        print(json.dumps({p["slug"]: p["install"] for p in PACKS}, ensure_ascii=False))
    else:
        main()
