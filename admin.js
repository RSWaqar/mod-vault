import { supabase } from "./supabase-client.js";
const $ = id => document.getElementById(id);
const say = (id, value) => { $(id).textContent = value || ""; };
let busy = false;
function showLogin() { $("dashboard").classList.add("hidden"); $("loginPanel").classList.remove("hidden"); }
function showDashboard() { $("loginPanel").classList.add("hidden"); $("dashboard").classList.remove("hidden"); }
async function loadPacks() {
  const root = $("packReviewList");
  root.replaceChildren();
  root.append(Object.assign(document.createElement("p"), { className: "admin-muted", textContent: "Loading modpacks..." }));
  const { data, error } = await supabase.from("modpacks")
    .select("id,title,game_title,game_version,dlc,summary,description,compatibility_notes,installation_guide,troubleshooting,status,reviewer_note,created_at,creator_profile_id,author_profiles:creator_profile_id(handle,display_name)")
    .order("created_at", { ascending: false });
  if (error) throw error;
  const pending = data.filter(pack => pack.status === "pending");
  $("pendingCount").textContent = pending.length;
  $("publishedCount").textContent = data.filter(pack => pack.status === "published").length;
  root.replaceChildren();
  if (!data.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "No modpacks have been submitted yet.";
    root.append(empty);
    return;
  }
  for (const pack of data) {
    const card = document.createElement("article");
    card.className = "submission-card";
    const status = document.createElement("div");
    status.className = "submission-status";
    status.textContent = pack.status.toUpperCase();
    const title = document.createElement("h3");
    title.textContent = pack.title;
    const creator = pack.author_profiles;
    const meta = document.createElement("div");
    meta.className = "submission-meta";
    meta.textContent = (creator?.display_name || "Unknown creator") + " (@" + (creator?.handle || "unknown") + ") · " + pack.game_title + " · v" + pack.game_version + " · " + new Date(pack.created_at).toLocaleString();
    card.append(status, title, meta);
    for (const [label, value] of [
      ["Summary", pack.summary], ["Description", pack.description],
      ["Compatibility", pack.compatibility_notes], ["Installation", pack.installation_guide],
      ["Troubleshooting", pack.troubleshooting], ["Review note", pack.reviewer_note]
    ]) {
      if (!value) continue;
      const p = document.createElement("p");
      p.textContent = label + ": " + value;
      card.append(p);
    }
    if (pack.dlc?.length) {
      const p = document.createElement("p");
      p.textContent = "DLC: " + pack.dlc.join(", ");
      card.append(p);
    }
    const { data: entries, error: entryError } = await supabase.from("modpack_entries")
      .select("position,title,entry_type,source_url,group_name,install_note,compatibility_note")
      .eq("modpack_id", pack.id).order("position");
    if (entryError) {
      const p = document.createElement("p");
      p.textContent = "Could not load load order: " + entryError.message;
      card.append(p);
    } else {
      const list = document.createElement("ol");
      list.className = "admin-pack-entry-list";
      for (const entry of entries) {
        const item = document.createElement("li");
        item.textContent = String(entry.position).padStart(2, "0") + ". " + entry.title + " · " + entry.group_name + (entry.entry_type === "official_module" ? " · OFFICIAL" : "");
        if (entry.source_url) {
          const link = document.createElement("a");
          link.href = entry.source_url;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = " OPEN SOURCE ↗";
          item.append(link);
        }
        list.append(item);
      }
      const details = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = "VIEW LOAD ORDER (" + entries.length + ")";
      details.append(summary, list);
      card.append(details);
    }
    if (pack.status === "pending" || pack.status === "rejected") {
      const note = document.createElement("textarea");
      note.className = "review-note";
      note.maxLength = 2000;
      note.placeholder = "Optional note for the creator...";
      note.value = pack.reviewer_note || "";
      const actions = document.createElement("div");
      actions.className = "review-actions";
      const publish = document.createElement("button");
      publish.type = "button";
      publish.textContent = "APPROVE & PUBLISH";
      publish.addEventListener("click", () => reviewPack(pack, "published", note.value, publish));
      const reject = document.createElement("button");
      reject.type = "button";
      reject.textContent = "RETURN / REJECT";
      reject.addEventListener("click", () => reviewPack(pack, "rejected", note.value, reject));
      actions.append(publish, reject);
      card.append(note, actions);
    }
    root.append(card);
  }
}
async function reviewPack(pack, status, note, button) {
  button.disabled = true;
  say("dashboardMessage", "Saving review...");
  try {
    const { data: { user } } = await supabase.auth.getUser();
    const update = {
      status,
      reviewer_note: note.trim() || null,
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
      published_at: status === "published" ? new Date().toISOString() : null
    };
    const { error } = await supabase.from("modpacks").update(update).eq("id", pack.id);
    if (error) throw error;
    say("dashboardMessage", status === "published" ? "Modpack published." : "Modpack returned to its creator.");
    await loadPacks();
  } catch (e) {
    say("dashboardMessage", e.message || "Could not save review.");
    button.disabled = false;
  }
}
async function checkSession() {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) { showLogin(); return; }
  const { data: admin, error: adminError } = await supabase.rpc("is_mod_vault_admin");
  if (adminError || !admin) {
    await supabase.auth.signOut();
    showLogin();
    say("loginMessage", "This account is not authorised for admin access.");
    return;
  }
  showLogin();
}
$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (busy) return;
  busy = true;
  const button = $("loginForm").querySelector("button");
  button.disabled = true;
  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: $("email").value.trim(), password: $("password").value
    });
    if (error) throw error;
    const { data: admin, error: adminError } = await supabase.rpc("is_mod_vault_admin");
    if (adminError) throw adminError;
    if (!admin) throw new Error("This account is not on the admin allowlist.");
    const { data: unlocked, error: unlockError } = await supabase.rpc("unlock_mod_vault_admin", { p_password: $("adminPassword").value });
    if (unlockError) throw unlockError;
    if (!unlocked) throw new Error("Second password incorrect or temporarily locked.");
    $("adminPassword").value = "";
    showDashboard();
    await loadPacks();
    say("dashboardMessage", "Admin access unlocked for 30 minutes.");
  } catch (e) {
    showLogin();
    say("loginMessage", e.message || "Admin sign-in failed.");
  } finally {
    button.disabled = false;
    busy = false;
  }
});
$("refresh").addEventListener("click", () => loadPacks().catch(e => say("dashboardMessage", e.message)));
$("signOut").addEventListener("click", async () => {
  await supabase.auth.signOut();
  $("loginForm").reset();
  showLogin();
  say("loginMessage", "Signed out.");
});
await checkSession();
setInterval(async () => {
  if ($("dashboard").classList.contains("hidden")) return;
  try {
    const { data, error } = await supabase.rpc("is_mod_vault_admin_unlocked");
    if (error || !data) {
      showLogin();
      say("loginMessage", "Your admin unlock expired. Sign in again.");
    }
  } catch {
    showLogin();
    say("loginMessage", "Admin access could not be verified. Sign in again.");
  }
}, 30000);
