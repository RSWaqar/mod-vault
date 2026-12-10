import { supabase } from "./supabase-client.js";

// Admin navigation is shown only to an authenticated, allow-listed admin.
const adminNav = document.getElementById("adminNav");
supabase.auth.getUser().then(async ({ data: { user } }) => {
  if (!user || !adminNav) return;
  const { data, error } = await supabase.rpc("is_mod_vault_admin");
  if (!error && data) adminNav.hidden = false;
});
supabase.auth.onAuthStateChange((_event, session) => {
  if (!session && adminNav) adminNav.hidden = true;
  if (session && adminNav) {
    supabase.rpc("is_mod_vault_admin").then(({ data, error }) => {
      adminNav.hidden = !!error || !data;
    });
  }
});

const views = ["homeView", "gameView", "packView"].map(id => document.getElementById(id));
function show(id) {
  views.forEach(view => view.classList.toggle("hidden", view.id !== id));
  window.scrollTo({ top: 0, behavior: "smooth" });
}
document.getElementById("openGame")?.addEventListener("click", () => show("gameView"));
document.getElementById("openPack")?.addEventListener("click", () => show("packView"));
document.getElementById("openPack")?.addEventListener("keydown", event => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    show("packView");
  }
});
document.querySelectorAll("[data-home]").forEach(element => {
  element.addEventListener("click", event => {
    event.preventDefault();
    show("homeView");
  });
});
document.querySelector("[data-back-home]")?.addEventListener("click", () => show("homeView"));
document.querySelector("[data-back-game]")?.addEventListener("click", () => show("gameView"));
document.getElementById("homeBtn")?.addEventListener("click", () => show("homeView"));

const list = document.getElementById("modList");
const search = document.getElementById("search");
const groupFilter = document.getElementById("groupFilter");
const sort = document.getElementById("sort");
let collectionEntries = [];
let curatorHandle = "RSWaqar";

function addText(parent, tag, className, value) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = value;
  parent.append(element);
  return element;
}

function renderCollection() {
  if (!list) return;
  const query = (search?.value || "").trim().toLowerCase();
  let items = collectionEntries.filter(entry => {
    const matchesGroup = !groupFilter?.value || entry.group_name === groupFilter.value;
    const searchable = [entry.title, entry.curator_description, entry.group_name,
      entry.original_author, entry.nexus_summary, entry.position].join(" ").toLowerCase();
    return matchesGroup && searchable.includes(query);
  });
  if (sort?.value === "az") items.sort((a, b) => a.title.localeCompare(b.title));
  else items.sort((a, b) => a.position - b.position);

  list.replaceChildren();
  if (!items.length) {
    addText(list, "p", "muted", "No entries match your search.");
    return;
  }

  for (const entry of items) {
    const card = document.createElement("article");
    card.className = "mod-card";
    addText(card, "div", "order", String(entry.position).padStart(2, "0"));
    const body = document.createElement("div");
    addText(body, "div", "category", entry.group_name);
    addText(body, "h3", "", entry.title);

    const credit = document.createElement("p");
    credit.className = "mod-author";
    if (entry.entry_type === "official") {
      credit.textContent = "Official module by TaleWorlds";
    } else if (entry.original_author) {
      credit.append(document.createTextNode("Original creator: "));
      if (entry.original_author_url) {
        const creator = document.createElement("a");
        creator.href = entry.original_author_url;
        creator.target = "_blank";
        creator.rel = "noopener noreferrer";
        creator.textContent = entry.original_author;
        credit.append(creator);
      } else {
        credit.append(document.createTextNode(entry.original_author));
      }
      if (entry.metadata_status === "verified") {
        const verified = document.createElement("span");
        verified.className = "metadata-verified";
        verified.textContent = "VERIFIED";
        credit.append(verified);
      }
    } else {
      credit.textContent = entry.metadata_status === "error"
        ? "Original creator: Verification unavailable"
        : "Original creator: Verification pending";
    }
    body.append(credit);

    addText(body, "p", "", entry.curator_description || "");
    if (entry.nexus_version) addText(body, "p", "entry-version", "Listed version: " + entry.nexus_version);
    if (entry.install_note) addText(body, "p", "install", "Setup note: " + entry.install_note);

    const fullDescription = entry.nexus_description || entry.nexus_summary;
    if (fullDescription) {
      const details = document.createElement("details");
      details.className = "mod-full-description";
      addText(details, "summary", "", "VIEW FULL MOD DESCRIPTION");
      addText(details, "p", "", fullDescription);
      body.append(details);
    }

    const curator = document.createElement("p");
    curator.className = "collection-curator-credit";
    curator.append(document.createTextNode("Included in RSW REBUILT, curated by "));
    const curatorLink = document.createElement("a");
    curatorLink.href = "profile.html?handle=" + encodeURIComponent(curatorHandle);
    curatorLink.textContent = "@" + curatorHandle;
    curator.append(curatorLink);
    body.append(curator);

    if (entry.source_url) {
      const link = document.createElement("a");
      link.className = "nexus";
      link.href = entry.source_url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = entry.source_type === "google_drive"
        ? "OPEN GOOGLE DRIVE"
        : "OPEN NEXUS MODS";
      card.append(document.createElement("div"), body, link);
      card.children[0].className = "order";
      card.children[0].textContent = String(entry.position).padStart(2, "0");
    } else {
      card.append(document.createElement("div"), body);
      card.children[0].className = "order";
      card.children[0].textContent = String(entry.position).padStart(2, "0");
    }
    list.append(card);
  }
}

