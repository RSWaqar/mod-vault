import { supabase } from "./supabase-client.js";
import { startOwnerMentionBadges } from "./verified-badge.js";

startOwnerMentionBadges(supabase);
const $ = id => document.getElementById(id);
const say = (id, value) => { $(id).textContent = value || ""; };
let busy = false;
// Review links come from creator-submitted data. Only https:// links are made clickable.
function safeReviewLink(value) {
  if (!value) return "";
  try { const url = new URL(String(value)); return url.protocol === "https:" ? url.href : ""; }
  catch { return ""; }
}
function showLogin() { $("dashboard").classList.add("hidden"); $("loginPanel").classList.remove("hidden"); }
function showDashboard() { $("loginPanel").classList.add("hidden"); $("dashboard").classList.remove("hidden"); }
async function loadPacks() {
  const root = $("packReviewList");
  root.replaceChildren();
  root.append(Object.assign(document.createElement("p"), { className: "admin-muted", textContent: "Loading modpacks..." }));
  const { data, error } = await supabase.from("modpacks")
    .select("id,title,game_title,game_domain,game_version,dlc,summary,description,compatibility_notes,installation_guide,troubleshooting,status,reviewer_note,created_at,creator_profile_id,author_profiles(handle,display_name)")
    .order("created_at", { ascending: false });
  if (error) throw error;
  adminPackCache = data || [];
  renderGameManager();
  await loadAuthorManager();
  renderPackManager();
  const pending = data.filter(pack => pack.status === "pending");
  $("pendingCount").textContent = pending.length;
  $("publishedCount").textContent = data.filter(pack => pack.status === "published").length;
  root.replaceChildren();
  if (!data.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "No modpacks have been submitted yet.";
    root.append(empty);
    return;
  }
  for (const pack of data) {
    const card = document.createElement("article");
    card.className = "submission-card";
    const status = document.createElement("div");
    status.className = "submission-status";
    status.textContent = pack.status.toUpperCase();
    const title = document.createElement("h3");
    title.textContent = pack.title;
    const creator = pack.author_profiles;
    const meta = document.createElement("div");
    meta.className = "submission-meta";
    meta.textContent = (creator?.display_name || "Unknown creator") + " (@" + (creator?.handle || "unknown") + ") · " + pack.game_title + " · v" + pack.game_version + " · " + new Date(pack.created_at).toLocaleString();
    card.append(status, title, meta);
    for (const [label, value] of [
      ["Summary", pack.summary], ["Description", pack.description],
      ["Compatibility", pack.compatibility_notes], ["Installation", pack.installation_guide],
      ["Troubleshooting", pack.troubleshooting], ["Review note", pack.reviewer_note]
    ]) {
      if (!value) continue;
      const p = document.createElement("p");
      p.textContent = label + ": " + value;
      card.append(p);
    }
    if (pack.dlc?.length) {
      const p = document.createElement("p");
      p.textContent = "DLC: " + pack.dlc.join(", ");
      card.append(p);
    }
    const { data: entries, error: entryError } = await supabase.from("modpack_entries")
      .select("position,title,entry_type,source_url,group_name,install_note,compatibility_note")
      .eq("modpack_id", pack.id).order("position");
    if (entryError) {
      const p = document.createElement("p");
      p.textContent = "Could not load load order: " + entryError.message;
      card.append(p);
    } else {
      const list = document.createElement("ol");
      list.className = "admin-pack-entry-list";
      for (const entry of entries) {
        const item = document.createElement("li");
        item.textContent = String(entry.position).padStart(2, "0") + ". " + entry.title + " · " + entry.group_name + (entry.entry_type === "official_module" ? " · OFFICIAL" : "");
        const sourceUrl = safeReviewLink(entry.source_url);
        if (sourceUrl) {
          const link = document.createElement("a");
          link.href = sourceUrl;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = " OPEN SOURCE ↗";
          item.append(link);
        }
        list.append(item);
      }
      const details = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = "VIEW LOAD ORDER (" + entries.length + ")";
      details.append(summary, list);
      card.append(details);
    }
    if (pack.status === "pending" || pack.status === "rejected") {
      const note = document.createElement("textarea");
      note.className = "review-note";
      note.maxLength = 2000;
      note.placeholder = "Optional note for the creator...";
      note.value = pack.reviewer_note || "";
      const actions = document.createElement("div");
      actions.className = "review-actions";
      const publish = document.createElement("button");
      publish.type = "button";
      publish.textContent = "APPROVE & PUBLISH";
      publish.addEventListener("click", () => reviewPack(pack, "published", note.value, publish));
      const reject = document.createElement("button");
      reject.type = "button";
      reject.textContent = "RETURN / REJECT";
      reject.addEventListener("click", () => reviewPack(pack, "rejected", note.value, reject));
      actions.append(publish, reject);
      card.append(note, actions);
    }
    root.append(card);
  }
}


async function loadAuthorManager(){
 await checkStudioAccess();
 const {data,error}=await supabase.from("author_profiles").select("id,handle,display_name,bio,is_public,is_admin,is_verified,created_at").order("created_at",{ascending:false});
 if(error)throw error;
 const root=$("authorManagerList");root.replaceChildren();
 if(!data?.length){root.append(managerNode("p","admin-muted","No creator profiles yet."));return;}
 for(const author of data){
  const card=managerNode("article","submission-card");
  const status=[author.is_admin?"ADMIN":author.is_verified?"VERIFIED":"UNVERIFIED",author.is_public?"PUBLIC":"HIDDEN"].join(" · ");
  card.append(managerNode("div","submission-status",status),managerNode("h3","",author.display_name+" · @"+author.handle));
  card.append(managerNode("p","submission-meta",author.bio||"No creator bio."));
  const actions=managerNode("div","review-actions");
  if(!author.is_admin){
   const verify=managerNode("button","",author.is_verified?"REMOVE VERIFICATION":"VERIFY AUTHOR");verify.type="button";
   verify.addEventListener("click",()=>updateAuthor(author.id,{is_verified:!author.is_verified},verify));
   actions.append(verify);
  }
  const visibility=managerNode("button","admin-quiet",author.is_public?"HIDE PROFILE":"MAKE PROFILE PUBLIC");visibility.type="button";
  visibility.addEventListener("click",()=>updateAuthor(author.id,{is_public:!author.is_public},visibility));
  actions.append(visibility);card.append(actions);root.append(card);
 }
}
async function updateAuthor(id,changes,button){
 button.disabled=true;
 try{
  await checkStudioAccess();
  if(Object.prototype.hasOwnProperty.call(changes,"is_verified")){
   const {data,error}=await supabase.rpc("set_mod_vault_author_verified",{p_profile_id:id,p_is_verified:changes.is_verified});
   if(error)throw error;if(!data)throw new Error("Creator profile was not found.");
  }else{
   const {error}=await supabase.from("author_profiles").update(changes).eq("id",id);if(error)throw error;
  }
  await loadAuthorManager();say("dashboardMessage","Creator profile updated.");
 }
 catch(e){say("dashboardMessage",e.message||"Could not update creator.");button.disabled=false;}
}
$("refreshAuthors").addEventListener("click",()=>loadAuthorManager().catch(e=>say("dashboardMessage",e.message)));

