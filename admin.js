import { supabase } from "./supabase-client.js";

const loginPanel = document.getElementById("loginPanel");
const dashboard = document.getElementById("dashboard");
const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");
const dashboardMessage = document.getElementById("dashboardMessage");
const submissionList = document.getElementById("submissionList");

function message(node, text) { node.textContent = text || ""; }

async function verifyAdmin() {
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return false;
  const { data, error } = await supabase.rpc("is_mod_vault_admin");
  if (error) throw error;
  if (!data) {
    await supabase.auth.signOut();
    throw new Error("This account is not on the MOD VAULT admin allowlist.");
  }
  loginPanel.classList.add("hidden");
  dashboard.classList.remove("hidden");
  await loadSubmissions();
  return true;
}

async function loadSubmissions() {
  submissionList.innerHTML = '<p class="admin-muted">Loading submissions...</p>';
  const { data, error } = await supabase
    .from("author_submissions")
    .select("id,title,game,category,description,nexus_url,version,image_url,tags,requirements,status,author_note,reviewer_note,created_at,author_profiles(handle,display_name)")
    .order("created_at", { ascending: false });
  if (error) throw error;

  const pending = data.filter(item => item.status === "pending" || item.status === "needs_changes");
  document.getElementById("pendingCount").textContent = pending.length;
  document.getElementById("reviewedCount").textContent = data.length - pending.length;

  if (!data.length) {
    submissionList.innerHTML = '<div class="empty-state">No author submissions yet.</div>';
    return;
  }

  submissionList.replaceChildren();
  for (const item of data) {
    const card = document.createElement("article");
    card.className = "submission-card";
    const author = item.author_profiles?.handle ? "@" + item.author_profiles.handle : "Unknown author";
    const fields = [
      ["Game", item.game], ["Category", item.category], ["Version", item.version || "Not specified"],
      ["Submitted", new Date(item.created_at).toLocaleString()]
    ];
    const heading = document.createElement("div");
    heading.className = "submission-status";
    heading.textContent = item.status.replace("_", " ").toUpperCase();
    const title = document.createElement("h3");
    title.textContent = item.title;
    const meta = document.createElement("div");
    meta.className = "submission-meta";
    meta.textContent = author + " · " + fields.map(([k,v]) => k + ": " + v).join(" · ");
    const description = document.createElement("p");
    description.textContent = item.description;
    const link = document.createElement("a");
    link.href = item.nexus_url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "OPEN ORIGINAL NEXUS MOD PAGE ↗";
    card.append(heading,title,meta,description,link);
    if (item.requirements) {
      const req = document.createElement("p");
      req.textContent = "Requirements: " + item.requirements;
      card.append(req);
    }
    if (item.author_note) {
      const note = document.createElement("p");
      note.textContent = "Author note: " + item.author_note;
      card.append(note);
    }
    if (item.reviewer_note) {
      const oldNote = document.createElement("p");
      oldNote.textContent = "Previous review note: " + item.reviewer_note;
      card.append(oldNote);
    }
    if (item.status === "pending" || item.status === "needs_changes") {
      const textarea = document.createElement("textarea");
      textarea.className = "review-note";
      textarea.placeholder = "Optional note for the author...";
      textarea.maxLength = 2000;
      const actions = document.createElement("div");
      actions.className = "review-actions";
      for (const [status,label] of [["approved","APPROVE & PUBLISH"],["needs_changes","REQUEST CHANGES"],["rejected","REJECT"]]) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.status = status;
        button.textContent = label;
        button.addEventListener("click", async () => {
          button.disabled = true;
          message(dashboardMessage, "Saving review...");
          try {
            const { error: reviewError } = await supabase.rpc("admin_review_submission", {
              p_submission_id: item.id,
              p_status: status,
              p_reviewer_note: textarea.value.trim() || null
            });
            if (reviewError) throw reviewError;
            message(dashboardMessage, status === "approved" ? "Approved and published." : "Review saved.");
            await loadSubmissions();
          } catch (error) {
            message(dashboardMessage, error.message || "Could not save review.");
            button.disabled = false;
          }
        });
        actions.append(button);
      }
      card.append(textarea,actions);
    }
    submissionList.append(card);
  }
}

loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  const button = loginForm.querySelector("button");
  button.disabled = true;
  message(loginMessage, "Signing in...");
  const { error } = await supabase.auth.signInWithPassword({
    email: document.getElementById("email").value.trim(),
    password: document.getElementById("password").value
  });
  if (error) {
    message(loginMessage, error.message);
    button.disabled = false;
    return;
  }
  try {
    await verifyAdmin();
  } catch (error) {
    message(loginMessage, error.message || "Admin verification failed.");
    button.disabled = false;
  }
});

document.getElementById("refresh").addEventListener("click", async () => {
  try { await loadSubmissions(); message(dashboardMessage, "List refreshed."); }
  catch (error) { message(dashboardMessage, error.message || "Refresh failed."); }
});

document.getElementById("signOut").addEventListener("click", async () => {
  await supabase.auth.signOut();
  dashboard.classList.add("hidden");
  loginPanel.classList.remove("hidden");
  loginForm.reset();
  message(loginMessage, "Signed out.");
});

try {
  await verifyAdmin();
} catch (error) {
  message(loginMessage, error.message || "Could not verify admin access.");
}
