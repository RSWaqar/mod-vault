import { appendOfficialBadge, startOwnerMentionBadges } from "./verified-badge.js";

import { supabase } from "./supabase-client.js";
import { artFor, setArt } from "./game-art.js";

startOwnerMentionBadges(supabase);
const root = document.getElementById("profileContent");
const handle = new URLSearchParams(location.search).get("handle");
const el = (tag, cls, value) => { const item = document.createElement(tag); if (cls) item.className = cls; if (value !== undefined) item.textContent = value; return item; };
// Only https:// links are opened from published content.
function safeLink(value) {
  if (!value) return "";
  try { const url = new URL(String(value)); return url.protocol === "https:" ? url.href : ""; }
  catch { return ""; }
}
// Pack covers come from this project's storage or the site's own images.
function safeCover(value) {
  const text = String(value || "");
  if (/^assets\/images\/[^\s/]+$/.test(text)) return text;
  if (/^https:\/\/fwjsrquadpcajzdrllzh\.supabase\.co\/storage\/v1\/object\/public\/mod-vault-media\/\S+$/.test(text)) return text;
  return "";
}
function fail(message) { root.replaceChildren(el("p", "admin-muted", message)); }
if (!handle) fail("No creator handle was provided.");
else {
  const { data: creator, error } = await supabase.from("author_directory")
    .select("id,handle,display_name,bio,is_admin,is_verified,is_owner,created_at")
    .eq("handle", handle).maybeSingle();
  if (error) fail("Could not load this creator profile: " + error.message);
  else if (!creator) fail("This creator profile does not exist or is private.");
  else {
    const profileUrl = "https://rswaqar.github.io/mod-vault/creators/" + encodeURIComponent(creator.handle) + "/";
    document.title = creator.display_name + " (@" + creator.handle + ") | MOD VAULT";
    const description = (creator.bio || "View published game modpacks by @" + creator.handle + " on MOD VAULT.").replace(/\s+/g, " ").slice(0, 155);
    let descriptionMeta = document.querySelector('meta[name="description"]');
    if (!descriptionMeta) { descriptionMeta = document.createElement("meta"); descriptionMeta.name = "description"; document.head.append(descriptionMeta); }
    descriptionMeta.content = description;
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) { canonical = document.createElement("link"); canonical.rel = "canonical"; document.head.append(canonical); }
    canonical.href = profileUrl;
    let structured = document.getElementById("mvProfileStructuredData");
    if (!structured) { structured = document.createElement("script"); structured.id = "mvProfileStructuredData"; structured.type = "application/ld+json"; document.head.append(structured); }
    structured.textContent = JSON.stringify({"@context":"https://schema.org","@type":"ProfilePage","url":profileUrl,"mainEntity":{"@type":"Person","name":creator.display_name,"alternateName":"@"+creator.handle,"description":description}});
    const hero = el("section", "profile-hero");
    hero.append(el("p", "section-kicker", "MOD VAULT / PACK CREATOR"));
    const nameHeading = el("h1", "", creator.display_name);
    // appendOfficialBadge marks the heading so the @mention scanner does not add a second badge.
    if (creator.is_owner) appendOfficialBadge(nameHeading, creator);
    hero.append(nameHeading);
    hero.append(el("p", "profile-handle no-owner-badge", "@" + creator.handle));
    if (creator.is_admin) hero.append(el("span", "admin-role-tag admin-role-tag-premium", "✦ ADMIN"));
    if (creator.is_verified) hero.append(el("span", "verified-creator-tag", "✓ VERIFIED CREATOR"));
    if (creator.bio) hero.append(el("p", "profile-bio", creator.bio));
    hero.append(el("p", "admin-muted", "Member since " + new Date(creator.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })));
    const section = el("section", "profile-mods");
    const toolbar = el("div", "admin-toolbar");
    toolbar.append(el("h2", "", "PUBLISHED MODPACKS"));
    section.append(toolbar);
    const { data: packs, error: packError } = await supabase.from("modpacks")
      .select("id,title,slug,game_title,game_version,dlc,summary,description,cover_image_url,published_at")
      .eq("creator_profile_id", creator.id).eq("status", "published")
      .order("published_at", { ascending: false });
    toolbar.append(el("span", "section-count", packError ? "" : (packs.length + (packs.length === 1 ? " MODPACK" : " MODPACKS"))));
    if (packError) section.append(el("p", "admin-muted", "Could not load modpacks: " + packError.message));
    else if (!packs.length) section.append(el("div", "empty-state", "No published modpacks yet."));
    else {
      // One query for every pack's load order.
      const { data: allEntries } = await supabase.from("modpack_entries")
        .select("modpack_id,position,title,entry_type,source_url,group_name")
        .in("modpack_id", packs.map(pack => pack.id)).order("position");
      const list = el("div", "profile-pack-list");
      for (const pack of packs) {
        const entries = (allEntries || []).filter(entry => entry.modpack_id === pack.id);
        const packUrl = "./?pack=" + encodeURIComponent(pack.slug || "");
        const card = el("article", "profile-pack-card");
        const coverLink = el("a", "profile-pack-cover");
        coverLink.href = packUrl; coverLink.tabIndex = -1; coverLink.setAttribute("aria-hidden", "true");
        const cover = el("img", "");
        const own = safeCover(pack.cover_image_url); setArt(cover, own ? { src: own } : artFor(pack.game_title).tile); cover.alt = ""; cover.loading = "lazy";
        coverLink.append(cover);
        const body = el("div", "profile-pack-body");
        body.append(el("p", "section-kicker", "PUBLISHED MODPACK"));
        const packHeading = el("h3", "", "");
        const packLink = el("a", "", pack.title);
        packLink.href = packUrl;
        packHeading.append(packLink);
        body.append(packHeading);
        const tags = el("div", "banner-tags profile-pack-tags");
        [pack.game_version ? "VERSION " + pack.game_version : null, ...(pack.dlc || []), entries.length + (entries.length === 1 ? " ENTRY" : " ENTRIES")]
          .filter(Boolean).forEach(label => tags.append(el("span", "", label)));
        body.append(el("p", "profile-pack-game", pack.game_title));
        body.append(tags);
        if (pack.summary) body.append(el("p", "profile-pack-summary", pack.summary));
        if (pack.description) {
          const about = document.createElement("details"); about.className = "guide-fold";
          about.append(el("summary", "", "ABOUT THIS BUILD"), el("p", "pack-long-copy", pack.description));
          body.append(about);
        }
        const details = document.createElement("details"); details.className = "guide-fold";
        const order = document.createElement("ol"); order.className = "admin-pack-entry-list";
        for (const entry of entries) {
          const item = document.createElement("li");
          item.textContent = String(entry.position).padStart(2, "0") + ". " + entry.title + " · " + entry.group_name;
          const sourceUrl = safeLink(entry.source_url);
          if (sourceUrl) {
            const link = el("a", "", " OPEN ORIGINAL PAGE ↗");
            link.href = sourceUrl; link.target = "_blank"; link.rel = "noopener noreferrer"; item.append(link);
          }
          order.append(item);
        }
        details.append(el("summary", "", "VIEW LOAD ORDER (" + entries.length + ")"), order);
        body.append(details);
        const open = el("a", "red-button profile-pack-open", "OPEN PACK ↗");
        open.href = packUrl;
        body.append(open);
        card.append(coverLink, body);
        list.append(card);
      }
      section.append(list);
    }
    root.replaceChildren(hero, section);
  }
}