/* Visual game and modpack management */
let adminPackCache=[];
let editingEntries=[];
function managerNode(tag,cls,value){const el=document.createElement(tag);if(cls)el.className=cls;if(value!==undefined)el.textContent=value;return el;}
function renderGameManager(){
 const root=$("gameManagerList");root.replaceChildren();
 const games=[...new Map(adminPackCache.map(p=>[p.game_title,p])).values()].sort((a,b)=>a.game_title.localeCompare(b.game_title));
 if(!games.length){root.append(managerNode("p","admin-muted","No games have modpacks yet."));return;}
 for(const game of games){
  const related=adminPackCache.filter(p=>p.game_title===game.game_title);
  const card=managerNode("article","submission-card");
  card.append(managerNode("h3","",game.game_title));
  card.append(managerNode("p","submission-meta",related.length+" modpack(s) · "+related.filter(p=>p.status==="published").length+" published"));
  const names=managerNode("p","admin-muted",related.map(p=>p.title+" ["+p.status+"]").join(" · "));
  card.append(names);root.append(card);
 }
}
function renderPackManager(){
 const root=$("packManagerList");root.replaceChildren();
 if(!adminPackCache.length){root.append(managerNode("p","admin-muted","No modpacks found."));return;}
 for(const pack of adminPackCache){
  const card=managerNode("article","submission-card");
  card.append(managerNode("div","submission-status",pack.status.toUpperCase()),managerNode("h3","",pack.title));
  card.append(managerNode("p","submission-meta",pack.game_title+" · "+(pack.game_version||"Version not set")+" · "+(pack.author_profiles?.handle?"@"+pack.author_profiles.handle:"Creator unknown")));
  const actions=managerNode("div","review-actions");
  const edit=managerNode("button","","EDIT PACK & LOAD ORDER");edit.type="button";edit.addEventListener("click",()=>openPackEditor(pack));
  actions.append(edit);card.append(actions);root.append(card);
 }
}
function openPackEditor(pack){
 $("packEditor").classList.remove("hidden");
 $("packEditorHeading").textContent="EDIT · "+pack.title;
 $("editPackId").value=pack.id;
 $("editPackTitle").value=pack.title||"";
 $("editPackGame").value=pack.game_title||"";
 $("editPackDomain").value=pack.game_domain||"";
 $("editPackVersion").value=pack.game_version||"";
 $("editPackDlc").value=Array.isArray(pack.dlc)?pack.dlc.join(", "):pack.dlc||"";
 $("editPackSummary").value=pack.summary||"";
 $("editPackDescription").value=pack.description||"";
 $("editPackCompatibility").value=pack.compatibility_notes||"";
 $("editPackInstallation").value=pack.installation_guide||"";
 $("editPackTroubleshooting").value=pack.troubleshooting||"";
 $("editPackStatus").value=pack.status||"draft";
 $("entryEditForm").classList.add("hidden");
 say("packEditorMessage","");
 $("packEditor").scrollIntoView({behavior:"smooth",block:"start"});
 loadEntryManager(pack.id).catch(e=>say("packEditorMessage",e.message));
}
async function loadEntryManager(packId){
 const {data,error}=await supabase.from("modpack_entries").select("*").eq("modpack_id",packId).order("position");
 if(error)throw error;
 editingEntries=data||[];
 const root=$("entryManagerList");root.replaceChildren();
 if(!editingEntries.length){root.append(managerNode("p","admin-muted","No entries. Add the first load-order entry."));return;}
 editingEntries.forEach(entry=>{
  const row=managerNode("div","entry-manager-row");
  const copy=managerNode("div","");
  copy.append(managerNode("strong","",String(entry.position).padStart(2,"0")+". "+entry.title));
  copy.append(managerNode("small","",entry.group_name+" · "+entry.entry_type+(entry.nexus_mod_id?" · Nexus #"+entry.nexus_mod_id:"")));
  const actions=managerNode("div","entry-manager-actions");
  const edit=managerNode("button","admin-quiet","EDIT");edit.type="button";edit.addEventListener("click",()=>fillEntryEditor(entry));
  const up=managerNode("button","admin-quiet","↑");up.type="button";up.disabled=entry.position===Math.min(...editingEntries.map(x=>x.position));up.addEventListener("click",()=>moveManagedEntry(entry,-1));
  const down=managerNode("button","admin-quiet","↓");down.type="button";down.disabled=entry.position===Math.max(...editingEntries.map(x=>x.position));down.addEventListener("click",()=>moveManagedEntry(entry,1));
  const del=managerNode("button","admin-quiet","DELETE");del.type="button";del.addEventListener("click",()=>deleteManagedEntry(entry));
  actions.append(edit,up,down,del);row.append(copy,actions);root.append(row);
 });
}
function fillEntryEditor(entry=null){
 $("entryEditForm").classList.remove("hidden");
 $("editEntryId").value=entry?.id||"";
 $("editEntryPosition").value=entry?.position??(editingEntries.length?Math.max(...editingEntries.map(x=>x.position))+1:1);
 $("editEntryTitle").value=entry?.title||"";
 $("editEntryGroup").value=entry?.group_name||"General";
 $("editEntryType").value=entry?.entry_type||"nexus_mod";
 $("editEntryDomain").value=entry?.nexus_game_domain||"";
 $("editEntryNexusId").value=entry?.nexus_mod_id||"";
 $("editEntryUrl").value=entry?.source_url||"";
 $("editEntryInstall").value=entry?.install_note||"";
 $("editEntryCompatibility").value=entry?.compatibility_note||"";
 $("editEntryOptional").checked=!!entry?.optional;
}
async function moveManagedEntry(entry,delta){
 try{
  const sorted=[...editingEntries].sort((a,b)=>a.position-b.position);
  const index=sorted.findIndex(x=>x.id===entry.id),other=sorted[index+delta];if(!other)return;
  const temporary=sorted.length+10000;
  let r=await supabase.from("modpack_entries").update({position:temporary}).eq("id",entry.id);if(r.error)throw r.error;
  r=await supabase.from("modpack_entries").update({position:entry.position}).eq("id",other.id);if(r.error)throw r.error;
  r=await supabase.from("modpack_entries").update({position:other.position}).eq("id",entry.id);if(r.error)throw r.error;
  await loadEntryManager($("editPackId").value);
 }catch(e){say("packEditorMessage",e.message||"Could not reorder entry.");}
}
async function deleteManagedEntry(entry){
 if(!confirm("Delete "+entry.title+" from this modpack?"))return;
 try{
  const {error}=await supabase.from("modpack_entries").delete().eq("id",entry.id);if(error)throw error;
  const {data,error:readError}=await supabase.from("modpack_entries").select("id,position").eq("modpack_id",$("editPackId").value).order("position");
  if(readError)throw readError;
  for(let i=0;i<data.length;i++){const u=await supabase.from("modpack_entries").update({position:20000+i}).eq("id",data[i].id);if(u.error)throw u.error;}
  for(let i=0;i<data.length;i++){const u=await supabase.from("modpack_entries").update({position:i+1}).eq("id",data[i].id);if(u.error)throw u.error;}
  await loadEntryManager($("editPackId").value);
 }catch(e){say("packEditorMessage",e.message||"Could not delete entry.");}
}
$("packEditForm").addEventListener("submit",async event=>{
 event.preventDefault();const button=$("packEditForm").querySelector('button[type="submit"]');button.disabled=true;
 try{
  const id=$("editPackId").value;
  const update={title:$("editPackTitle").value.trim(),game_title:$("editPackGame").value.trim(),game_domain:$("editPackDomain").value.trim()||null,game_version:$("editPackVersion").value.trim(),dlc:$("editPackDlc").value.split(",").map(x=>x.trim()).filter(Boolean),summary:$("editPackSummary").value.trim(),description:$("editPackDescription").value.trim(),compatibility_notes:$("editPackCompatibility").value.trim(),installation_guide:$("editPackInstallation").value.trim(),troubleshooting:$("editPackTroubleshooting").value.trim(),status:$("editPackStatus").value,updated_at:new Date().toISOString()};
  const {error}=await supabase.from("modpacks").update(update).eq("id",id);if(error)throw error;
  say("packEditorMessage","Modpack saved.");await loadPacks();
 }catch(e){say("packEditorMessage",e.message||"Could not save modpack.");}finally{button.disabled=false;}
});
$("addEntryToggle").addEventListener("click",()=>fillEntryEditor());
$("cancelEntryEdit").addEventListener("click",()=>$("entryEditForm").classList.add("hidden"));
$("entryEditForm").addEventListener("submit",async event=>{
 event.preventDefault();const button=$("entryEditForm").querySelector('button[type="submit"]');button.disabled=true;
 try{
  const type=$("editEntryType").value,domain=$("editEntryDomain").value.trim(),nexusId=Number($("editEntryNexusId").value)||null;
  if(type==="nexus_mod"&&(!domain||!nexusId))throw new Error("Nexus entries need a game domain and mod ID.");
  const payload={modpack_id:$("editPackId").value,position:Number($("editEntryPosition").value),title:$("editEntryTitle").value.trim(),group_name:$("editEntryGroup").value.trim(),entry_type:type,nexus_game_domain:type==="nexus_mod"?domain:null,nexus_mod_id:type==="nexus_mod"?nexusId:null,source_url:$("editEntryUrl").value.trim()||null,install_note:$("editEntryInstall").value.trim(),compatibility_note:$("editEntryCompatibility").value.trim(),optional:$("editEntryOptional").checked};
  const id=$("editEntryId").value;
  const packId=$("editPackId").value;
  if(id){
    const park=await supabase.from("modpack_entries").update({position:30000}).eq("id",id);if(park.error)throw park.error;
    const result=await supabase.from("modpack_entries").update(payload).eq("id",id);if(result.error)throw result.error;
  }else{
    payload.position=30000;
    const result=await supabase.from("modpack_entries").insert(payload);if(result.error)throw result.error;
  }
  const {data:all,error:readError}=await supabase.from("modpack_entries").select("id,position").eq("modpack_id",packId).order("position");
  if(readError)throw readError;
  const ordered=[...all].sort((a,b)=>a.position-b.position);
  const moving=ordered.find(x=>x.position===30000);
  if(moving){ordered.splice(ordered.indexOf(moving),1);ordered.splice(Math.max(0,Math.min(ordered.length,payload.position-1)),0,moving);}
  for(let i=0;i<ordered.length;i++){const park=await supabase.from("modpack_entries").update({position:40000+i}).eq("id",ordered[i].id);if(park.error)throw park.error;}
  for(let i=0;i<ordered.length;i++){const place=await supabase.from("modpack_entries").update({position:i+1}).eq("id",ordered[i].id);if(place.error)throw place.error;}
  $("entryEditForm").classList.add("hidden");say("packEditorMessage","Load-order entry saved.");await loadEntryManager(packId);
 }catch(e){say("packEditorMessage",e.message||"Could not save entry.");}finally{button.disabled=false;}
});
$("closePackEditor").addEventListener("click",()=>$("packEditor").classList.add("hidden"));
$("refreshGames").addEventListener("click",()=>{renderGameManager();say("dashboardMessage","Game library refreshed.");});

