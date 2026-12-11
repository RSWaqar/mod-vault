import { createOfficialBadge, startOwnerMentionBadges } from "./verified-badge.js";

import { supabase } from "./supabase-client.js";

startOwnerMentionBadges(supabase);
const root = document.getElementById("profileContent");
const handle = new URLSearchParams(location.search).get("handle");
const el = (tag, cls, value) => { const item = document.createElement(tag); if (cls) item.className = cls; if (value !== undefined) item.textContent = value; return item; };
function fail(message) { root.replaceChildren(el("p", "admin-muted", message)); }
if (!handle) fail("No creator handle was provided.");
else {
  const { data: creator, error } = await supabase.from("author_directory")
    .select("id,handle,display_name,bio,is_admin,is_verified,is_owner,created_at")
    .eq("handle", handle).maybeSingle();
  if (error) fail("Could not load this creator profile: " + error.message);
  else if (!creator) fail("This creator profile does not exist or is private.");
  else {
    const hero = el("section", "profile-hero");
    hero.append(el("p", "section-kicker", "MOD VAULT / PACK CREATOR"));
    const nameHeading = el("h1", "", creator.display_name);
    if (creator.is_owner) nameHeading.append(createOfficialBadge(creator));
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
      .select("id,title,game_title,game_version,dlc,summary,description,compatibility_notes,installation_guide,published_at")
      .eq("creator_profile_id", creator.id).eq("status", "published")
      .order("published_at", { ascending: false });
    if (packError) section.append(el("p", "admin-muted", "Could not load modpacks: " + packError.message));
    else if (!packs.length) section.append(el("div", "empty-state", "No published modpacks yet."));
    else {
      const list = el("div", "submission-list");
      for (const pack of packs) {
        const card = el("article", "submission-card");
        card.append(el("div", "submission-status", "PUBLISHED MODPACK"));
        card.append(el("h3", "", pack.title));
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
          if (entry.source_url) {
            const link = el("a", "", " OPEN ORIGINAL PAGE ↗");
            link.href = entry.source_url; link.target = "_blank"; link.rel = "noopener noreferrer"; item.append(link);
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