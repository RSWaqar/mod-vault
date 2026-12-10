import { supabase } from "./supabase-client.js";
const root=document.getElementById("authorDirectory");
const {data,error}=await supabase.from("author_directory").select("id,handle,display_name,bio,avatar_url,is_admin,created_at").order("display_name");
root.replaceChildren();
if(error){const p=document.createElement("p");p.className="admin-muted";p.textContent="Could not load the author directory: "+error.message;root.append(p);}
else if(!data.length){const p=document.createElement("div");p.className="empty-state";p.textContent="No public author profiles yet. Be the first to join.";root.append(p);}
else for(const author of data){
 const card=document.createElement("article");card.className="submission-card author-card";
 const handle=document.createElement("div");handle.className="submission-status";handle.textContent="@"+author.handle;
 const name=document.createElement("h3");const link=document.createElement("a");link.href="profile.html?handle="+encodeURIComponent(author.handle);link.textContent=author.display_name;name.append(link);
 const bio=document.createElement("p");bio.textContent=author.bio||"MOD VAULT contributor.";
 card.append(handle,name);if(author.is_admin){const badge=document.createElement("span");badge.className="admin-role-tag";badge.textContent="ADMIN";card.append(badge);}card.append(bio);root.append(card);
}