async function reviewPack(pack, status, note, button) {
  button.disabled = true;
  say("dashboardMessage", "Saving review...");
  try {
    const { data: { user } } = await supabase.auth.getUser();
    const update = {
      status,
      reviewer_note: note.trim() || null,
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
      published_at: status === "published" ? new Date().toISOString() : null
    };
    const { error } = await supabase.from("modpacks").update(update).eq("id", pack.id);
    if (error) throw error;
    say("dashboardMessage", status === "published" ? "Modpack published." : "Modpack returned to its creator.");
    await loadPacks();
  } catch (e) {
    say("dashboardMessage", e.message || "Could not save review.");
    button.disabled = false;
  }
}
async function checkSession() {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) { showLogin(); return; }

  const { data: admin, error: adminError } = await supabase.rpc("is_mod_vault_admin");
  if (adminError || !admin) {
    await supabase.auth.signOut({ scope: "local" });
    showLogin();
    say("loginMessage", "This account is not authorised for admin access.");
    return;
  }

  const { data: unlocked, error: unlockError } = await supabase.rpc("is_mod_vault_admin_unlocked");
  if (unlockError) throw unlockError;
  if (!unlocked) {
    showLogin();
    say("loginMessage", "Your admin unlock has expired. Sign in and choose a new duration.");
    return;
  }

  showDashboard();
  await loadPacks();
  say("dashboardMessage", "Your existing admin session has been restored.");
}
$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (busy) return;
  busy = true;
  const button = $("loginForm").querySelector("button");
  button.disabled = true;
  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: $("email").value.trim(), password: $("password").value
    });
    if (error) throw error;
    const { data: admin, error: adminError } = await supabase.rpc("is_mod_vault_admin");
    if (adminError) throw adminError;
    if (!admin) throw new Error("This account is not on the admin allowlist.");
    const duration = Number($("unlockDuration").value || 30);
    const { data: unlocked, error: unlockError } = await supabase.rpc("unlock_mod_vault_admin_for_duration", { p_password: $("adminPassword").value, p_duration_minutes: duration });
    if (unlockError) throw unlockError;
    if (!unlocked) throw new Error("Second password incorrect or temporarily locked.");
    $("adminPassword").value = "";
    showDashboard();
    await loadPacks();
    await loadSiteSettings();
    say("dashboardMessage", `Admin access unlocked for ${duration === 360 ? "6 hours" : duration === 60 ? "1 hour" : duration + " minutes"}.`);
  } catch (e) {
    showLogin();
    say("loginMessage", e.message || "Admin sign-in failed.");
  } finally {
    button.disabled = false;
    busy = false;
  }
});

