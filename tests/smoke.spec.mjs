import { test, expect } from "@playwright/test";

// Fails the test if the page throws a JavaScript error.
function watchErrors(page) {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  return errors;
}

// True when every matching element sits inside the screen width (no clipped content).
async function fitsScreen(page, selector) {
  return page.evaluate(sel => {
    const width = document.documentElement.clientWidth;
    return [...document.querySelectorAll(sel)]
      .filter(el => el.offsetParent !== null)
      .every(el => { const box = el.getBoundingClientRect(); return box.left >= -1 && box.right <= width + 1; });
  }, selector);
}

test("homepage loads the game library", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await expect(page.locator("#homeGameCount")).not.toHaveText("LOADING");
  await expect(page.locator("#openGame .feature-copy strong")).not.toBeEmpty();
  const heroLoaded = await page.locator("#cmsHeroImage").evaluate(img => img.complete && img.naturalWidth > 0);
  expect(heroLoaded).toBe(true);
  expect(await fitsScreen(page, ".directory-search, .game-feature, .about-strip")).toBe(true);
  expect(errors).toEqual([]);
});

test("pack page shows the full load order from the database", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/?pack=rsw-rebuilt");
  const cards = page.locator("#modList .mod-card");
  await expect(cards.first()).toBeVisible();

  const total = Number(await page.locator(".overview-stats b").nth(2).textContent());
  expect(total).toBeGreaterThan(0);
  await expect(cards).toHaveCount(total);

  // Every download link is an https Nexus Mods page.
  const links = await page.locator("#modList a.nexus").evaluateAll(as => as.map(a => a.href));
  expect(links.length).toBeGreaterThan(0);
  for (const href of links) expect(href).toMatch(/^https:\/\/(www\.)?nexusmods\.com\//);

  // Official TaleWorlds modules have no download button.
  const officialWithLink = await cards.filter({ hasText: "Official module by TaleWorlds" }).locator("a.nexus").count();
  expect(officialWithLink).toBe(0);

  // Original creator links only go to Nexus profiles.
  const creatorLinks = await page.locator("#modList .mod-author a").evaluateAll(as => as.map(a => a.href));
  for (const href of creatorLinks) expect(href).toMatch(/^https:\/\/(www\.)?nexusmods\.com\/.+\/users\/\d+$/);

  // No literal "\n" text, owner badge only at the top, one canonical address.
  await expect(page.locator(".author-note")).not.toContainText("\\n");
  expect(await page.locator("#modList .official-mv-badge").count()).toBe(0);
  await expect(page.locator(".pack-banner-copy .official-mv-badge")).toHaveCount(1);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/packs\/rsw-rebuilt\/$/);

  expect(await fitsScreen(page, "#modList .mod-card, .author-note, .filters")).toBe(true);
  expect(errors).toEqual([]);
});

test("game page lists its modpacks", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/?game=bannerlord");
  await expect(page.locator("#gameView")).toBeVisible();
  await expect(page.locator("#packGrid .pack-feature").first()).toBeVisible();
  await expect(page.locator(".game-banner-copy h1")).toContainText("BANNERLORD");
  expect(errors).toEqual([]);
});

