import { supabase } from "./supabase-client.js";
import { appendOfficialBadge, startOwnerMentionBadges } from "./verified-badge.js";
import { parseNexusUrl, parseWebUrl, parseAuthorUrl, checkSameGame, uploadCover, removeOldCover, formatDate, plural } from "./studio-shared.js?v=rdr2-2026-12-20";
import { artFor, setArt } from "./game-art.js";

startOwnerMentionBadges(supabase);
const $ = id => document.getElementById(id);
let registerMode = false, currentUser = null, currentProfile = null, packs = [], currentEntries = [];
let editingPack = null, editingEntry = null, removeCoverRequested = false;

const say = (id, message) => { $(id).textContent = message || ""; };
const node = (tag, cls, value) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (value !== undefined) el.textContent = value;
  return el;
};
const button = (label, cls = "") => { const b = node("button", cls, label); b.type = "button"; return b; };
const canSubmit = () => !!(currentProfile?.is_verified || currentProfile?.is_admin);
const editableStatuses = ["draft", "pending", "rejected"];
const coverFolder = () => "pack-covers/" + currentUser.id;

// ---------- Sign in, register, password reset ----------
function authMode() {
  $("authTitle").textContent = registerMode ? "CREATE ACCOUNT" : "SIGN IN";
  $("authSubmit").textContent = registerMode ? "REGISTER" : "SIGN IN";
  $("toggleAuth").textContent = registerMode ? "Already registered? Sign in" : "Need an account? Register";
  $("forgotPassword").hidden = registerMode;
  $("password").autocomplete = registerMode ? "new-password" : "current-password";
}
function showOnly(panel) {
  for (const id of ["authPanel", "resetPanel", "creatorArea"]) $(id).classList.toggle("hidden", id !== panel);
}
function showLogin(message = "") {
  showOnly("authPanel");
  currentUser = null;
  currentProfile = null;
  say("authMessage", message);
}
function slugify(value) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 90);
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
  showOnly("creatorArea");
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
  $("profileRole").hidden = !(profile.is_admin || profile.is_verified);
  $("profileRole").textContent = profile.is_admin ? "✦ ADMIN" : "✓ VERIFIED CREATOR";
  $("profileRole").classList.toggle("verified-creator-tag", !!profile.is_verified && !profile.is_admin);
  $("verifyHint").hidden = canSubmit();
  $("profilePublicLink").href = "profile.html?handle=" + encodeURIComponent(profile.handle);
  await loadPacks();
}

// ---------- Your modpacks ----------
async function loadPacks() {
  if (!currentProfile) return;
  const { data, error } = await supabase.from("modpacks")
    .select("id,title,slug,game_title,game_domain,game_version,dlc,summary,description,compatibility_notes,installation_guide,troubleshooting,cover_image_url,status,reviewer_note,updated_at,modpack_entries(count)")
    .eq("creator_profile_id", currentProfile.id)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  packs = (data || []).map(pack => ({ ...pack, entryCount: pack.modpack_entries?.[0]?.count || 0 }));
  const select = $("entryPack");
  const selected = select.value;
  select.replaceChildren(new Option("SELECT A PACK", ""));
  packs.filter(pack => editableStatuses.includes(pack.status))
    .forEach(pack => select.add(new Option(pack.title + " · " + pack.status.toUpperCase(), pack.id)));
  if (packs.some(pack => pack.id === selected && editableStatuses.includes(pack.status))) select.value = selected;
  else if (!select.value) {
    const firstEditable = packs.find(pack => editableStatuses.includes(pack.status));
    if (firstEditable) select.value = firstEditable.id;
  }
  renderPacks();
  await loadEntries();
}

function statusLabel(status) {
  return { draft: "DRAFT", pending: "WAITING FOR REVIEW", published: "PUBLISHED", rejected: "SENT BACK", archived: "ARCHIVED" }[status] || status.toUpperCase();
}

