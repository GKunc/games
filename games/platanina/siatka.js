// Losowanie siatki liter i szukanie na niej wszystkich słów.

import { LAST, LETTERS, WORD_END, letterCode } from "../../assets/js/slownik.js";
import { MIN_LENGTH, neighboursOf } from "./zasady.js";

// Jak często litera trafia na siatkę: mniej więcej tak jak w krótkich polskich słowach.
const WEIGHTS = {
  a: 10, ą: 1, b: 2, c: 3, ć: 0.7, d: 3, e: 7, ę: 1, f: 0.6, g: 1.7, h: 1, i: 6.5, j: 1.8, k: 4.5, l: 3, ł: 2.4,
  m: 3.6, n: 4.2, ń: 0.4, o: 7, ó: 0.8, p: 3, r: 5, s: 4, ś: 0.6, t: 3.6, u: 3, w: 3.7, y: 3.8, z: 4, ź: 0.1, ż: 0.9,
};
const TOTAL = Object.values(WEIGHTS).reduce((sum, w) => sum + w, 0);

// Tyle popularnych słów ma mieć siatka, żeby każdy miał czego szukać.
const ENOUGH = { 4: 45, 5: 110 };
const TRIES = 60;

function randomLetter() {
  let at = Math.random() * TOTAL;
  for (const letter in WEIGHTS) {
    at -= WEIGHTS[letter];
    if (at < 0) return letter;
  }
  return "a";
}

// Wszystkie słowa na siatce, każde raz.
export function solve(lexicon, grid, size) {
  const codes = grid.map((ch) => letterCode.get(ch));
  const near = neighboursOf(size);
  const { edges, root } = lexicon;
  const found = new Set();
  const walk = (i, node, used, word) => {
    for (let e = node; node; e++) {
      const edge = edges[e];
      if ((edge & 31) === codes[i]) {
        const next = word + LETTERS[codes[i]];
        if (edge & WORD_END && next.length >= MIN_LENGTH) found.add(next);
        const child = edge >>> 8;
        if (child) for (const j of near[i]) if (!(used & (1 << j))) walk(j, child, used | (1 << j), next);
        return;
      }
      if (edge & LAST) return;
    }
  };
  for (let i = 0; i < grid.length; i++) walk(i, root, 1 << i, "");
  return [...found];
}

export function makeGrid(dictionary, size) {
  let best = null;
  let bestCount = -1;
  for (let k = 0; k < TRIES && bestCount < ENOUGH[size]; k++) {
    const grid = Array.from({ length: size * size }, randomLetter);
    const count = solve(dictionary.common, grid, size).length;
    if (count > bestCount) [best, bestCount] = [grid, count];
  }
  return best;
}