async function loadCollection() {
  if (!list) return;
  const { data: collection, error: collectionError } = await supabase
    .from("collections")
    .select("id,name,subtitle,game_version,dlc,curator_handle,count")
    .eq("slug", "rsw-rebuilt")
    .eq("published", true)
    .maybeSingle();

  if (collectionError || !collection) {
    list.replaceChildren();
    addText(list, "p", "muted", "The collection could not be loaded. Please refresh later.");
    console.error("MOD VAULT collection load failed:", collectionError?.message || "Collection not found");
    return;
  }

  curatorHandle = (collection.curator_handle || "@RSWaqar").replace(/^@/, "");
  const { data, error } = await supabase
    .from("collection_entries")
    .select("*")
    .eq("collection_id", collection.id)
    .order("position", { ascending: true });

  if (error) {
    list.replaceChildren();
    addText(list, "p", "muted", "The collection entries could not be loaded. Please refresh later.");
    console.error("MOD VAULT entries load failed:", error.message);
    return;
  }

  collectionEntries = data || [];
  const modCount = collectionEntries.filter(entry => entry.entry_type === "mod").length;
  const officialCount = collectionEntries.filter(entry => entry.entry_type === "official").length;
  const countLabel = document.querySelector(".mods-heading .section-count");
  if (countLabel) countLabel.textContent = modCount + " MODS";
  const bannerCount = document.querySelector(".pack-banner-copy .banner-tags span:last-child");
  if (bannerCount) bannerCount.textContent = modCount + " HANDPICKED MODS";
  const stats = document.querySelectorAll(".overview-stats b");
  if (stats.length >= 3) {
    stats[0].textContent = String(modCount);
    stats[1].textContent = String(officialCount).padStart(2, "0");
    stats[2].textContent = String(collectionEntries.length);
  }
  if (groupFilter) {
    const groups = [...new Set(collectionEntries.map(entry => entry.group_name))];
    groupFilter.replaceChildren(new Option("ALL CATEGORIES", ""));
    groups.forEach(group => groupFilter.add(new Option(group, group)));
  }
  renderCollection();
}

search?.addEventListener("input", renderCollection);
groupFilter?.addEventListener("change", renderCollection);
sort?.addEventListener("change", renderCollection);
loadCollection();

async function loadPublishedMods() {
  const root = document.getElementById("publishedMods");
  if (!root) return;
  const { data, error } = await supabase.from("mods")
    .select("id,title,game,category,description,nexus_url,source_type,author_handle,author_profile_id,author_profiles(handle,display_name,is_admin)")
    .eq("published", true).order("created_at", { ascending: false }).limit(24);
  root.replaceChildren();
  if (error) {
    addText(root, "p", "admin-muted", "Published mods could not be loaded: " + error.message);
    return;
  }
  if (!data.length) {
    addText(root, "p", "admin-muted", "No community or admin-published mods yet.");
    return;
  }
  for (const mod of data) {
    const card = document.createElement("article");
    card.className = "published-mod-card";
    addText(card, "h3", "", mod.title);
    const author = document.createElement("p");
    author.className = "published-mod-author";
    const profile = mod.author_profiles;
    if (profile) {
      const link = document.createElement("a");
      link.href = "profile.html?handle=" + encodeURIComponent(profile.handle);
      link.textContent = profile.display_name + " (@" + profile.handle + ")";
      author.append(link);
      if (profile.is_admin) addText(author, "span", "admin-role-tag", "ADMIN");
    } else author.textContent = mod.author_handle || "MOD VAULT AUTHOR";
    card.append(author);
    addText(card, "p", "published-mod-meta", mod.game + " · " + mod.category);
    addText(card, "p", "", mod.description);
    const source = document.createElement("a");
    source.className = "published-mod-link";
    source.href = mod.nexus_url;
    source.target = "_blank";
    source.rel = "noopener noreferrer";
    source.textContent = mod.source_type === "google_drive" ? "OPEN GOOGLE DRIVE ↗" : "OPEN NEXUS MOD PAGE ↗";
    card.append(source);
    root.append(card);
  }
}
loadPublishedMods();
