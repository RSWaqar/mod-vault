import { supabase } from "./supabase-client.js";
const $ = id => document.getElementById(id);
let registerMode = false;
let currentUser = null;
let currentProfile = null;
const say = (id, value) => { $(id).textContent = value || ""; };

function setAuthMode() {
  $("authTitle").textContent = registerMode ? "CREATE AUTHOR ACCOUNT" : "AUTHOR SIGN IN";
  $("authSubmit").textContent = registerMode ? "CREATE ACCOUNT" : "SIGN IN";
  $("toggleAuth").textContent = registerMode ? "Already registered? Sign in" : "Need an account? Register as an author";
  $("password").autocomplete = registerMode ? "new-password" : "current-password";
}
$("toggleAuth").addEventListener("click", () => { registerMode = !registerMode; setAuthMode(); say("authMessage",""); });

async function showWorkspace() {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return;
  currentUser = user;
  $("authPanel").classList.add("hidden");
  $("authorArea").classList.remove("hidden");
  const { data: profile, error: profileError } = await supabase.from("author_profiles").select("*").eq("user_id", user.id).maybeSingle();
  if (profileError) throw profileError;
  currentProfile = profile;
  if (!profile) {
    $("profileSetup").classList.remove("hidden");
    $("workspace").classList.add("hidden");
    return;
  }
  $("profileSetup").classList.add("hidden");
  $("workspace").classList.remove("hidden");
  $("welcomeTitle").textContent = "WELCOME, " + profile.display_name.toUpperCase();
  $("profileName").textContent = profile.display_name;
  $("profileHandle").textContent = "@" + profile.handle;
  await loadMySubmissions();
}

async function loadMySubmissions() {
  const { data, error } = await supabase.from("author_submissions").select("id,title,game,status,reviewer_note,created_at").eq("author_id", currentProfile.id).order("created_at",{ascending:false});
  if (error) throw error;
  const list = $("mySubmissions");
  list.replaceChildren();
  if (!data.length) { const empty=document.createElement("div");empty.className="empty-state";empty.textContent="You have not submitted any mods yet.";list.append(empty);return; }
  for (const item of data) {
    const card=document.createElement("article");card.className="submission-card";
    const status=document.createElement("div");status.className="submission-status";status.textContent=item.status.replace("_"," ").toUpperCase();
    const title=document.createElement("h3");title.textContent=item.title;
    const meta=document.createElement("div");meta.className="submission-meta";meta.textContent=item.game+" · "+new Date(item.created_at).toLocaleString();
    card.append(status,title,meta);
    if(item.reviewer_note){const note=document.createElement("p");note.textContent="Reviewer note: "+item.reviewer_note;card.append(note);}
    list.append(card);
  }
}
$("authForm").addEventListener("submit", async event => {
  event.preventDefault();
  const button=$("authSubmit");button.disabled=true;say("authMessage",registerMode?"Creating account...":"Signing in...");
  const email=$("email").value.trim(), password=$("password").value;
  try {
    if(registerMode) {
      const {data,error}=await supabase.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}});
      if(error) throw error;
      if(!data.session){say("authMessage","Account created. Check your email to confirm your address, then return here and sign in.");}
      else {say("authMessage","Account created.");await showWorkspace();}
    } else {
      const {error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;
      await showWorkspace();
    }
  } catch(error){say("authMessage",error.message||"Authentication failed.");}
  finally{button.disabled=false;}
});
$("profileForm").addEventListener("submit",async event=>{
  event.preventDefault();const button=$("profileForm").querySelector("button");button.disabled=true;say("profileMessage","Saving profile...");
  try{
    const {data,error}=await supabase.from("author_profiles").insert({user_id:currentUser.id,handle:$("handle").value.trim(),display_name:$("displayName").value.trim(),bio:$("bio").value.trim(),is_public:true}).select().single();
    if(error)throw error;currentProfile=data;await showWorkspace();
  }catch(error){say("profileMessage",error.message||"Could not save profile.");}
  finally{button.disabled=false;}
});
$("submissionForm").addEventListener("submit",async event=>{
  event.preventDefault();const button=$("submissionForm").querySelector("button");button.disabled=true;say("submissionMessage","Sending for review...");
  const url=$("nexusUrl").value.trim();
  try{
    const parsed=new URL(url);
    if(parsed.protocol!=="https:"||!/(^|\.)nexusmods\.com$/i.test(parsed.hostname))throw new Error("Enter a valid HTTPS Nexus Mods URL.");
    const {error}=await supabase.from("author_submissions").insert({author_id:currentProfile.id,title:$("modTitle").value.trim(),game:$("game").value.trim(),category:$("category").value.trim(),description:$("description").value.trim(),nexus_url:url,version:$("version").value.trim()||null,requirements:$("requirements").value.trim()||null,tags:$("tags").value.split(",").map(x=>x.trim()).filter(Boolean),author_note:$("authorNote").value.trim()||null,status:"pending"});
    if(error)throw error;$("submissionForm").reset();say("submissionMessage","Submitted. Your mod is now waiting for admin review.");await loadMySubmissions();
  }catch(error){say("submissionMessage",error.message||"Could not submit mod.");}
  finally{button.disabled=false;}
});
$("authorRefresh").addEventListener("click",async()=>{try{await loadMySubmissions();say("submissionMessage","Submissions refreshed.");}catch(error){say("submissionMessage",error.message);}});
$("authorSignOut").addEventListener("click",async()=>{await supabase.auth.signOut();currentUser=null;currentProfile=null;$("authorArea").classList.add("hidden");$("authPanel").classList.remove("hidden");$("authForm").reset();say("authMessage","You have signed out.");});
try{await showWorkspace();}catch(error){say("authMessage",error.message||"Could not load your account.");}
setAuthMode();
