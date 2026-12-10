import { supabase } from "./supabase-client.js";
const $=id=>document.getElementById(id);
let registerMode=false,currentUser=null,currentProfile=null,adminAccount=false,adminUnlocked=false;
const say=(id,value)=>{$(id).textContent=value||"";};
function setAuthMode(){
 $("authTitle").textContent=registerMode?"CREATE AUTHOR ACCOUNT":"AUTHOR SIGN IN";
 $("authSubmit").textContent=registerMode?"CREATE ACCOUNT":"SIGN IN";
 $("toggleAuth").textContent=registerMode?"Already registered? Sign in":"Need an account? Register as an author";
 $("password").autocomplete=registerMode?"new-password":"current-password";
}
function resetToLogin(message=""){
 $("authorArea").classList.add("hidden");$("authPanel").classList.remove("hidden");
 currentUser=null;currentProfile=null;adminAccount=false;adminUnlocked=false;say("authMessage",message);
}
function updateSourceOptions(){
 $("googleDriveOption").hidden=!adminAccount;
 $("adminPublishNotice").hidden=!adminAccount;
 if(adminAccount){
  say("adminPublishNotice",adminUnlocked
   ?"ADMIN account linked. Your submissions publish immediately while this admin unlock remains active."
   :"ADMIN account linked. Unlock Admin Control first for direct publishing. Nexus submissions can still enter normal review.");
  $("submissionInfo").textContent="Your ADMIN account can publish directly after the second password unlock. Google Drive links are available only while that unlock is active.";
 }else{$("submissionInfo").textContent="Submit a Nexus Mods link. Your mod will remain private until an admin reviews and publishes it.";}
}
$("toggleAuth").addEventListener("click",()=>{registerMode=!registerMode;setAuthMode();say("authMessage","");});
async function showWorkspace(){
 const {data:{user},error:userError}=await supabase.auth.getUser();
 if(userError)throw userError;
 if(!user){resetToLogin();return;}
 const {data:isAdmin,error:adminError}=await supabase.rpc("is_mod_vault_admin");
 adminAccount=!adminError&&isAdmin===true;
 adminUnlocked=false;
 if(adminAccount){
  const {data:unlocked,error:unlockError}=await supabase.rpc("is_mod_vault_admin_unlocked");
  adminUnlocked=!unlockError&&unlocked===true;
 }
 const {data:profile,error:profileError}=await supabase.from("author_profiles").select("*").eq("user_id",user.id).maybeSingle();
 if(profileError)throw profileError;
 currentUser=user;currentProfile=profile;
 $("authPanel").classList.add("hidden");$("authorArea").classList.remove("hidden");
 updateSourceOptions();
 if(!profile){$("profileSetup").classList.remove("hidden");$("workspace").classList.add("hidden");return;}
 $("profileSetup").classList.add("hidden");$("workspace").classList.remove("hidden");
 $("welcomeTitle").textContent="WELCOME, "+profile.display_name.toUpperCase();
 $("profileName").textContent=profile.display_name;
 $("profileHandle").textContent="@"+profile.handle;
 $("profileRole").hidden=!profile.is_admin;
 $("profilePublicLink").href="profile.html?handle="+encodeURIComponent(profile.handle);
 await loadMySubmissions();
}
async function loadMySubmissions(){
 if(!currentProfile)return;
 const {data,error}=await supabase.from("author_submissions").select("id,title,game,status,source_type,reviewer_note,created_at").eq("author_id",currentProfile.id).order("created_at",{ascending:false});
 if(error)throw error;
 const list=$("mySubmissions");list.replaceChildren();
 if(!data.length){const empty=document.createElement("div");empty.className="empty-state";empty.textContent="You have not submitted any mods yet.";list.append(empty);return;}
 for(const item of data){
  const card=document.createElement("article");card.className="submission-card";
  const status=document.createElement("div");status.className="submission-status";status.textContent=item.status.replace("_"," ").toUpperCase();
  const title=document.createElement("h3");title.textContent=item.title;
  const meta=document.createElement("div");meta.className="submission-meta";meta.textContent=item.game+" · "+(item.source_type==="google_drive"?"GOOGLE DRIVE":"NEXUS MODS")+" · "+new Date(item.created_at).toLocaleString();
  card.append(status,title,meta);
  if(item.reviewer_note){const note=document.createElement("p");note.textContent="Reviewer note: "+item.reviewer_note;card.append(note);}
  list.append(card);
 }
}
$("authForm").addEventListener("submit",async event=>{
 event.preventDefault();const button=$("authSubmit");button.disabled=true;say("authMessage",registerMode?"Creating account...":"Signing in...");
 try{
  const email=$("email").value.trim(),password=$("password").value;
  if(registerMode){
   const {data,error}=await supabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin+window.location.pathname}});
   if(error)throw error;
   if(!data.session){say("authMessage","Account created. Confirm your email, then return here and sign in.");return;}
  }else{
   const {error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;
  }
  await showWorkspace();
 }catch(error){say("authMessage",error.message||"Authentication failed.");}
 finally{button.disabled=false;}
});
$("profileForm").addEventListener("submit",async event=>{
 event.preventDefault();if(!currentUser)return;
 const button=$("profileForm").querySelector("button");button.disabled=true;say("profileMessage","Saving profile...");
 try{
  const {data,error}=await supabase.from("author_profiles").insert({
   user_id:currentUser.id,handle:$("handle").value.trim(),display_name:$("displayName").value.trim(),
   bio:$("bio").value.trim(),is_public:true
  }).select().single();
  if(error)throw error;currentProfile=data;await showWorkspace();
 }catch(error){say("profileMessage",error.message||"Could not save profile.");}
 finally{button.disabled=false;}
});
$("sourceType").addEventListener("change",()=>{
 $("sourceUrl").placeholder=$("sourceType").value==="google_drive"
  ?"https://drive.google.com/file/d/...":"https://www.nexusmods.com/...";
});
$("submissionForm").addEventListener("submit",async event=>{
 event.preventDefault();if(!currentProfile)return;
 const button=$("submissionForm").querySelector("button");button.disabled=true;
 say("submissionMessage","Publishing or sending for review...");
 const url=$("sourceUrl").value.trim(),sourceType=$("sourceType").value;
 try{
  const parsed=new URL(url);
  if(parsed.protocol!=="https:")throw new Error("Use a secure HTTPS link.");
  if(sourceType==="nexus"&&!/(^|\.)nexusmods\.com$/i.test(parsed.hostname))throw new Error("Enter a valid Nexus Mods URL.");
  if(sourceType==="google_drive"&&(!adminAccount||!adminUnlocked||!/(^|\.)drive\.google\.com$|(^|\.)docs\.google\.com$/i.test(parsed.hostname)))throw new Error("Google Drive links require your unlocked ADMIN account and a valid Google Drive URL.");
  const {data,error}=await supabase.rpc("author_submit_mod",{
   p_title:$("modTitle").value.trim(),p_game:$("game").value.trim(),
   p_category:$("category").value.trim(),p_description:$("description").value.trim(),
   p_source_url:url,p_source_type:sourceType,
   p_version:$("version").value.trim()||null,p_image_url:$("imageUrl").value.trim()||null,
   p_tags:$("tags").value.split(",").map(x=>x.trim()).filter(Boolean),
   p_requirements:$("requirements").value.trim()||null,
   p_author_note:$("authorNote").value.trim()||null
  });
  if(error)throw error;
  $("submissionForm").reset();$("sourceType").value="nexus";
  say("submissionMessage",data==="published"
   ?"Published directly. Your mod is now live on MOD VAULT."
   :"Submitted. Your mod is waiting for admin review.");
  await loadMySubmissions();
 }catch(error){say("submissionMessage",error.message||"Could not submit mod.");}
 finally{button.disabled=false;}
});
$("authorRefresh").addEventListener("click",async()=>{
 try{await loadMySubmissions();say("submissionMessage","Submissions refreshed.");}
 catch(error){say("submissionMessage",error.message||"Refresh failed.");}
});
$("authorSignOut").addEventListener("click",async()=>{
 await supabase.auth.signOut();$("authForm").reset();resetToLogin("You have signed out.");
});
supabase.auth.onAuthStateChange((event,session)=>{
 if(event==="SIGNED_OUT"||!session)resetToLogin();
});
try{await showWorkspace();}catch(error){resetToLogin(error.message||"Could not load your account.");}
setInterval(async()=>{
 if(!adminAccount||!currentUser)return;
 try{
  const {data,error}=await supabase.rpc("is_mod_vault_admin_unlocked");
  adminUnlocked=!error&&data===true;
  updateSourceOptions();
 }catch{adminUnlocked=false;updateSourceOptions();}
},30000);
setAuthMode();
