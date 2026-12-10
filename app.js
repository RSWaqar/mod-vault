// MOD VAULT. Configure Supabase in the block below to enable shared public data.
const SUPABASE_URL = "YOUR_SUPABASE_PROJECT_URL";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY";
const configured = SUPABASE_URL.startsWith("https://") && !SUPABASE_URL.includes("YOUR_") && !SUPABASE_ANON_KEY.includes("YOUR_");
const db = configured && window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const demoMods = [
 {id:"demo-1",title:"Immersive Lighting Overhaul",game:"Cyberpunk 2077",category:"Graphics",description:"A visual pass focused on richer lighting, balanced contrast and a more cinematic Night City.",author_handle:"@author",nexus_url:"https://www.nexusmods.com/cyberpunk2077",version:"2.1",image_url:"https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=900",tags:["visuals","lighting","immersion"],requirements:"Check the mod page for supported game versions.",published:true,created_at:"2026-12-01"},
 {id:"demo-2",title:"Expanded Gameplay Tweaks",game:"The Witcher 3",category:"Gameplay",description:"A collection of gameplay adjustments designed to refine exploration and combat.",author_handle:"@author",nexus_url:"https://www.nexusmods.com/witcher3",version:"1.4",image_url:"https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=900",tags:["gameplay","combat"],requirements:"Review dependencies on the original page.",published:true,created_at:"2026-11-29"},
 {id:"demo-3",title:"Minimal HUD Rework",game:"Skyrim Special Edition",category:"UI",description:"A cleaner interface concept that keeps the focus on the world and your character.",author_handle:"@author",nexus_url:"https://www.nexusmods.com/skyrimspecialedition",version:"1.0",image_url:"https://images.unsplash.com/photo-1511497584788-876760111969?w=900",tags:["interface","minimal"],requirements:"Load order may matter. See the original listing.",published:true,created_at:"2026-11-25"},
 {id:"demo-4",title:"Wasteland Audio Pass",game:"Fallout 4",category:"Audio",description:"An audio-focused entry for players looking to change the atmosphere of the wasteland.",author_handle:"@author",nexus_url:"https://www.nexusmods.com/fallout4",version:"1.2",image_url:"https://images.unsplash.com/photo-1470770841072-f978cf4d019e?w=900",tags:["audio","ambience"],requirements:"Check the creator's compatibility notes.",published:true,created_at:"2026-11-20"},
 {id:"demo-5",title:"Tactical Weapon Collection",game:"Fallout 4",category:"Weapons",description:"A curated starting point for a more tactical weapon setup.",author_handle:"@author",nexus_url:"https://www.nexusmods.com/fallout4",version:"3.0",image_url:"https://images.unsplash.com/photo-1518709594023-6eab9bab7b23?w=900",tags:["weapons","collection"],requirements:"Check required frameworks and patches.",published:true,created_at:"2026-11-18"},
 {id:"demo-6",title:"Character Detail Enhancer",game:"The Witcher 3",category:"Graphics",description:"A visual category entry for character detail and presentation improvements.",author_handle:"@author",nexus_url:"https://www.nexusmods.com/witcher3",version:"1.1",image_url:"https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=900",tags:["characters","textures"],requirements:"Confirm compatibility with your game edition.",published:true,created_at:"2026-11-14"}
];
const demoCollections = [
 {id:"c1",name:"Visual Overhaul",description:"Lighting, textures and atmosphere upgrades for a refreshed visual experience.",game:"Multiple games",count:18},
 {id:"c2",name:"Immersion First",description:"Small details and gameplay changes that make the world feel more reactive.",game:"Multiple games",count:12},
 {id:"c3",name:"Clean Interface",description:"A focused set of UI and quality-of-life improvements.",game:"Multiple games",count:9}
];
let mods=[], collections=demoCollections, isAdmin=false, activeQuick="";
const $=id=>document.getElementById(id);
const escapeHTML=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const toast=msg=>{const t=$("toast");t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2400)};
function safeImage(url){try{const u=new URL(url);return ["http:","https:"].includes(u.protocol)?u.href:""}catch{return ""}}
async function loadData(){
 if(db){try{const [{data:m,error:me},{data:c,error:ce}]=await Promise.all([db.from("mods").select("*").eq("published",true).order("created_at",{ascending:false}),db.from("collections").select("*").eq("published",true).order("created_at",{ascending:false})]);if(me)throw me;if(ce)throw ce;mods=m||[];collections=c||[];$("connectionStatus").textContent="LIVE DATABASE";}catch(e){console.error(e);mods=demoMods;$("connectionStatus").textContent="DATABASE ERROR · DEMO PREVIEW";toast("Could not reach the database. Showing preview data.");}}
 else{mods=demoMods;$("connectionStatus").textContent="DEMO MODE · CONNECT DATABASE TO PUBLISH";}
 render();
}
function render(){
 const games=[...new Set(mods.map(m=>m.game).filter(Boolean))].sort();const cats=[...new Set(mods.map(m=>m.category).filter(Boolean))].sort();
 const gf=$("gameFilter"), oldg=gf.value;gf.innerHTML='<option value="">All games</option>'+games.map(g=>`<option>${escapeHTML(g)}</option>`).join("");gf.value=games.includes(oldg)?oldg:"";
 const cf=$("categoryFilter"),oldc=cf.value;cf.innerHTML='<option value="">All categories</option>'+cats.map(c=>`<option>${escapeHTML(c)}</option>`).join("");cf.value=cats.includes(oldc)?oldc:"";
 $("statMods").textContent=mods.length;$("statGames").textContent=games.length;$("statCollections").textContent=collections.length;
 renderMods();renderCollections();
}
function renderMods(){
 const q=$("searchInput").value.trim().toLowerCase(),game=$("gameFilter").value,cat=$("categoryFilter").value,sort=$("sortFilter").value;
 let list=mods.filter(m=>(!game||m.game===game)&&(!cat||m.category===cat)&&(!activeQuick||m.category===activeQuick)&&(!q||[m.title,m.game,m.description,m.category,...(m.tags||[])].join(" ").toLowerCase().includes(q)));
 if(sort==="az")list.sort((a,b)=>a.title.localeCompare(b.title));else if(sort==="game")list.sort((a,b)=>a.game.localeCompare(b.game));else list.sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0));
 $("resultCount").textContent=`SHOWING ${list.length} / ${mods.length} ENTRIES`;
 $("modGrid").innerHTML=list.map(m=>`<article class="mod-card" data-id="${escapeHTML(m.id)}"><div class="mod-image">${safeImage(m.image_url)?`<img loading="lazy" src="${escapeHTML(safeImage(m.image_url))}" alt="">`:""}<span class="mod-category">${escapeHTML(m.category||"Other")}</span></div><div class="mod-body"><div class="mod-game">${escapeHTML(m.game)}</div><h3>${escapeHTML(m.title)}</h3><p>${escapeHTML(m.description)}</p><div class="mod-game">A PERSONAL MOD BY ${escapeHTML(m.author_handle||"@author")}</div><div class="tag-row">${(m.tags||[]).slice(0,3).map(t=>`<span class="tag">#${escapeHTML(t)}</span>`).join("")}</div><div class="mod-meta"><span>VERSION ${escapeHTML(m.version||"N/A")}</span><span>VIEW DETAILS ↗</span></div></div></article>`).join("");
 $("noResults").classList.toggle("hidden",list.length!==0);
 document.querySelectorAll(".mod-card").forEach(el=>el.addEventListener("click",()=>openMod(el.dataset.id)));
}
function renderCollections(){
 $("collectionGrid").innerHTML=collections.length?collections.map((c,i)=>`<article class="collection-card"><div><span class="collection-index">COLLECTION / 0${i+1}</span><h3>${escapeHTML(c.name)}</h3><p>${escapeHTML(c.description||"A curated group of mods.")}</p></div><small>${escapeHTML(c.game||"MULTIPLE GAMES")} · ${Number(c.count||0)} MODS</small></article>`).join(""): '<div class="empty-state">No published collections yet.</div>';
}
function openMod(id){
 const m=mods.find(x=>x.id===id);if(!m)return;
 $("modDetail").innerHTML=`<div class="eyebrow">${escapeHTML(m.game)} / ${escapeHTML(m.category)}</div><h2>${escapeHTML(m.title)}</h2>${safeImage(m.image_url)?`<img class="detail-image" src="${escapeHTML(safeImage(m.image_url))}" alt="">`:""}<p>${escapeHTML(m.description)}</p><div class="mod-game">A PERSONAL MOD BY ${escapeHTML(m.author_handle||"@author")}</div><div class="detail-tags">${(m.tags||[]).map(t=>`<span class="tag">#${escapeHTML(t)}</span>`).join("")}</div><div class="detail-info"><b>Version:</b> ${escapeHTML(m.version||"Not listed")}<br><b>Compatibility / requirements:</b><br>${escapeHTML(m.requirements||"See the original mod page.")}</div><a class="button button-primary" href="${escapeHTML(m.nexus_url)}" target="_blank" rel="noopener noreferrer">Open original mod page ↗</a><p class="muted">Downloads and files are hosted by the original platform or creator.</p>`;
 $("modDialog").showModal();
}
$("searchInput").addEventListener("input",renderMods);["gameFilter","categoryFilter","sortFilter"].forEach(id=>$(id).addEventListener("change",()=>{activeQuick="";document.querySelectorAll(".chip").forEach(c=>c.classList.toggle("active",c.dataset.category===""));renderMods()}));
document.querySelectorAll(".chip").forEach(c=>c.addEventListener("click",()=>{activeQuick=c.dataset.category; $("categoryFilter").value="";document.querySelectorAll(".chip").forEach(x=>x.classList.toggle("active",x===c));renderMods()}));
$("adminOpen").addEventListener("click",()=>{$("adminDialog").showModal();refreshAdmin()});
async function refreshAdmin(){
 const session=db?await db.auth.getSession():null;isAdmin=!!session?.data?.session;
 $("loginPanel").classList.toggle("hidden",isAdmin);$("managePanel").classList.toggle("hidden",!isAdmin);
 if(isAdmin)loadAdminList();
}
$("loginButton").addEventListener("click",async()=>{if(!db){$("loginMessage").textContent="Connect Supabase first. See README.md.";return}const {error}=await db.auth.signInWithPassword({email:$("adminEmail").value,password:$("adminPassword").value});$("loginMessage").textContent=error?error.message:"Signed in.";if(!error){await refreshAdmin();await loadData()}});
$("logoutButton").addEventListener("click",async()=>{await db.auth.signOut();await refreshAdmin();toast("Signed out.")});
async function loadAdminList(){
 const {data,error}=await db.from("mods").select("*").order("created_at",{ascending:false});if(error){$("adminModList").textContent=error.message;return}
 $("adminModList").innerHTML=(data||[]).map(m=>`<div class="admin-row"><div>${escapeHTML(m.title)}<small>${escapeHTML(m.game)} · ${m.published?"Published":"Draft"}</small></div><div><button data-edit="${m.id}">Edit</button> <button data-delete="${m.id}">Delete</button></div></div>`).join("")||'<p class="muted">No entries yet.</p>';
 document.querySelectorAll("[data-edit]").forEach(b=>b.addEventListener("click",()=>editMod(b.dataset.edit,data)));
 document.querySelectorAll("[data-delete]").forEach(b=>b.addEventListener("click",()=>deleteMod(b.dataset.delete)));
}
function editMod(id,data){const m=data.find(x=>x.id===id);if(!m)return;$("editId").value=m.id;$("modTitle").value=m.title;$("modAuthor").value=m.author_handle||"@author";$("modGame").value=m.game;$("modCategory").value=m.category;$("modDescription").value=m.description;$("modUrl").value=m.nexus_url;$("modVersion").value=m.version||"";$("modImage").value=m.image_url||"";$("modTags").value=(m.tags||[]).join(", ");$("modRequirements").value=m.requirements||"";$("modPublished").checked=!!m.published;$("cancelEdit").classList.remove("hidden");$("modTitle").focus();}
function resetForm(){$("modForm").reset();$("editId").value="";$("cancelEdit").classList.add("hidden");}
$("cancelEdit").addEventListener("click",resetForm);
$("modForm").addEventListener("submit",async e=>{e.preventDefault();if(!db||!isAdmin){$("saveMessage").textContent="A connected administrator account is required.";return}
 const url=$("modUrl").value.trim();if(!url.startsWith("https://www.nexusmods.com/")){$("saveMessage").textContent="Please enter a valid Nexus Mods page URL.";return}
 const payload={title:$("modTitle").value.trim(),author_handle:$("modAuthor").value.trim(),game:$("modGame").value.trim(),category:$("modCategory").value,description:$("modDescription").value.trim(),nexus_url:url,version:$("modVersion").value.trim(),image_url:$("modImage").value.trim(),tags:$("modTags").value.split(",").map(x=>x.trim()).filter(Boolean),requirements:$("modRequirements").value.trim(),published:$("modPublished").checked};
 const id=$("editId").value;const result=id?await db.from("mods").update(payload).eq("id",id):await db.from("mods").insert(payload);
 $("saveMessage").textContent=result.error?result.error.message:"Saved successfully.";if(!result.error){resetForm();await loadAdminList();await loadData();toast("Mod entry saved.");}
});
async function deleteMod(id){if(!confirm("Delete this mod entry?"))return;const {error}=await db.from("mods").delete().eq("id",id);if(error)toast(error.message);else{toast("Entry deleted.");await loadAdminList();await loadData()}}
if(db)db.auth.onAuthStateChange(()=>refreshAdmin());
loadData();