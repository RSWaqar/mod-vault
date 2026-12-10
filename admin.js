import { supabase } from "./supabase-client.js";
const $=id=>document.getElementById(id);
const loginPanel=$("loginPanel"),dashboard=$("dashboard"),loginForm=$("loginForm");
const say=(id,value)=>{$(id).textContent=value||"";};
let busy=false;
function showLogin(){dashboard.classList.add("hidden");loginPanel.classList.remove("hidden");}
function showDashboard(){loginPanel.classList.add("hidden");dashboard.classList.remove("hidden");}
async function loadSubmissions(){
 $("submissionList").replaceChildren();
 const loading=document.createElement("p");loading.className="admin-muted";loading.textContent="Loading submissions...";$("submissionList").append(loading);
 const {data,error}=await supabase.from("author_submissions").select("id,title,game,category,description,nexus_url,source_type,version,image_url,tags,requirements,status,author_note,reviewer_note,created_at,author_profiles(handle,display_name)").order("created_at",{ascending:false});
 if(error)throw error;
 const pending=data.filter(x=>x.status==="pending"||x.status==="needs_changes");
 $("pendingCount").textContent=pending.length;$("reviewedCount").textContent=data.length-pending.length;
 const list=$("submissionList");list.replaceChildren();
 if(!data.length){const empty=document.createElement("div");empty.className="empty-state";empty.textContent="No author submissions yet.";list.append(empty);return;}
 for(const item of data){
  const card=document.createElement("article");card.className="submission-card";
  const status=document.createElement("div");status.className="submission-status";status.textContent=item.status.replace("_"," ").toUpperCase();
  const title=document.createElement("h3");title.textContent=item.title;
  const meta=document.createElement("div");meta.className="submission-meta";meta.textContent=(item.author_profiles?.handle?"@"+item.author_profiles.handle:"Unknown author")+" · "+item.game+" · "+item.category+" · "+new Date(item.created_at).toLocaleString();
  const desc=document.createElement("p");desc.textContent=item.description;
  const link=document.createElement("a");link.href=item.nexus_url;link.target="_blank";link.rel="noopener noreferrer";link.textContent=item.source_type==="google_drive"?"OPEN GOOGLE DRIVE LINK ↗":"OPEN ORIGINAL NEXUS MOD PAGE ↗";
  card.append(status,title,meta,desc,link);
  for(const [label,value] of [["Requirements",item.requirements],["Author note",item.author_note],["Previous review note",item.reviewer_note]])if(value){const p=document.createElement("p");p.textContent=label+": "+value;card.append(p);}
  if(item.status==="pending"||item.status==="needs_changes"){
   const note=document.createElement("textarea");note.className="review-note";note.maxLength=2000;note.placeholder="Optional note for the author...";
   const actions=document.createElement("div");actions.className="review-actions";
   for(const [state,label] of [["approved","APPROVE & PUBLISH"],["needs_changes","REQUEST CHANGES"],["rejected","REJECT"]]){
    const btn=document.createElement("button");btn.type="button";btn.textContent=label;
    btn.addEventListener("click",async()=>{btn.disabled=true;say("dashboardMessage","Saving review...");try{const {error}=await supabase.rpc("admin_review_submission",{p_submission_id:item.id,p_status:state,p_reviewer_note:note.value.trim()||null});if(error)throw error;say("dashboardMessage",state==="approved"?"Approved and published.":"Review saved.");await loadSubmissions();}catch(e){say("dashboardMessage",e.message||"Could not save review.");btn.disabled=false;}});
    actions.append(btn);
   }
   card.append(note,actions);
  }
  list.append(card);
 }
}
async function unlockExistingSession(){
 const {data:{user},error}=await supabase.auth.getUser();
 if(error||!user){showLogin();return;}
 const {data:admin,error:adminError}=await supabase.rpc("is_mod_vault_admin");
 if(adminError||!admin){await supabase.auth.signOut();showLogin();say("loginMessage","This account is not authorised for admin access.");return;}
 // A page reload never restores the second factor. Require it again.
 showLogin();
}
loginForm.addEventListener("submit",async event=>{
 event.preventDefault();if(busy)return;busy=true;
 const button=loginForm.querySelector("button");button.disabled=true;say("loginMessage","Checking owner account...");
 try{
  const {error}=await supabase.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});
  if(error)throw error;
  const {data:admin,error:adminError}=await supabase.rpc("is_mod_vault_admin");
  if(adminError)throw adminError;
  if(!admin){await supabase.auth.signOut();throw new Error("This account is not on the admin allowlist.");}
  say("loginMessage","Verifying second security password...");
  const {data:unlocked,error:unlockError}=await supabase.rpc("unlock_mod_vault_admin",{p_password:$("adminPassword").value});
  if(unlockError)throw unlockError;
  if(!unlocked)throw new Error("Second password incorrect or temporarily locked. Try again later.");
  $("adminPassword").value="";showDashboard();await loadSubmissions();say("dashboardMessage","Admin access unlocked for 30 minutes.");
 }catch(error){showLogin();say("loginMessage",error.message||"Admin sign-in failed.");}
 finally{button.disabled=false;busy=false;}
});
$("refresh").addEventListener("click",async()=>{try{await loadSubmissions();say("dashboardMessage","Submissions refreshed.");}catch(e){say("dashboardMessage",e.message||"Refresh failed.");}});
$("signOut").addEventListener("click",async()=>{await supabase.auth.signOut();loginForm.reset();showLogin();say("loginMessage","Signed out.");});
await unlockExistingSession();

// Re-check the database unlock periodically so an expired admin session never leaves controls active.
setInterval(async()=>{if(dashboard.classList.contains("hidden"))return;try{const {data,error}=await supabase.rpc("is_mod_vault_admin_unlocked");if(error||!data){showLogin();say("loginMessage","Your admin unlock expired. Sign in again.");}}catch{showLogin();say("loginMessage","Admin access could not be verified. Sign in again.");}},30000);
