import { supabase } from "./supabase-client.js";
import { appendOfficialBadge, startOwnerMentionBadges } from "./verified-badge.js";
import { artFor, setArt } from "./game-art.js";

startOwnerMentionBadges(supabase);


async function applyPublishedSiteSettings(){
  try{
    const {data,error}=await supabase.from("site_settings").select("setting_key,value").in("setting_key",["navigation","appearance"]);
    if(error)throw error;
    const settings=Object.fromEntries((data||[]).map(row=>[row.setting_key,row.value]));
    const nav=settings.navigation?.items;
    const navRoot=document.querySelector(".main-nav");
    if(navRoot&&Array.isArray(nav)){
      const known=new Map(Array.from(navRoot.querySelectorAll("[data-nav-id]")).map(el=>[el.dataset.navId,el]));
      const ordered=nav.filter(item=>known.has(item.id)).sort((a,b)=>(Number(a.order)||99)-(Number(b.order)||99));
      for(const item of ordered){
        const el=known.get(item.id);
        el.textContent=String(item.label||el.textContent).slice(0,24);
        el.hidden=item.visible===false;
        navRoot.append(el);
      }
    }
    const appearance=settings.appearance||{};
    const accents={
      red:["#f0444f","#b92331"],
      blue:["#4c9fff","#2058b4"],
      purple:["#a78bfa","#6d45c2"],
      green:["#43c98a","#16845b"],
      amber:["#f2b84b","#b7791f"]
    };
    const selected=accents[appearance.accent]||accents.red;
    document.documentElement.style.setProperty("--red",selected[0]);
    document.documentElement.style.setProperty("--red2",selected[1]);
    document.documentElement.dataset.corners=appearance.corners==="soft"?"soft":"square";
  }catch(error){
    console.warn("MOD VAULT site settings could not be loaded. Existing navigation and appearance remain active.",error);
  }
}
applyPublishedSiteSettings();

async function applyPublishedHomeContent() {
  try {
    const {data,error}=await supabase.from("site_pages").select("content").eq("slug","home").maybeSingle();
    if(error)throw error;
    const content=data?.content;
    if(!content)return;
    const title=document.getElementById("cmsHeroTitle");
    const description=document.getElementById("cmsHeroDescription");
    const button=document.getElementById("cmsHeroButton");
    const image=document.getElementById("cmsHeroImage");
    const renderAccentTitle=(element,value,tag)=>{
      const lines=String(value).split(/\r?\n/);
      element.replaceChildren();
      if(lines.length===1){element.textContent=lines[0];return}
      element.append(document.createTextNode(lines.shift()),document.createElement("br"));
      const accent=document.createElement(tag);
      accent.textContent=lines.join(" ");
      element.append(accent);
    };
    if(title&&content.hero_title)renderAccentTitle(title,content.hero_title,"em");
    if(description&&typeof content.hero_description==="string")description.textContent=content.hero_description;
    if(button&&content.button_label){
      const arrow=button.querySelector("b");
      button.textContent=content.button_label+" ";
      if(arrow)button.append(arrow);
    }
    if(image&&content.hero_image_url){image.closest("picture")?.querySelector("source")?.remove();image.src=content.hero_image_url;}
    const builder=content.page_builder;
    if(builder&&builder.sections){
      const sections=builder.sections;
      const heroImage=sections.hero||{};
      if(image){
        const x=Number.isFinite(Number(heroImage.image_x))?Number(heroImage.image_x):50;
        const y=Number.isFinite(Number(heroImage.image_y))?Number(heroImage.image_y):50;
        const rotation=Number.isFinite(Number(heroImage.image_rotation))?Math.max(-8,Math.min(8,Number(heroImage.image_rotation))):0;
        image.style.objectPosition=x+"% "+y+"%";
        image.style.transform="rotate("+rotation+"deg)";
      }
      const setText=(id,value)=>{const el=document.getElementById(id);if(el&&typeof value==="string")el.textContent=value};
      setText("cmsLibraryKicker",sections.library?.kicker);
      setText("cmsLibraryTitle",sections.library?.title);
      setText("cmsLibraryDescription",sections.library?.description);
      setText("cmsAboutKicker",sections.about?.kicker);
      const aboutTitle=document.getElementById("cmsAboutTitle");
      if(aboutTitle&&typeof sections.about?.title==="string")renderAccentTitle(aboutTitle,sections.about.title,"span");
      setText("cmsAboutDescription",sections.about?.description);
      const root=document.getElementById("homeView");
      const nodes=new Map(Array.from(root.querySelectorAll("[data-cms-section]")).map(el=>[el.dataset.cmsSection,el]));
      for(const [id,node] of nodes)node.hidden=sections[id]?.visible===false;
      const order=Array.isArray(builder.order)?builder.order:[];
      const finalOrder=[...order.filter(id=>nodes.has(id)),...Array.from(nodes.keys()).filter(id=>!order.includes(id))];
      finalOrder.forEach(id=>{const node=nodes.get(id);if(node)root.append(node)});
    }
  }catch(error){
    console.warn("MOD VAULT homepage CMS content could not be loaded. Existing static content remains active.",error);
  }
}
applyPublishedHomeContent();

