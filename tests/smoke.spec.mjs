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
