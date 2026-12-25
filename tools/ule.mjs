// Wybiera plansze do Ula i zapisuje je w games/ul/ule.js:
//
//   node tools/ule.mjs
//
// Korzysta ze słownika z assets/slownik/ (patrz tools/slownik.mjs). Plansza to siedem różnych liter,
// z których da się ułożyć co najmniej jedno popularne słowo ze wszystkimi naraz, a popularnych słów
// z obowiązkową literą środkową jest tyle, żeby było czego szukać, ale dało się to skończyć.

import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { LAST, LETTERS, Lexicon, WORD_END } from "../assets/js/slownik.js";

const HOW_MANY = 1500;
const MIN_WORDS = 28;
const MAX_WORDS = 60;
const MIN_LENGTH = 4;

const file = readdirSync("assets/slownik").filter((name) => name.startsWith("popularne-")).sort().at(-1);
const lexicon = new Lexicon(new Uint8Array(gunzipSync(readFileSync(`assets/slownik/${file}`))));

// Ten sam wynik przy każdym uruchomieniu na tych samych danych.
let seed = 20261225;
function random(n) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed / 2 ** 32) * n);
}

const size = (mask) => {
  let n = 0;
  for (let m = mask; m; m &= m - 1) n++;
  return n;
};

// Zestaw liter słowa (maska bitowa) -> ile popularnych słów składa się dokładnie z tych liter.
const counts = new Map();
(function walk(node, mask, length) {
  for (let i = node; node; i++) {
    const edge = lexicon.edges[i];
    const next = mask | (1 << (edge & 31));
    if (edge & WORD_END && length + 1 >= MIN_LENGTH && size(next) <= 7) counts.set(next, (counts.get(next) ?? 0) + 1);
    walk(edge >>> 8, next, length + 1);
    if (edge & LAST) return;
  }
})(lexicon.root, 0, 0);

const sets = [...counts.keys()].filter((mask) => size(mask) === 7);
const all = [...counts];
const hives = [];
while (sets.length && hives.length < HOW_MANY) {
  const [mask] = sets.splice(random(sets.length), 1);
  const inside = all.filter(([letters]) => (letters & ~mask) === 0);
  const letters = [...LETTERS].filter((_, i) => mask & (1 << i));
  const centers = letters.filter((letter) => {
    const bit = 1 << LETTERS.indexOf(letter);
    const words = inside.reduce((sum, [m, n]) => sum + (m & bit ? n : 0), 0);
    return words >= MIN_WORDS && words <= MAX_WORDS;
  });
  if (!centers.length) continue;
  const center = centers[random(centers.length)];
  hives.push(center + letters.filter((letter) => letter !== center).join(""));
}

const lines = [];
for (let i = 0; i < hives.length; i += 12) lines.push(`  ${hives.slice(i, i + 12).join(" ")}`);
writeFileSync(
  "games/ul/ule.js",
  `// Plansze do Ula: siedem liter, pierwsza jest obowiązkowa. Plik tworzy tools/ule.mjs.\nexport const HIVES = \`\n${lines.join("\n")}\n\`.trim().split(/\\s+/);\n`,
);
console.log(`games/ul/ule.js: ${hives.length} plansz.`);
