// Artwork and wording for each game in the library.
// A game is matched by the same key the site uses in links (?game=<key>):
// the part of the game title after the colon, lower-cased, e.g.
// "Mount & Blade II: Bannerlord" -> "bannerlord", "Red Dead Redemption 2" -> "red-dead-redemption-2".
// Each picture has a light WebP copy and a fallback file for older browsers.

export const GAME_ART = {
  "bannerlord": {
    tile: { src: "assets/images/56a0a578cad3e3be24fa9bc767f2373e.jpg" },
    banner: { src: "assets/images/56a0a578cad3e3be24fa9bc767f2373e.jpg" },
    packCover: { src: "assets/images/New%20Project%2095%20%5B78230A4%5D.webp", fallback: "assets/images/New%20Project%2095%20%5B78230A4%5D.png" },
    officialAuthor: "Official module by TaleWorlds",
    finished: "Every entry is ticked. Launch through BLSE and enjoy the build."
  },
  "red-dead-redemption-2": {
    // Square artwork for the game card on the home page and the pack cards.
    tile: { src: "assets/images/rsw-rdr2-pack-1x1.webp", fallback: "assets/images/rsw-rdr2-pack-1x1.jpg", position: "50% 10%" },
    // 16:9 artwork for the banner at the top of the game and pack pages.
    banner: { src: "assets/images/rsw-rdr2-banner-16x9.webp", fallback: "assets/images/rsw-rdr2-banner-16x9.jpg" },
    packCover: { src: "assets/images/rsw-rdr2-pack-1x1.webp", fallback: "assets/images/rsw-rdr2-pack-1x1.jpg" },
    blurb: "Curated Red Dead Redemption 2 overhauls with a staged, step-by-step install order.",
    versionLine: "PC · ROCKSTAR GAMES · BUILD 1491.50",
    officialAuthor: "Required base tool",
    finished: "Every entry is ticked. Launch Red Dead Redemption 2 and load your save."
  }
};

const FALLBACK = GAME_ART["bannerlord"];

export function gameKeyFor(title) {
  const value = String(title || "");
  const short = (value.includes(":") ? value.split(":").pop() : value).trim();
  return short.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function artFor(gameTitleOrKey) {
  const key = String(gameTitleOrKey || "");
  return GAME_ART[key] || GAME_ART[gameKeyFor(key)] || FALLBACK;
}

// Put a picture into an <img>, falling back to the second file if the first will not load.
export function setArt(img, picture) {
  if (!img || !picture) return;
  img.onerror = picture.fallback ? () => { img.onerror = null; img.src = picture.fallback; } : null;
  img.src = picture.src;
  img.style.objectPosition = picture.position || "";
}
