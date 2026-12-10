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
let curatorIsAdmin = false;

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
    const order = addText(card, "div", "order", String(entry.position).padStart(2, "0"));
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
    if (curatorIsAdmin) {
      const adminBadge = document.createElement("span");
      adminBadge.className = "admin-role-tag admin-role-tag-premium";
      adminBadge.textContent = "✦ ADMIN";
      curator.append(adminBadge);
    }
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
      card.append(body, link);
    } else {
      card.append(body);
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
  const { data: creatorProfile } = await supabase.from("author_directory")
    .select("handle,display_name,is_admin").eq("handle", curatorHandle).maybeSingle();
  curatorIsAdmin = creatorProfile?.is_admin === true;
  const badge = curatorIsAdmin ? "ADMIN" : "";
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
  for (const id of ["packCreatorName","packCreatorDetail","packCreatorNote"]) {
    const target = document.getElementById(id);
    if (!target) continue;
    target.textContent = "@" + curatorHandle;
    if (badge) {
      const tag = document.createElement("span");
      tag.className = "admin-role-tag admin-role-tag-premium";
      tag.textContent = "✦ ADMIN";
      target.append(tag);
    }
  }
}

search?.addEventListener("input", renderCollection);
groupFilter?.addEventListener("change", renderCollection);
sort?.addEventListener("change", renderCollection);
loadCollection();

