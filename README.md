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

## Repository structure

```text
mod-vault/
├── .github/
│   └── workflows/
│       └── validate.yml
├── assets/
│   └── images/
├── scripts/
│   └── validate-site.mjs
├── account.html
├── admin.html
├── admin.js
├── admin.css
├── app.js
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

## Validation

Every push to `main` runs:
- JavaScript syntax checks.
- HTML structure checks.
- Duplicate ID checks.
- Local asset reference checks.
- Admin workspace and DOM reference checks.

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