function renderPacks() {
  const root = $("myPacks");
  root.replaceChildren();
  if (!packs.length) {
    root.append(node("p", "admin-muted", "You have not created a modpack yet. Fill in the pack details below to start one."));
    return;
  }
  for (const pack of packs) {
    const card = node("article", "submission-card studio-pack-card status-" + pack.status);
    const cover = node("img", "studio-pack-cover");
    setArt(cover, pack.cover_image_url ? { src: pack.cover_image_url } : artFor(pack.game_title).tile);
    cover.alt = "";
    cover.loading = "lazy";
    card.append(cover);
    const body = node("div", "studio-pack-body");
    body.append(node("div", "submission-status", statusLabel(pack.status)));
    body.append(node("h3", "", pack.title));
    body.append(node("div", "submission-meta", pack.game_title + " · v" + pack.game_version + " · " + plural(pack.entryCount, "entry", "entries") + " · Updated " + formatDate(pack.updated_at)));
    if (pack.reviewer_note && ["rejected", "pending", "draft"].includes(pack.status)) {
      const note = node("div", "review-feedback");
      note.append(node("strong", "", pack.status === "rejected" ? "WHY IT WAS SENT BACK" : "NOTE FROM THE ADMIN"));
      note.append(node("p", "", pack.reviewer_note));
      body.append(note);
    } else if (pack.status === "rejected") {
      body.append(node("p", "admin-muted", "An admin sent this pack back without a note. Check the details and load order, then send it again."));
    } else if (pack.status === "pending") {
      body.append(node("p", "admin-muted", "An admin will review this pack. You can still make changes while you wait."));
    } else if (pack.status === "published") {
      body.append(node("p", "admin-muted", "Published packs are locked. Ask an admin if something needs changing."));
    }
    const actions = node("div", "review-actions");
    if (editableStatuses.includes(pack.status)) {
      const edit = button("EDIT DETAILS");
      edit.addEventListener("click", () => startPackEdit(pack));
      const order = button("EDIT LOAD ORDER");
      order.addEventListener("click", () => { $("entryPack").value = pack.id; cancelEntryEdit(); loadEntries(); $("entryPanel").scrollIntoView({ behavior: "smooth", block: "start" }); });
      actions.append(edit, order);
    }
    if (pack.status === "published") {
      const view = node("a", "button-link", "VIEW PACK ↗");
      view.href = "./?pack=" + encodeURIComponent(pack.slug);
      actions.append(view);
    }
    if (["draft", "rejected"].includes(pack.status) && canSubmit()) {
      const submit = button("SEND FOR REVIEW", "primary-action");
      if (!pack.entryCount) {
        submit.disabled = true;
        submit.title = "Add at least one mod to the load order first.";
      }
      submit.addEventListener("click", () => submitPack(pack, submit));
      actions.append(submit);
      if (!pack.entryCount) body.append(node("p", "admin-muted", "Add at least one mod before sending this pack for review."));
    }
    if (["draft", "rejected"].includes(pack.status)) {
      const del = button("DELETE", "danger-action");
      del.addEventListener("click", () => deletePack(pack, del));
      actions.append(del);
    }
    body.append(actions);
    card.append(body);
    root.append(card);
  }
}

async function submitPack(pack, submit) {
  if (!pack.entryCount) { say("libraryMessage", "Add at least one mod before sending this pack for review."); return; }
  if (!confirm("Send \"" + pack.title + "\" to the admins for review?")) return;
  submit.disabled = true;
  try {
    const { error } = await supabase.from("modpacks").update({ status: "pending" }).eq("id", pack.id);
    if (error) throw error;
    say("libraryMessage", "\"" + pack.title + "\" was sent for review.");
    await loadPacks();
  } catch (e) { say("libraryMessage", e.message || "Could not send the pack."); submit.disabled = false; }
}

