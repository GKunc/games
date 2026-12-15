// Reversi: połóż pionek tak, żeby zamknąć pionki komputera w linii między swoimi. Zamknięte zmieniają kolor.

(() => {
  const { $, load, save, cover, pick } = Solo;
  const N = 8;
  const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  // Wagi pól: rogi są bezcenne, pola obok rogów niebezpieczne.
  const WEIGHTS = [
    120, -20, 20, 5, 5, 20, -20, 120,
    -20, -40, -5, -5, -5, -5, -40, -20,
    20, -5, 15, 3, 3, 15, -5, 20,
    5, -5, 3, 3, 3, 3, -5, 5,
    5, -5, 3, 3, 3, 3, -5, 5,
    20, -5, 15, 3, 3, 15, -5, 20,
    -20, -40, -5, -5, -5, -5, -40, -20,
    120, -20, 20, 5, 5, 20, -20, 120,
  ];
  const DEPTH = { latwy: 1, sredni: 3, trudny: 5 };
  const boardEl = $("board");
  let level = load("reversi-level", "sredni");
  let grid, turn, busy, last, stats = load("reversi-stats", { w: 0, l: 0, d: 0 });

  function flips(g, i, p) {
    if (g[i]) return [];
    const r = Math.floor(i / N);
    const c = i % N;
    const out = [];
    for (const [dr, dc] of DIRS) {
      const line = [];
      let rr = r + dr;
      let cc = c + dc;
      while (rr >= 0 && cc >= 0 && rr < N && cc < N && g[rr * N + cc] === 3 - p) {
        line.push(rr * N + cc);
        rr += dr;
        cc += dc;
      }
      if (line.length && rr >= 0 && cc >= 0 && rr < N && cc < N && g[rr * N + cc] === p) out.push(...line);
    }
    return out;
  }

  function movesFor(g, p) {
    const list = [];
    for (let i = 0; i < N * N; i++) {
      const f = flips(g, i, p);
      if (f.length) list.push({ i, f });
    }
    return list;
  }

  function apply(g, m, p) {
    const n = g.slice();
    n[m.i] = p;
    m.f.forEach((x) => (n[x] = p));
    return n;
  }

  function score(g) {
    let s = 0;
    for (let i = 0; i < N * N; i++) if (g[i]) s += (g[i] === 2 ? 1 : -1) * WEIGHTS[i];
    s += 5 * (movesFor(g, 2).length - movesFor(g, 1).length);
    return s;
  }

  function search(g, depth, alpha, beta, p) {
    const ms = movesFor(g, p);
    if (depth === 0 || (!ms.length && !movesFor(g, 3 - p).length)) {
      if (!ms.length && !movesFor(g, 3 - p).length) {
        const d = count(g, 2) - count(g, 1);
        return d * 1000;
      }
      return score(g);
    }
    if (!ms.length) return search(g, depth - 1, alpha, beta, 3 - p);
    if (p === 2) {
      let best = -Infinity;
      for (const m of ms) {
        best = Math.max(best, search(apply(g, m, 2), depth - 1, alpha, beta, 1));
        alpha = Math.max(alpha, best);
        if (alpha >= beta) break;
      }
      return best;
    }
    let best = Infinity;
    for (const m of ms) {
      best = Math.min(best, search(apply(g, m, 1), depth - 1, alpha, beta, 2));
      beta = Math.min(beta, best);
      if (alpha >= beta) break;
    }
    return best;
  }

  const count = (g, p) => g.filter((v) => v === p).length;

  function aiPick() {
    const ms = movesFor(grid, 2);
    let best = null;
    let bestV = -Infinity;
    for (const m of ms) {
      let v = search(apply(grid, m, 2), DEPTH[level] - 1, -Infinity, Infinity, 1);
      if (level === "latwy") v += Math.random() * 60;
      if (v > bestV) { bestV = v; best = m; }
    }
    return best;
  }

  function newGame() {
    grid = Array(N * N).fill(0);
    grid[27] = grid[36] = 2;
    grid[28] = grid[35] = 1;
    turn = 1;
    busy = false;
    last = -1;
    render();
  }

  function render() {
    const hints = turn === 1 && !busy ? new Set(movesFor(grid, 1).map((m) => m.i)) : new Set();
    boardEl.innerHTML = grid
      .map((v, i) => `<button type="button" class="rv${hints.has(i) ? " is-hint" : ""}" data-i="${i}" aria-label="${v === 1 ? "twój pionek" : v === 2 ? "pionek komputera" : hints.has(i) ? "możliwy ruch" : "puste pole"}">${v ? `<span class="disc p${v}${i === last ? " is-last" : ""}"></span>` : ""}</button>`)
      .join("");
    $("me").textContent = count(grid, 1);
    $("ai").textContent = count(grid, 2);
    $("record").textContent = `${stats.w}–${stats.l}`;
  }

  function finish() {
    const a = count(grid, 1);
    const b = count(grid, 2);
    const key = a > b ? "w" : a < b ? "l" : "d";
    stats[key]++;
    save("reversi-stats", stats);
    render();
    const title = { w: "Wygrana!", l: "Przegrana", d: "Remis" }[key];
    setTimeout(() => cover(title, `Ty ${a} : ${b} komputer.`, "Nowa gra", newGame), 700);
  }

  // Po ruchu gracza: komputer gra, jeśli może. Jeśli nie, gracz gra dalej albo gra się kończy.
  function afterPlayer() {
    if (movesFor(grid, 2).length) return aiTurn();
    if (movesFor(grid, 1).length) {
      $("status").textContent = "Komputer nie ma ruchu, grasz dalej.";
      return render();
    }
    finish();
  }

  function aiTurn() {
    turn = 2;
    busy = true;
    $("status").textContent = "Komputer myśli…";
    render();
    setTimeout(() => {
      const m = aiPick();
      grid = apply(grid, m, 2);
      last = m.i;
      busy = false;
      turn = 1;
      if (movesFor(grid, 1).length) {
        $("status").textContent = "Twój ruch.";
        render();
      } else if (movesFor(grid, 2).length) {
        $("status").textContent = "Nie masz ruchu, komputer gra dalej.";
        aiTurn();
      } else finish();
    }, 450);
  }

  boardEl.addEventListener("click", (e) => {
    const b = e.target.closest(".rv");
    if (!b || busy || turn !== 1) return;
    const i = Number(b.dataset.i);
    const f = flips(grid, i, 1);
    if (!f.length) return;
    grid = apply(grid, { i, f }, 1);
    last = i;
    afterPlayer();
  });
  pick($("level"), level, (v) => {
    level = v;
    save("reversi-level", v);
    newGame();
  });
  $("new-game").addEventListener("click", newGame);
  newGame();
  $("status").textContent = "Grasz czarnymi. Kropki pokazują możliwe ruchy.";
})();
