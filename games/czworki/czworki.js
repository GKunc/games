// Czwórki: wrzucaj żetony do kolumn i ułóż cztery w linii przed komputerem.
// Komputer liczy ruchy do przodu (minimax z cięciem alfa-beta), głębokość zależy od poziomu.

(() => {
  const { $, load, save, cover, pick } = Solo;
  const COLS = 7;
  const ROWS = 6;
  const DEPTH = { latwy: 2, sredni: 4, trudny: 7 };
  const boardEl = $("board");
  let level = load("czworki-level", "sredni");
  let grid, turn, over, last, stats = load("czworki-stats", { w: 0, l: 0, d: 0 });

  const at = (g, r, c) => g[r * COLS + c];

  function dropRow(g, c) {
    for (let r = ROWS - 1; r >= 0; r--) if (!at(g, r, c)) return r;
    return -1;
  }

  function winner(g) {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const p = at(g, r, c);
        if (!p) continue;
        for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
          const cells = [[r, c]];
          for (let k = 1; k < 4; k++) {
            const rr = r + dr * k;
            const cc = c + dc * k;
            if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS || at(g, rr, cc) !== p) break;
            cells.push([rr, cc]);
          }
          if (cells.length === 4) return { p, cells };
        }
      }
    }
    return null;
  }

  function evalWindow(w, me) {
    const mine = w.filter((x) => x === me).length;
    const theirs = w.filter((x) => x && x !== me).length;
    if (mine && theirs) return 0;
    if (mine === 3) return 6;
    if (mine === 2) return 2;
    if (theirs === 3) return -8;
    if (theirs === 2) return -2;
    return 0;
  }

  function heuristic(g, me) {
    let s = 0;
    for (let r = 0; r < ROWS; r++) if (at(g, r, 3) === me) s += 3;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
          const er = r + dr * 3;
          const ec = c + dc * 3;
          if (er < 0 || er >= ROWS || ec < 0 || ec >= COLS) continue;
          s += evalWindow([0, 1, 2, 3].map((k) => at(g, r + dr * k, c + dc * k)), me);
        }
      }
    }
    return s;
  }

  const ORDER = [3, 2, 4, 1, 5, 0, 6];

  function minimax(g, depth, alpha, beta, maxing) {
    const w = winner(g);
    if (w) return w.p === 2 ? 100000 + depth : -100000 - depth;
    if (g.every(Boolean)) return 0;
    if (depth === 0) return heuristic(g, 2);
    let best = maxing ? -Infinity : Infinity;
    for (const c of ORDER) {
      const r = dropRow(g, c);
      if (r < 0) continue;
      g[r * COLS + c] = maxing ? 2 : 1;
      const v = minimax(g, depth - 1, alpha, beta, !maxing);
      g[r * COLS + c] = 0;
      if (maxing) { best = Math.max(best, v); alpha = Math.max(alpha, v); }
      else { best = Math.min(best, v); beta = Math.min(beta, v); }
      if (alpha >= beta) break;
    }
    return best;
  }

  function aiMove() {
    const g = grid.slice();
    let bestC = -1;
    let bestV = -Infinity;
    for (const c of ORDER) {
      const r = dropRow(g, c);
      if (r < 0) continue;
      g[r * COLS + c] = 2;
      let v = minimax(g, DEPTH[level] - 1, -Infinity, Infinity, false);
      if (level === "latwy") v += Math.random() * 12;
      g[r * COLS + c] = 0;
      if (v > bestV) { bestV = v; bestC = c; }
    }
    return bestC;
  }

  function newGame() {
    grid = Array(ROWS * COLS).fill(0);
    turn = 1;
    over = false;
    last = -1;
    render();
    $("status").textContent = "Twój ruch: stuknij kolumnę.";
  }

  function render(win) {
    const winSet = new Set((win?.cells || []).map(([r, c]) => r * COLS + c));
    boardEl.innerHTML = grid
      .map((v, i) => `<span class="c4${v ? ` p${v}` : ""}${i === last ? " is-last" : ""}${winSet.has(i) ? " is-win" : ""}" data-c="${i % COLS}"></span>`)
      .join("");
    $("w").textContent = stats.w;
    $("l").textContent = stats.l;
    $("d").textContent = stats.d;
  }

  function place(c, p) {
    const r = dropRow(grid, c);
    if (r < 0) return false;
    grid[r * COLS + c] = p;
    last = r * COLS + c;
    const w = winner(grid);
    if (w || grid.every(Boolean)) {
      over = true;
      render(w);
      const key = !w ? "d" : w.p === 1 ? "w" : "l";
      stats[key]++;
      save("czworki-stats", stats);
      render(w);
      const msg = !w ? ["Remis", "Plansza pełna i nikt nie ułożył czwórki."] : w.p === 1 ? ["Wygrana!", "Ułożyłeś czwórkę przed komputerem."] : ["Przegrana", "Komputer ułożył czwórkę."];
      $("status").textContent = "";
      setTimeout(() => cover(msg[0], msg[1], "Jeszcze raz", newGame), 900);
    } else render();
    return true;
  }

  boardEl.addEventListener("click", (e) => {
    const cell = e.target.closest(".c4");
    if (!cell || over || turn !== 1) return;
    if (!place(Number(cell.dataset.c), 1) || over) return;
    turn = 2;
    $("status").textContent = "Komputer myśli…";
    setTimeout(() => {
      place(aiMove(), 2);
      turn = 1;
      if (!over) $("status").textContent = "Twój ruch.";
    }, 350);
  });
  pick($("level"), level, (v) => {
    level = v;
    save("czworki-level", v);
    newGame();
  });
  $("new-game").addEventListener("click", newGame);
  newGame();
})();