async function deletePack(pack, del) {
  if (!confirm("Delete \"" + pack.title + "\" and its whole load order? This cannot be undone.")) return;
  del.disabled = true;
  try {
    const { error } = await supabase.from("modpacks").delete().eq("id", pack.id);
    if (error) throw error;
    if (pack.cover_image_url) await removeOldCover(supabase, pack.cover_image_url, coverFolder());
    if (editingPack?.id === pack.id) resetPackForm();
    say("libraryMessage", "\"" + pack.title + "\" was deleted.");
    await loadPacks();
  } catch (e) { say("libraryMessage", e.message || "Could not delete the pack."); del.disabled = false; }
}

// ---------- Pack details form (create or edit) ----------
function setCoverPreview(url) {
  $("packCoverPreview").hidden = !url;
  if (url) $("packCoverPreview").src = url;
  $("removeCover").hidden = !url;
}
function resetPackForm() {
  editingPack = null;
  removeCoverRequested = false;
  $("packForm").reset();
  $("editingPackId").value = "";
  $("gameTitle").value = "Mount & Blade II: Bannerlord";
  $("gameDomain").value = "mountandblade2bannerlord";
  $("packHeading").textContent = "CREATE A MODPACK";
  $("packSubmit").textContent = "SAVE NEW PACK DRAFT";
  $("cancelPackEdit").hidden = true;
  setCoverPreview(null);
}
function startPackEdit(pack) {
  resetPackForm();
  editingPack = pack;
  $("editingPackId").value = pack.id;
  $("packTitle").value = pack.title || "";
  $("gameTitle").value = pack.game_title || "";
  $("gameDomain").value = pack.game_domain || "";
  $("gameVersion").value = pack.game_version || "";
  $("dlc").value = (pack.dlc || []).join(", ");
  $("packSummary").value = pack.summary || "";
  $("packDescription").value = pack.description || "";
  $("compatibility").value = pack.compatibility_notes || "";
  $("installation").value = pack.installation_guide || "";
  $("troubleshooting").value = pack.troubleshooting || "";
  setCoverPreview(pack.cover_image_url);
  $("packHeading").textContent = "EDIT " + pack.title.toUpperCase();
  $("packSubmit").textContent = "SAVE CHANGES";
  $("cancelPackEdit").hidden = false;
  say("packMessage", "");
  $("packPanel").scrollIntoView({ behavior: "smooth", block: "start" });
}

function packFields() {
  return {
    title: $("packTitle").value.trim(),
    game_title: $("gameTitle").value.trim(),
    game_domain: $("gameDomain").value.trim().toLowerCase() || null,
    game_version: $("gameVersion").value.trim(),
    dlc: $("dlc").value.split(",").map(x => x.trim()).filter(Boolean),
    summary: $("packSummary").value.trim(),
    description: $("packDescription").value.trim(),
    compatibility_notes: $("compatibility").value.trim(),
    installation_guide: $("installation").value.trim(),
    troubleshooting: $("troubleshooting").value.trim()
  };
}

$("packCover").addEventListener("change", () => {
  const file = $("packCover").files[0];
  if (!file) return;
  removeCoverRequested = false;
  setCoverPreview(URL.createObjectURL(file));
});
$("removeCover").addEventListener("click", () => {
  $("packCover").value = "";
  removeCoverRequested = true;
  setCoverPreview(null);
});
$("cancelPackEdit").addEventListener("click", () => { resetPackForm(); say("packMessage", ""); });
$("newPackButton").addEventListener("click", () => { resetPackForm(); say("packMessage", ""); $("packPanel").scrollIntoView({ behavior: "smooth", block: "start" }); $("packTitle").focus(); });

