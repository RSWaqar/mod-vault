import { defineConfig } from "@playwright/test";

// Serves the repository as-is and opens it in Chromium at desktop and phone size.
// Data is read live from Supabase with the public key, exactly as visitors see it.
export default defineConfig({
  testDir: "tests",
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: "http://127.0.0.1:4173" },
  webServer: {
    command: "python3 -m http.server 4173 --bind 127.0.0.1",
    url: "http://127.0.0.1:4173/index.html",
    reuseExistingServer: !process.env.CI
  },
  projects: [
    { name: "desktop", testIgnore: /desktop-mode/, use: { browserName: "chromium", viewport: { width: 1280, height: 900 } } },
    // About the width of an iQOO Neo 10 screen.
    { name: "phone", testIgnore: /desktop-mode/, use: { browserName: "chromium", viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true } },
    // A phone with a smaller Android "display size" setting (higher DPI scaling).
    { name: "small-phone", testIgnore: /desktop-mode/, use: { browserName: "chromium", viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true } },
    // Chrome's "Desktop site" mode on a phone: a 980px-wide layout on a 412px touch screen.
    { name: "phone-desktop-mode", testMatch: /desktop-mode/, use: { browserName: "chromium", viewport: { width: 980, height: 2178 }, screen: { width: 412, height: 915 }, isMobile: false, hasTouch: true } }
  ]
});
