// Helpers shared by the Modpack Studio (author.js) and Admin Control (admin.js).

export const COVER_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
export const COVER_MAX_BYTES = 5 * 1024 * 1024;
export const DEFAULT_COVER = "assets/images/56a0a578cad3e3be24fa9bc767f2373e.jpg";

// A Nexus mod page: https://www.nexusmods.com/<game>/mods/<id> (also the /games/ form).
export function parseNexusUrl(raw) {
  let url;
  try { url = new URL(String(raw || "").trim()); } catch (error) { throw new Error("Paste the full Nexus mod page link, starting with https://"); }
  if (url.protocol !== "https:" || !/(^|\.)nexusmods\.com$/i.test(url.hostname)) {
    throw new Error("Use the original HTTPS Nexus Mods page.");
  }
  const match = url.pathname.match(/^\/games\/([^/]+)\/mods\/(\d+)/i) || url.pathname.match(/^\/([^/]+)\/mods\/(\d+)/i);
  if (!match) throw new Error("That link does not look like a Nexus mod page with a game and mod number.");
  return { domain: match[1].toLowerCase(), id: Number(match[2]), url: "https://www.nexusmods.com/" + match[1].toLowerCase() + "/mods/" + match[2] };
}

// A page on another website (for tools that are not hosted on Nexus, such as
// Lenny's Mod Loader). Only full https:// links are accepted.
export function parseWebUrl(raw) {
  let url;
  try { url = new URL(String(raw || "").trim()); } catch (error) { throw new Error("Paste the full page link, starting with https://"); }
  if (url.protocol !== "https:") throw new Error("Only https:// links can be used.");
  if (/(^|\.)nexusmods\.com$/i.test(url.hostname)) throw new Error("This is a Nexus link. Choose the Nexus mod type instead.");
  return url.href.split("#")[0];
}

// Original creator's Nexus profile link: optional, but if given it must be a Nexus https page.
export function parseAuthorUrl(raw) {
  const value = String(raw || "").trim();
  if (!value) return null;
  let url;
  try { url = new URL(value); } catch (error) { throw new Error("The creator's profile link must be a full https:// Nexus link."); }
  if (url.protocol !== "https:" || !/(^|\.)nexusmods\.com$/i.test(url.hostname)) {
    throw new Error("The creator's profile link must be on nexusmods.com.");
  }
  return url.href.split("#")[0];
}

// Make sure the mod belongs to the same game as the pack.
export function checkSameGame(parsed, packDomain) {
  const expected = String(packDomain || "").trim().toLowerCase();
  if (parsed && expected && parsed.domain !== expected) {
    throw new Error("That mod is for \"" + parsed.domain + "\", but this pack is for \"" + expected + "\". Only mods for the pack's game can be added.");
  }
}

// Upload a cover picture into the user's own folder and return its public address.
export async function uploadCover(supabase, file, folder) {
  if (!COVER_TYPES.includes(file.type)) throw new Error("Cover pictures must be JPG, PNG, WebP or AVIF.");
  if (file.size > COVER_MAX_BYTES) throw new Error("Cover pictures must be 5 MB or smaller.");
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif" }[file.type];
  const path = folder + "/" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + extension;
  const { error } = await supabase.storage.from("mod-vault-media").upload(path, file, { contentType: file.type, upsert: false, cacheControl: "31536000" });
  if (error) throw error;
  return supabase.storage.from("mod-vault-media").getPublicUrl(path).data.publicUrl;
}

// Remove an earlier cover from storage when it was ours; ignore anything else.
export async function removeOldCover(supabase, publicUrl, folder) {
  const marker = "/storage/v1/object/public/mod-vault-media/";
  const index = String(publicUrl || "").indexOf(marker);
  if (index < 0) return;
  const path = decodeURIComponent(publicUrl.slice(index + marker.length));
  if (!path.startsWith(folder + "/")) return;
  await supabase.storage.from("mod-vault-media").remove([path]).catch(() => {});
}

export function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function plural(count, one, many) {
  return count + " " + (count === 1 ? one : many);
}
