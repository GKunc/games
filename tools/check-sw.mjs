// Sprawdza, czy listy FILES i DICTIONARY w sw.js zgadzają się z plikami strony.
// Uruchom z katalogu głównego: node tools/check-sw.mjs

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

const source = readFileSync("sw.js", "utf8").replace(/^\s*\/\/.*$/gm, ""); // bez zakomentowanych linii
const listed = new Set(
  ["const FILES = [", "const DICTIONARY = ["].flatMap((start) => {
    const from = source.indexOf(start);
    return [...source.slice(from, source.indexOf("];", from)).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  }),
);

// Pliki, które nie muszą być zapisane offline (server/ to kod serwera pokojów, nie część strony).
// robots.txt, sitemap.xml i obrazki podglądu linków czytają tylko wyszukiwarki i komunikatory.
const skip = (path) =>
  path.startsWith("quiz-na-impreze/") || // OFERTA WYŁĄCZONA (README, „Oferta quizu na imprezy”)
  ["CNAME", "robots.txt", "sitemap.xml"].includes(path) || path.startsWith("assets/podglad/") ||
  path === "sw.js" || path === "games/sudoku/sw.js" || path.endsWith(".md") || path.startsWith("tools/") || path.startsWith("server/");

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    if (name.startsWith(".") || name === "node_modules") return [];
    const path = dir === "." ? name : join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const missing = walk(".").filter((path) => !skip(path) && !listed.has(path));
const gone = [...listed].filter((path) => !existsSync(path === "./" ? "index.html" : path.endsWith("/") ? join(path, "index.html") : path));

for (const path of missing) console.log(`brakuje w sw.js: ${path}`);
for (const path of gone) console.log(`nie ma takiego pliku: ${path}`);
if (missing.length || gone.length) process.exit(1);
console.log(`sw.js: wszystkie pliki na liście (${listed.size}).`);
