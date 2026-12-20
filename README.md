<div align="center">
  <img src="assets/images/RSW%20MODSNew%20Project%2095%20%5B2FDF7C1%5D.png" alt="MOD VAULT artwork" width="220">
  <h1>MOD VAULT</h1>
  <p><strong>A personal library of curated game modpacks.</strong></p>
  <p>
    <a href="https://rswaqar.github.io/mod-vault/">Live Website</a>
    ·
    <a href="https://github.com/RSWaqar/mod-vault">Source Repository</a>
    ·
    <a href="https://rswaqar.github.io/mod-vault/admin.html">Admin Control</a>
    ·
    <a href="https://rswaqar.github.io/mod-vault/author.html">Modpack Studio</a>
  </p>
</div>

---

## About

MOD VAULT is a personal modpack library by [@RSWaqar](https://github.com/RSWaqar). It organises complete game setups into dedicated game and modpack pages.

The site focuses on complete modpacks. It does not host mod files. Download links point to original platforms and creators.

A modpack can include:
- Target game version and DLC.
- Curated mod selection and load order.
- Original source links and creator attribution.
- Dependencies, compatibility notes and installation steps.
- Troubleshooting guidance.

## Current collection

### Mount & Blade II: Bannerlord

- Modpack: **RSW REBUILT**
- Target: **Bannerlord v1.4.8**
- Expansion: **War Sails**
- Nexus mods: **36**
- Official TaleWorlds modules: **6**
- Total load-order positions: **42**
- Curator: **@RSWaqar**

### Red Dead Redemption 2

All three packs target game build **1.0.1491.50** (Steam, Rockstar Launcher or Epic) and use ScriptHookRDR2 V2 + Lenny's Mod Loader. Map-expansion mods are not included.

| Modpack | Based on | API | Entries |
| --- | --- | --- | --- |
| **RSW - RDR2 (OVERHAUL)** | INTER, "I Installed 70 Red Dead Redemption 2 Mods.." (12 Dec 2025) | Vulkan | 72 |
| **RSW - RDR2 (OVERHAUL+)** | INTER, "If Red Dead Redemption 2 was made in 2026.." (23 Feb 2026) | DirectX 12 | 39 |
| **RSW - RDR2 (OVERHAUL++)** | OVERHAUL as the base + compatible video 2 mods + Nexus Top-100 picks | Vulkan | 111 |

The lists, notes and install order live in `scripts/rdr2-packs.py`. Entries are in install order: a file mod lower in the list wins when two replace the same file, and Season Manager is always the last LML mod. Per-game artwork (game card, banner, default pack cover) is set in `game-art.js`.

Compatibility can change. Check the original mod pages before installing and back up your saves.

## Main features

- Game Library with separate modpack pages.
- Modpack submission, review and publishing.
- Creator profiles and a public creator directory.
- Verified creator status and submission restrictions.
- Admin tools for games, modpacks, load orders and creators.
- Homepage CMS with drafts, publishing and revision history.
- Media Library with crop, zoom, reposition and rotation controls.
- Homepage Page Builder with section ordering, visibility controls and desktop/mobile previews.
- Separate navigation and appearance settings.
- Responsive dark interface.
- GitHub Pages deployment and automated site validation.

## Admin workspaces

Admin Control separates the management areas:

1. Review Queue, submitted modpacks and review actions.
2. Game Library, game summaries and associated packs.
3. Modpacks, metadata and load-order editing.
4. Creators, public profiles and verification.
5. Site Studio, homepage, media, site settings, Page Builder and revisions.
6. Maintenance, controlled one-time data repair tools.

Inside Site Settings, Navigation and Appearance have independent drafts and publishing controls.

## Creator workflow

1. Sign in through Modpack Studio.
2. Create a complete modpack and add its original source links.
3. Save the modpack as a draft.
4. Verified creators can submit packs for review.
5. Admin reviews and publishes approved packs.

Admin accounts can manage their own packs automatically. Individual standalone mod submissions are disabled.

## Nexus Mods integration

Nexus metadata lookup is not enabled yet. The public application needs written approval from Nexus Mods before the API can be integrated. Until then, creators add original Nexus links manually. MOD VAULT does not bulk-copy or rehost Nexus metadata.

## Backend

Supabase provides:
- Authentication and separate admin unlock sessions.
- Modpacks and ordered modpack entries.
- Creator profiles and verification.
- Homepage pages, settings, drafts and revisions.
- Public media storage.
- Row-level security and admin-only publishing controls.

The legacy RSW collection data remains available as a public read-only fallback. The old individual-mod publishing tables and RPCs are disabled.

### SQL file order

The `supabase-*.sql` files are the record of the live database. To rebuild it, run them in this order (each file depends on the ones above it):

1. `supabase-schema.sql`
2. `supabase-admin-security.sql` (replace the sample password first)
3. `supabase-author-admin-sync.sql`
4. `supabase-rsw-rebuilt.sql`
5. `supabase-modpack-overhaul.sql`
6. `supabase-rsw-rebuilt-pdf-audit-fix.sql`
7. `supabase-author-verification.sql`
8. `supabase-admin-session-duration.sql`
9. `supabase-cms-foundation.sql`
10. `supabase-project-hardening.sql`
11. `supabase-owner-identity.sql`
12. `supabase-security-and-data-fixes-2026-12-20.sql`
13. `supabase-audit-log-2026-12-20.sql`
14. `supabase-studio-upgrades-2026-12-20.sql` (all-or-nothing reorder/delete, pack cover pictures, creator cover uploads)
15. `supabase-rdr2-packs-2026-12-20.sql` (the three Red Dead Redemption 2 packs; data only, already applied)

Do not re-run them on the live project. `supabase-admin-review.sql` is a note only. Each mod entry's original creator is the "Created by" name on its Nexus page. A profile link is added only when that name matches the Nexus uploader exactly.

## Repository structure

```text
mod-vault/
├── .github/
│   └── workflows/
│       └── validate.yml
├── assets/
│   └── images/
├── scripts/
│   ├── rdr2-packs.py
│   └── validate-site.mjs
├── account.html
├── admin.html
├── admin.js
├── admin.css
├── app.js
├── game-art.js
├── author.html
├── author.js
├── authors.html
├── authors.js
├── index.html
├── profile.html
├── profile.js
├── mods.json
├── styles.css
├── supabase-client.js
└── supabase-*.sql
```

## Audit log

Every change to modpacks, load-order entries, creator profiles, admins and published site content is recorded automatically in `admin_audit_log`. Each record shows who made the change and, for edits, only the fields that changed. Only an unlocked admin can read it.

## Data source

The live pack pages read their load order from the Supabase database, so Admin Control edits appear immediately. `mods.json` is an automatic backup for RSW REBUILT, used only if the database cannot be reached.

## Validation

Every push to `main` runs:
- JavaScript syntax checks.
- HTML structure checks.
- Duplicate ID checks.
- Local asset reference checks.
- Admin workspace and DOM reference checks.

Every push to `main` also runs browser tests (`tests/smoke.spec.mjs`) in Chromium at desktop and phone width. They open the homepage, the RSW REBUILT pack page, the game page and the creator profile, and check the load order, links, badges and layout. To run them locally: `npm ci`, `npx playwright install chromium`, then `npx playwright test`.

GitHub Pages runs its own build and deployment workflow.

## Important project rules

- Keep the existing image filenames unchanged.
- Do not add standalone individual mod publishing.
- Preserve original mod creator attribution. Do not assign the pack curator as the original mod author.
- Keep Nexus downloads on their original pages.
- Do not enable Nexus API requests until written approval is received.
- Test changes at desktop and mobile widths. Automated checks do not replace real-device testing.

## Credits

MOD VAULT is a personal curation project. Game trademarks, mod names and downloadable files belong to their respective owners and creators. Support original mod authors and follow each platform's terms.


## Modpack Studio and Admin (2026-12-20)

- Creators see the admin's note when a pack is sent back, can edit or delete drafts, edit entries, add a cover picture and reset a forgotten password.
- Every Nexus entry has an "Original creator" field (exact "Created by" name) and an optional profile link, used only when "Created by" equals "Uploaded by". Changing a mod's link clears the old creator.
- Mods must belong to the same Nexus game as their pack. Empty packs cannot be sent for review.
- Moving and deleting entries runs as one database action (`reorder_modpack_entries`, `delete_modpack_entry`), so a dropped connection can't leave gaps or duplicates.
- Pack covers live in the `mod-vault-media` bucket. Creators can only upload to `pack-covers/<their user id>/`; the database only accepts covers from that bucket or `assets/images/`.
- The Admin "Change log" tab lists recent recorded changes. The old one-time RSW REBUILT repair button was removed.
- Password-reset emails link back to `author.html`; the site address must be in Supabase Auth's allowed redirect URLs.
