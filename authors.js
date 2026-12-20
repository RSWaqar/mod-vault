import { createOfficialBadge, startOwnerMentionBadges } from "./verified-badge.js";

import { supabase } from "./supabase-client.js";

startOwnerMentionBadges(supabase);
// Profile pictures must be https images.
function safeImage(value) {
  try { const url = new URL(String(value || "")); return url.protocol === "https:" ? url.href : ""; } catch { return ""; }
}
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
    const profileUrl = "profile.html?handle=" + encodeURIComponent(creator.handle);
    const card = document.createElement("article"); card.className = "creator-card";
    const avatar = document.createElement("a"); avatar.className = "creator-avatar"; avatar.href = profileUrl;
    avatar.setAttribute("aria-hidden", "true"); avatar.tabIndex = -1;
    const avatarUrl = safeImage(creator.avatar_url);
    if (avatarUrl) { const img = document.createElement("img"); img.src = avatarUrl; img.alt = ""; img.loading = "lazy"; avatar.append(img); }
    else avatar.textContent = (creator.display_name || creator.handle || "?").trim().charAt(0).toUpperCase();
    const body = document.createElement("div"); body.className = "creator-card-body";
    const heading = document.createElement("h3");
    const link = document.createElement("a"); link.href = profileUrl; link.textContent = creator.display_name;
    heading.append(link);
    if (creator.is_owner) heading.append(createOfficialBadge(creator));
    // The badge sits next to the name, so the @handle line stays plain.
    const handle = document.createElement("p"); handle.className = "creator-handle no-owner-badge"; handle.textContent = "@" + creator.handle;
    const tags = document.createElement("div"); tags.className = "creator-tags";
    if (creator.is_admin) { const badge = document.createElement("span"); badge.className = "admin-role-tag admin-role-tag-premium"; badge.textContent = "✦ ADMIN"; tags.append(badge); }
    if (creator.is_verified) { const verified = document.createElement("span"); verified.className = "verified-creator-tag"; verified.textContent = "✓ VERIFIED CREATOR"; tags.append(verified); }
    const bio = document.createElement("p"); bio.className = "creator-bio"; bio.textContent = creator.bio || "MOD VAULT pack creator.";
    const foot = document.createElement("div"); foot.className = "creator-card-foot";
    const total = counts.get(creator.id) || 0;
    const count = document.createElement("span"); count.className = "creator-count";
    count.textContent = total + (total === 1 ? " PUBLISHED MODPACK" : " PUBLISHED MODPACKS");
    const open = document.createElement("a"); open.className = "creator-open"; open.href = profileUrl; open.textContent = "VIEW PROFILE ↗";
    foot.append(count, open);
    body.append(heading, handle);
    if (tags.childElementCount) body.append(tags);
    body.append(bio, foot);
    card.append(avatar, body); root.append(card);
  }
}