$("packForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!currentProfile) return;
  const submit = $("packSubmit");
  submit.disabled = true;
  say("packMessage", editingPack ? "Saving changes..." : "Saving modpack draft...");
  try {
    const fields = packFields();
    const file = $("packCover").files[0];
    let packId, oldCover = null;
    if (editingPack) {
      packId = editingPack.id;
      oldCover = editingPack.cover_image_url;
      const { error } = await supabase.from("modpacks").update(fields).eq("id", packId);
      if (error) throw error;
    } else {
      const { data, error } = await supabase.from("modpacks").insert({
        ...fields,
        creator_profile_id: currentProfile.id,
        slug: slugify(fields.title) + "-" + Math.random().toString(36).slice(2, 7),
        status: "draft"
      }).select("id").single();
      if (error) throw error;
      packId = data.id;
    }
    if (file) {
      const url = await uploadCover(supabase, file, coverFolder());
      const { error } = await supabase.from("modpacks").update({ cover_image_url: url }).eq("id", packId);
      if (error) throw error;
      if (oldCover) await removeOldCover(supabase, oldCover, coverFolder());
    } else if (removeCoverRequested && oldCover) {
      const { error } = await supabase.from("modpacks").update({ cover_image_url: null }).eq("id", packId);
      if (error) throw error;
      await removeOldCover(supabase, oldCover, coverFolder());
    }
    const wasEditing = !!editingPack;
    resetPackForm();
    say("packMessage", wasEditing ? "Changes saved." : "Draft saved. Now add mods to its load order.");
    $("entryPack").value = packId;
    await loadPacks();
    $("entryPack").value = packId;
    await loadEntries();
  } catch (e) { say("packMessage", e.message || "Could not save the pack."); }
  finally { submit.disabled = false; }
});

// ---------- Load order ----------
function selectedPack() { return packs.find(pack => pack.id === $("entryPack").value) || null; }
function entryType() { return document.querySelector('input[name="entryType"]:checked').value; }
function setEntryType(type) {
  document.querySelector('input[name="entryType"][value="' + type + '"]').checked = true;
  const web = type === "manual_link";
  $("nexusFields").hidden = type === "official_module";
  $("authorProfileField").hidden = web;
  $("entryUrl").required = type !== "official_module";
  $("entryUrlLabel").textContent = web ? "PAGE ON ANOTHER WEBSITE (HTTPS)" : "ORIGINAL NEXUS MOD PAGE";
  $("entryUrl").placeholder = web ? "https://www.rdr2mods.com/downloads/..." : "https://www.nexusmods.com/mountandblade2bannerlord/mods/123";
  $("entryTitle").placeholder = type === "official_module" ? "Module name, e.g. Native" : web ? "Exact name as shown on that page" : "Exact name as shown on Nexus";
}
document.querySelectorAll('input[name="entryType"]').forEach(radio => radio.addEventListener("change", () => setEntryType(entryType())));

function cancelEntryEdit() {
  editingEntry = null;
  const packId = $("entryPack").value;
  $("entryForm").reset();
  $("entryPack").value = packId;
  $("editingEntryId").value = "";
  $("entryGroup").value = "General";
  setEntryType("nexus_mod");
  $("entryHeading").textContent = "BUILD THE LOAD ORDER";
  $("entrySubmit").textContent = "ADD TO LOAD ORDER";
  $("cancelEntryEdit").hidden = true;
}
function startEntryEdit(entry) {
  cancelEntryEdit();
  editingEntry = entry;
  $("editingEntryId").value = entry.id;
  setEntryType(["official_module", "manual_link"].includes(entry.entry_type) ? entry.entry_type : "nexus_mod");
  $("entryTitle").value = entry.title || "";
  $("entryUrl").value = entry.source_url || "";
  $("entryAuthor").value = entry.original_author || "";
  $("entryAuthorUrl").value = entry.original_author_url || "";
  $("entryGroup").value = entry.group_name || "General";
  $("entryInstall").value = entry.install_note || "";
  $("entryCompatibility").value = entry.compatibility_note || "";
  $("entryOptional").checked = !!entry.optional;
  $("entryHeading").textContent = "EDIT #" + String(entry.position).padStart(2, "0") + " · " + entry.title.toUpperCase();
  $("entrySubmit").textContent = "SAVE ENTRY";
  $("cancelEntryEdit").hidden = false;
  say("entryMessage", "");
  $("entryPanel").scrollIntoView({ behavior: "smooth", block: "start" });
}
// When the mod link changes during an edit, the old creator no longer applies.
$("entryUrl").addEventListener("input", () => {
  if (!editingEntry) return;
  if ($("entryUrl").value.trim() !== (editingEntry.source_url || "") && $("entryAuthor").value === (editingEntry.original_author || "") && $("entryAuthorUrl").value === (editingEntry.original_author_url || "")) {
    $("entryAuthor").value = "";
    $("entryAuthorUrl").value = "";
    say("entryMessage", "The mod link changed, so the original creator was cleared. Fill in the new mod's creator.");
  }
});
$("cancelEntryEdit").addEventListener("click", () => { cancelEntryEdit(); say("entryMessage", ""); });

