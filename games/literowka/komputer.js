// Gracz komputerowy Literówki: przegląda wszystkie dozwolone ruchy (algorytm Appela i Jacobsona)
// i wybiera jeden zależnie od poziomu.

import { LETTERS, WORD_END, LAST, letterCode } from "../../assets/js/slownik.js";
import { ALL_TILES_BONUS, BLANK, BONUS, CELLS, CENTER, RACK, SIZE, TILES, canSwap, isBlankTile, pointsFor } from "./zasady.js";

export const LEVELS = { easy: "Łatwy", medium: "Średni", hard: "Trudny" };

const EMPTY = 255;
const POINTS = [...LETTERS].map((letter) => TILES[letter][1]);
const EVERY_LETTER = 0xffffffff;

// Wywołuje visit(ruch) dla każdego ruchu. Obiekt ruchu jest wspólny i zmienia się w trakcie, więc
// kto chce go zachować, musi skopiować `cells` i `codes` do długości `count` (robi to tilesOf).
//   { score, count, blanks, length, cells: [pole], codes: [kod litery, +32 gdy pusta płytka] }
export function eachMove(lexicon, board, rack, visit) {
  const counts = new Int8Array(33);
  for (const tile of rack) counts[tile === BLANK ? 32 : letterCode.get(tile)]++;
  const first = board.every((cell) => !cell);
  const { edges, root } = lexicon;
  const move = { score: 0, count: 0, blanks: 0, length: 0, cells: new Int16Array(RACK), codes: new Uint8Array(RACK) };

  // Drugi przebieg czyta planszę po kolumnach, więc szukanie w pionie to ten sam kod.
  for (const down of [false, true]) {
    const cellAt = (r, c) => (down ? c * SIZE + r : r * SIZE + c);
    const codes = new Uint8Array(CELLS).fill(EMPTY);
    const values = new Uint8Array(CELLS);
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const cell = board[cellAt(r, c)];
        if (!cell) continue;
        codes[r * SIZE + c] = letterCode.get(cell.toLowerCase());
        values[r * SIZE + c] = pointsFor(cell);
      }
    }

    // Dla pustych pól stykających się z literami w drugim kierunku: które litery tworzą tam słowo
    // (maska bitowa) i ile są warte litery, które już leżą. -1: brak sąsiadów.
    const allowed = new Uint32Array(CELLS).fill(EVERY_LETTER);
    const crossSum = new Int16Array(CELLS).fill(-1);
    for (let i = 0; i < CELLS; i++) {
      if (codes[i] !== EMPTY) continue;
      let top = i;
      while (top >= SIZE && codes[top - SIZE] !== EMPTY) top -= SIZE;
      let end = i;
      while (end + SIZE < CELLS && codes[end + SIZE] !== EMPTY) end += SIZE;
      if (top === i && end === i) continue;

      let sum = 0;
      let node = root;
      for (let j = top; j < i; j += SIZE) {
        sum += values[j];
        node = lexicon.step(node, codes[j]) >>> 8;
      }
      for (let j = i + SIZE; j <= end; j += SIZE) sum += values[j];
      crossSum[i] = sum;
      let mask = 0;
      if (node) {
        for (let e = node; ; e++) {
          let edge = edges[e];
          const code = edge & 31;
          for (let j = i + SIZE; j <= end && edge; j += SIZE) edge = lexicon.step(edge >>> 8, codes[j]);
          if (edge & WORD_END) mask |= 1 << code;
          if (edges[e] & LAST) break;
        }
      }
      allowed[i] = mask;
    }

    for (let r = 0; r < SIZE; r++) {
      const base = r * SIZE;
      const isAnchor = (c) => {
        const i = base + c;
        if (codes[i] !== EMPTY) return false;
        if (first) return i === CENTER;
        return crossSum[i] >= 0 || (c > 0 && codes[i - 1] !== EMPTY) || (c < SIZE - 1 && codes[i + 1] !== EMPTY);
      };

      // Kładzie kolejne litery w prawo od pola c. anchor: pole, które słowo musi zająć.
      const right = (node, ended, c, anchor, sum, times, cross, length) => {
        const i = base + c;
        if (c === SIZE || codes[i] === EMPTY) {
          if (ended && c > anchor && move.count && length > 1) {
            move.score = sum * times + cross + (move.count === RACK ? ALL_TILES_BONUS : 0);
            move.length = length;
            visit(move);
          }
          if (c === SIZE || !node || move.count === RACK) return;
          const bonus = BONUS[cellAt(r, c)];
          const letterTimes = bonus[0] === "L" ? Number(bonus[1]) : 1;
          const wordTimes = bonus[0] === "S" ? Number(bonus[1]) : 1;
          for (let e = node; ; e++) {
            const edge = edges[e];
            const code = edge & 31;
            if (allowed[i] & (1 << code)) {
              for (const slot of [code, 32]) {
                if (!counts[slot]) continue;
                const value = slot === 32 ? 0 : POINTS[code] * letterTimes;
                const crossed = crossSum[i] >= 0 ? (crossSum[i] + value) * wordTimes : 0;
                counts[slot]--;
                move.cells[move.count] = cellAt(r, c);
                move.codes[move.count] = slot === 32 ? code + 32 : code;
                move.count++;
                if (slot === 32) move.blanks++;
                right(edge >>> 8, edge & WORD_END, c + 1, anchor, sum + value, times * wordTimes, cross + crossed, length + 1);
                if (slot === 32) move.blanks--;
                move.count--;
                counts[slot]++;
              }
            }
            if (edge & LAST) return;
          }
        }
        const edge = lexicon.step(node, codes[i]);
        if (edge) right(edge >>> 8, edge & WORD_END, c + 1, anchor, sum + values[i], times, cross, length + 1);
      };

      for (let c = 0, free = 0; c < SIZE; c++) {
        if (!isAnchor(c)) {
          free = codes[base + c] === EMPTY ? free + 1 : 0;
          continue;
        }
        if (c > 0 && codes[base + c - 1] !== EMPTY) {
          // Na lewo leżą już litery: słowo zaczyna się od nich.
          let start = c;
          while (start > 0 && codes[base + start - 1] !== EMPTY) start--;
          right(root, 0, start, c, 0, 1, 0, 0);
        } else {
          // Słowo może się zacząć na dowolnym z wolnych pól po lewej, aż do poprzedniej kotwicy.
          for (let start = c; start >= c - Math.min(free, RACK - 1); start--) right(root, 0, start, c, 0, 1, 0, 0);
        }
        free = 0;
      }
    }
  }
}