async function applyRswRebuiltPdfAudit(button) {
  if (busy) return;
  busy = true;
  button.disabled = true;
  say("dashboardMessage", "Checking admin unlock and preparing RSW REBUILT update...");
  try {
    const { data: unlocked, error: unlockError } = await supabase.rpc("is_mod_vault_admin_unlocked");
    if (unlockError) throw unlockError;
    if (!unlocked) throw new Error("Admin unlock expired. Sign in and unlock Admin Control again.");
    const { data: packs, error: packError } = await supabase.from("modpacks").select("id,title,slug").eq("slug","rsw-rebuilt").limit(1);
    if (packError) throw packError;
    const pack = packs?.[0];
    if (!pack) throw new Error("RSW REBUILT was not found. No changes were made.");
    const packUpdate = {"summary":"Vanilla+ Gore, Physics, Gear & Diplomacy Build","description":"A 42-position Mount & Blade II: Bannerlord load order for Bannerlord v1.4.8 with the War Sails DLC. It contains 36 Nexus Mods entries and 6 official TaleWorlds modules.\n\nBUILD PHILOSOPHY\nThe pack keeps its gore, ragdoll-physics and equipment features while preserving vanilla combat formulas, troop composition and AI behaviour. It adds political systems, civil wars, espionage, armor, weapons, mounts, lighting and character customisation.\n\nLOAD-ORDER GROUPS\nA. Mandatory Core Frameworks, positions 1-6.\nB. Official TaleWorlds Modules, positions 7-12.\nC. Core Gore, Ragdoll Physics & Gear, positions 13-20.\nD. Extra Armor, Clothing & Mounts, positions 21-27.\nE. Body Mesh, Hair & Character Customization, positions 28-31.\nF. Graphics, Lighting & Battlefield Atmosphere, positions 32-35.\nG. Diplomacy, Politics & Kingdom Overhauls, positions 36-42.\n\nAll entries retain the numbered order from the source PDF. Open each original Nexus page for its current files, requirements and release notes.","compatibility_notes":"TARGET VERSION: Bannerlord v1.4.8 with War Sails DLC. The source guide selects this version because DismembermentPlus v2.0.8.8 and Realistic Blood v1.1.8 target the v1.4.x branch. Mod versions and compatibility can change, so verify the Files and Requirements tabs on every original Nexus page before installing.\n\nEXCLUDED MODS: Do not add Realistic Battle Mod (RBM), My Little Warband, Calradia at War, Xorberax's Legacy or Serve as Soldier. This build intentionally retains vanilla combat, troop and AI behaviour.\n\nEXCLUDED PATCHES: Do not install optional RBM compatibility patches for Open Source Armory, Open Source Weaponry, Open Source Saddlery, Swadian Armoury or Bahamut's Armory. The source guide warns that these patches can overwrite armor stats and change vanilla damage values when RBM is not installed.\n\nPOLITICAL STACK: Do not add Banner Kings or extra troop mods. The source guide identifies conflicts with Bellum Civile and War Sails naval mechanics. Keep the political stack to Diplomacy, Separatism, Bellum Civile and Fourberie.\n\nOFFICIAL MODULES: Keep Native, SandBox Core, CustomBattle, Sandbox, StoryMode and War Sails in their native TaleWorlds order at positions 7-12.","installation_guide":"1. Install the main files specified by each entry. Check the original Nexus Files and Requirements tabs for the release that matches Bannerlord v1.4.8.\n2. Enable the modules in the exact numbered order. Positions 1-6 are the core frameworks. Positions 7-12 are the official TaleWorlds modules. Continue with positions 13-42 as listed.\n3. BLSE: Extract its files into the game's bin\\Win64_Shipping_Client\\ folder. Launch using Bannerlord.BLSE.LauncherEx.exe. The source guide marks this as essential for non-Steam/repack builds.\n4. WINDOWS DLL UNBLOCK: Before the first launch, open PowerShell in the Bannerlord root folder and run:\ndir -Path \"Modules\" -Recurse | Unblock-File\n5. Apply the required in-game settings:\n   - Stagger And Ragdoll, position 17: load below Delirium Body Physics at position 16. In Mod Options, disable Death Ragdoll overrides. Delirium handles fatal falls while Stagger handles live hit flinches, 22-zone wounds and knockdowns.\n   - Diplomacy, position 36: set Non-Aggression Pact Duration to 0.\n   - Separatism, position 37: set Chaos Start to OFF.\n6. Keep optional RBM patches and excluded overhaul mods out of this build. Back up your saves before testing a changed load order.","troubleshooting":"If the game crashes after changing the list, first confirm Bannerlord v1.4.8 and War Sails, then restore the exact numbered load order. Check that the required main files match the game version and that excluded RBM patches or combat/troop overhauls were not added. For Windows DLL loading problems, use the PowerShell Unblock-File command in the installation guide. Better Exception Window is included at position 5 to help identify a module involved in a crash. This guide does not establish a universal fix. Check the affected mod's original Nexus page and logs for version-specific problems."};
    const { data: updatedPack, error: updatePackError } = await supabase.from("modpacks").update(packUpdate).eq("id",pack.id).select("id");
    if (updatePackError) throw updatePackError;
    if (!updatedPack?.length) throw new Error("Pack details were not updated. Check admin permissions and try again.");
    const groups = [{"from":1,"to":6,"group":"Mandatory Core Frameworks","compatibility":"Mandatory framework group. Load this entry in the exact numbered sequence at the very top, before the official TaleWorlds modules."},{"from":7,"to":12,"group":"Official TaleWorlds Modules","compatibility":"Official module. Do not move it out of the native TaleWorlds sequence.","install":"Keep enabled in the native TaleWorlds module order at positions 7-12, directly below the six mandatory core frameworks."},{"from":13,"to":16,"group":"Core Gore, Ragdoll Physics & Gear","compatibility":"Use the v1.4.x or v1.4.8-compatible release. Keep the listed order. Do not add other dismemberment or execution mods."},{"from":17,"to":17,"group":"Core Gore, Ragdoll Physics & Gear","compatibility":"Must load below Delirium Body Physics at position 16. Disable Death Ragdoll overrides in Mod Options so Delirium handles fatal falls while Stagger handles live hit flinches, 22-zone wounds and knockdowns."},{"from":18,"to":20,"group":"Core Gore, Ragdoll Physics & Gear","compatibility":"Install the main v1.4.x file only. Do not install the optional RBM compatibility patch. Keep the listed order."},{"from":21,"to":27,"group":"Extra Armor, Clothing & Mounts","compatibility":"Item additions intended to merge into town markets and tournament pools without altering vanilla combat formulas. Do not install a separate RBM patch for Swadian Armoury or Bahamut's Armory."},{"from":28,"to":31,"group":"Body Mesh, Hair & Character Customization","compatibility":"Cosmetic body-mesh, hair and character-slider tools. Vanilla army troop compositions remain untouched. Do not add competing body-mesh frameworks."},{"from":32,"to":35,"group":"Graphics, Lighting & Battlefield Atmosphere","compatibility":"Visual and lighting additions. This group is intended to leave combat rules and AI behaviour unchanged. Leave out optional ReShade presets for Dro's Lighting Improvements."},{"from":36,"to":42,"group":"Diplomacy, Politics & Kingdom Overhauls","compatibility":"Political and kingdom systems. Keep this stack to Diplomacy, Separatism, Bellum Civile and Fourberie. Apply the required Diplomacy and Separatism MCM settings from the pack guide."}];
    for (const group of groups) {
      const update = {group_name:group.group,compatibility_note:group.compatibility};
      if (group.install) update.install_note = group.install;
      const {data,error} = await supabase.from("modpack_entries").update(update).eq("modpack_id",pack.id).gte("position",group.from).lte("position",group.to).select("id");
      if(error) throw error;
      if(data?.length !== group.to-group.from+1) throw new Error("Unexpected row count for positions "+group.from+"-"+group.to+". Stop and inspect the pack before retrying.");
    }
    const {data:diplomacyRows,error:diplomacyError} = await supabase.from("modpack_entries").update({install_note:"MCM rule: Set Non-Aggression Pact Duration to 0 so AI treaties do not block Bellum Civile scripted civil wars."}).eq("modpack_id",pack.id).eq("position",36).select("id");
    if(diplomacyError) throw diplomacyError;
    if(diplomacyRows?.length !== 1) throw new Error("Diplomacy setting note did not update.");
    const {data:separatismRows,error:separatismError} = await supabase.from("modpack_entries").update({install_note:"MCM rule: Set Chaos Start to OFF so the campaign map starts normally instead of fragmenting immediately."}).eq("modpack_id",pack.id).eq("position",37).select("id");
    if(separatismError) throw separatismError;
    if(separatismRows?.length !== 1) throw new Error("Separatism setting note did not update.");
    const nexusReplacements = [
      {position:25,title:"REGGIE'S Civilian Equipment",nexus_mod_id:10614,source_url:"https://www.nexusmods.com/mountandblade2bannerlord/mods/10614",install_note:"Install the main file. Load after all armor and weapon additions. Requires Bannerlord.Harmony.",compatibility_note:"Supports Bannerlord 1.3.15 and newer according to the Nexus page. Its runtime item handling is designed to include vanilla, War Sails and mod-added equipment. Confirm the installed release against Bannerlord v1.4.8."},
      {position:26,title:"Jerkins of Gondor (including Female version)",nexus_mod_id:14378,source_url:"https://www.nexusmods.com/mountandblade2bannerlord/mods/14378",install_note:"Install the JerkinsOfGondor main module. If using Tales from the Age of Men, follow the separate file-copy instructions on the Nexus page.",compatibility_note:"A standalone Gondorian clothing addition. The Nexus page describes it as a first-version release and notes that some models may clip and the female mesh is still a work in progress. Check its current requirements before enabling."},
      {position:27,title:"Cloth Physics Everywhere",nexus_mod_id:14597,source_url:"https://www.nexusmods.com/mountandblade2bannerlord/mods/14597",install_note:"Install the main file below Harmony, MCM and the native modules. Configure optional cape simulation in MCM only if wanted.",compatibility_note:"The Nexus file page lists Bannerlord v1.4.8. Requires Harmony and Mod Configuration Menu v5. The optional extended battle-cape setting can cost FPS in large battles and is off by default. This adds cloth simulation, not new cape items."}
    ];
    for (const replacement of nexusReplacements) {
      const {data,error} = await supabase.from("modpack_entries").update({
        title:replacement.title,
        nexus_game_domain:"mountandblade2bannerlord",
        nexus_mod_id:replacement.nexus_mod_id,
        source_url:replacement.source_url,
        install_note:replacement.install_note,
        compatibility_note:replacement.compatibility_note
      }).eq("modpack_id",pack.id).eq("position",replacement.position).eq("entry_type","nexus_mod").select("id");
      if(error) throw error;
      if(data?.length !== 1) throw new Error("Could not update replacement at position " + replacement.position + ". Stop and inspect the load order.");
    }
    const {data:officialRows,error:officialError} = await supabase.from("modpack_entries").update({creator_notes:"Official base-game or War Sails DLC module maintained by TaleWorlds."}).eq("modpack_id",pack.id).gte("position",7).lte("position",12).select("id");
    if(officialError) throw officialError;
    if(officialRows?.length !== 6) throw new Error("Official module notes did not update across all six entries.");
    say("dashboardMessage","RSW REBUILT PDF audit applied. Refreshing...");
    await loadPacks();
    say("dashboardMessage","RSW REBUILT updated. Pack guide and all 42 load-order entries verified.");
  } catch(e) {
    say("dashboardMessage",e.message || "Could not apply the RSW REBUILT update.");
  } finally {
    button.disabled = false;
    busy = false;
  }
}


