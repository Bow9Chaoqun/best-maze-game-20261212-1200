// Hand-in program for Lantern Depths (make.fun best-maze-game entry).
// Copies game/ and screenshots/ into the output directory and writes the
// dossier the gate rebuilds byte for byte. MAKEFUN_OUTPUT_DIR stands in for
// /output when running outside the grader.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || "/output");

// The caps this bounty grades under: 160 KiB of dossier text, at most four
// screenshots of 256 KiB, and the game tree limits from the gate.
const CAPS = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): number {
  const from = join(repoDir, name);
  const to = join(outputDir, name);
  if (!existsSync(from)) throw new Error(`missing ${name}/ beside main.ts`);
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
  return readdirSync(to).length;
}

mkdirSync(outputDir, { recursive: true });
const gameEntries = copyTree("game");
const shotEntries = copyTree("screenshots");

const dossier = buildDossier(repoDir, CAPS);
writeFileSync(join(outputDir, "dossier.json"), dossier);

console.log(
  `Lantern Depths handed in: game/ (${gameEntries} top entries), ` +
  `screenshots/ (${shotEntries} files), dossier.json (${dossier.length} bytes) -> ${outputDir}`,
);