// Ruch w postaci, którą przyjmują zasady: [{ i, ch }].
export function tilesOf(move) {
  return Array.from({ length: move.count }, (_, k) => {
    const code = move.codes[k];
    return { i: move.cells[k], ch: code >= 32 ? LETTERS[code - 32].toUpperCase() : LETTERS[code] };
  });
}

const VOWELS = new Set("aąeęioóuy");

// Ile warte są litery, które zostają na ręce: dobrze mieć pustą płytkę i samogłoski ze spółgłoskami.
function leaveValue(rack, tiles) {
  const left = [...rack];
  for (const { ch } of tiles) left.splice(left.indexOf(isBlankTile(ch) ? BLANK : ch), 1);
  let value = 0;
  let vowels = 0;
  let letters = 0;
  const seen = new Set();
  for (const tile of left) {
    if (tile === BLANK) {
      value += 22;
      continue;
    }
    letters++;
    if (VOWELS.has(tile)) vowels++;
    if (seen.has(tile)) value -= 2;
    seen.add(tile);
    value -= pointsFor(tile) > 4 ? 3 : 0;
  }
  return value - 2 * Math.abs(vowels - letters * 0.42);
}

// Zwraca akcję dla reduce: { t: "play" | "swap" | "pass", … }.
export function chooseMove(dictionary, game, id, level) {
  const rack = game.racks[id];
  let best = null;
  let bestValue = -Infinity;

  if (level === "hard") {
    // Cały słownik. Kilkadziesiąt najlepszych ruchów porównuje jeszcze według tego, co zostaje na ręce.
    const top = [];
    let floor = -Infinity;
    eachMove(dictionary.all, game.board, rack, (move) => {
      const rough = move.score - 22 * move.blanks;
      if (rough <= floor) return;
      top.push({ rough, score: move.score, tiles: tilesOf(move) });
      if (top.length >= 120) {
        top.sort((a, b) => b.rough - a.rough).length = 60;
        floor = top[59].rough;
      }
    });
    for (const move of top) {
      const value = move.score + (game.bag.length ? leaveValue(rack, move.tiles) : 0);
      if (value > bestValue) [best, bestValue] = [move.tiles, value];
    }
  } else {
    // Tylko znane słowa i ruch za tyle punktów, ile zwykle zdobywa człowiek, a nie najlepszy możliwy:
    // średni gra jak ktoś, kto gra czasem w domu, łatwy układa krótkie słowa.
    const easy = level === "easy";
    const target = easy ? 5 + Math.random() * 9 : 11 + Math.random() * 18;
    eachMove(dictionary.common, game.board, rack, (move) => {
      if (easy && move.length > 5) return;
      const value = -Math.abs(move.score - target) - 10 * move.blanks;
      if (value > bestValue) [best, bestValue] = [tilesOf(move), value];
    });
  }

  if (best) return { t: "play", tiles: best };
  const swap = rack.filter((tile) => tile !== BLANK);
  return canSwap(game) && swap.length ? { t: "swap", tiles: swap } : { t: "pass" };
}