/* Admin Studio CMS */
let cropSourceImage = null;
let cropSourceName = "";
let cropSourceType = "image/jpeg";
let cropObjectUrl = null;

function adminWorkspace(name){
 const ids={review:"workspaceReview",games:"workspaceGames",modpacks:"workspaceModpacks",creators:"workspaceCreators",site:"workspaceSite",maintenance:"workspaceMaintenance"};
 document.querySelectorAll("[data-workspace]").forEach(button=>button.classList.toggle("active",button.dataset.workspace===name));
 for(const [key,id] of Object.entries(ids)){
  const panel=$(id);if(!panel)continue;
  const active=key===name;panel.hidden=!active;panel.classList.toggle("active",active);
 }
}
document.querySelectorAll("[data-workspace]").forEach(button=>button.addEventListener("click",()=>{
 adminWorkspace(button.dataset.workspace);
}));
function settingsTab(name){
 const ids={navigation:"settingsNavigation",appearance:"settingsAppearance"};
 document.querySelectorAll("[data-settings-tab]").forEach(button=>button.classList.toggle("active",button.dataset.settingsTab===name));
 for(const [key,id] of Object.entries(ids)){
  const panel=$(id);if(!panel)continue;
  const active=key===name;panel.hidden=!active;panel.classList.toggle("active",active);
 }
}
document.querySelectorAll("[data-settings-tab]").forEach(button=>button.addEventListener("click",()=>{
 settingsTab(button.dataset.settingsTab);
}));
function studioTab(name) {
  document.querySelectorAll("[data-studio-tab]").forEach(button => button.classList.toggle("active", button.dataset.studioTab === name));
  document.querySelectorAll(".studio-view").forEach(panel => {
    const active = panel.id === ({home:"studioHome",media:"studioMedia",settings:"studioSettings",builder:"studioBuilder",history:"studioHistory"}[name]);
    panel.hidden = !active;
    panel.classList.toggle("active", active);
  });
}
document.querySelectorAll("[data-studio-tab]").forEach(button => button.addEventListener("click", () => {
  studioTab(button.dataset.studioTab);
  if (button.dataset.studioTab === "media") loadMediaLibrary().catch(e => say("mediaMessage",e.message));
  if (button.dataset.studioTab === "settings") loadSiteSettings().catch(e => {say("navigationSettingsMessage",e.message);say("appearanceSettingsMessage",e.message)});
  if (button.dataset.studioTab === "builder") renderBuilderPreview();
  if (button.dataset.studioTab === "history") loadRevisions().catch(e => say("homeMessage",e.message));
}));
function updateHomePreview() {
  $("homePreviewTitle").textContent = $("homeTitle").value || "MOD VAULT";
  $("homePreviewDescription").textContent = $("homeDescription").value || "Homepage introduction preview.";
  $("homePreviewButton").textContent = $("homeButton").value || "EXPLORE LIBRARY";
  const url = $("homeImage").value.trim();
  const img = $("homePreviewImage");
  if (url) { img.src = url; img.hidden = false; } else { img.src = "assets/images/New%20Project%2095%20%5B39F2875%5D.png"; img.hidden = false; }
}
["homeTitle","homeDescription","homeButton","homeImage"].forEach(id => $(id).addEventListener("input",updateHomePreview));
$("homeImage").addEventListener("input",renderBuilderPreview);
async function checkStudioAccess() {
  const {data,error}=await supabase.rpc("is_mod_vault_admin_unlocked");
  if(error) throw error;
  if(!data) throw new Error("Admin unlock expired. Unlock Admin Control again.");
}
const navDefaults = [
  {id:"home",label:"HOME",visible:true,order:1},
  {id:"library",label:"LIBRARY",visible:true,order:2},
  {id:"creators",label:"PACK CREATORS",visible:true,order:3},
  {id:"about",label:"ABOUT",visible:true,order:4}
];
const navFieldIds = {
  home:{label:"navHomeLabel",visible:"navHomeVisible",order:"navHomeOrder"},
  library:{label:"navLibraryLabel",visible:"navLibraryVisible",order:"navLibraryOrder"},
  creators:{label:"navCreatorsLabel",visible:"navCreatorsVisible",order:"navCreatorsOrder"},
  about:{label:"navAboutLabel",visible:"navAboutVisible",order:"navAboutOrder"}
};
async function loadSiteSettings(){
  await checkStudioAccess();
  const [drafts,published]=await Promise.all([
    supabase.from("site_setting_drafts").select("setting_key,value").in("setting_key",["navigation","appearance"]),
    supabase.from("site_settings").select("setting_key,value").in("setting_key",["navigation","appearance"])
  ]);
  if(drafts.error)throw drafts.error;
  if(published.error)throw published.error;
  const draftMap=Object.fromEntries((drafts.data||[]).map(x=>[x.setting_key,x.value]));
  const liveMap=Object.fromEntries((published.data||[]).map(x=>[x.setting_key,x.value]));
  const nav=(draftMap.navigation||liveMap.navigation||{items:navDefaults}).items||navDefaults;
  for(const base of navDefaults){
    const item=nav.find(x=>x.id===base.id)||base;
    const ids=navFieldIds[base.id];
    $(ids.label).value=String(item.label||base.label).slice(0,24);
    $(ids.visible).checked=item.visible!==false;
    $(ids.order).value=Math.min(4,Math.max(1,Number(item.order)||base.order));
  }
  const appearance=draftMap.appearance||liveMap.appearance||{};
  $("appearanceAccent").value=["red","blue","purple","green","amber"].includes(appearance.accent)?appearance.accent:"red";
  $("appearanceCorners").value=appearance.corners==="soft"?"soft":"square";
}
function getNavigationPayload(){
  return {items:navDefaults.map(base=>{
    const ids=navFieldIds[base.id];
    return {id:base.id,label:$(ids.label).value.trim().slice(0,24)||base.label,visible:$(ids.visible).checked,order:Math.min(4,Math.max(1,Number($(ids.order).value)||base.order))};
  })};
}
function getAppearancePayload(){
  return {accent:["red","blue","purple","green","amber"].includes($("appearanceAccent").value)?$("appearanceAccent").value:"red",corners:$("appearanceCorners").value==="soft"?"soft":"square"};
}
async function saveSiteSettingDraft(settingKey,value,messageId){
 await checkStudioAccess();
 const {data:{user}}=await supabase.auth.getUser();
 const {error}=await supabase.from("site_setting_drafts").upsert({
  setting_key:settingKey,value,updated_by:user.id,updated_at:new Date().toISOString()
 },{onConflict:"setting_key"});
 if(error)throw error;
 say(messageId,"Draft saved. Public settings remain unchanged.");
}
async function publishSiteSetting(settingKey,value,messageId){
 await checkStudioAccess();
 const {data:{user}}=await supabase.auth.getUser();
 const draft=await supabase.from("site_setting_drafts").upsert({
  setting_key:settingKey,value,updated_by:user.id,updated_at:new Date().toISOString()
 },{onConflict:"setting_key"});
 if(draft.error)throw draft.error;
 const previous=await supabase.from("site_settings").select("*").eq("setting_key",settingKey).maybeSingle();
 if(previous.error)throw previous.error;
 if(previous.data){
  const revision=await supabase.from("site_content_revisions").insert({
   entity_type:"setting",entity_key:settingKey,snapshot:previous.data,created_by:user.id
  });
  if(revision.error)throw revision.error;
 }
 const saved=await supabase.from("site_settings").upsert({
  setting_key:settingKey,value,updated_at:new Date().toISOString()
 },{onConflict:"setting_key"});
 if(saved.error)throw saved.error;
 const removed=await supabase.from("site_setting_drafts").delete().eq("setting_key",settingKey);
 if(removed.error)throw removed.error;
 say(messageId,settingKey==="navigation"?"Navigation settings published. Refresh the public site to see the changes.":"Appearance settings published. Refresh the public site to see the changes.");
}
$("saveNavigationDraft").addEventListener("click",async()=>{
 const b=$("saveNavigationDraft");b.disabled=true;
 try{await saveSiteSettingDraft("navigation",getNavigationPayload(),"navigationSettingsMessage")}
 catch(e){say("navigationSettingsMessage",e.message||"Could not save navigation draft.")}
 finally{b.disabled=false}
});
$("publishNavigation").addEventListener("click",async()=>{
 const b=$("publishNavigation");
 if(!confirm("Publish the navigation labels, visibility and order?"))return;
 b.disabled=true;
 try{await publishSiteSetting("navigation",getNavigationPayload(),"navigationSettingsMessage")}
 catch(e){say("navigationSettingsMessage",e.message||"Could not publish navigation settings.")}
 finally{b.disabled=false}
});
$("saveAppearanceDraft").addEventListener("click",async()=>{
 const b=$("saveAppearanceDraft");b.disabled=true;
 try{await saveSiteSettingDraft("appearance",getAppearancePayload(),"appearanceSettingsMessage")}
 catch(e){say("appearanceSettingsMessage",e.message||"Could not save appearance draft.")}
 finally{b.disabled=false}
});
$("publishAppearance").addEventListener("click",async()=>{
 const b=$("publishAppearance");
 if(!confirm("Publish the accent colour and corner style?"))return;
 b.disabled=true;
 try{await publishSiteSetting("appearance",getAppearancePayload(),"appearanceSettingsMessage")}
 catch(e){say("appearanceSettingsMessage",e.message||"Could not publish appearance settings.")}
 finally{b.disabled=false}
});
const builderDefaults={
  hero:{visible:true,order:1,title:"BUILD YOUR\nOWN WORLD.",description:"Find ready-to-use modpacks with organised load orders, version details, dependencies and clear installation guides.",button:"EXPLORE THE LIBRARY"},
  library:{visible:true,order:2,kicker:"THE COLLECTION",title:"AVAILABLE GAMES",description:"MORE WORLDS WILL BE ADDED AS NEW PERSONAL COLLECTIONS ARE READY."},
  about:{visible:true,order:3,kicker:"WHAT IS MOD VAULT?",title:"MODPACKS, MADE CLEAR.\nNO MOD FILE HOSTING.",description:"MOD VAULT helps players organise complete game setups. Each pack includes its target game version, DLC, mod selection, load order, dependencies, compatibility notes and installation steps. Mod pages and downloads stay on their original platforms."}
};
let builderDragId=null;
function builderOrder(){return Array.from($("builderSectionList").querySelectorAll("[data-builder-section]")).map(card=>card.dataset.builderSection)}
function getPageBuilderPayload(){
 const items={
  hero:{visible:$("builderHeroVisible").checked,title:$("builderHeroTitle").value.trim(),description:$("builderHeroDescription").value.trim(),button:$("builderHeroButton").value.trim(),image_x:Number($("builderImageX").value),image_y:Number($("builderImageY").value),image_rotation:Number($("builderImageRotation").value)},
  library:{visible:$("builderLibraryVisible").checked,kicker:$("builderLibraryKicker").value.trim(),title:$("builderLibraryTitle").value.trim(),description:$("builderLibraryDescription").value.trim()},
  about:{visible:$("builderAboutVisible").checked,kicker:$("builderAboutKicker").value.trim(),title:$("builderAboutTitle").value.trim(),description:$("builderAboutDescription").value.trim()}
 };
 return {order:builderOrder(),sections:items};
}
function renderBuilderPreview(){
 const preview=$("builderPreview");preview.replaceChildren();
 const data=getPageBuilderPayload();
 for(const id of data.order){
  const item=data.sections[id];
  const card=document.createElement("section");
  card.className="builder-preview-item"+(item.visible?"":" is-hidden");
  const label=document.createElement("strong");
  label.textContent=(id==="hero"?"HERO":id==="library"?"GAME LIBRARY":"ABOUT")+" · "+(item.visible?"VISIBLE":"HIDDEN");
  const heading=document.createElement("h4");
  heading.textContent=item.title||"Untitled section";
  card.append(label,heading);
  if(id==="hero"){
   const imageUrl=$("homeImage").value.trim();
   if(imageUrl){
    const image=document.createElement("img");
    image.src=imageUrl;image.alt="Homepage hero preview";
    image.style.objectPosition=item.image_x+"% "+item.image_y+"%";
    image.style.transform="rotate("+item.image_rotation+"deg)";
    card.append(image);
   }
   const description=document.createElement("p");description.textContent=item.description;
   const button=document.createElement("span");button.className="builder-preview-button";button.textContent=item.button;
   card.append(description,button);
  }else{
   const kicker=document.createElement("small");kicker.textContent=item.kicker||"";
   const description=document.createElement("p");description.textContent=item.description||"";
   card.append(kicker,description);
  }
  preview.append(card);
 }
}
function loadPageBuilderFromFields(saved,content={}){
 const source=saved?.sections||{};
 const hero=source.hero||{};
 const library=source.library||{};
 const about=source.about||{};
 $("builderHeroVisible").checked=hero.visible!==false;
 $("builderHeroTitle").value=hero.title||content.hero_title||$("homeTitle").value||builderDefaults.hero.title;
 $("builderHeroDescription").value=hero.description||content.hero_description||$("homeDescription").value||builderDefaults.hero.description;
 $("builderHeroButton").value=hero.button||content.button_label||$("homeButton").value||builderDefaults.hero.button;
 $("builderImageX").value=Number.isFinite(Number(hero.image_x))?hero.image_x:50;
 $("builderImageY").value=Number.isFinite(Number(hero.image_y))?hero.image_y:50;
 $("builderImageRotation").value=Number.isFinite(Number(hero.image_rotation))?hero.image_rotation:0;
 $("builderLibraryVisible").checked=library.visible!==false;
 $("builderLibraryKicker").value=library.kicker||builderDefaults.library.kicker;
 $("builderLibraryTitle").value=library.title||builderDefaults.library.title;
 $("builderLibraryDescription").value=library.description||builderDefaults.library.description;
 $("builderAboutVisible").checked=about.visible!==false;
 $("builderAboutKicker").value=about.kicker||builderDefaults.about.kicker;
 $("builderAboutTitle").value=about.title||builderDefaults.about.title;
 $("builderAboutDescription").value=about.description||builderDefaults.about.description;
 const order=Array.isArray(saved?.order)?saved.order.filter(id=>["hero","library","about"].includes(id)):[];
 const full=[...order,...["hero","library","about"].filter(id=>!order.includes(id))];
 const root=$("builderSectionList");
 full.forEach(id=>root.append(root.querySelector('[data-builder-section="'+id+'"]')));
 renderBuilderPreview();
}
function syncBuilderHeroToHomepage(){
 $("homeTitle").value=$("builderHeroTitle").value;
 $("homeDescription").value=$("builderHeroDescription").value;
 $("homeButton").value=$("builderHeroButton").value;
 updateHomePreview();
}
function setupPageBuilder(){
 document.querySelectorAll("[data-builder-preview-mode]").forEach(button=>button.addEventListener("click",()=>{
  const mode=button.dataset.builderPreviewMode;
  $("builderPreview").dataset.previewMode=mode;
  document.querySelectorAll("[data-builder-preview-mode]").forEach(item=>item.classList.toggle("active",item===button));
 }));
 $("builderSectionList").addEventListener("dragstart",event=>{
  const card=event.target.closest("[data-builder-section]");if(!card)return;
  builderDragId=card.dataset.builderSection;card.classList.add("dragging");
  event.dataTransfer.effectAllowed="move";event.dataTransfer.setData("text/plain",builderDragId);
 });
 $("builderSectionList").addEventListener("dragend",event=>{
  event.target.closest("[data-builder-section]")?.classList.remove("dragging");
  builderDragId=null;renderBuilderPreview();
 });
 $("builderSectionList").addEventListener("dragover",event=>{
  event.preventDefault();
  const target=event.target.closest("[data-builder-section]");
  if(!target||!builderDragId||target.dataset.builderSection===builderDragId)return;
  const root=$("builderSectionList");
  const source=root.querySelector('[data-builder-section="'+builderDragId+'"]');
  const rect=target.getBoundingClientRect();
  root.insertBefore(source,event.clientY<rect.top+rect.height/2?target:target.nextSibling);
 });
 $("builderSectionList").addEventListener("drop",event=>{event.preventDefault();renderBuilderPreview()});
 $("builderSectionList").addEventListener("click",event=>{
  const button=event.target.closest("[data-builder-move]");
  if(!button)return;
  const card=button.closest("[data-builder-section]");
  const root=$("builderSectionList");
  if(button.dataset.builderMove==="up"&&card.previousElementSibling)root.insertBefore(card,card.previousElementSibling);
  if(button.dataset.builderMove==="down"&&card.nextElementSibling)root.insertBefore(card.nextElementSibling,card);
  renderBuilderPreview();
 });
 $("builderSectionList").addEventListener("input",event=>{
  if(event.target.matches("input,textarea")){if(event.target.id.startsWith("builderHero"))syncBuilderHeroToHomepage();renderBuilderPreview()}
 });
 $("builderSectionList").addEventListener("change",renderBuilderPreview);
 ["builderImageX","builderImageY","builderImageRotation"].forEach(id=>$(id).addEventListener("input",()=>{
  const image=$("homePreviewImage");
  image.style.objectPosition=$("builderImageX").value+"% "+$("builderImageY").value+"%";
  image.style.transform="rotate("+$("builderImageRotation").value+"deg)";
  renderBuilderPreview();
 }));
 $("builderSaveDraft").addEventListener("click",async()=>{
  const b=$("builderSaveDraft");b.disabled=true;
  try{syncBuilderHeroToHomepage();await saveHomeDraft();say("builderMessage","Homepage page draft saved. It is still private.");}
  catch(e){say("builderMessage",e.message||"Could not save page draft.")}finally{b.disabled=false}
 });
 $("builderPublish").addEventListener("click",()=>{
  syncBuilderHeroToHomepage();
  $("publishHome").click();
 });
}
setupPageBuilder();
async function loadHomeDraft() {
  await checkStudioAccess();
  const {data,error}=await supabase.from("site_page_drafts").select("title,content").eq("page_slug","home").maybeSingle();
  if(error) throw error;
  let record=data;
  if(!record) {
    const published=await supabase.from("site_pages").select("title,content").eq("slug","home").maybeSingle();
    if(published.error) throw published.error;
    record=published.data;
  }
  const content=record?.content || {};
  $("homeTitle").value=content.hero_title || record?.title || "BUILD YOUR\nOWN WORLD.";
  $("homeDescription").value=content.hero_description || "";
  $("homeButton").value=content.button_label || "EXPLORE LIBRARY";
  $("homeImage").value=content.hero_image_url || "";
  updateHomePreview();
  loadPageBuilderFromFields(record?.content?.page_builder,content);
  $("homePreviewImage").style.objectPosition=$("builderImageX").value+"% "+$("builderImageY").value+"%";
  $("homePreviewImage").style.transform="rotate("+$("builderImageRotation").value+"deg)";
}
function getHomePayload() {
  const pageBuilder=getPageBuilderPayload();
  pageBuilder.sections.hero.title=$("homeTitle").value.trim();
  pageBuilder.sections.hero.description=$("homeDescription").value.trim();
  pageBuilder.sections.hero.button=$("homeButton").value.trim();
  return {title:$("homeTitle").value.trim() || "MOD VAULT",content:{
    hero_title:$("homeTitle").value.trim(),
    hero_description:$("homeDescription").value.trim(),
    button_label:$("homeButton").value.trim(),
    hero_image_url:$("homeImage").value.trim(),
    page_builder:pageBuilder
  }};
}
async function saveHomeDraft() {
  await checkStudioAccess();
  const {data:{user}}=await supabase.auth.getUser();
  const payload=getHomePayload();
  const {error}=await supabase.from("site_page_drafts").upsert({
    page_slug:"home",title:payload.title,content:payload.content,created_by:user.id,updated_by:user.id,updated_at:new Date().toISOString()
  },{onConflict:"page_slug"});
  if(error) throw error;
  say("homeMessage","Homepage draft saved. It is not public yet.");
}
$("saveHomeDraft").addEventListener("click",async()=>{
  const b=$("saveHomeDraft");b.disabled=true;
  try{await saveHomeDraft()}catch(e){say("homeMessage",e.message||"Could not save draft.")}finally{b.disabled=false}
});
$("publishHome").addEventListener("click",async()=>{
  const b=$("publishHome");if(!confirm("Publish this homepage content and Page Builder layout? This updates only the homepage."))return;
  b.disabled=true;
  try{
    await checkStudioAccess();
    await saveHomeDraft();
    const {data:{user}}=await supabase.auth.getUser();
    const previous=await supabase.from("site_pages").select("*").eq("slug","home").maybeSingle();
    if(previous.error)throw previous.error;
    if(previous.data){
      const rev=await supabase.from("site_content_revisions").insert({entity_type:"page",entity_key:"home",snapshot:previous.data,created_by:user.id});
      if(rev.error)throw rev.error;
    }
    const payload=getHomePayload();
    const {error}=await supabase.from("site_pages").upsert({
      slug:"home",title:payload.title,content:payload.content,version:(previous.data?.version||0)+1,published_at:new Date().toISOString(),updated_at:new Date().toISOString()
    },{onConflict:"slug"});
    if(error)throw error;
    const del=await supabase.from("site_page_drafts").delete().eq("page_slug","home");
    if(del.error)throw del.error;
    say("homeMessage","Homepage content and section layout published to the public CMS.");
    say("builderMessage","Homepage layout and content published successfully.");
  }catch(e){say("homeMessage",e.message||"Could not publish homepage content.");say("builderMessage",e.message||"Could not publish homepage content.")}finally{b.disabled=false}
});
function drawCrop() {
  if(!cropSourceImage)return;
  const canvas=$("cropCanvas"),ctx=canvas.getContext("2d");
  const ratio=$("cropRatio").value;
  let targetW=960,targetH=540;
  if(ratio==="1:1"){targetW=700;targetH=700}
  if(ratio==="4:3"){targetW=900;targetH=675}
  if(ratio==="3:4"){targetW=540;targetH=720}
  if(ratio==="original"){targetW=960;targetH=Math.max(1,Math.round(960*cropSourceImage.height/cropSourceImage.width))}
  canvas.width=targetW;canvas.height=targetH;
  const zoom=Number($("cropZoom").value||1);
  const focusX=Number($("cropFocusX").value||0)/100;
  const focusY=Number($("cropFocusY").value||0)/100;
  const rotation=Number($("cropRotation").value||0)*Math.PI/180;
  const cos=Math.abs(Math.cos(rotation)),sin=Math.abs(Math.sin(rotation));
  const boundsW=cropSourceImage.width*cos+cropSourceImage.height*sin;
  const boundsH=cropSourceImage.width*sin+cropSourceImage.height*cos;
  const scale=Math.max(targetW/boundsW,targetH/boundsH)*zoom;
  const maxX=Math.max(0,(boundsW*scale-targetW)/2);
  const maxY=Math.max(0,(boundsH*scale-targetH)/2);
  const offsetX=focusX*maxX,offsetY=focusY*maxY;
  ctx.clearRect(0,0,targetW,targetH);
  ctx.save();
  ctx.translate(targetW/2+offsetX,targetH/2+offsetY);
  ctx.rotate(rotation);
  ctx.drawImage(cropSourceImage,-cropSourceImage.width*scale/2,-cropSourceImage.height*scale/2,cropSourceImage.width*scale,cropSourceImage.height*scale);
  ctx.restore();
  const preview=$("cropPreview");preview.src=canvas.toDataURL("image/jpeg",.92);preview.hidden=false;
}