async function loadEntries() {
  const packId = $("entryPack").value;
  const root = $("entryList");
  root.replaceChildren();
  currentEntries = [];
  if (!packId) { root.append(node("p", "admin-muted", "Select a pack to view its entries.")); return; }
  const { data, error } = await supabase.from("modpack_entries").select("*")
    .eq("modpack_id", packId).order("position", { ascending: true });
  if (error) { root.append(node("p", "admin-muted", error.message)); return; }
  currentEntries = data || [];
  if (!currentEntries.length) { root.append(node("p", "admin-muted", "No load-order entries yet. Add the first mod above.")); return; }
  currentEntries.forEach((entry, index) => {
    const card = node("article", "submission-card studio-entry");
    card.append(node("div", "submission-status", String(entry.position).padStart(2, "0") + " · " + entry.group_name));
    card.append(node("h3", "", entry.title));
    const meta = entry.entry_type === "official_module" ? "OFFICIAL MODULE" : (entry.entry_type === "manual_link" ? "OTHER WEBSITE" : "NEXUS MOD · ID " + entry.nexus_mod_id) + (entry.original_author ? " · by " + entry.original_author : " · creator missing");
    card.append(node("div", "submission-meta" + (entry.entry_type !== "official_module" && !entry.original_author ? " needs-attention" : ""), meta));
    if (entry.install_note) card.append(node("p", "", "Install: " + entry.install_note));
    if (entry.compatibility_note) card.append(node("p", "", "Compatibility: " + entry.compatibility_note));
    const actions = node("div", "review-actions");
    for (const [label, delta, name] of [["↑", -1, "up"], ["↓", 1, "down"]]) {
      const move = button(label);
      move.setAttribute("aria-label", "Move " + entry.title + " " + name);
      move.disabled = index + delta < 0 || index + delta >= currentEntries.length;
      move.addEventListener("click", () => moveEntry(index, delta, move));
      actions.append(move);
    }
    const edit = button("EDIT");
    edit.addEventListener("click", () => startEntryEdit(entry));
    const remove = button("REMOVE", "danger-action");
    remove.addEventListener("click", async () => {
      if (!confirm("Remove \"" + entry.title + "\" from the load order?")) return;
      remove.disabled = true;
      const { error: removeError } = await supabase.rpc("delete_modpack_entry", { p_entry_id: entry.id });
      if (removeError) { say("entryMessage", removeError.message); remove.disabled = false; return; }
      if (editingEntry?.id === entry.id) cancelEntryEdit();
      await loadPacks();
    });
    actions.append(edit, remove);
    card.append(actions);
    root.append(card);
  });
}

async function moveEntry(index, delta, control) {
  control.disabled = true;
  const ids = currentEntries.map(entry => entry.id);
  [ids[index], ids[index + delta]] = [ids[index + delta], ids[index]];
  const { error } = await supabase.rpc("reorder_modpack_entries", { p_modpack_id: $("entryPack").value, p_entry_ids: ids });
  if (error) { say("entryMessage", error.message || "Could not reorder entries."); control.disabled = false; return; }
  await loadEntries();
}

