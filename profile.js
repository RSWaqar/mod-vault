import { appendOfficialBadge, startOwnerMentionBadges } from "./verified-badge.js";

import { supabase } from "./supabase-client.js";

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
    hero.append(el("p", "profile-handle", "@" + creator.handle));
    if (creator.is_admin) hero.append(el("span", "admin-role-tag admin-role-tag-premium", "✦ ADMIN"));
    if (creator.is_verified) hero.append(el("span", "verified-creator-tag", "✓ VERIFIED CREATOR"));
    if (creator.bio) hero.append(el("p", "profile-bio", creator.bio));
    hero.append(el("p", "admin-muted", "Member since " + new Date(creator.created_at).toLocaleDateString()));
    const section = el("section", "profile-mods");
    const toolbar = el("div", "admin-toolbar");
    toolbar.append(el("h2", "", "PUBLISHED MODPACKS"));
    section.append(toolbar);
    const { data: packs, error: packError } = await supabase.from("modpacks")
      .select("id,title,slug,game_title,game_version,dlc,summary,description,compatibility_notes,installation_guide,published_at")
      .eq("creator_profile_id", creator.id).eq("status", "published")
      .order("published_at", { ascending: false });
    if (packError) section.append(el("p", "admin-muted", "Could not load modpacks: " + packError.message));
    else if (!packs.length) section.append(el("div", "empty-state", "No published modpacks yet."));
    else {
      const list = el("div", "submission-list");
      for (const pack of packs) {
        const card = el("article", "submission-card");
        card.append(el("div", "submission-status", "PUBLISHED MODPACK"));
        const packHeading = el("h3", "", "");
        const packLink = el("a", "", pack.title);
        packLink.href = "./packs/" + encodeURIComponent(pack.slug || "") + "/";
        packHeading.append(packLink);
        card.append(packHeading);
        card.append(el("div", "submission-meta", pack.game_title + " · v" + pack.game_version + (pack.dlc?.length ? " · " + pack.dlc.join(", ") : "")));
        if (pack.summary) card.append(el("p", "", pack.summary));
        if (pack.description) card.append(el("p", "", pack.description));
        const { data: entries } = await supabase.from("modpack_entries")
          .select("position,title,entry_type,source_url,group_name,install_note,compatibility_note")
          .eq("modpack_id", pack.id).order("position");
        const details = document.createElement("details");
        const summary = el("summary", "", "VIEW LOAD ORDER (" + (entries?.length || 0) + ")");
        const order = document.createElement("ol"); order.className = "admin-pack-entry-list";
        for (const entry of entries || []) {
          const item = document.createElement("li");
          item.textContent = String(entry.position).padStart(2, "0") + ". " + entry.title + " · " + entry.group_name;
          const sourceUrl = safeLink(entry.source_url);
          if (sourceUrl) {
            const link = el("a", "", " OPEN ORIGINAL PAGE ↗");
            link.href = sourceUrl; link.target = "_blank"; link.rel = "noopener noreferrer"; item.append(link);
          }
          order.append(item);
        }
        details.append(summary, order); card.append(details); list.append(card);
      }
      section.append(list);
    }
    root.replaceChildren(hero, section);
  }
}