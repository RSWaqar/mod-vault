import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SITE = "https://rswaqar.github.io/mod-vault";
const API = (process.env.SUPABASE_URL || "https://fwjsrquadpcajzdrllzh.supabase.co").replace(/\/$/, "");
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
if (!KEY) throw new Error("SUPABASE_PUBLISHABLE_KEY is required.");

const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
}[ch]));
const clean = value => String(value ?? "").trim();
const slugOK = value => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value || "");
const handleOK = value => /^[A-Za-z0-9._-]{1,40}$/.test(value || "");
const paragraphs = value => clean(value).split(/\n{2,}/).map(p => "<p>" + esc(p).replace(/\n/g,"<br>") + "</p>").join("");
const dateOnly = value => {
  const d = value ? new Date(value) : new Date();
  return Number.isNaN(d.getTime()) ? new Date().toISOString().slice(0,10) : d.toISOString().slice(0,10);
};
async function rows(table, query) {
  const out = [];
  for (let offset=0; ; offset+=1000) {
    const response = await fetch(API + "/rest/v1/" + table + "?" + query, {
      headers: { apikey:KEY, Authorization:"Bearer " + KEY, Accept:"application/json",
        Range:offset + "-" + (offset+999), "Range-Unit":"items" }
    });
    if (!response.ok) throw new Error("Supabase " + table + " failed: " + response.status + " " + (await response.text()).slice(0,400));
    const batch = await response.json();
    out.push(...batch);
    if (batch.length < 1000) break;
  }
  return out;
}
function shell(title, description, canonical, body, schema) {
  const desc = clean(description).replace(/\s+/g," ").slice(0,300);
  const ld = JSON.stringify(schema).replace(/</g,"\\u003c");
  return [
    "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">",
    "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">",
    "<link rel=\"icon\" href=\"../../favicon.ico\" sizes=\"48x48\"><link rel=\"icon\" href=\"../../favicon.svg\" type=\"image/svg+xml\"><link rel=\"icon\" href=\"../../assets/icons/favicon-96.png\" sizes=\"96x96\" type=\"image/png\"><link rel=\"apple-touch-icon\" href=\"../../apple-touch-icon.png\"><link rel=\"manifest\" href=\"../../site.webmanifest\"><script src=\"../../fit-screen.js?v=1\"></script>",
    "<meta name=\"theme-color\" content=\"#111214\"><meta name=\"description\" content=\"" + esc(desc) + "\">",
    "<meta name=\"robots\" content=\"index,follow,max-image-preview:large\">",
    "<link rel=\"canonical\" href=\"" + esc(canonical) + "\">",
    "<meta property=\"og:type\" content=\"website\"><meta property=\"og:title\" content=\"" + esc(title) + "\">",
    "<meta property=\"og:description\" content=\"" + esc(desc) + "\"><meta property=\"og:url\" content=\"" + esc(canonical) + "\">",
    "<meta name=\"twitter:card\" content=\"summary\"><title>" + esc(title) + "</title>",
    "<link rel=\"stylesheet\" href=\"../../styles.css\"><link rel=\"stylesheet\" href=\"../../admin.css\"><link rel=\"stylesheet\" href=\"../../author.css\">",
    "<style>.seo-page{max-width:1040px;margin:42px auto;padding:0 22px 64px;color:#eee}.seo-page a{color:#ff666b;overflow-wrap:anywhere}.seo-page h1{font-size:clamp(2.2rem,7vw,4.5rem);line-height:1.02;margin:12px 0}.seo-page h2{margin:34px 0 14px;font-size:1.45rem}.seo-page p{line-height:1.75;color:#c9c9cc}.seo-kicker{color:#ff666b;font-size:.78rem;letter-spacing:.16em;font-weight:800}.seo-meta{color:#aaa;font-size:.9rem;margin:12px 0 24px}.seo-panel,.seo-entry{border:1px solid #303136;background:#17181b;border-radius:12px;padding:18px;margin:14px 0}.seo-entry h3{margin:0 0 8px;font-size:1.08rem}.seo-entry p{margin:8px 0}.seo-order{color:#ff666b;font-weight:800;font-size:.8rem;letter-spacing:.1em}.seo-actions{display:flex;gap:14px;flex-wrap:wrap;margin:22px 0}.seo-actions a{display:inline-block;padding:11px 15px;border:1px solid #4a4b50;border-radius:7px;text-decoration:none}.seo-footer{margin-top:42px;padding-top:20px;border-top:1px solid #303136;color:#999;font-size:.85rem}</style>",
    "<script type=\"application/ld+json\">" + ld + "</script></head><body class=\"admin-body\">",
    "<header class=\"topbar admin-topbar\"><a class=\"brand\" href=\"../../\"><span class=\"brand-mark\">M</span><span>MOD<span class=\"brand-red\">VAULT</span><small>MODPACK PLANNING &amp; LOAD ORDERS</small></span></a><a class=\"admin-back\" href=\"../../authors.html\">PACK CREATORS ↗</a></header>",
    "<main class=\"seo-page\">" + body + "<footer class=\"seo-footer\">MOD VAULT does not host mod files. Downloads remain on their original platforms. Credit belongs to each original mod author.</footer></main></body></html>"
  ].join("\n");
}