$("entryPack").addEventListener("change", () => { cancelEntryEdit(); loadEntries(); });
$("entryForm").addEventListener("submit", async event => {
  event.preventDefault();
  const packId = $("entryPack").value;
  if (!packId) { say("entryMessage", "Create or select a pack first."); return; }
  const submit = $("entrySubmit");
  submit.disabled = true;
  try {
    const type = entryType();
    let parsed = null, authorUrl = null, author = null;
    if (type === "nexus_mod") {
      parsed = parseNexusUrl($("entryUrl").value);
      checkSameGame(parsed, selectedPack()?.game_domain);
      author = $("entryAuthor").value.trim() || null;
      authorUrl = parseAuthorUrl($("entryAuthorUrl").value);
      if (authorUrl && !author) throw new Error("Add the creator's name as well as their profile link.");
    }
    let webUrl = null;
    if (type === "manual_link") {
      webUrl = parseWebUrl($("entryUrl").value);
      author = $("entryAuthor").value.trim() || null;
    }
    const fields = {
      entry_type: type,
      title: $("entryTitle").value.trim(),
      nexus_game_domain: parsed?.domain || null,
      nexus_mod_id: parsed?.id || null,
      source_url: parsed?.url || webUrl,
      original_author: author,
      original_author_url: authorUrl,
      group_name: $("entryGroup").value.trim() || "General",
      install_note: $("entryInstall").value.trim(),
      compatibility_note: $("entryCompatibility").value.trim(),
      optional: $("entryOptional").checked
    };
    if (editingEntry) {
      const { error } = await supabase.from("modpack_entries").update(fields).eq("id", editingEntry.id);
      if (error) throw error;
      cancelEntryEdit();
      say("entryMessage", "Entry saved.");
    } else {
      const position = currentEntries.length ? Math.max(...currentEntries.map(entry => entry.position)) + 1 : 1;
      const { error } = await supabase.from("modpack_entries").insert({ ...fields, modpack_id: packId, position });
      if (error) throw error;
      cancelEntryEdit();
      say("entryMessage", "Added to the load order. Use the arrows to move it.");
    }
    await loadPacks();
  } catch (e) { say("entryMessage", e.message || "Could not save the entry."); }
  finally { submit.disabled = false; }
});

// ---------- Account ----------
$("toggleAuth").addEventListener("click", () => { registerMode = !registerMode; authMode(); say("authMessage", ""); });
$("forgotPassword").addEventListener("click", async () => {
  const email = $("email").value.trim();
  if (!email) { say("authMessage", "Type your email address above first, then press \"Forgot password?\" again."); $("email").focus(); return; }
  $("forgotPassword").disabled = true;
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  $("forgotPassword").disabled = false;
  say("authMessage", error ? error.message : "If that email has an account, a reset link is on its way. Open it on this device.");
});
$("resetForm").addEventListener("submit", async event => {
  event.preventDefault();
  if ($("newPassword").value !== $("newPasswordAgain").value) { say("resetMessage", "The two passwords don't match."); return; }
  const { error } = await supabase.auth.updateUser({ password: $("newPassword").value });
  if (error) { say("resetMessage", error.message); return; }
  $("resetForm").reset();
  say("resetMessage", "");
  await showWorkspace();
  say("packMessage", "Your password was changed.");
});
$("authForm").addEventListener("submit", async event => {
  event.preventDefault();
  const submit = $("authSubmit");
  submit.disabled = true;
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
  finally { submit.disabled = false; }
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
$("refreshPacks").addEventListener("click", () => loadPacks().catch(e => say("libraryMessage", e.message)));
$("refreshEntries").addEventListener("click", () => loadEntries().catch(e => say("entryMessage", e.message)));
$("signOut").addEventListener("click", async () => { await supabase.auth.signOut(); $("authForm").reset(); showLogin("Signed out."); });

let recovering = false;
supabase.auth.onAuthStateChange(event => {
  if (event === "PASSWORD_RECOVERY") { recovering = true; showOnly("resetPanel"); return; }
  if (event === "SIGNED_OUT") showLogin();
});
setEntryType("nexus_mod");
authMode();
try {
  if (/type=recovery/.test(location.hash)) { recovering = true; showOnly("resetPanel"); }
  else await showWorkspace();
} catch (e) { if (!recovering) showLogin(e.message || "Could not load your workspace."); }
