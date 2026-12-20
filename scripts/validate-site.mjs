import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const ignored = new Set([".git", "node_modules", "playwright-report", "test-results"]);
const voidTags = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const errors = [];

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (ignored.has(entry.name)) continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(full));
    else if (entry.isFile()) files.push(full);
  }
  return files;
}

const allFiles = await walk(root);
const htmlFiles = allFiles.filter(file => file.endsWith(".html"));
const relativeFiles = new Set(allFiles.map(file => path.relative(root, file).split(path.sep).join("/")));

for (const file of htmlFiles) {
  const html = await readFile(file, "utf8");
  const name = path.relative(root, file);
  const ids = [...html.matchAll(/\sid=["']([^"']+)["']/g)].map(match => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  for (const id of new Set(duplicates)) errors.push(`${name}: duplicate id "${id}"`);

  const stack = [];
  for (const match of html.matchAll(/<\/?([a-zA-Z][\w:-]*)\b[^>]*>/g)) {
    const tag = match[1].toLowerCase();
    const token = match[0];
    if (token.startsWith("</")) {
      const open = stack.pop();
      if (open !== tag) errors.push(`${name}: closing </${tag}> does not match ${open ? "<" + open + ">" : "an open tag"}`);
    } else if (!voidTags.has(tag) && !token.endsWith("/>")) {
      stack.push(tag);
    }
  }
  for (const tag of stack) errors.push(`${name}: unclosed <${tag}>`);

  for (const match of html.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
    const reference = match[1];
    if (/^(https?:|mailto:|tel:|#|javascript:|data:)/i.test(reference)) continue;
    let local = decodeURIComponent(reference.split("?")[0].split("#")[0]).replace(/^\.\//, "");
    if (!local) continue;
    // Site-root links (used by 404.html, which GitHub Pages serves at any path).
    const fromRoot = local.startsWith("/mod-vault/");
    if (fromRoot) local = local.slice("/mod-vault/".length);
    if (local.endsWith("/") || !local) local += "index.html";
    const base = fromRoot ? "." : path.posix.dirname(name);
    const resolved = path.posix.normalize(path.posix.join(base === "." ? "" : base, local));
    if (!relativeFiles.has(resolved)) errors.push(`${name}: missing local asset "${reference}"`);
  }

  if (name === "admin.html") {
    for (const match of html.matchAll(/data-workspace=["']([^"']+)["']/g)) {
      const id = "workspace" + match[1][0].toUpperCase() + match[1].slice(1);
      if (!ids.includes(id)) errors.push(`admin.html: workspace tab has no panel "${id}"`);
    }
    for (const match of html.matchAll(/data-settings-tab=["']([^"']+)["']/g)) {
      const id = "settings" + match[1][0].toUpperCase() + match[1].slice(1);
      if (!ids.includes(id)) errors.push(`admin.html: settings tab has no panel "${id}"`);
    }
  }
}

const adminJs = await readFile(path.join(root, "admin.js"), "utf8");
const adminHtml = await readFile(path.join(root, "admin.html"), "utf8");
const adminIds = new Set([...adminHtml.matchAll(/\sid=["']([^"']+)["']/g)].map(match => match[1]));
for (const match of adminJs.matchAll(/\$\(["']([^"']+)["']\)/g)) {
  if (!adminIds.has(match[1])) errors.push(`admin.js: missing DOM element "${match[1]}"`);
}

// Every picture named in game-art.js must exist.
const gameArt = await readFile(path.join(root, "game-art.js"), "utf8");
for (const match of gameArt.matchAll(/["'](assets\/images\/[^"']+)["']/g)) {
  if (!relativeFiles.has(decodeURIComponent(match[1]))) errors.push(`game-art.js: missing picture "${match[1]}"`);
}

if (errors.length) {
  console.error("MOD VAULT validation failed:");
  for (const error of errors) console.error(" - " + error);
  process.exit(1);
}
console.log(`MOD VAULT validation passed. Checked ${htmlFiles.length} HTML pages, local assets, workspace panels and Admin DOM references.`);
