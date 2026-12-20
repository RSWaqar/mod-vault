import { supabase } from "./supabase-client.js";
import { startOwnerMentionBadges } from "./verified-badge.js";
import { parseNexusUrl, parseWebUrl, parseAuthorUrl, checkSameGame, uploadCover, removeOldCover, formatDate, plural } from "./studio-shared.js?v=rdr2-2026-12-20";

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
let reviewFilter = "pending";
let reviewEntriesCache = new Map();
async function loadPacks() {
  const root = $("packReviewList");
  root.replaceChildren();
  root.append(Object.assign(document.createElement("p"), { className: "admin-muted", textContent: "Loading modpacks..." }));
  const { data, error } = await supabase.from("modpacks")
    .select("id,title,slug,game_title,game_domain,game_version,dlc,summary,description,compatibility_notes,installation_guide,troubleshooting,cover_image_url,status,reviewer_note,created_at,updated_at,creator_profile_id,author_profiles(handle,display_name)")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  adminPackCache = data || [];
  // One query for every pack's load order, instead of one query per pack.
  reviewEntriesCache = new Map();
  if (adminPackCache.length) {
    const { data: entries, error: entryError } = await supabase.from("modpack_entries")
      .select("modpack_id,position,title,entry_type,source_url,group_name,original_author")
      .in("modpack_id", adminPackCache.map(pack => pack.id)).order("position");
    if (entryError) throw entryError;
    for (const entry of entries || []) {
      if (!reviewEntriesCache.has(entry.modpack_id)) reviewEntriesCache.set(entry.modpack_id, []);
      reviewEntriesCache.get(entry.modpack_id).push(entry);
    }
  }
  renderGameManager();
  await loadAuthorManager();
  renderPackManager();
  const count = status => adminPackCache.filter(pack => pack.status === status).length;
  $("pendingCount").textContent = count("pending");
  $("publishedCount").textContent = count("published");
  $("filterCountPending").textContent = count("pending");
  $("filterCountRejected").textContent = count("rejected");
  $("filterCountPublished").textContent = count("published");
  $("filterCountAll").textContent = adminPackCache.length;
  renderReviewQueue();
}
function renderReviewQueue() {
  const root = $("packReviewList");
  root.replaceChildren();
  const visible = adminPackCache.filter(pack => reviewFilter === "all" || pack.status === reviewFilter);
  if (!visible.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = { pending: "Nothing is waiting for review.", rejected: "No packs have been sent back.", published: "No packs are published yet.", all: "No modpacks have been made yet." }[reviewFilter];
    root.append(empty);
    return;
  }
  for (const pack of visible) {
    const card = managerNode("article", "submission-card review-card status-" + pack.status);
    const creator = pack.author_profiles;
    card.append(
      managerNode("div", "submission-status", { pending: "WAITING FOR REVIEW", rejected: "SENT BACK", published: "PUBLISHED", draft: "DRAFT", archived: "ARCHIVED" }[pack.status] || pack.status.toUpperCase()),
      managerNode("h3", "", pack.title),
      managerNode("div", "submission-meta", (creator?.display_name || "Unknown creator") + " (@" + (creator?.handle || "unknown") + ") · " + pack.game_title + " · v" + pack.game_version + " · " + formatDate(pack.updated_at || pack.created_at))
    );
    for (const [label, value] of [
      ["Summary", pack.summary], ["Description", pack.description],
      ["Compatibility", pack.compatibility_notes], ["Installation", pack.installation_guide],
      ["Troubleshooting", pack.troubleshooting], ["Your last note", pack.reviewer_note]
    ]) {
      if (!value) continue;
      const details = document.createElement("details");
      details.className = "review-section";
      details.append(managerNode("summary", "", label.toUpperCase()), managerNode("p", "", value));
      card.append(details);
    }
    if (pack.dlc?.length) card.append(managerNode("p", "submission-meta", "DLC: " + pack.dlc.join(", ")));
    const entries = reviewEntriesCache.get(pack.id) || [];
    const missingCreators = entries.filter(entry => entry.entry_type === "nexus_mod" && !entry.original_author).length;
    const list = document.createElement("ol");
    list.className = "admin-pack-entry-list";
    for (const entry of entries) {
      const item = document.createElement("li");
      item.textContent = String(entry.position).padStart(2, "0") + ". " + entry.title + " · " + entry.group_name + (entry.entry_type === "official_module" ? " · OFFICIAL" : entry.original_author ? " · by " + entry.original_author : " · creator missing");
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
    details.append(managerNode("summary", "", "VIEW LOAD ORDER (" + entries.length + ")" + (missingCreators ? " · " + missingCreators + " WITHOUT ORIGINAL CREATOR" : "")), list);
    card.append(details);
    if (pack.status === "pending" || pack.status === "rejected") {
      const note = document.createElement("textarea");
      note.className = "review-note";
      note.maxLength = 2000;
      note.placeholder = "Note for the creator. They will see this in their Modpack Studio.";
      note.value = pack.reviewer_note || "";
      const actions = managerNode("div", "review-actions");
      const publish = managerNode("button", "primary-action", "APPROVE & PUBLISH");
      publish.type = "button";
      publish.disabled = !entries.length;
      if (!entries.length) publish.title = "This pack has no load-order entries.";
      publish.addEventListener("click", () => {
        if (!confirm("Publish \"" + pack.title + "\"? It will appear on the public site straight away.")) return;
        reviewPack(pack, "published", note.value, publish);
      });
      const reject = managerNode("button", "", "SEND BACK TO CREATOR");
      reject.type = "button";
      reject.addEventListener("click", () => {
        if (!note.value.trim() && !confirm("Send \"" + pack.title + "\" back without a note? The creator won't know what to change.")) return;
        if (note.value.trim() && !confirm("Send \"" + pack.title + "\" back to its creator with your note?")) return;
        reviewPack(pack, "rejected", note.value, reject);
      });
      actions.append(publish, reject);
      card.append(note, actions);
    }
    root.append(card);
  }
}
document.querySelectorAll("[data-review-filter]").forEach(control => control.addEventListener("click", () => {
  reviewFilter = control.dataset.reviewFilter;
  document.querySelectorAll("[data-review-filter]").forEach(other => other.classList.toggle("active", other === control));
  renderReviewQueue();
}));

async function loadAuthorManager(){
 await checkStudioAccess();
 const {data,error}=await supabase.from("author_profiles").select("id,handle,display_name,bio,is_public,is_admin,is_verified,created_at").order("created_at",{ascending:false});
 if(error)throw error;
 const root=$("authorManagerList");root.replaceChildren();
 if(!data?.length){root.append(managerNode("p","admin-muted","No creator profiles yet."));return;}
 const packCounts=new Map();for(const pack of adminPackCache)packCounts.set(pack.creator_profile_id,(packCounts.get(pack.creator_profile_id)||0)+1);
 for(const author of data){
  const card=managerNode("article","submission-card creator-admin-card");
  const head=managerNode("div","creator-admin-head");
  const chip=managerNode("span","creator-chip "+(author.is_admin?"is-admin":author.is_verified?"is-verified":"is-unverified"),author.is_admin?"✦ ADMIN":author.is_verified?"✓ VERIFIED":"NOT VERIFIED");
  head.append(managerNode("h3","",author.display_name+" · @"+author.handle),chip);
  if(!author.is_public)head.append(managerNode("span","creator-chip is-hidden","HIDDEN PROFILE"));
  card.append(head);
  card.append(managerNode("p","submission-meta",plural(packCounts.get(author.id)||0,"pack","packs")+" · joined "+formatDate(author.created_at)));
  card.append(managerNode("p","admin-muted",author.bio||"No creator bio."));
  if(!author.is_admin)card.append(managerNode("p","verify-state",author.is_verified?"Can send packs for review.":"Can build drafts but cannot send them for review until verified."));
  const actions=managerNode("div","review-actions");
  if(!author.is_admin){
   const verify=managerNode("button",author.is_verified?"":"primary-action",author.is_verified?"REMOVE VERIFICATION":"VERIFY THIS CREATOR");verify.type="button";
   verify.addEventListener("click",()=>{
    const question=author.is_verified?"Remove verification from @"+author.handle+"? They will no longer be able to send packs for review.":"Verify @"+author.handle+"? They will be able to send packs to you for review.";
    if(!confirm(question))return;
    updateAuthor(author.id,{is_verified:!author.is_verified},verify);
   });
   actions.append(verify);
  }
  const visibility=managerNode("button","admin-quiet",author.is_public?"HIDE PROFILE":"MAKE PROFILE PUBLIC");visibility.type="button";
  visibility.addEventListener("click",()=>updateAuthor(author.id,{is_public:!author.is_public},visibility));
  const view=managerNode("a","button-link","VIEW PROFILE ↗");view.href="profile.html?handle="+encodeURIComponent(author.handle);view.target="_blank";view.rel="noopener";
  actions.append(visibility,view);card.append(actions);root.append(card);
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
  card.append(managerNode("p","submission-meta",plural(related.length,"modpack","modpacks")+" · "+related.filter(p=>p.status==="published").length+" published"));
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
let editingPackCover=null,removeEditCover=false,editingEntryOriginal=null;
function setEditCoverPreview(url){$("editPackCoverPreview").hidden=!url;if(url)$("editPackCoverPreview").src=url;$("removeEditPackCover").hidden=!url;}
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
 $("editPackCover").value="";editingPackCover=pack.cover_image_url||null;removeEditCover=false;setEditCoverPreview(editingPackCover);
 $("entryEditForm").classList.add("hidden");
 say("packEditorMessage","");
 $("packEditor").scrollIntoView({behavior:"smooth",block:"start"});
 loadEntryManager(pack.id).catch(e=>say("packEditorMessage",e.message));
}
$("editPackCover").addEventListener("change",()=>{const file=$("editPackCover").files[0];if(!file)return;removeEditCover=false;setEditCoverPreview(URL.createObjectURL(file));});
$("removeEditPackCover").addEventListener("click",()=>{$("editPackCover").value="";removeEditCover=true;setEditCoverPreview(null);});
async function loadEntryManager(packId){
 const {data,error}=await supabase.from("modpack_entries").select("*").eq("modpack_id",packId).order("position");
 if(error)throw error;
 editingEntries=data||[];
 const root=$("entryManagerList");root.replaceChildren();
 if(!editingEntries.length){root.append(managerNode("p","admin-muted","No entries. Add the first load-order entry."));return;}
 editingEntries.forEach((entry,index)=>{
  const row=managerNode("div","entry-manager-row");
  const copy=managerNode("div","");
  copy.append(managerNode("strong","",String(entry.position).padStart(2,"0")+". "+entry.title));
  const credit=entry.entry_type==="official_module"?"official module":(entry.original_author?"by "+entry.original_author:"original creator missing")+(entry.entry_type==="manual_link"?" · other website":"");
  copy.append(managerNode("small",entry.entry_type!=="official_module"&&!entry.original_author?"needs-attention":"",entry.group_name+" · "+credit+(entry.nexus_mod_id?" · Nexus #"+entry.nexus_mod_id:"")));
  const actions=managerNode("div","entry-manager-actions");
  const edit=managerNode("button","admin-quiet","EDIT");edit.type="button";edit.addEventListener("click",()=>fillEntryEditor(entry));
  const up=managerNode("button","admin-quiet","↑");up.type="button";up.disabled=index===0;up.setAttribute("aria-label","Move "+entry.title+" up");up.addEventListener("click",()=>moveManagedEntry(index,-1,up));
  const down=managerNode("button","admin-quiet","↓");down.type="button";down.disabled=index===editingEntries.length-1;down.setAttribute("aria-label","Move "+entry.title+" down");down.addEventListener("click",()=>moveManagedEntry(index,1,down));
  const del=managerNode("button","admin-quiet danger-action","DELETE");del.type="button";del.addEventListener("click",()=>deleteManagedEntry(entry,del));
  actions.append(edit,up,down,del);row.append(copy,actions);root.append(row);
 });
}
function syncEntryTypeFields(){
 const type=$("editEntryType").value,nexus=type==="nexus_mod",web=type==="manual_link";
 document.querySelectorAll("#entryEditForm .nexus-only").forEach(field=>field.hidden=!nexus);
 document.querySelectorAll("#entryEditForm .link-field").forEach(field=>field.hidden=!(nexus||web));
 $("editEntryUrlLabel").textContent=web?"PAGE ON ANOTHER WEBSITE (HTTPS)":"NEXUS MOD PAGE";
 $("editEntryUrl").placeholder=web?"https://www.rdr2mods.com/downloads/...":"https://www.nexusmods.com/reddeadredemption2/mods/123";
 $("editEntryUrl").required=nexus||web;
}
$("editEntryType").addEventListener("change",syncEntryTypeFields);
$("editEntryUrl").addEventListener("input",()=>{
 if(!editingEntryOriginal)return;
 if($("editEntryUrl").value.trim()!==(editingEntryOriginal.source_url||"")&&$("editEntryAuthor").value===(editingEntryOriginal.original_author||"")&&$("editEntryAuthorUrl").value===(editingEntryOriginal.original_author_url||"")){
  $("editEntryAuthor").value="";$("editEntryAuthorUrl").value="";
  say("packEditorMessage","The mod link changed, so the original creator was cleared. Fill in the new mod's creator.");
 }
});
function fillEntryEditor(entry=null){
 editingEntryOriginal=entry;
 $("entryEditForm").classList.remove("hidden");
 $("editEntryId").value=entry?.id||"";
 $("editEntryPosition").value=entry?.position??(editingEntries.length+1);
 $("editEntryPosition").max=String(editingEntries.length+(entry?0:1));
 $("editEntryTitle").value=entry?.title||"";
 $("editEntryGroup").value=entry?.group_name||"General";
 $("editEntryType").value=["official_module","manual_link"].includes(entry?.entry_type)?entry.entry_type:"nexus_mod";
 $("editEntryUrl").value=entry?.source_url||"";
 $("editEntryAuthor").value=entry?.original_author||"";
 $("editEntryAuthorUrl").value=entry?.original_author_url||"";
 $("editEntryNotes").value=entry?.creator_notes||"";
 $("editEntryInstall").value=entry?.install_note||"";
 $("editEntryCompatibility").value=entry?.compatibility_note||"";
 $("editEntryOptional").checked=!!entry?.optional;
 syncEntryTypeFields();
 $("entryEditForm").scrollIntoView({behavior:"smooth",block:"nearest"});
}
async function moveManagedEntry(index,delta,control){
 control.disabled=true;
 try{
  const ids=editingEntries.map(entry=>entry.id);
  [ids[index],ids[index+delta]]=[ids[index+delta],ids[index]];
  const {error}=await supabase.rpc("reorder_modpack_entries",{p_modpack_id:$("editPackId").value,p_entry_ids:ids});if(error)throw error;
  await loadEntryManager($("editPackId").value);
 }catch(e){say("packEditorMessage",e.message||"Could not reorder entry.");control.disabled=false;}
}
async function deleteManagedEntry(entry,control){
 if(!confirm("Delete \""+entry.title+"\" from this modpack?"))return;
 control.disabled=true;
 try{
  const {error}=await supabase.rpc("delete_modpack_entry",{p_entry_id:entry.id});if(error)throw error;
  await loadEntryManager($("editPackId").value);await loadPacks();
 }catch(e){say("packEditorMessage",e.message||"Could not delete entry.");control.disabled=false;}
}
$("packEditForm").addEventListener("submit",async event=>{
 event.preventDefault();const button=$("packEditForm").querySelector('button[type="submit"]');button.disabled=true;
 try{
  const id=$("editPackId").value;
  const pack=adminPackCache.find(p=>p.id===id);
  const newStatus=$("editPackStatus").value;
  if(pack&&newStatus!==pack.status&&newStatus==="published"&&!confirm("Publish \""+pack.title+"\"? It will appear on the public site straight away."))return;
  const update={title:$("editPackTitle").value.trim(),game_title:$("editPackGame").value.trim(),game_domain:$("editPackDomain").value.trim().toLowerCase()||null,game_version:$("editPackVersion").value.trim(),dlc:$("editPackDlc").value.split(",").map(x=>x.trim()).filter(Boolean),summary:$("editPackSummary").value.trim(),description:$("editPackDescription").value.trim(),compatibility_notes:$("editPackCompatibility").value.trim(),installation_guide:$("editPackInstallation").value.trim(),troubleshooting:$("editPackTroubleshooting").value.trim(),status:newStatus,updated_at:new Date().toISOString()};
  if(newStatus==="published"&&pack?.status!=="published")update.published_at=new Date().toISOString();
  const file=$("editPackCover").files[0];
  if(file)update.cover_image_url=await uploadCover(supabase,file,"pack-covers/admin");
  else if(removeEditCover)update.cover_image_url=null;
  const {error}=await supabase.from("modpacks").update(update).eq("id",id);if(error)throw error;
  if((file||removeEditCover)&&editingPackCover)await removeOldCover(supabase,editingPackCover,"pack-covers/admin");
  editingPackCover=update.cover_image_url===undefined?editingPackCover:update.cover_image_url;removeEditCover=false;$("editPackCover").value="";
  say("packEditorMessage","Modpack saved.");await loadPacks();
 }catch(e){say("packEditorMessage",e.message||"Could not save modpack.");}finally{button.disabled=false;}
});
$("addEntryToggle").addEventListener("click",()=>fillEntryEditor());
$("cancelEntryEdit").addEventListener("click",()=>{editingEntryOriginal=null;$("entryEditForm").classList.add("hidden");});
$("entryEditForm").addEventListener("submit",async event=>{
 event.preventDefault();const button=$("entryEditForm").querySelector('button[type="submit"]');button.disabled=true;
 try{
  const type=$("editEntryType").value;
  const packId=$("editPackId").value;
  const pack=adminPackCache.find(p=>p.id===packId);
  let parsed=null,author=null,authorUrl=null;
  if(type==="nexus_mod"){
   parsed=parseNexusUrl($("editEntryUrl").value);
   checkSameGame(parsed,pack?.game_domain);
   author=$("editEntryAuthor").value.trim()||null;
   authorUrl=parseAuthorUrl($("editEntryAuthorUrl").value);
   if(authorUrl&&!author)throw new Error("Add the creator's name as well as their profile link.");
  }
  let webUrl=null;
  if(type==="manual_link"){webUrl=parseWebUrl($("editEntryUrl").value);author=$("editEntryAuthor").value.trim()||null;}
  const payload={title:$("editEntryTitle").value.trim(),group_name:$("editEntryGroup").value.trim()||"General",entry_type:type,nexus_game_domain:parsed?.domain||null,nexus_mod_id:parsed?.id||null,source_url:parsed?.url||webUrl,original_author:author,original_author_url:authorUrl,creator_notes:$("editEntryNotes").value.trim(),install_note:$("editEntryInstall").value.trim(),compatibility_note:$("editEntryCompatibility").value.trim(),optional:$("editEntryOptional").checked};
  const id=$("editEntryId").value;
  let entryId=id;
  if(id){
   const {error}=await supabase.from("modpack_entries").update(payload).eq("id",id);if(error)throw error;
  }else{
   const position=editingEntries.length+1;
   const {data,error}=await supabase.from("modpack_entries").insert({...payload,modpack_id:packId,position}).select("id").single();if(error)throw error;
   entryId=data.id;
  }
  // Put the entry at the requested position, all in one database action.
  const wanted=Math.max(1,Math.min(Number($("editEntryPosition").value)||1,editingEntries.length+(id?0:1)));
  const ids=editingEntries.map(entry=>entry.id).filter(existing=>existing!==entryId);
  ids.splice(wanted-1,0,entryId);
  const current=id?editingEntries.findIndex(entry=>entry.id===id)+1:editingEntries.length+1;
  if(wanted!==current){const {error}=await supabase.rpc("reorder_modpack_entries",{p_modpack_id:packId,p_entry_ids:ids});if(error)throw error;}
  editingEntryOriginal=null;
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
async function loadAuditLog(){
  const root=$("auditList");root.replaceChildren(managerNode("p","admin-muted","Loading recent changes..."));
  const {data,error}=await supabase.from("admin_audit_log").select("action,entity_type,entity_id,details,created_at").order("created_at",{ascending:false}).limit(40);
  root.replaceChildren();
  if(error){root.append(managerNode("p","admin-muted",error.message));return;}
  if(!data?.length){root.append(managerNode("p","admin-muted","No changes recorded yet."));return;}
  const names={modpacks:"Modpack",modpack_entries:"Load-order entry",author_profiles:"Creator profile",admin_users:"Admin account",site_pages:"Site page",site_settings:"Site setting"};
  for(const row of data){
   const item=managerNode("div","audit-row");
   const what=row.details?.new?.title||row.details?.old?.title||row.details?.new?.handle||row.details?.old?.handle||"";
   const changed=row.details?.changed?Object.keys(row.details.changed).join(", "):"";
   const action=row.action.startsWith("status:")?"status → "+row.action.slice(7):row.action;
   item.append(managerNode("time","",new Date(row.created_at).toLocaleString("en-GB",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})),managerNode("strong","",(names[row.entity_type]||row.entity_type)+" · "+action),managerNode("span","",[what,changed&&"changed: "+changed].filter(Boolean).join(" · ")));
   root.append(item);
  }
}
$("refreshAudit").addEventListener("click",()=>loadAuditLog());
document.querySelector('[data-workspace="maintenance"]').addEventListener("click",()=>loadAuditLog());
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
