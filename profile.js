import { supabase } from "./supabase-client.js";
const root=document.getElementById("profileContent");
const params=new URLSearchParams(location.search);
const handle=params.get("handle");
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;};
function showError(message){root.replaceChildren(el("p","admin-muted",message));}
if(!handle){showError("No author handle was provided.");}
else{
 const {data:author,error}=await supabase.from("author_directory")
  .select("id,handle,display_name,bio,is_admin,created_at")
  .eq("handle",handle).maybeSingle();
 if(error)showError("Could not load this profile: "+error.message);
 else if(!author)showError("This author profile does not exist or is private.");
 else{
  const heading=el("section","profile-hero");
  const kicker=el("p","section-kicker","MOD VAULT / AUTHOR");
  const name=el("h1","",author.display_name);
  const handleLine=el("p","profile-handle","@"+author.handle);
  heading.append(kicker,name,handleLine);
  if(author.is_admin)heading.append(el("span","admin-role-tag","ADMIN"));
  if(author.bio)heading.append(el("p","profile-bio",author.bio));
  const stats=el("p","admin-muted","Member since "+new Date(author.created_at).toLocaleDateString());
  heading.append(stats);
  const section=el("section","profile-mods");
  const bar=el("div","admin-toolbar");
  bar.append(el("h2","","PUBLISHED MODS"));
  section.append(bar);
  const {data:mods,error:modsError}=await supabase.from("mods")
   .select("id,title,game,category,description,nexus_url,source_type,version,tags,requirements,created_at")
   .eq("author_profile_id",author.id).eq("published",true).order("created_at",{ascending:false});
  if(modsError)section.append(el("p","admin-muted","Could not load published mods: "+modsError.message));
  else if(!mods.length)section.append(el("div","empty-state","No published mods yet."));
  else{
   const list=el("div","submission-list");
   for(const mod of mods){
    const card=el("article","submission-card");
    card.append(el("h3","",mod.title));
    card.append(el("div","submission-meta",mod.game+" · "+mod.category+(mod.version?" · "+mod.version:"")));
    card.append(el("p","",mod.description));
    const link=el("a","",mod.source_type==="google_drive"?"OPEN GOOGLE DRIVE LINK ↗":"OPEN NEXUS MOD PAGE ↗");
    link.href=mod.nexus_url;link.target="_blank";link.rel="noopener noreferrer";
    card.append(link);list.append(card);
   }
   section.append(list);
  }
  root.replaceChildren(heading,section);
 }
}
