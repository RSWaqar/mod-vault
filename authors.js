import { createOfficialBadge, startOwnerMentionBadges } from "./verified-badge.js";

import { supabase } from "./supabase-client.js";

startOwnerMentionBadges(supabase);
const root = document.getElementById("authorDirectory");
const { data: creators, error } = await supabase.from("author_directory")
  .select("id,handle,display_name,bio,avatar_url,is_admin,is_verified,is_owner,created_at").order("display_name");
root.replaceChildren();
if (error) {
  const p = document.createElement("p"); p.className = "admin-muted";
  p.textContent = "Could not load pack creators: " + error.message; root.append(p);
} else if (!creators.length) {
  const p = document.createElement("div"); p.className = "empty-state";
  p.textContent = "No public creator profiles yet."; root.append(p);
} else {
  const { data: packs } = await supabase.from("modpacks")
    .select("creator_profile_id").eq("status", "published");
  const counts = new Map();
  for (const pack of packs || []) counts.set(pack.creator_profile_id, (counts.get(pack.creator_profile_id) || 0) + 1);
  for (const creator of creators) {
    const card = document.createElement("article"); card.className = "submission-card author-card";
    const handle = document.createElement("div"); handle.className = "submission-status"; handle.textContent = "@" + creator.handle;
    const heading = document.createElement("h3");
    const link = document.createElement("a"); link.href = "profile.html?handle=" + encodeURIComponent(creator.handle);
    link.textContent = creator.display_name; heading.append(link);
    if (creator.is_owner) heading.append(createOfficialBadge(creator));
    const bio = document.createElement("p"); bio.textContent = creator.bio || "MOD VAULT pack creator.";
    const count = document.createElement("div"); count.className = "submission-meta";
    count.textContent = (counts.get(creator.id) || 0) + " PUBLISHED MODPACK(S)";
    card.append(handle, heading);
    if (creator.is_admin) {
      const badge = document.createElement("span"); badge.className = "admin-role-tag admin-role-tag-premium";
      badge.textContent = "✦ ADMIN"; card.append(badge);
    }
    if (creator.is_verified) {
      const verified = document.createElement("span"); verified.className = "verified-creator-tag";
      verified.textContent = "✓ VERIFIED CREATOR"; card.append(verified);
    }
    card.append(bio, count); root.append(card);
  }
}