const packs = await rows("modpacks","select=id,title,slug,game_title,game_version,dlc,summary,description,compatibility_notes,installation_guide,troubleshooting,published_at,updated_at,creator_profile_id,author_profiles(handle,display_name)&status=eq.published&order=published_at.desc");
const creators = await rows("author_directory","select=id,handle,display_name,bio,created_at&order=display_name.asc");
const validPacks = packs.filter(p => slugOK(p.slug) && p.author_profiles?.handle && handleOK(p.author_profiles.handle));
const validCreators = creators.filter(c => handleOK(c.handle));
const generated = [];
const sitemap = new Map();
const addUrl = (url,lastmod) => sitemap.set(url,dateOnly(lastmod));
// Home and directory pages change when published content changes, not every day.
const latest = values => values.filter(Boolean).map(v => new Date(v)).filter(d => !Number.isNaN(d.getTime())).sort((a,b) => b - a)[0] || new Date();
addUrl(SITE + "/",latest(validPacks.map(p => p.updated_at || p.published_at)));
addUrl(SITE + "/authors.html",latest([...validCreators.map(c => c.created_at), ...validPacks.map(p => p.updated_at || p.published_at)]));

for (const pack of validPacks) {
  const slug = pack.slug;
  const creator = pack.author_profiles;
  const canonical = SITE + "/packs/" + encodeURIComponent(slug) + "/";
  const entries = await rows("modpack_entries","select=position,entry_type,title,source_url,group_name,creator_notes,install_note,compatibility_note,optional,original_author,original_author_url&modpack_id=eq." + encodeURIComponent(pack.id) + "&order=position.asc");
  const title = pack.title + " Modpack for " + pack.game_title + " | MOD VAULT";
  const description = pack.summary || (pack.title + ", a " + pack.game_title + " modpack for game version " + pack.game_version + ", curated by " + creator.display_name + ".");
  const entryHtml = entries.map(entry => [
    "<article class=\"seo-entry\"><div class=\"seo-order\">LOAD ORDER " + String(entry.position).padStart(2,"0") + " · " + esc(entry.group_name || entry.entry_type || "MOD") + "</div>",
    "<h3>" + esc(entry.title) + "</h3>",
    entry.original_author ? "<p><strong>Original creator:</strong> " + (/^https:\/\/(www\.)?nexusmods\.com\//i.test(entry.original_author_url || "") ? "<a href=\"" + esc(entry.original_author_url) + "\" target=\"_blank\" rel=\"noopener noreferrer\">" + esc(entry.original_author) + "</a>" : esc(entry.original_author)) + "</p>" : "",
    paragraphs(entry.creator_notes),
    entry.install_note ? "<p><strong>Install:</strong> " + esc(entry.install_note) + "</p>" : "",
    entry.compatibility_note ? "<p><strong>Compatibility:</strong> " + esc(entry.compatibility_note) + "</p>" : "",
    entry.optional ? "<p>Optional entry.</p>" : "",
    entry.source_url && /^https:\/\/(www\.)?nexusmods\.com\//i.test(entry.source_url) ? "<p><a href=\"" + esc(entry.source_url) + "\" target=\"_blank\" rel=\"noopener noreferrer\">Open original Nexus Mods page ↗</a></p>" : "",
    "</article>"
  ].join("")).join("\n");
  const body = [
    "<p class=\"seo-kicker\">MOD VAULT / PUBLISHED MODPACK</p><h1>" + esc(pack.title) + "</h1>",
    "<p class=\"seo-meta\">" + esc(pack.game_title) + " · Version " + esc(pack.game_version) + (pack.dlc?.length ? " · " + esc(pack.dlc.join(", ")) : "") + " · Curated by <a href=\"../../creators/" + encodeURIComponent(creator.handle) + "/\">@" + esc(creator.handle) + "</a></p>",
    "<div class=\"seo-actions\"><a href=\"../../?pack=" + encodeURIComponent(slug) + "\">OPEN INTERACTIVE MODPACK ↗</a><a href=\"../../\">EXPLORE MOD VAULT</a></div>",
    "<section class=\"seo-panel\"><h2>About this modpack</h2>" + paragraphs(pack.summary) + paragraphs(pack.description) + "</section>",
    pack.compatibility_notes ? "<section class=\"seo-panel\"><h2>Compatibility notes</h2>" + paragraphs(pack.compatibility_notes) + "</section>" : "",
    pack.installation_guide ? "<section class=\"seo-panel\"><h2>Installation guide</h2>" + paragraphs(pack.installation_guide) + "</section>" : "",
    pack.troubleshooting ? "<section class=\"seo-panel\"><h2>Troubleshooting</h2>" + paragraphs(pack.troubleshooting) + "</section>" : "",
    "<h2>Full load order (" + entries.length + " entries)</h2>" + (entryHtml || "<p>No public load-order entries are currently available.</p>")
  ].join("\n");
  const schema = {
    "@context":"https://schema.org","@type":"CollectionPage","name":pack.title,"description":description,"url":canonical,
    "about":{"@type":"VideoGame","name":pack.game_title},
    "author":{"@type":"Person","name":creator.display_name,"url":SITE + "/creators/" + encodeURIComponent(creator.handle) + "/"},
    "dateModified":pack.updated_at || pack.published_at,
    "mainEntity":{"@type":"ItemList","numberOfItems":entries.length,"itemListElement":entries.map((entry,index)=>({
      "@type":"ListItem","position":index+1,"name":entry.title,
      ...(entry.source_url && /^https:\/\/(www\.)?nexusmods\.com\//i.test(entry.source_url) ? {"url":entry.source_url} : {})
    }))}
  };
  const output = "packs/" + slug + "/index.html";
  fs.mkdirSync(path.dirname(path.join(ROOT,output)),{recursive:true});
  fs.writeFileSync(path.join(ROOT,output),shell(title,description,canonical,body,schema));
  generated.push(output);
  addUrl(canonical,pack.updated_at || pack.published_at);
}

for (const creator of validCreators) {
  const ownPacks = validPacks.filter(pack => pack.creator_profile_id === creator.id);
  const canonical = SITE + "/creators/" + encodeURIComponent(creator.handle) + "/";
  const title = creator.display_name + " (@" + creator.handle + ") | MOD VAULT Creator";
  const description = creator.bio || ("Browse published game modpacks curated by " + creator.display_name + " on MOD VAULT.");
  const cards = ownPacks.map(pack => "<article class=\"seo-entry\"><h3><a href=\"../../packs/" + encodeURIComponent(pack.slug) + "/\">" + esc(pack.title) + "</a></h3><p>" + esc(pack.game_title) + " · Version " + esc(pack.game_version) + (pack.dlc?.length ? " · " + esc(pack.dlc.join(", ")) : "") + "</p>" + paragraphs(pack.summary || pack.description) + "</article>").join("\n");
  const body = [
    "<p class=\"seo-kicker\">MOD VAULT / PACK CREATOR</p><h1>" + esc(creator.display_name) + "</h1>",
    "<p class=\"seo-meta\">@" + esc(creator.handle) + " · " + ownPacks.length + " published modpack(s)</p>",
    "<section class=\"seo-panel\"><h2>About the creator</h2>" + paragraphs(description) + "</section>",
    "<h2>Published modpacks</h2>" + (cards || "<p>This creator has no published modpacks at the moment.</p>"),
    "<div class=\"seo-actions\"><a href=\"../../authors.html\">ALL PACK CREATORS</a><a href=\"../../\">EXPLORE MOD VAULT</a></div>"
  ].join("\n");
  const schema = {
    "@context":"https://schema.org","@type":"ProfilePage","url":canonical,
    "mainEntity":{"@type":"Person","name":creator.display_name,"alternateName":"@" + creator.handle,"description":description,"url":canonical},
    "hasPart":ownPacks.map(pack=>({"@type":"CreativeWork","name":pack.title,"url":SITE + "/packs/" + encodeURIComponent(pack.slug) + "/"}))
  };
  const output = "creators/" + creator.handle + "/index.html";
  fs.mkdirSync(path.dirname(path.join(ROOT,output)),{recursive:true});
  fs.writeFileSync(path.join(ROOT,output),shell(title,description,canonical,body,schema));
  generated.push(output);
  addUrl(canonical,creator.created_at);
}

// Delete only generated pages listed by the previous run. Do not sweep other content.
const manifestPath = path.join(ROOT,".seo-pages-manifest.json");
if (fs.existsSync(manifestPath)) {
  const previous = JSON.parse(fs.readFileSync(manifestPath,"utf8"));
  for (const file of previous.files || []) {
    if (!/^(packs|creators)\/[A-Za-z0-9._/-]+\/index\.html$/.test(file) || generated.includes(file)) continue;
    const target = path.join(ROOT,file);
    if ((target.startsWith(path.join(ROOT,"packs")+path.sep) || target.startsWith(path.join(ROOT,"creators")+path.sep)) && fs.existsSync(target)) fs.unlinkSync(target);
  }
}
// Keep the previous timestamp when the file list is unchanged, so an unchanged
// site does not produce a new commit every night.
let generatedAt = new Date().toISOString();
if (fs.existsSync(manifestPath)) {
  const previous = JSON.parse(fs.readFileSync(manifestPath,"utf8"));
  if (JSON.stringify(previous.files || []) === JSON.stringify([...generated].sort()) && previous.generatedAt) generatedAt = previous.generatedAt;
}
fs.writeFileSync(manifestPath,JSON.stringify({generatedAt,files:generated.sort()},null,2)+"\n");
const xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n" +
  [...sitemap.entries()].map(([url,lastmod])=>"  <url><loc>"+url.replace(/&/g,"&amp;")+"</loc><lastmod>"+lastmod+"</lastmod></url>").join("\n") +
  "\n</urlset>\n";
fs.writeFileSync(path.join(ROOT,"sitemap.xml"),xml);
console.log("Generated " + generated.length + " static SEO pages from " + validPacks.length + " published modpacks and " + validCreators.length + " public creator profiles.");
console.log("Sitemap contains " + sitemap.size + " canonical URLs.");
