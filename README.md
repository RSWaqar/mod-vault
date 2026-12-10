<div align="center">
  <img src="assets/images/RSW%20MODSNew%20Project%2095%20%5B2FDF7C1%5D.png" alt="RSW MODS artwork" width="220">
  <h1>MOD VAULT</h1>
  <p><strong>A personal library of curated game modpacks.</strong></p>
  <p>
    <a href="https://rswaqar.github.io/mod-vault/">Live Website</a>
    ·
    <a href="https://github.com/RSWaqar/mod-vault">Source Repository</a>
  </p>
  <img src="https://img.shields.io/badge/status-active-20c997?style=flat-square" alt="Project status">
  <img src="https://img.shields.io/badge/platform-GitHub%20Pages-181717?style=flat-square&logo=github" alt="Hosted on GitHub Pages">
  <img src="https://img.shields.io/badge/license-personal%20project-ef4056?style=flat-square" alt="Personal project">
</div>

---

## About

MOD VAULT is a personal game-mod library by [@RSWaqar](https://github.com/RSWaqar). It organises handpicked mod collections into dedicated game and modpack pages.

Each entry includes its source link, description, setup notes and load-order position where applicable. MOD VAULT does not host mod files. Downloads remain on their original platforms and with their respective creators.

## Live collection

### Mount & Blade II: Bannerlord

- Collection: **RSW REBUILT**
- Game target: **Bannerlord v1.4.8**
- Expansion: **War Sails**
- Curated entries: **36 mods**
- Load-order reference: **42 positions**, including 6 official TaleWorlds modules
- Curator: **@RSWaqar**

Compatibility and mod files can change. Check the original mod pages before installing, follow the collection notes, and back up your saves.

## Features

- Dedicated pages for games and their modpacks.
- Search, category filters and load-order sorting.
- Original-source download links.
- Mod descriptions, setup notes and author attribution.
- Responsive dark interface with a red visual identity.
- Static hosting through GitHub Pages.

## Project structure

```text
mod-vault/
├── assets/
│   └── images/
│       ├── 56a0a578cad3e3be24fa9bc767f2373e.jpg
│       ├── New Project 95 [39F2875].png
│       ├── New Project 95 [78230A4].png
│       └── RSW MODSNew Project 95 [2FDF7C1].png
├── app.js
├── index.html
├── mods.json
├── styles.css
├── supabase-schema.sql
└── README.md
```

## Built with

- HTML
- CSS
- JavaScript
- JSON catalogue data
- GitHub Pages

The current public catalogue is static. The Supabase schema is included for future backend work. No live database integration or admin editor is currently claimed.

## Updating the catalogue

1. Update the mod entries in `app.js` and `mods.json`.
2. Keep the two catalogue files in sync.
3. Check source URLs, descriptions, load order and compatibility notes.
4. Test the site at desktop and mobile widths.
5. Commit and push the changes to `main`.

## Image assets

Keep the existing asset filenames unchanged when updating the artwork. Image paths are referenced directly by the website and repository documentation.

## Credits

MOD VAULT is a personal curation project. All game trademarks, mod names and downloadable files belong to their respective owners and creators. Please support original mod authors and follow each platform's terms.
