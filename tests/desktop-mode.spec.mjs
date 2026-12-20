import { test, expect } from "@playwright/test";

// Chrome "Desktop site" on a phone lays pages out 980px wide. fit-screen.js should
// scale the page back to the phone's width so the phone layout shows at normal size.
test("phone in desktop-site mode gets the phone layout at readable size", async ({ page }) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/?pack=rsw-rebuilt");
  await expect(page.locator("#modList .mod-card").first()).toBeVisible();

  const state = await page.evaluate(() => ({
    fitted: document.documentElement.classList.contains("phone-desktop-mode"),
    zoom: Number(getComputedStyle(document.documentElement).zoom),
    screenWidth: screen.width,
    layoutWidth: innerWidth
  }));
  expect(state.screenWidth).toBe(412);
  expect(state.fitted).toBe(true);
  expect(state.zoom).toBeGreaterThan(2);

  // Phone header: the MENU button shows and the wide nav is folded away.
  await expect(page.locator("#navToggle")).toBeVisible();
  await expect(page.locator("#mainNav")).toBeHidden();
  await page.locator("#navToggle").click();
  await expect(page.locator("#mainNav")).toBeVisible();

  // Nothing spills sideways.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});