const adminNav = document.getElementById("adminNav");
async function refreshAdminNav() {
  if (!adminNav) return;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) { adminNav.hidden = true; return; }
  const { data, error } = await supabase.rpc("is_mod_vault_admin");
  adminNav.hidden = !!error || !data;
}
refreshAdminNav();
supabase.auth.onAuthStateChange(() => refreshAdminNav());

const views = ["homeView", "gameView", "packView"].map(id => document.getElementById(id));
function setRouteParam(key, value, replace = false) {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  const method = replace ? "replaceState" : "pushState";
  window.history[method]({}, "", url.pathname + url.search + url.hash);
}
// Games are grouped by title. The route key is the part after the colon,
// so "Mount & Blade II: Bannerlord" keeps its existing ?game=bannerlord link.
let currentGameKey = "";
function gameShortName(title) {
  const value = String(title || "");
  return (value.includes(":") ? value.split(":").pop() : value).trim();
}
function gameKeyFor(title) {
  return gameShortName(title).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
function show(id, updateRoute = true) {
  views.forEach(view => view.classList.toggle("hidden", view.id !== id));
  if (updateRoute) {
    if (id === "homeView") { setRouteParam("pack", null); setRouteParam("game", null, true); updateHomeSeo(); }
    if (id === "gameView") { setRouteParam("pack", null); setRouteParam("game", currentGameKey || null, true); }
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}
// Opens the home page; "Library" links and the hero button jump to the list of every game.
function showLibrary() {
  show("homeView");
  const list = document.getElementById("gamesList");
  if (list) setTimeout(() => list.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
}
document.querySelectorAll("[data-home]").forEach(el => el.addEventListener("click", e => {
  e.preventDefault();
  if (el.getAttribute("href") === "#library") showLibrary(); else show("homeView");
}));
document.getElementById("cmsHeroButton")?.addEventListener("click", showLibrary);
document.querySelector("[data-back-home]")?.addEventListener("click", () => show("homeView"));
document.querySelector("[data-back-game]")?.addEventListener("click", () => openGameView(selectedPack ? gameKeyFor(selectedPack.game_title) : currentGameKey));
// The phone MENU button is handled by site-nav.js, shared by every public page.

const packGrid = document.getElementById("packGrid");
const modList = document.getElementById("modList");
const search = document.getElementById("search");
const groupFilter = document.getElementById("groupFilter");
const sort = document.getElementById("sort");
const installProgress = document.getElementById("installProgress");

// Install checklist: visitors tick entries as they install them. Ticks are kept
// only in this browser (localStorage), per pack, and never sent anywhere.
let installDone = new Set();
function checklistKey(pack) { return "modvault:install-checklist:" + (pack?.id || pack?.slug || "pack"); }
function entryKey(entry) { return String(entry.id || entry.position); }
function loadChecklist(pack) {
  try {
    const saved = JSON.parse(localStorage.getItem(checklistKey(pack)) || "[]");
    return new Set(Array.isArray(saved) ? saved.map(String) : []);
  } catch (error) { return new Set(); }
}
function saveChecklist() {
  try {
    const valid = new Set(entries.map(entryKey));
    const keep = [...installDone].filter(key => valid.has(key));
    if (keep.length) localStorage.setItem(checklistKey(selectedPack), JSON.stringify(keep));
    else localStorage.removeItem(checklistKey(selectedPack));
  } catch (error) { /* Private mode or storage blocked: ticks last for this visit only. */ }
}
function updateInstallProgress() {
  if (!installProgress) return;
  const total = entries.length;
  const done = entries.filter(entry => installDone.has(entryKey(entry))).length;
  installProgress.classList.toggle("hidden", !total);
  installProgress.classList.toggle("is-complete", total > 0 && done === total);
  installProgress.querySelector("[data-install-count]").textContent = done + " / " + total;
  installProgress.querySelector("[data-install-bar]").style.width = (total ? Math.round(done / total * 100) : 0) + "%";
  installProgress.querySelector("[data-install-status]").textContent = total > 0 && done === total
    ? artFor(selectedPack?.game_title).finished
    : "Tick each entry as you install it. Your progress is saved on this device only.";
  installProgress.querySelector("[data-install-reset]").classList.toggle("hidden", !done);
}
function setEntryDone(entry, card, button, done) {
  const key = entryKey(entry);
  if (done) installDone.add(key); else installDone.delete(key);
  card.classList.toggle("is-done", done);
  button.setAttribute("aria-pressed", String(done));
  button.textContent = done ? "✓ DONE" : "MARK DONE";
  saveChecklist();
  updateInstallProgress();
}
const $ = (id) => document.getElementById(id);
const text = (parent, tag, cls, value) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.textContent = value || "";
  parent.append(node);
  return node;
};
// Only https:// links are opened from published content.
function safeLink(value) {
  try {
    if (!value) return "";
    const url = new URL(String(value));
    return url.protocol === "https:" ? url.href : "";
  } catch { return ""; }
}
let packs = [];
let selectedPack = null;
let entries = [];

function setMeta(name, value, property = false) {
  const selector = property ? 'meta[property="' + name + '"]' : 'meta[name="' + name + '"]';
  let node = document.head.querySelector(selector);
  if (!node) { node = document.createElement("meta"); node.setAttribute(property ? "property" : "name", name); document.head.append(node); }
  node.content = value;
}
function setCanonical(url) {
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) { link = document.createElement("link"); link.rel = "canonical"; document.head.append(link); }
  link.href = url;
}
function setStructuredData(data) {
  let node = document.getElementById("mvStructuredData");
  if (!node) { node = document.createElement("script"); node.id = "mvStructuredData"; node.type = "application/ld+json"; document.head.append(node); }
  node.textContent = JSON.stringify(data);
}
function updateHomeSeo() {
  const url = "https://rswaqar.github.io/mod-vault/";
  document.title = "MOD VAULT | Game Modpacks & Load Orders";
  setMeta("description", "Discover curated PC game modpacks, version-specific load orders, DLC compatibility, dependencies and installation guides.");
  setMeta("og:title", "MOD VAULT | Game Modpacks & Load Orders", true);
  setMeta("og:description", "Discover curated PC game modpacks with organised load orders and installation guides.", true);
  setMeta("og:url", url, true);
  setCanonical(url);
  setStructuredData({
    "@context":"https://schema.org","@type":"WebSite","name":"MOD VAULT","url":url,
    "description":"A public directory for curated PC game modpacks, load orders and installation guides.",
    "potentialAction":{"@type":"SearchAction","target":url+"?q={search_term_string}","query-input":"required name=search_term_string"}
  });
}
function updatePackSeo(pack) {
  const title = (pack.title || "Game Modpack") + " | MOD VAULT";
  const summary = (pack.summary || pack.description || "A curated game modpack with an organised load order and installation guide.").replace(/\s+/g," ").slice(0, 155);
  const url = "https://rswaqar.github.io/mod-vault/packs/" + encodeURIComponent(pack.slug || "") + "/";
  document.title = title;
  setMeta("description", summary);
  setMeta("og:title", title, true);
  setMeta("og:description", summary, true);
  setMeta("og:url", url, true);
  setCanonical(url);
  setStructuredData({
    "@context":"https://schema.org","@type":"CreativeWork","name":pack.title,
    "description":summary,"url":url,"genre":"Video game modpack",
    "author":{"@type":"Person","name":creatorLabel(pack).replace(/^@/,"")}
  });
}
function creatorLabel(pack) {
  const profile = pack.author_profiles || {};
  return profile.handle ? "@" + profile.handle : (pack.curator_handle || "@RSWaqar");
}
function openPack(pack, fromHistory = false) {
  selectedPack = pack;
  entries = [];
  currentGameKey = gameKeyFor(pack.game_title);
  const backToGame = document.querySelector("[data-back-game]");
  if (backToGame && pack.game_title) backToGame.textContent = "← BACK TO " + gameShortName(pack.game_title).toUpperCase() + " COLLECTIONS";
  show("packView", false);
  if (!fromHistory && pack.slug) setRouteParam("pack", pack.slug);
  updatePackSeo(pack);
  $("packCreatorDetail").textContent = creatorLabel(pack);
  appendOfficialBadge($("packCreatorDetail"), pack.author_profiles);
  // Older pack layout does not contain packCreatorName. Keep this optional.
  const packCreatorName = $("packCreatorName");
  if (packCreatorName) { packCreatorName.textContent = creatorLabel(pack); appendOfficialBadge(packCreatorName, pack.author_profiles); }
  // The page's first "About" box is rebuilt below, which removes this label,
  // so it only exists the first time a pack opens.
  const packCreatorNote = $("packCreatorNote");
  if (packCreatorNote) { packCreatorNote.textContent = creatorLabel(pack); appendOfficialBadge(packCreatorNote, pack.author_profiles); }
  const title = pack.title || "Untitled Modpack";
  const bannerTitle = document.querySelector(".pack-banner-copy h1");
  bannerTitle.textContent = title;
  // Long pack names get a smaller banner title so they fit on every screen.
  bannerTitle.classList.toggle("long-title", title.length > 14);
  document.querySelector(".pack-banner-copy>p:not(.section-kicker)").textContent =
    (pack.game_title || "") + (pack.game_version ? " · " + pack.game_version : "");
  const tags = document.querySelector(".banner-tags");
  tags.replaceChildren();
  [pack.game_version ? "VERSION " + pack.game_version : null, ...(Array.isArray(pack.dlc) ? pack.dlc : (pack.dlc ? [pack.dlc] : [])), "MODPACK LOAD ORDER"].filter(Boolean)
    .forEach(label => text(tags, "span", "", label));
  // A pack's own cover picture, when it has one, replaces the game artwork in its banner.
  const bannerArt = document.querySelector(".pack-banner-art");
  if (bannerArt) {
    const custom = safeCover(pack.cover_image_url);
    if (custom) setArt(bannerArt, { src: custom });
    else setArt(bannerArt, artFor(pack.game_title).banner);
    bannerArt.classList.toggle("is-custom-cover", !!custom);
  }
  const note = document.querySelector(".author-note");
  note.replaceChildren();
  text(note, "p", "section-kicker", "ABOUT THIS MODPACK");
  text(note, "h2", "", pack.title);
  if (pack.summary) text(note, "p", "", pack.summary);
  if (pack.description) text(note, "p", "pack-long-copy", pack.description);
  // The long guide sections fold away so the page stays easy to scan.
  for (const [label, value, open] of [["INSTALLATION GUIDE", pack.installation_guide, true], ["COMPATIBILITY", pack.compatibility_notes, false], ["TROUBLESHOOTING", pack.troubleshooting, false]]) {
    if (!value) continue;
    const fold = document.createElement("details");
    fold.className = "guide-fold";
    fold.open = open && window.matchMedia("(min-width: 851px)").matches;
    text(fold, "summary", "", label);
    text(fold, "p", "pack-long-copy", value);
    note.append(fold);
  }
  const curatorCredit = text(note, "strong", "author-credit", "Modpack curated by " + creatorLabel(pack));
  appendOfficialBadge(curatorCredit, pack.author_profiles);
  // One curator line for the whole list, instead of one on every mod card.
  const listCurator = $("listCurator");
  if (listCurator) {
    listCurator.replaceChildren(document.createTextNode("Every entry below is part of " + title + ", curated by " + creatorLabel(pack)));
    const creatorProfile = pack.author_profiles || {};
    if (creatorProfile.handle) {
      const link = document.createElement("a");
      link.href = "profile.html?handle=" + encodeURIComponent(creatorProfile.handle);
      link.textContent = "VIEW CREATOR";
      listCurator.append(" · ", link);
    }
  }
  document.querySelector(".pack-guide")?.classList.add("hidden");
  document.querySelector(".official-note")?.classList.add("hidden");
  const side = document.querySelector(".side-column");
  side?.classList.add("hidden");
  loadEntries(pack.id);
}
async function loadStaticPackEntries() {
  const response = await fetch("./mods.json", { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load the preserved mod list.");
  const mods = await response.json();
  const official = [
    "Native", "SandBox Core", "CustomBattle",
    "Sandbox", "StoryMode", "War Sails"
  ].map((title, i) => ({
    id: "static-official-" + (i + 7),
    position: i + 7,
    entry_type: "official_module",
    title,
    group_name: "Official TaleWorlds Modules",
    creator_notes: "Official base-game or War Sails DLC module maintained by TaleWorlds.",
    compatibility_note: "Keep in the native TaleWorlds order at positions 7-12, directly below the six mandatory core frameworks."
  }));
  const downloadable = mods.map(mod => ({
    id: "static-nexus-" + mod.order,
    position: mod.order,
    entry_type: "nexus_mod",
    title: mod.name,
    group_name: mod.group,
    creator_notes: mod.description,
    install_note: mod.install || "",
    compatibility_note: mod.compatibility || "",
    nexus_game_domain: mod.nexusId ? "mountandblade2bannerlord" : null,
    nexus_mod_id: mod.nexusId || null,
    source_url: mod.nexusId
      ? "https://www.nexusmods.com/mountandblade2bannerlord/mods/" + mod.nexusId
      : (mod.searchUrl || ""),
    link_status: mod.linkStatus || "",
    link_label: mod.searchUrl ? "SEARCH NEXUS FOR THIS MOD" : "OPEN NEXUS MODS",
    original_author: mod.originalAuthor || "",
    original_author_url: mod.originalAuthorUrl || ""
  }));
  return [...downloadable, ...official].sort((a,b) => a.position - b.position);
}

// The database is the single source of truth for every load order, so Admin
// Control edits appear here straight away. mods.json is only an automatic
// backup for RSW REBUILT if the database cannot be reached or returns nothing.
async function loadEntries(packId) {
  modList.replaceChildren(text(modList, "p", "muted", "Loading load order..."));
  const requestedPack = selectedPack;
  let data = null;
  let error = null;

  if (selectedPack?._legacyCollection) {
    const legacy = await supabase.from("collection_entries").select("*")
      .eq("collection_id", packId).order("position", { ascending: true });
    error = legacy.error;
    data = legacy.data;
  } else {
    const current = await supabase.from("modpack_entries").select("*")
      .eq("modpack_id", packId).order("position", { ascending: true });
    data = current.data;
    error = current.error;
  }
  if (error) console.error("MOD VAULT load-order query failed:", error);

  if (!data?.length && requestedPack?.slug === "rsw-rebuilt") {
    try {
      data = await loadStaticPackEntries();
      error = null;
      console.warn("MOD VAULT is showing the RSW REBUILT backup list from mods.json.");
    } catch (fallbackError) {
      console.error("MOD VAULT backup list could not be loaded:", fallbackError);
    }
  }
  // The visitor may have opened another pack while this one was loading.
  if (selectedPack !== requestedPack) return;
  if (!data?.length) {
    modList.replaceChildren(text(modList, "p", "muted", error ? "Could not load this published modpack. Please refresh." : "This modpack has no load-order entries yet."));
    return;
  }
  // Rows from the old collection tables use different field names.
  entries = data.map(entry => (entry.entry_type === "official" || entry.entry_type === "mod")
    ? { ...entry, entry_type: entry.entry_type === "official" ? "official_module" : "nexus_mod", creator_notes: entry.curator_description || "" }
    : entry);
  const count = entries.filter(e => e.entry_type !== "official_module").length;
  document.querySelector(".mods-heading .section-count").textContent = count + " MODS";
  const stats = document.querySelectorAll(".overview-stats b");
  if (stats.length >= 3) {
    stats[0].textContent = count;
    stats[1].textContent = entries.length - count;
    stats[2].textContent = entries.length;
  }
  installDone = loadChecklist(selectedPack);
  updateInstallProgress();
  if (groupFilter) {
    groupFilter.replaceChildren(new Option("ALL CATEGORIES", ""));
    [...new Set(entries.map(e => e.group_name).filter(Boolean))].forEach(g => groupFilter.add(new Option(g, g)));
  }
  renderEntries();
}
function renderEntries() {
  modList.replaceChildren();
  const q = (search?.value || "").trim().toLowerCase();
  let rows = entries.filter(e => (!groupFilter?.value || e.group_name === groupFilter.value) &&
    [e.title,e.group_name,e.creator_notes,e.install_note,e.compatibility_note,e.original_author,e.nexus_summary].join(" ").toLowerCase().includes(q));
  if (sort?.value === "az") rows.sort((a,b) => a.title.localeCompare(b.title));
  if (!rows.length) { text(modList,"p","muted","No entries match your search."); return; }
  let previous = null;
  for (const entry of rows) {
    const sameGroupAsPrevious = previous && previous.group_name === entry.group_name;
    const card = document.createElement("article"); card.className = "mod-card";
    text(card,"div","order",String(entry.position).padStart(2,"0"));
    const body = document.createElement("div");
    text(body,"div","category",entry.group_name || (entry.entry_type === "official_module" ? "OFFICIAL MODULE" : "MOD"));
    text(body,"h3","",entry.title);
    if (entry.entry_type === "official_module") {
      text(body,"p","mod-author",artFor(selectedPack?.game_title).officialAuthor);
    } else if (entry.original_author) {
      const credit = text(body,"p","mod-author","Original creator: ");
      const authorUrl = safeLink(entry.original_author_url);
      if (authorUrl) {
        const link = document.createElement("a"); link.href=authorUrl;
        link.target="_blank"; link.rel="noopener noreferrer"; link.textContent=entry.original_author;
        credit.append(link);
      } else credit.append(document.createTextNode(entry.original_author));
      if (entry.metadata_status === "verified") text(credit,"span","metadata-verified","VERIFIED");
    }
    if (entry.creator_notes) text(body,"p","",entry.creator_notes);
    if (entry.nexus_summary && entry.nexus_summary !== entry.creator_notes) text(body,"p","",entry.nexus_summary);
    if (entry.nexus_version) text(body,"p","entry-version","Listed version: "+entry.nexus_version);
    if (entry.install_note) text(body,"p","install","Setup note: "+entry.install_note);
    // A group often shares one compatibility sentence; show it in full only once.
    if (entry.compatibility_note) {
      if (sameGroupAsPrevious && previous.compatibility_note === entry.compatibility_note) text(body,"p","same-note","Compatibility: same as the entry above.");
      else text(body,"p","","Compatibility: "+entry.compatibility_note);
    }
    if (entry.nexus_description) {
      const details=document.createElement("details"); details.className="mod-full-description";
      text(details,"summary","","VIEW FULL MOD DESCRIPTION");
      text(details,"p","",entry.nexus_description); body.append(details);
    }
    if (entry.optional) text(body,"p","entry-version","OPTIONAL ENTRY");
    previous = entry;
    card.append(body);
    const actions = document.createElement("div"); actions.className = "mod-actions";
    const nexusUrl = safeLink(entry.source_url || (
      entry.nexus_game_domain && entry.nexus_mod_id
        ? "https://www.nexusmods.com/" + entry.nexus_game_domain + "/mods/" + entry.nexus_mod_id
        : ""
    ));
    if (nexusUrl) {
      const isNexus = /^https:\/\/(www\.)?nexusmods\.com\//i.test(nexusUrl);
      const a = text(actions,"a","nexus",entry.link_label || (isNexus ? "OPEN NEXUS MODS" : "OPEN ORIGINAL PAGE"));
      a.href = nexusUrl; a.target = "_blank"; a.rel = "noopener noreferrer";
    } else if (entry.link_status) {
      text(actions,"p","muted",entry.link_status);
    }
    const check = document.createElement("button");
    check.type = "button"; check.className = "install-check";
    check.setAttribute("aria-label", "Mark " + entry.title + " as done");
    check.addEventListener("click", () => setEntryDone(entry, card, check, check.getAttribute("aria-pressed") !== "true"));
    actions.append(check);
    card.append(actions);
    setEntryDone(entry, card, check, installDone.has(entryKey(entry)));
    modList.append(card);
  }
}
function packSearchText(pack) {
  const profile = pack.author_profiles || {};
  const dlc = Array.isArray(pack.dlc) ? pack.dlc.join(" ") : (pack.dlc || "");
  return [pack.title,pack.game_title,pack.game_version,dlc,pack.summary,pack.description,
    pack.compatibility_notes,pack.installation_guide,creatorLabel(pack),profile.display_name]
    .filter(Boolean).join(" ").toLowerCase();
}
function fillDirectoryFilters() {
  const fill = (select, values, label) => {
    if (!select) return;
    const current = select.value;
    select.replaceChildren(new Option(label, ""));
    [...new Set(values.filter(Boolean).map(String))].sort((a,b)=>a.localeCompare(b))
      .forEach(value=>select.add(new Option(value,value)));
    if ([...select.options].some(option=>option.value===current)) select.value=current;
  };
  fill(directoryGame,packs.map(p=>p.game_title),"ALL GAMES");
  // The other lists only offer what the chosen game's packs have.
  // Until a game is chosen they are locked and say so.
  const game=directoryGame?.value||"";
  const scope=packs.filter(p=>p.game_title===game);
  const dependent=[
    [directoryVersion,scope.map(p=>p.game_version),"ALL VERSIONS"],
    [directoryDlc,scope.flatMap(p=>Array.isArray(p.dlc)?p.dlc:(p.dlc?[p.dlc]:[])),"ALL DLC"],
    [directoryCreator,scope.map(p=>creatorLabel(p)),"ALL CREATORS"]
  ];
  for (const [select,values,label] of dependent) {
    if (!select) continue;
    if (!game) { select.replaceChildren(new Option("SELECT A GAME FIRST","")); select.disabled=true; continue; }
    fill(select,values,label);
    // A game with no DLC packs (for example) has nothing to pick, so that list stays locked.
    select.disabled=select.options.length<2;
  }
}
function renderDirectorySearch() {
  if (!directoryResults) return;
  const q=(directorySearch?.value||"").trim().toLowerCase();
  const game=directoryGame?.value||"", version=directoryVersion?.value||"", dlc=directoryDlc?.value||"", creator=directoryCreator?.value||"";
  const active=!!(q||game||version||dlc||creator);
  directoryResults.replaceChildren();
  directoryResults.hidden=!active;
  if (!active) return;
  const matches=packs.filter(pack=>{
    const packDlc=Array.isArray(pack.dlc)?pack.dlc:[pack.dlc||""];
    return (!q||packSearchText(pack).includes(q)) &&
      (!game||pack.game_title===game) &&
      (!version||pack.game_version===version) &&
      (!dlc||packDlc.includes(dlc)) &&
      (!creator||creatorLabel(pack)===creator);
  });
  const heading=document.createElement("div"); heading.className="directory-results-heading";
  const count=document.createElement("strong"); count.textContent=matches.length+" MODPACK"+(matches.length===1?"":"S")+" FOUND";
  const clear=document.createElement("button"); clear.type="button"; clear.className="directory-clear"; clear.textContent="CLEAR SEARCH";
  clear.addEventListener("click",()=>{directorySearch.value="";[directoryGame,directoryVersion,directoryDlc,directoryCreator].forEach(el=>{if(el)el.value=""});fillDirectoryFilters();setRouteParam("q",null,true);renderDirectorySearch()});
  heading.append(count,clear); directoryResults.append(heading);
  if (!matches.length) { text(directoryResults,"p","muted","No published modpacks match those search terms or filters."); return; }
  const grid=document.createElement("div"); grid.className="directory-results-grid";
  for (const pack of matches) {
    const card=document.createElement("article"); card.className="directory-result-card";
    const title=document.createElement("h3"); title.textContent=pack.title;
    const gameLine=document.createElement("p"); gameLine.textContent=[pack.game_title,pack.game_version?"Version "+pack.game_version:"",Array.isArray(pack.dlc)?pack.dlc.join(", "):pack.dlc,creatorLabel(pack)].filter(Boolean).join(" · ");
    const summary=document.createElement("p"); summary.textContent=pack.summary||pack.description||"Curated game modpack and load order.";
    const open=document.createElement("a"); open.className="directory-open"; open.textContent="VIEW MODPACK ↗"; open.href="./?pack="+encodeURIComponent(pack.slug||"");
    card.append(title,gameLine,summary,open); grid.append(card);
  }
  directoryResults.append(grid);
}
function syncDirectorySearchUrl() {
  const q=(directorySearch?.value||"").trim();
  setRouteParam("q",q||null,true);
}
// Pack covers may only come from this project's media storage or the site's own images.
function safeCover(value) {
  const text = String(value || "");
  if (/^assets\/images\/[^\s/]+$/.test(text)) return text;
  if (/^https:\/\/fwjsrquadpcajzdrllzh\.supabase\.co\/storage\/v1\/object\/public\/mod-vault-media\/\S+$/.test(text)) return text;
  return "";
}
function renderPackCards() {
  packGrid.replaceChildren();
  const gamePacks = currentGameKey ? packs.filter(pack => gameKeyFor(pack.game_title) === currentGameKey) : packs;
  if (!gamePacks.length) { text(packGrid,"p","muted","No published modpacks are available yet."); return; }
  for (const pack of gamePacks) {
    const card = document.createElement("article"); card.className = "pack-feature";
    const cover = document.createElement("div"); cover.className = "pack-cover";
    const img = document.createElement("img");
    // Same artwork as a light WebP copy; the original PNG is the fallback.
    const customCover = safeCover(pack.cover_image_url);
    setArt(img, customCover ? { src: customCover } : artFor(pack.game_title).packCover);
    img.loading = "lazy";
    img.alt = "MOD VAULT modpack artwork"; cover.append(img);
    const copy = document.createElement("div"); copy.className = "pack-feature-copy";
    text(copy,"span","red-label","PERSONAL MODPACK");
    text(copy,"h2","",pack.title);
    text(copy,"p","",pack.summary || pack.description || "A curated game modpack with an organised load order.");
    const meta = document.createElement("div"); meta.className = "feature-meta";
    [pack.game_title,pack.game_version ? "VERSION " + pack.game_version : "",pack.dlc || "",creatorLabel(pack)].filter(Boolean)
      .forEach(v => text(meta,"span","",v));
    const packLink=text(copy,"a","text-link","VIEW MODPACK ↗"); packLink.href="./?pack="+encodeURIComponent(pack.slug||""); packLink.addEventListener("click",e=>e.stopPropagation());
    copy.append(meta);
    const open = () => openPack(pack);
    card.append(cover,copy); card.tabIndex=0; card.setAttribute("role","button");
    card.addEventListener("click",open);
    card.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open();}});
    packGrid.append(card);
  }
}
async function loadPublicPacks() {
  const current = await supabase.from("modpacks")
    .select("id,title,slug,game_title,game_version,dlc,summary,description,compatibility_notes,installation_guide,troubleshooting,published_at,cover_image_url,creator_profile_id,author_profiles(handle,display_name,is_admin,is_owner)")
    .eq("status","published").order("published_at",{ascending:false});

  packs = current.data || [];
  if (current.error || packs.length === 0) {
    console.warn("Using original published collections for public library:", current.error?.message || "No new-table packs found.");
    const legacy = await supabase.from("collections")
      .select("id,name,slug,game,game_version,dlc,subtitle,description,curator_handle,published")
      .eq("published",true).order("name",{ascending:true});
    if (legacy.error) {
      packGrid.replaceChildren(text(packGrid,"p","muted","Published collections could not be loaded. Please refresh."));
      console.error("MOD VAULT legacy collection query failed:",legacy.error);
      return;
    }
    packs = (legacy.data || []).map(p => ({
      id:p.id, title:p.name, slug:p.slug, game_title:p.game,
      game_version:p.game_version, dlc:p.dlc, summary:p.subtitle || "",
      description:p.description || "", curator_handle:p.curator_handle || "@RSWaqar",
      _legacyCollection:true
    }));
  }

  const games = gamesInLibrary();
  $("homeGameCount").textContent = String(games.length).padStart(2,"0") + (games.length === 1 ? " GAME" : " GAMES");
  const caption = document.querySelector(".mast-caption span:last-child");
  if (caption && games.length) caption.textContent = String(games.length).padStart(2,"0") + " GAME" + (games.length === 1 ? "" : "S") + " CURRENTLY AVAILABLE";
  renderGameFeatures(games);
  prepareGameView(resolveGame(currentGameKey));
  fillDirectoryFilters();
  const params=new URLSearchParams(window.location.search);
  if (params.has("q") && directorySearch) directorySearch.value=params.get("q")||"";
  renderDirectorySearch();
  const requestedPack=params.get("pack");
  if (requestedPack) {
    const match=packs.find(pack=>pack.slug===requestedPack);
    if (match) openPack(match,true);
  } else if (params.has("game")) openGameView(params.get("game"), true);
}
function gamesInLibrary() {
  const games = new Map();
  for (const pack of packs) {
    if (!pack.game_title) continue;
    const key = gameKeyFor(pack.game_title);
    if (!games.has(key)) games.set(key, { key, title: pack.game_title, packs: [] });
    games.get(key).packs.push(pack);
  }
  // Games keep the order they joined the library (oldest first), so existing
  // game numbers and links stay the same when a new game is added.
  const firstPublished = game => Math.min(...game.packs.map(pack => Date.parse(pack.published_at) || Infinity));
  return [...games.values()].sort((a, b) => firstPublished(a) - firstPublished(b));
}
// Old links such as ?game=bannerlord still resolve to the matching game.
function resolveGame(key) {
  const games = gamesInLibrary();
  const wanted = String(key || "").toLowerCase();
  return games.find(game => game.key === wanted)
    || games.find(game => wanted && (game.key.includes(wanted) || wanted.includes(game.key)))
    || games[0] || null;
}
// The game banner's own text was written for Bannerlord. Other games get neutral text.
const gameBannerDefaults = (() => {
  const copy = document.querySelector(".game-banner-copy");
  if (!copy) return null;
  return {
    key: gameKeyFor(copy.querySelector("h1")?.textContent || ""),
    kicker: copy.querySelector(".section-kicker")?.textContent || "",
    blurb: copy.querySelector("p:not(.section-kicker)")?.textContent || "",
    version: copy.querySelector(".game-version")?.textContent || ""
  };
})();
function prepareGameView(game) {
  currentGameKey = game ? game.key : "";
  const copy = document.querySelector(".game-banner-copy");
  if (copy && game) {
    const heading = copy.querySelector("h1");
    if (heading) heading.textContent = game.title.toUpperCase();
    const kicker = copy.querySelector(".section-kicker");
    const blurb = copy.querySelector("p:not(.section-kicker)");
    const version = copy.querySelector(".game-version");
    const index = gamesInLibrary().findIndex(item => item.key === game.key);
    const useDefaults = gameBannerDefaults && gameBannerDefaults.key === game.key;
    if (kicker) kicker.textContent = useDefaults ? gameBannerDefaults.kicker : "GAME LIBRARY / " + String(index + 1).padStart(3, "0");
    const art = artFor(game.key);
    if (blurb) blurb.textContent = useDefaults ? gameBannerDefaults.blurb : (art.blurb || "A curated collection of modpacks for " + gameShortName(game.title) + ".");
    if (version) {
      const dlc = [...new Set(game.packs.flatMap(pack => Array.isArray(pack.dlc) ? pack.dlc : (pack.dlc ? [pack.dlc] : [])))];
      version.textContent = useDefaults ? gameBannerDefaults.version : (art.versionLine || ["PC", ...dlc.map(name => name.toUpperCase() + " DLC")].join(" · "));
    }
    setArt(document.querySelector(".game-banner-art"), art.banner);
  }
  const packCount = game ? game.packs.length : packs.length;
  $("gamePackCount").textContent = packCount + (packCount === 1 ? " MODPACK" : " MODPACKS");
  renderPackCards();
}
function openGameView(key, fromHistory = false) {
  prepareGameView(resolveGame(key));
  show("gameView", !fromHistory);
}
// One feature card per game. The first card is the existing one in the page;
// extra games get copies of it, so the design stays the same.
function renderGameFeatures(games) {
  const feature = document.getElementById("openGame");
  if (!feature) return;
  document.querySelectorAll(".game-feature[data-extra-game]").forEach(node => node.remove());
  if (!games.length) {
    feature.querySelector(".feature-copy strong").textContent = "NO GAMES AVAILABLE";
    feature.querySelector(".feature-copy small").textContent = "NO MODPACKS YET";
    feature.onclick = () => openGameView("");
    return;
  }
  let previous = feature;
  games.forEach((game, index) => {
    const card = index === 0 ? feature : feature.cloneNode(true);
    if (index > 0) {
      card.removeAttribute("id");
      card.dataset.extraGame = "true";
      previous.after(card);
      previous = card;
    }
    card.querySelector(".feature-copy strong").textContent = game.title.toUpperCase();
    const art = card.querySelector("img");
    setArt(art, artFor(game.key).tile);
    if (art) art.alt = game.title + " collection artwork";
    const dlc = [...new Set(game.packs.flatMap(pack => Array.isArray(pack.dlc) ? pack.dlc : (pack.dlc ? [pack.dlc] : [])))];
    card.querySelector(".feature-copy small").textContent = [game.packs.length + (game.packs.length === 1 ? " MODPACK AVAILABLE" : " MODPACKS AVAILABLE"), ...dlc.map(name => name.toUpperCase() + " DLC")].join(" · ");
    card.onclick = () => openGameView(game.key);
  });
}
directorySearch?.addEventListener("input",()=>{renderDirectorySearch();syncDirectorySearchUrl()});
directoryGame?.addEventListener("change",()=>{fillDirectoryFilters();renderDirectorySearch()});
[directoryVersion,directoryDlc,directoryCreator].forEach(el=>el?.addEventListener("change",renderDirectorySearch));
search?.addEventListener("input",renderEntries);
groupFilter?.addEventListener("change",renderEntries);
sort?.addEventListener("change",renderEntries);
installProgress?.querySelector("[data-install-reset]")?.addEventListener("click",()=>{
  if (!window.confirm("Clear every tick in this checklist?")) return;
  installDone = new Set(); saveChecklist(); renderEntries(); updateInstallProgress();
});
updateHomeSeo();
window.addEventListener("popstate",()=>{
  const params=new URLSearchParams(window.location.search);
  const slug=params.get("pack");
  if(slug){const pack=packs.find(item=>item.slug===slug);if(pack){openPack(pack,true);return}}
  if(params.has("game")){openGameView(params.get("game"),true);return}
  show("homeView",false);
  if(directorySearch){directorySearch.value=params.get("q")||"";renderDirectorySearch()}
});
loadPublicPacks().finally(()=>document.documentElement.classList.remove("route-pending"));
