// Silnik sudoku: rozwiązywanie, generowanie łamigłówek z jednym rozwiązaniem i ocena trudności.
// Zwykły skrypt (nie moduł), żeby gra działała też po otwarciu pliku prosto z dysku.
// Plansza to tablica 81 liczb, wiersz po wierszu; 0 oznacza puste pole.
// Kandydaci są maską bitową: cyfra d to bit (1 << d), wszystkie cyfry to ALL.

(function (root) {
  "use strict";

  const ALL = 0x3fe;

  const rowOf = (i) => (i / 9) | 0;
  const colOf = (i) => i % 9;
  const boxOf = (i) => ((rowOf(i) / 3) | 0) * 3 + ((colOf(i) / 3) | 0);

  // 27 jednostek: 9 wierszy, 9 kolumn, 9 kwadratów.
  const UNITS = [];
  for (let r = 0; r < 9; r++) UNITS.push(Array.from({ length: 9 }, (_, c) => r * 9 + c));
  for (let c = 0; c < 9; c++) UNITS.push(Array.from({ length: 9 }, (_, r) => r * 9 + c));
  for (let b = 0; b < 9; b++) {
    const r0 = ((b / 3) | 0) * 3;
    const c0 = (b % 3) * 3;
    UNITS.push(Array.from({ length: 9 }, (_, k) => (r0 + ((k / 3) | 0)) * 9 + c0 + (k % 3)));
  }

  // Dla każdego pola: 20 pól, które je „widzą” (ten sam wiersz, kolumna albo kwadrat).
  const PEERS = Array.from({ length: 81 }, (_, i) => {
    const set = new Set();
    for (let j = 0; j < 81; j++) {
      if (j !== i && (rowOf(j) === rowOf(i) || colOf(j) === colOf(i) || boxOf(j) === boxOf(i))) set.add(j);
    }
    return [...set];
  });

  function popcount(m) {
    let n = 0;
    while (m) {
      m &= m - 1;
      n++;
    }
    return n;
  }

  function digitsOf(mask) {
    const out = [];
    for (let d = 1; d <= 9; d++) if (mask & (1 << d)) out.push(d);
    return out;
  }

  function shuffle(list, random) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // ---------- Rozwiązywanie z nawrotami ----------
  // Zwraca liczbę rozwiązań (najwyżej limit) i pierwsze znalezione rozwiązanie.

  function search(cells, limit, random) {
    const g = cells.slice();
    const rows = new Uint16Array(9);
    const cols = new Uint16Array(9);
    const boxes = new Uint16Array(9);

    for (let i = 0; i < 81; i++) {
      const d = g[i];
      if (!d) continue;
      const bit = 1 << d;
      const r = rowOf(i);
      const c = colOf(i);
      const b = boxOf(i);
      if ((rows[r] | cols[c] | boxes[b]) & bit) return { count: 0, solution: null };
      rows[r] |= bit;
      cols[c] |= bit;
      boxes[b] |= bit;
    }

    let count = 0;
    let solution = null;

    function rec() {
      let best = -1;
      let bestMask = 0;
      let bestCount = 10;
      for (let i = 0; i < 81; i++) {
        if (g[i]) continue;
        const mask = ALL & ~(rows[rowOf(i)] | cols[colOf(i)] | boxes[boxOf(i)]);
        const n = popcount(mask);
        if (n === 0) return false;
        if (n < bestCount) {
          best = i;
          bestMask = mask;
          bestCount = n;
          if (n === 1) break;
        }
      }
      if (best < 0) {
        count++;
        if (!solution) solution = g.slice();
        return count >= limit;
      }
      const r = rowOf(best);
      const c = colOf(best);
      const b = boxOf(best);
      const options = digitsOf(bestMask);
      if (random) shuffle(options, random);
      for (const d of options) {
        const bit = 1 << d;
        g[best] = d;
        rows[r] |= bit;
        cols[c] |= bit;
        boxes[b] |= bit;
        if (rec()) return true;
        rows[r] &= ~bit;
        cols[c] &= ~bit;
        boxes[b] &= ~bit;
      }
      g[best] = 0;
      return false;
    }

    rec();
    return { count, solution };
  }

  function solve(cells) {
    return search(cells, 1, null).solution;
  }

  function countSolutions(cells, limit = 2) {
    return search(cells, limit, null).count;
  }

  // ---------- Rozwiązywanie logiczne ----------
  // Poziom 1: pojedynki (jedyna cyfra w polu, jedyne miejsce cyfry w jednostce).
  // Poziom 2: dodatkowo zablokowani kandydaci, nagie i ukryte pary oraz trójki.
  // Zwraca liczbę zastosowań technik z poziomu 2 albo -1, gdy plansza nie daje się rozwiązać.

  function logicSolve(cells, level) {
    const g = cells.slice();
    const cand = new Uint16Array(81);
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      let mask = ALL;
      for (const p of PEERS[i]) if (g[p]) mask &= ~(1 << g[p]);
      cand[i] = mask;
    }

    function place(i, d) {
      g[i] = d;
      cand[i] = 0;
      const bit = ~(1 << d);
      for (const p of PEERS[i]) cand[p] &= bit;
    }

    let advanced = 0;

    for (;;) {
      let placed = false;

      for (let i = 0; i < 81; i++) {
        if (g[i]) continue;
        if (!cand[i]) return -1;
        if (popcount(cand[i]) === 1) {
          place(i, digitsOf(cand[i])[0]);
          placed = true;
        }
      }
      if (placed) continue;

      for (const unit of UNITS) {
        for (let d = 1; d <= 9; d++) {
          const bit = 1 << d;
          let spot = -1;
          let n = 0;
          let present = false;
          for (const i of unit) {
            if (g[i] === d) present = true;
            else if (cand[i] & bit) {
              spot = i;
              n++;
            }
          }
          if (present) continue;
          if (n === 0) return -1;
          if (n === 1) {
            place(spot, d);
            placed = true;
          }
        }
      }
      if (placed) continue;

      if (g.every(Boolean)) return advanced;
      if (level < 2) return -1;

      if (lockedCandidates(g, cand) || nakedSubsets(g, cand) || hiddenSubsets(g, cand)) {
        advanced++;
        continue;
      }
      return -1;
    }
  }

  function lockedCandidates(g, cand) {
    let changed = false;
    // Kwadrat z wierszem/kolumną: jeśli cyfra w jednej jednostce leży tylko na przecięciu z drugą,
    // to w pozostałej części drugiej jednostki jej nie ma.
    for (let b = 18; b < 27; b++) {
      for (let l = 0; l < 18; l++) {
        const box = UNITS[b];
        const line = UNITS[l];
        const inter = box.filter((i) => line.includes(i));
        if (!inter.length) continue;
        for (let d = 1; d <= 9; d++) {
          const bit = 1 << d;
          const inInter = inter.some((i) => !g[i] && cand[i] & bit);
          if (!inInter) continue;
          const restBox = box.filter((i) => !inter.includes(i));
          const restLine = line.filter((i) => !inter.includes(i));
          const boxElsewhere = restBox.some((i) => !g[i] && cand[i] & bit);
          const lineElsewhere = restLine.some((i) => !g[i] && cand[i] & bit);
          if (!boxElsewhere && lineElsewhere) {
            for (const i of restLine) cand[i] &= ~bit;
            changed = true;
          } else if (!lineElsewhere && boxElsewhere) {
            for (const i of restBox) cand[i] &= ~bit;
            changed = true;
          }
        }
      }
    }
    return changed;
  }

  function combos(list, k, start = 0, acc = [], out = []) {
    if (acc.length === k) {
      out.push(acc.slice());
      return out;
    }
    for (let i = start; i < list.length; i++) {
      acc.push(list[i]);
      combos(list, k, i + 1, acc, out);
      acc.pop();
    }
    return out;
  }

  function nakedSubsets(g, cand) {
    for (const unit of UNITS) {
      const empty = unit.filter((i) => !g[i]);
      for (let k = 2; k <= 3; k++) {
        if (empty.length <= k) continue;
        for (const group of combos(empty.filter((i) => popcount(cand[i]) <= k), k)) {
          const mask = group.reduce((m, i) => m | cand[i], 0);
          if (popcount(mask) !== k) continue;
          let changed = false;
          for (const i of empty) {
            if (group.includes(i) || !(cand[i] & mask)) continue;
            cand[i] &= ~mask;
            changed = true;
          }
          if (changed) return true;
        }
      }
    }
    return false;
  }

  function hiddenSubsets(g, cand) {
    for (const unit of UNITS) {
      const empty = unit.filter((i) => !g[i]);
      const missing = [];
      for (let d = 1; d <= 9; d++) if (!unit.some((i) => g[i] === d)) missing.push(d);
      for (let k = 2; k <= 3; k++) {
        if (missing.length <= k) continue;
        for (const digits of combos(missing, k)) {
          const mask = digits.reduce((m, d) => m | (1 << d), 0);
          const spots = empty.filter((i) => cand[i] & mask);
          if (spots.length !== k) continue;
          if (!digits.every((d) => spots.some((i) => cand[i] & (1 << d)))) continue;
          let changed = false;
          for (const i of spots) {
            if (cand[i] & ~mask) {
              cand[i] &= mask;
              changed = true;
            }
          }
          if (changed) return true;
        }
      }
    }
    return false;
  }

  // ---------- Generowanie ----------

  const LEVELS = {
    easy: { label: "Łatwy", minGivens: 36, logic: 1 },
    medium: { label: "Średni", minGivens: 28, logic: 1 },
    hard: { label: "Trudny", minGivens: 22, logic: 2, needsAdvanced: true },
    expert: { label: "Ekspert", minGivens: 17, logic: 0 },
  };

  // Czy łamigłówka pasuje do poziomu: ma jedno rozwiązanie i daje się rozwiązać
  // technikami z poziomu (ekspert: dowolnie, byle jednoznacznie).
  function fits(cells, level) {
    if (countSolutions(cells) !== 1) return false;
    if (!level.logic) return true;
    return logicSolve(cells, level.logic) >= 0;
  }

  function carve(full, level, random) {
    const puzzle = full.slice();
    // Pola zdejmujemy parami symetrycznymi względem środka, jak w gazetowych sudoku.
    const order = shuffle(Array.from({ length: 41 }, (_, i) => i), random);
    let givens = 81;
    for (const i of order) {
      const j = 80 - i;
      const pair = i === j ? [i] : [i, j];
      if (givens - pair.length < level.minGivens) continue;
      for (const k of pair) puzzle[k] = 0;
      if (fits(puzzle, level)) {
        givens -= pair.length;
      } else {
        for (const k of pair) puzzle[k] = full[k];
      }
    }
    return puzzle;
  }

  function grade(puzzle) {
    if (logicSolve(puzzle, 1) >= 0) return 1;
    if (logicSolve(puzzle, 2) >= 0) return 2;
    return 3;
  }

  function generate(levelId, random = Math.random) {
    const level = LEVELS[levelId] || LEVELS.medium;
    let fallback = null;
    // Kilka podejść, żeby trafić w wymaganą trudność; najczęściej wystarcza pierwsze.
    for (let attempt = 0; attempt < 12; attempt++) {
      const full = search(new Array(81).fill(0), 1, random).solution;
      const puzzle = carve(full, level, random);
      const g = grade(puzzle);
      const result = { puzzle, solution: full, level: levelId };
      if (!fallback) fallback = result;
      if (levelId === "hard" && g !== 2) continue;
      if (levelId === "expert" && g !== 3) continue;
      if (levelId === "medium" && puzzle.filter(Boolean).length > 32) continue;
      return result;
    }
    return fallback;
  }

  // Kandydaci dla pola przy obecnym stanie planszy (do automatycznych notatek).
  function candidates(cells, i) {
    if (cells[i]) return 0;
    let mask = ALL;
    for (const p of PEERS[i]) if (cells[p]) mask &= ~(1 << cells[p]);
    return mask;
  }

  root.SudokuEngine = {
    LEVELS,
    PEERS,
    UNITS,
    rowOf,
    colOf,
    boxOf,
    solve,
    countSolutions,
    logicSolve,
    grade,
    generate,
    candidates,
    digitsOf,
  };
})(typeof self !== "undefined" ? self : globalThis);