$("mediaFile").addEventListener("change",()=>{
  const file=$("mediaFile").files?.[0];if(!file)return;
  if(file.size>10*1024*1024){say("mediaMessage","Image exceeds the 10 MB limit.");$("uploadMedia").disabled=true;return}
  if(!["image/jpeg","image/png","image/webp","image/avif"].includes(file.type)){say("mediaMessage","Choose a JPG, PNG, WebP or AVIF image.");$("uploadMedia").disabled=true;return}
  if(cropObjectUrl)URL.revokeObjectURL(cropObjectUrl);
  cropObjectUrl=URL.createObjectURL(file);cropSourceName=file.name;cropSourceType=file.type;
  const img=new Image();
  img.onload=()=>{cropSourceImage=img;$("cropZoom").value="1";$("cropFocusX").value="0";$("cropFocusY").value="0";$("cropRotation").value="0";drawCrop();$("uploadMedia").disabled=false;say("mediaMessage","Crop preview ready.")};
  img.onerror=()=>say("mediaMessage","Could not read this image.");
  img.src=cropObjectUrl;
});
$("cropRatio").addEventListener("change",drawCrop);
$("cropZoom").addEventListener("input",drawCrop);
["cropFocusX","cropFocusY","cropRotation"].forEach(id=>$(id).addEventListener("input",drawCrop));
let cropDragState=null;
$("cropPreview").addEventListener("pointerdown",event=>{if(!cropSourceImage)return;cropDragState={x:event.clientX,y:event.clientY,focusX:Number($("cropFocusX").value),focusY:Number($("cropFocusY").value)};$("cropPreview").setPointerCapture(event.pointerId)});
$("cropPreview").addEventListener("pointermove",event=>{if(!cropDragState)return;const preview=$("cropPreview");const dx=(event.clientX-cropDragState.x)/Math.max(1,preview.clientWidth)*200;const dy=(event.clientY-cropDragState.y)/Math.max(1,preview.clientHeight)*200;$("cropFocusX").value=String(Math.max(-100,Math.min(100,cropDragState.focusX-dx)));$("cropFocusY").value=String(Math.max(-100,Math.min(100,cropDragState.focusY-dy)));drawCrop()});
const stopCropDrag=()=>{cropDragState=null};
$("cropPreview").addEventListener("pointerup",stopCropDrag);
$("cropPreview").addEventListener("pointercancel",stopCropDrag);
$("uploadMedia").addEventListener("click",async()=>{
  const b=$("uploadMedia");if(!cropSourceImage)return;
  b.disabled=true;
  try{
    await checkStudioAccess();
    const canvas=$("cropCanvas");
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.9));
    if(!blob)throw new Error("Could not process the cropped image.");
    const {data:{user}}=await supabase.auth.getUser();
    const safeName=cropSourceName.replace(/[^a-zA-Z0-9._-]/g,"-").replace(/\.[^.]+$/,"").slice(0,70)||"image";
    const path=user.id+"/"+Date.now()+"-"+safeName+".jpg";
    const {data:uploaded,error:uploadError}=await supabase.storage.from("mod-vault-media").upload(path,blob,{contentType:"image/jpeg",cacheControl:"3600",upsert:false});
    if(uploadError)throw uploadError;
    const {data:urlData}=supabase.storage.from("mod-vault-media").getPublicUrl(uploaded.path);
    const {error:metaError}=await supabase.from("site_media_assets").insert({
      bucket_id:"mod-vault-media",storage_path:uploaded.path,file_name:safeName+".jpg",mime_type:"image/jpeg",byte_size:blob.size,alt_text:$("mediaAlt").value.trim(),uploaded_by:user.id
    });
    if(metaError)throw metaError;
    say("mediaMessage","Image uploaded. Copy its public URL into a page image field.");
    $("homeImage").value=urlData.publicUrl;updateHomePreview();
    await loadMediaLibrary();
  }catch(e){say("mediaMessage",e.message||"Image upload failed.")}finally{b.disabled=false}
});
async function loadMediaLibrary(){
  await checkStudioAccess();
  const {data,error}=await supabase.from("site_media_assets").select("id,storage_path,file_name,alt_text,created_at").is("deleted_at",null).order("created_at",{ascending:false}).limit(60);
  if(error)throw error;
  const root=$("mediaLibrary");root.replaceChildren();
  for(const item of data||[]){
    const {data:url}=supabase.storage.from("mod-vault-media").getPublicUrl(item.storage_path);
    const card=document.createElement("article");card.className="media-item";
    const img=document.createElement("img");img.src=url.publicUrl;img.alt=item.alt_text||item.file_name;img.loading="lazy";
    const name=document.createElement("p");name.textContent=item.file_name;
    const use=document.createElement("button");use.type="button";use.className="admin-quiet";use.textContent="USE IMAGE URL";
    use.addEventListener("click",()=>{$("homeImage").value=url.publicUrl;updateHomePreview();studioTab("home")});
    card.append(img,name,use);root.append(card);
  }
  if(!data?.length)root.textContent="No images uploaded yet.";
}
async function loadRevisions(){
  await checkStudioAccess();
  const {data,error}=await supabase.from("site_content_revisions").select("id,entity_type,entity_key,created_at,snapshot").order("created_at",{ascending:false}).limit(30);
  if(error)throw error;
  const root=$("revisionList");root.replaceChildren();
  for(const item of data||[]){
    const row=document.createElement("div");row.className="revision-item";
    row.textContent=(item.entity_type==="page"?"Homepage":item.entity_type==="setting"?"Setting: "+item.entity_key:"Media: "+item.entity_key)+" · "+new Date(item.created_at).toLocaleString()+" · Previous version";
    root.append(row);
  }
  if(!data?.length)root.textContent="No published revisions yet.";
}

$("refresh").addEventListener("click", () => loadPacks().catch(e => say("dashboardMessage", e.message)));
$("applyRswPdfAudit").addEventListener("click", () => {
  if (!window.confirm("Apply the PDF audit to RSW REBUILT? This updates its published guide and the 42 existing entries without changing their order or links.")) return;
  applyRswRebuiltPdfAudit($("applyRswPdfAudit"));
});
$("signOut").addEventListener("click", async () => {
  await supabase.auth.signOut({ scope: "local" });
  $("loginForm").reset();
  showLogin();
  say("loginMessage", "Signed out.");
});
await checkSession();
if (!$('dashboard').classList.contains('hidden')) loadHomeDraft().catch(e => say('homeMessage',e.message));
setInterval(async () => {
  if ($("dashboard").classList.contains("hidden")) return;
  try {
    const { data, error } = await supabase.rpc("is_mod_vault_admin_unlocked");
    if (error || !data) {
      showLogin();
      say("loginMessage", "Your admin unlock expired. Sign in again.");
    }
  } catch {
    showLogin();
    say("loginMessage", "Admin access could not be verified. Sign in again.");
  }
}, 30000);