test("creator profile shows one owner badge on the name", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/profile.html?handle=RSWaqar");
  await expect(page.locator(".profile-hero h1")).toBeVisible();
  await expect(page.locator(".profile-hero h1 .official-mv-badge")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("static pack page lists every entry", async ({ page }) => {
  await page.goto("/packs/rsw-rebuilt/");
  await expect(page.locator(".seo-entry").first()).toBeVisible();
  const count = await page.locator(".seo-entry").count();
  await expect(page.locator("h2", { hasText: "Full load order" })).toContainText("(" + count + " entries)");
});

test("install checklist ticks, remembers after reload and resets", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/?pack=rsw-rebuilt");
  const cards = page.locator("#modList .mod-card");
  await expect(cards.first()).toBeVisible();
  const total = await cards.count();
  const count = page.locator("#installProgress [data-install-count]");
  await expect(count).toHaveText("0 / " + total);

  const firstCheck = cards.nth(0).locator(".install-check");
  await firstCheck.click();
  await cards.nth(2).locator(".install-check").click();
  await expect(firstCheck).toHaveAttribute("aria-pressed", "true");
  await expect(cards.nth(0)).toHaveClass(/is-done/);
  await expect(count).toHaveText("2 / " + total);

  await page.reload();
  await expect(cards.first()).toBeVisible();
  await expect(count).toHaveText("2 / " + total);
  await expect(cards.nth(0).locator(".install-check")).toHaveText("✓ DONE");

  // Every Nexus button and tick stays on screen.
  expect(await fitsScreen(page, "#modList .install-check, #modList a.nexus, #installProgress")).toBe(true);

  page.once("dialog", dialog => dialog.accept());
  await page.locator("[data-install-reset]").click();
  await expect(count).toHaveText("0 / " + total);
  await expect(page.locator("#modList .mod-card.is-done")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("game and pack pages show the game artwork in their banners", async ({ page }) => {
  await page.goto("/?game=bannerlord");
  const gameArt = page.locator(".game-banner .banner-art");
  await expect(gameArt).toBeVisible();
  expect(await gameArt.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);

  await page.goto("/?pack=rsw-rebuilt");
  const packArt = page.locator(".pack-banner .banner-art");
  await expect(packArt).toBeVisible();
  expect(await packArt.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  expect(await fitsScreen(page, ".pack-banner-copy h1, .banner-tags")).toBe(true);
});

test("homepage wording, footer and one-line header", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#openGame .feature-copy small")).toContainText(/1 MODPACK AVAILABLE/);
  await expect(page.locator("#openGame .feature-copy small")).not.toContainText("MODPACKS AVAILABLE");
  await expect(page.locator("#homeGameCount")).toHaveText(/^\d+ GAMES?$/);
  await expect(page.locator("body > footer.site-footer")).toBeVisible();
  await expect(page.locator("#homeBtn")).toHaveCount(0);
  if ((page.viewportSize()?.width || 0) > 900) {
    for (const width of [1000, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const navHeights = await page.locator("#mainNav a").evaluateAll(links => links.map(link => link.getBoundingClientRect().height));
      const headerHeight = await page.locator(".topbar").evaluate(header => header.getBoundingClientRect().height);
      expect(Math.max(...navHeights)).toBeLessThanOrEqual(headerHeight + 1);
      const labels = await page.locator("#mainNav a, .top-actions > *:not([hidden])").evaluateAll(items => items.filter(item => item.offsetParent !== null).map(item => { const range = document.createRange(); range.selectNodeContents(item); return new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size; }));
      expect(labels.every(count => count <= 1)).toBe(true);
    }
  }
});

test("pack page folds the long guide and shows the curator once", async ({ page }) => {
  await page.goto("/?pack=rsw-rebuilt");
  await expect(page.locator("#modList .mod-card").first()).toBeVisible();
  await expect(page.locator(".author-note .guide-fold")).toHaveCount(3);
  await expect(page.locator("#listCurator")).toContainText("curated by");
  await expect(page.locator("#modList .collection-curator-credit")).toHaveCount(0);
  await expect(page.locator("#listCurator .official-mv-badge")).toHaveCount(0);
});

test("creators list shows proper cards with one badge each", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/authors.html");
  const card = page.locator(".creator-card").first();
  await expect(card).toBeVisible();
  await expect(card.locator(".official-mv-badge")).toHaveCount(1);
  await expect(card.locator("h3 .official-mv-badge")).toHaveCount(1);
  await expect(card.locator(".creator-open")).toHaveAttribute("href", /profile\.html\?handle=/);
  await expect(card.locator(".creator-count")).toHaveText(/^\d+ PUBLISHED MODPACKS?$/);
  await expect(page.locator("#mainNav a")).toHaveCount(4);
  await expect(page.locator("body > footer.site-footer")).toBeVisible();
  expect(await fitsScreen(page, ".creator-card")).toBe(true);
  expect(errors).toEqual([]);
});

test("profile shows packs as cards and a clear date", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/profile.html?handle=RSWaqar");
  const card = page.locator(".profile-pack-card").first();
  await expect(card).toBeVisible();
  await expect(card.locator(".profile-pack-open")).toHaveAttribute("href", /\?pack=/);
  expect(await card.locator(".profile-pack-cover img").evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(page.locator(".profile-hero .official-mv-badge")).toHaveCount(1);
  await expect(page.locator(".profile-hero")).toContainText(/Member since \d{1,2} [A-Z][a-z]{2} \d{4}/);
  expect(await fitsScreen(page, ".profile-pack-card")).toBe(true);
  expect(errors).toEqual([]);
});

test("studio and admin pages load with the new controls", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/author.html");
  await expect(page.locator("#forgotPassword")).toBeVisible();
  await expect(page.locator('input[name="entryType"]')).toHaveCount(3);
  await expect(page.locator("#entryAuthor")).toHaveCount(1);
  await page.goto("/admin.html");
  await expect(page.locator("#applyRswPdfAudit")).toHaveCount(0);
  await expect(page.locator("[data-review-filter]")).toHaveCount(4);
  await expect(page.locator("#editEntryAuthor")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("Red Dead Redemption 2 has its own artwork and three packs", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  const rdr2Card = page.locator(".game-feature", { hasText: "RED DEAD REDEMPTION 2" });
  await expect(rdr2Card).toHaveCount(1);
  await expect(rdr2Card.locator(".feature-copy small")).toContainText("3 MODPACKS AVAILABLE");
  // Bannerlord keeps the first card and its own artwork.
  await expect(page.locator("#openGame .feature-copy strong")).toContainText("BANNERLORD");
  await expect(rdr2Card.locator("img")).toHaveAttribute("src", /rsw-rdr2-pack-1x1/);
  expect(await rdr2Card.locator("img").evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);

  await page.goto("/?game=red-dead-redemption-2");
  await expect(page.locator(".game-banner-copy h1")).toContainText("RED DEAD REDEMPTION 2");
  await expect(page.locator(".game-banner-art")).toHaveAttribute("src", /rsw-rdr2-banner-16x9/);
  const titles = page.locator("#packGrid .pack-feature h2");
  await expect(titles).toHaveText(["RSW - RDR2 (OVERHAUL)", "RSW - RDR2 (OVERHAUL+)", "RSW - RDR2 (OVERHAUL++)"]);
  expect(errors).toEqual([]);
});

test("RDR2 packs list every entry with safe links and credits", async ({ page }) => {
  const errors = watchErrors(page);
  for (const [slug, total] of [["rsw-rdr2-overhaul", 72], ["rsw-rdr2-overhaul-plus", 39], ["rsw-rdr2-overhaul-plus-plus", 111]]) {
    await page.goto("/?pack=" + slug);
    const cards = page.locator("#modList .mod-card");
    await expect(cards).toHaveCount(total);
    await expect(page.locator(".pack-banner-art")).toHaveAttribute("src", /rsw-rdr2-banner-16x9/);
    const links = await page.locator("#modList a.nexus").evaluateAll(as => as.map(a => a.href));
    expect(links.length).toBe(total);
    for (const href of links) expect(href).toMatch(/^https:\/\/(www\.nexusmods\.com\/reddeadredemption2\/mods\/\d+|www\.rdr2mods\.com\/|razedmods\.com\/)/);
    // The first entry is the script hook, the last LML entry of the seasonal packs is Season Manager.
    await expect(cards.first().locator("h3")).toHaveText("ScriptHookRDR2 V2");
    if (slug !== "rsw-rdr2-overhaul") await expect(cards.last().locator("h3")).toContainText("Season Manager - 12 Stage");
    expect(await fitsScreen(page, ".pack-banner-copy h1, #modList .mod-card")).toBe(true);
  }
  expect(errors).toEqual([]);
});

test("search filters only offer options for the chosen game", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#directoryGame option")).not.toHaveCount(1);
  await expect(page.locator("#directoryVersion")).toBeDisabled();
  await expect(page.locator("#directoryVersion option")).toHaveText(["SELECT A GAME FIRST"]);
  const versions = () => page.locator("#directoryVersion option").allTextContents();
  await page.locator("#directoryGame").selectOption("Red Dead Redemption 2");
  expect(await versions()).toEqual(["ALL VERSIONS", "1.0.1491.50"]);
  await expect(page.locator("#directoryDlc")).toBeDisabled();
  await page.locator("#directoryGame").selectOption("Mount & Blade II: Bannerlord");
  expect(await versions()).toEqual(["ALL VERSIONS", "1.4.8"]);
  expect(await page.locator("#directoryDlc option").allTextContents()).toEqual(["ALL DLC", "War Sails"]);
  await expect(page.locator("#directoryDlc")).toBeEnabled();
  await page.locator("#directoryGame").selectOption("");
  expect(await versions()).toEqual(["SELECT A GAME FIRST"]);
  await expect(page.locator("#directoryVersion")).toBeDisabled();
  await expect(page.locator("#directoryCreator")).toBeDisabled();
});

test("pack and game links never show the home page first", async ({ page }) => {
  const homeSeen = [];
  await page.exposeFunction("__homeSeen", seen => homeSeen.push(seen));
  await page.addInitScript(() => {
    const check = () => { const home = document.getElementById("homeView"); if (home && home.offsetParent !== null) window.__homeSeen(true); };
    document.addEventListener("DOMContentLoaded", check);
    window.addEventListener("load", check);
  });
  await page.goto("/?pack=rsw-rdr2-overhaul-plus");
  await expect(page.locator("#packView")).toBeVisible();
  await expect(page.locator("#homeView")).toBeHidden();
  await page.goto("/?game=red-dead-redemption-2");
  await expect(page.locator("#gameView")).toBeVisible();
  await expect(page.locator("#homeView")).toBeHidden();
  expect(homeSeen).toEqual([]);
});

test("opening one pack after another always shows the pack you picked", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await page.locator(".game-feature", { hasText: /BANNERLORD/i }).click();
  await page.locator("#packGrid .pack-feature").first().click();
  await expect(page.locator(".pack-banner-copy h1")).toHaveText("RSW REBUILT");
  await page.locator(".brand[data-home]").first().click();
  await page.locator(".game-feature", { hasText: /RED DEAD/i }).click();
  await page.locator("#packGrid .pack-feature", { hasText: "(OVERHAUL+)" }).click();
  await expect(page.locator(".pack-banner-copy h1")).toHaveText("RSW - RDR2 (OVERHAUL+)");
  await expect(page.locator("#modList .mod-card").first()).toContainText("ScriptHookRDR2 V2");
  await page.locator("[data-back-game]").click();
  await page.locator("#packGrid .pack-feature", { hasText: "(OVERHAUL++)" }).click();
  await expect(page.locator(".pack-banner-copy h1")).toHaveText("RSW - RDR2 (OVERHAUL++)");
  await page.locator("[data-back-game]").click();
  await page.locator("#packGrid .pack-feature", { hasText: "(OVERHAUL)" }).filter({ hasNotText: "(OVERHAUL+" }).click();
  await expect(page.locator(".pack-banner-copy h1")).toHaveText("RSW - RDR2 (OVERHAUL)");
  await expect(page).toHaveTitle(/RSW - RDR2 \(OVERHAUL\)/);
  expect(errors).toEqual([]);
});

test("Explore the Library shows every game", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".game-feature", { hasText: /RED DEAD/i })).toBeVisible();
  await page.locator("#cmsHeroButton").click();
  await expect(page.locator("#homeView")).toBeVisible();
  await expect(page.locator("#gameView")).toBeHidden();
  await expect(page.locator("#gamesList")).toBeInViewport();
});
