// BotArena hand-in program (Node 22, standard library only).
//
// The app itself is the game/ folder beside this file: plain static files
// (index.html, style.css and ES modules under src/) that a desktop browser
// loads offline with no build step and no network request. This program
// copies game/ and screenshots/ to /output and writes /output/dossier.json
// with make.fun's vendored game library, exactly as the kit requires; the
// gate rebuilds the dossier with the same library and compares byte for
// byte, so nothing here may improvise the format.
//
// Run it the way the grader does, or locally with an output stand-in:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve the app itself with: node serve.ts  (then open the printed URL)

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, type DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The gate's caps: dossier source text, screenshot count/size, and the
// game/ tree limits. Only text_max_bytes shapes the dossier bytes; the
// rest refuse an entry the gate would refuse anyway.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Fail loudly and early if the hand-in is incomplete, rather than writing
// a dossier the gate would refuse: the app shell and its screenshots are
// the entry, everything else is commentary.
if (!existsSync(join(here, "game", "index.html"))) {
  throw new Error("game/index.html is missing: the BotArena app shell must sit at game/'s root");
}
if (!existsSync(join(here, "screenshots")) || readdirSync(join(here, "screenshots")).length === 0) {
  throw new Error("screenshots/ is empty: the entry needs its arena, replay, leaderboard and comparison captures");
}

mkdirSync(out, { recursive: true });
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}
writeFileSync(join(out, "dossier.json"), buildDossier(out, caps));
const shotCount = existsSync(join(here, "screenshots"))
  ? readdirSync(join(here, "screenshots")).filter((name) => !name.startsWith(".")).length
  : 0;
console.log(
  "BotArena handed in: game/ (arena, replay, leaderboard, comparison, developer), " +
    shotCount + " screenshots and dossier.json written to " + out,
);
