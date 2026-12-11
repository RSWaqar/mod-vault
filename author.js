import { supabase } from "./supabase-client.js";
import { appendOfficialBadge, startOwnerMentionBadges } from "./verified-badge.js";

startOwnerMentionBadges(supabase);
const $ = id => document.getElementById(id);
let registerMode = false, currentUser = null, currentProfile = null, packs = [];

const say = (id, message) => { $(id).textContent = message || ""; };
const node = (tag, cls, value) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (value !== undefined) el.textContent = value;
  return el;
};
function authMode() {
  $("authTitle").textContent = registerMode ? "CREATE ACCOUNT" : "SIGN IN";
  $("authSubmit").textContent = registerMode ? "REGISTER" : "SIGN IN";
  $("toggleAuth").textContent = registerMode ? "Already registered? Sign in" : "Need an account? Register";
  $("password").autocomplete = registerMode ? "new-password" : "current-password";
}
function showLogin(message = "") {
  $("creatorArea").classList.add("hidden");
  $("authPanel").classList.remove("hidden");
  currentUser = null;
  currentProfile = null;
  say("authMessage", message);
}
function slugify(value) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 90);
}
function parseNexusUrl(raw) {
  const url = new URL(raw);
  if (url.protocol !== "https:" || !/(^|\.)nexusmods\.com$/i.test(url.hostname)) {
    throw new Error("Use an original HTTPS Nexus Mods page.");
  }
  const match = url.pathname.match(/^\/games\/([^/]+)\/mods\/(\d+)/i)
    || url.pathname.match(/^\/([^/]+)\/mods\/(\d+)/i);
  if (!match) throw new Error("That link does not look like a Nexus mod page with a game domain and mod ID.");
  return { domain: match[1], id: Number(match[2]), url: url.href.split("?")[0] };
}
async function showWorkspace() {
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) { showLogin(); return; }
  const { data: profile, error } = await supabase.from("author_profiles")
    .select("id,handle,display_name,bio,is_admin,is_verified,is_owner").eq("user_id", user.id).maybeSingle();
  if (error) throw error;
  currentUser = user;
  currentProfile = profile;
  $("authPanel").classList.add("hidden");
  $("creatorArea").classList.remove("hidden");
  if (!profile) {
    $("profileSetup").classList.remove("hidden");
    $("workspace").classList.add("hidden");
    return;
  }
  $("profileSetup").classList.add("hidden");
  $("workspace").classList.remove("hidden");
  $("welcomeTitle").textContent = "WELCOME, " + profile.display_name.toUpperCase();
  $("profileName").textContent = profile.display_name;
  appendOfficialBadge($("profileName"), profile);
  $("profileHandle").textContent = "@" + profile.handle;
  $("profileRole").hidden = !profile.is_admin;
  $("profileRole").textContent = profile.is_admin ? "✦ ADMIN" : (profile.is_verified ? "✓ VERIFIED CREATOR" : "CREATOR · VERIFICATION REQUIRED");
  $("profileRole").classList.toggle("verified-creator-tag", !!profile.is_verified && !profile.is_admin);
  $("profilePublicLink").href = "profile.html?handle=" + encodeURIComponent(profile.handle);
  await loadPacks();
}
async function loadPacks() {
  if (!currentProfile) return;
  const { data, error } = await supabase.from("modpacks")
    .select("id,title,slug,game_title,game_version,status,updated_at")
    .eq("creator_profile_id", currentProfile.id)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  packs = data || [];
  const select = $("entryPack");
  const selected = select.value;
  select.replaceChildren(new Option("SELECT A PACK", ""));
  packs.filter(pack => ["draft", "pending", "rejected"].includes(pack.status))
    .forEach(pack => select.add(new Option(pack.title + " · " + pack.status.toUpperCase(), pack.id)));
  if (packs.some(pack => pack.id === selected)) select.value = selected;
  renderPacks();
  if (!currentProfile.is_verified && !currentProfile.is_admin) say("packMessage", "Your creator profile is awaiting verification. You can prepare drafts, but you cannot submit them for review yet.");
  await loadEntries();
}
function renderPacks() {
  const root = $("myPacks");
  root.replaceChildren();
  if (!packs.length) {
    root.append(node("p", "admin-muted", "You have not created a modpack yet."));
    return;
  }
  for (const pack of packs) {
    const card = node("article", "submission-card studio-pack-card");
    card.append(node("div", "submission-status", pack.status.toUpperCase()));
    card.append(node("h3", "", pack.title));
    card.append(node("div", "submission-meta", pack.game_title + " · v" + pack.game_version + " · Updated " + new Date(pack.updated_at).toLocaleString()));
    const actions = node("div", "review-actions");
    const choose = node("button", "", "EDIT LOAD ORDER");
    choose.type = "button";
    choose.addEventListener("click", () => { $("entryPack").value = pack.id; loadEntries(); $("entryForm").scrollIntoView({ behavior: "smooth", block: "start" }); });
    actions.append(choose);
    if (["draft", "rejected"].includes(pack.status) && (currentProfile.is_verified || currentProfile.is_admin)) {
      const submit = node("button", "", "SUBMIT FOR REVIEW");
      submit.type = "button";
      submit.addEventListener("click", async () => {
        submit.disabled = true;
        try {
          const { error } = await supabase.from("modpacks").update({ status: "pending" }).eq("id", pack.id);
          if (error) throw error;
          say("packMessage", "Modpack submitted for admin review.");
          await loadPacks();
        } catch (e) { say("packMessage", e.message || "Could not submit pack."); submit.disabled = false; }
      });
      actions.append(submit);
    }
    card.append(actions);
    root.append(card);
  }
}
async function loadEntries() {
  const packId = $("entryPack").value;
  const root = $("entryList");
  root.replaceChildren();
  if (!packId) { root.append(node("p", "admin-muted", "Select a pack to view its entries.")); return; }
  const { data, error } = await supabase.from("modpack_entries").select("*")
    .eq("modpack_id", packId).order("position", { ascending: true });
  if (error) { root.append(node("p", "admin-muted", error.message)); return; }
  if (!data.length) { root.append(node("p", "admin-muted", "No load-order entries yet.")); return; }
  data.forEach((entry, index) => {
    const card = node("article", "submission-card studio-entry");
    card.append(node("div", "submission-status", String(entry.position).padStart(2, "0") + " · " + entry.group_name));
    card.append(node("h3", "", entry.title));
    card.append(node("div", "submission-meta", entry.entry_type === "official_module" ? "OFFICIAL MODULE" : "NEXUS MOD · ID " + entry.nexus_mod_id));
    if (entry.install_note) card.append(node("p", "", "Install: " + entry.install_note));
    if (entry.compatibility_note) card.append(node("p", "", "Compatibility: " + entry.compatibility_note));
    const actions = node("div", "review-actions");
    for (const [label, delta] of [["↑", -1], ["↓", 1]]) {
      const move = node("button", "", label);
      move.type = "button";
      move.disabled = index + delta < 0 || index + delta >= data.length;
      move.addEventListener("click", async () => {
        move.disabled = true;
        try {
          const other = data[index + delta];
          const temporary = data.length + 1000;
          const a = await supabase.from("modpack_entries").update({ position: temporary }).eq("id", entry.id);
          if (a.error) throw a.error;
          const b = await supabase.from("modpack_entries").update({ position: entry.position }).eq("id", other.id);
          if (b.error) throw b.error;
          const c = await supabase.from("modpack_entries").update({ position: other.position }).eq("id", entry.id);
          if (c.error) throw c.error;
          await loadEntries();
        } catch (e) { say("entryMessage", e.message || "Could not reorder entries."); move.disabled = false; }
      });
      actions.append(move);
    }
    const remove = node("button", "", "REMOVE");
    remove.type = "button";
    remove.addEventListener("click", async () => {
      if (!confirm("Remove this entry from the load order?")) return;
      remove.disabled = true;
      const { error } = await supabase.from("modpack_entries").delete().eq("id", entry.id);
      if (error) { say("entryMessage", error.message); remove.disabled = false; return; }
      const { data: remaining, error: readError } = await supabase.from("modpack_entries")
        .select("id,position").eq("modpack_id", packId).order("position");
      if (!readError) {
        for (let i = 0; i < remaining.length; i++) {
          await supabase.from("modpack_entries").update({ position: 2000 + i }).eq("id", remaining[i].id);
        }
        for (let i = 0; i < remaining.length; i++) {
          await supabase.from("modpack_entries").update({ position: i + 1 }).eq("id", remaining[i].id);
        }
      }
      await loadEntries();
    });
    actions.append(remove);
    card.append(actions);
    root.append(card);
  });
}
$("toggleAuth").addEventListener("click", () => { registerMode = !registerMode; authMode(); say("authMessage", ""); });
$("authForm").addEventListener("submit", async event => {
  event.preventDefault();
  const button = $("authSubmit");
  button.disabled = true;
  try {
    const email = $("email").value.trim(), password = $("password").value;
    if (registerMode) {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
      if (error) throw error;
      if (!data.session) { say("authMessage", "Account created. Confirm your email, then sign in."); return; }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
    await showWorkspace();
  } catch (e) { say("authMessage", e.message || "Sign in failed."); }
  finally { button.disabled = false; }
});
$("profileForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!currentUser) return;
  const { error } = await supabase.from("author_profiles").insert({
    user_id: currentUser.id, handle: $("handle").value.trim(),
    display_name: $("displayName").value.trim(), bio: $("bio").value.trim(), is_public: true
  });
  if (error) { say("profileMessage", error.message); return; }
  await showWorkspace();
});
$("packForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!currentProfile) return;
  const button = $("packForm").querySelector("button");
  button.disabled = true;
  say("packMessage", "Saving modpack draft...");
  try {
    const title = $("packTitle").value.trim();
    const { data, error } = await supabase.from("modpacks").insert({
      creator_profile_id: currentProfile.id,
      title,
      slug: slugify(title) + "-" + Math.random().toString(36).slice(2, 7),
      game_title: $("gameTitle").value.trim(),
      game_domain: $("gameDomain").value.trim() || null,
      game_version: $("gameVersion").value.trim(),
      dlc: $("dlc").value.split(",").map(x => x.trim()).filter(Boolean),
      summary: $("packSummary").value.trim(),
      description: $("packDescription").value.trim(),
      compatibility_notes: $("compatibility").value.trim(),
      installation_guide: $("installation").value.trim(),
      troubleshooting: $("troubleshooting").value.trim(),
      status: "draft"
    }).select().single();
    if (error) throw error;
    $("packForm").reset();
    $("gameTitle").value = "Mount & Blade II: Bannerlord";
    $("entryPack").value = data.id;
    say("packMessage", "Draft saved. You can now add mods to its load order.");
    await loadPacks();
    $("entryPack").value = data.id;
    await loadEntries();
  } catch (e) { say("packMessage", e.message || "Could not save draft."); }
  finally { button.disabled = false; }
});
$("entryPack").addEventListener("change", loadEntries);
$("entryForm").addEventListener("submit", async event => {
  event.preventDefault();
  const packId = $("entryPack").value;
  if (!packId) { say("entryMessage", "Create or select a pack first."); return; }
  const button = $("entryForm").querySelector("button");
  button.disabled = true;
  try {
    const rawUrl = $("entryUrl").value.trim();
    let parsed = null;
    if (rawUrl) parsed = parseNexusUrl(rawUrl);
    const { data: existing, error: readError } = await supabase.from("modpack_entries")
      .select("position").eq("modpack_id", packId).order("position", { ascending: false }).limit(1);
    if (readError) throw readError;
    const position = (existing?.[0]?.position || 0) + 1;
    const { error } = await supabase.from("modpack_entries").insert({
      modpack_id: packId,
      position,
      entry_type: parsed ? "nexus_mod" : "official_module",
      title: $("entryTitle").value.trim(),
      nexus_game_domain: parsed?.domain || null,
      nexus_mod_id: parsed?.id || null,
      source_url: parsed?.url || null,
      group_name: $("entryGroup").value.trim() || "General",
      install_note: $("entryInstall").value.trim(),
      compatibility_note: $("entryCompatibility").value.trim(),
      optional: $("entryOptional").checked
    });
    if (error) throw error;
    $("entryForm").reset();
    $("entryPack").value = packId;
    $("entryGroup").value = "General";
    say("entryMessage", "Added to the load order. Use the arrows to reorder it.");
    await loadEntries();
  } catch (e) { say("entryMessage", e.message || "Could not add entry."); }
  finally { button.disabled = false; }
});
$("refreshPacks").addEventListener("click", () => loadPacks().catch(e => say("packMessage", e.message)));
$("refreshEntries").addEventListener("click", () => loadEntries().catch(e => say("entryMessage", e.message)));
$("signOut").addEventListener("click", async () => { await supabase.auth.signOut(); $("authForm").reset(); showLogin("Signed out."); });
supabase.auth.onAuthStateChange((event, session) => { if (event === "SIGNED_OUT" || !session) showLogin(); });
try { await showWorkspace(); } catch (e) { showLogin(e.message || "Could not load your workspace."); }
authMode();
