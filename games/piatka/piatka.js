// Piątka (kółko i krzyżyk do pięciu): ułóż pięć swoich znaków w linii przed komputerem na planszy 13×13.
// Komputer ocenia każde wolne pole: ile jego i twoich znaków stoi w liniach przez to pole.

(() => {
  const { $, load, save, cover, pick } = Solo;
  const N = 13;
  const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
  const boardEl = $("board");
  let level = load("piatka-level", "sredni");
  let grid, over, last, stats = load("piatka-stats", { w: 0, l: 0, d: 0 });

  const at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? -1 : grid[y * N + x]);

  function lineLen(i, p, dx, dy) {
    const x = i % N;
    const y = Math.floor(i / N);
    let count = 1;
    let open = 0;
    for (const s of [1, -1]) {
      let k = 1;
      while (at(x + dx * k * s, y + dy * k * s) === p) {
        count++;
        k++;
      }
      if (at(x + dx * k * s, y + dy * k * s) === 0) open++;
    }
    return { count, open };
  }

  function winLine(i, p) {
    const x = i % N;
    const y = Math.floor(i / N);
    for (const [dx, dy] of DIRS) {
      const cells = [i];
      for (const s of [1, -1]) {
        let k = 1;
        while (at(x + dx * k * s, y + dy * k * s) === p) {
          cells.push((y + dy * k * s) * N + x + dx * k * s);
          k++;
        }
      }
      if (cells.length >= 5) return cells;
    }
    return null;
  }

  const VALUE = (count, open) => {
    if (count >= 5) return 1e7;
    if (open === 0) return 0;
    return [0, 1, 12, 200, 5000][count] * (open === 2 ? 4 : 1);
  };

  function scoreCell(i, p) {
    let s = 0;
    for (const [dx, dy] of DIRS) {
      const { count, open } = lineLen(i, p, dx, dy);
      s += VALUE(count, open);
    }
    return s;
  }

  function aiPick() {
    let best = -1;
    let bestV = -1;
    for (let i = 0; i < N * N; i++) {
      if (grid[i]) continue;
      const x = i % N;
      const y = Math.floor(i / N);
      // Tylko pola w pobliżu istniejących znaków.
      let near = false;
      for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2 && !near; dx++) if (at(x + dx, y + dy) > 0) near = true;
      if (!near) continue;
      const attack = scoreCell(i, 2);
      const defend = scoreCell(i, 1);
      let v = attack * 1.1 + defend * (level === "trudny" ? 1 : 0.9);
      if (level === "latwy") v = attack * 0.6 + defend * 0.5 + Math.random() * 300;
      v += Math.random() * 2;
      if (v > bestV) { bestV = v; best = i; }
    }
    return best < 0 ? Math.floor((N * N) / 2) : best;
  }

  function newGame() {
    grid = Array(N * N).fill(0);
    over = false;
    last = -1;
    $("status").textContent = "Grasz krzyżykami. Stuknij pole.";
    render();
  }

  function render(win) {
    const ws = new Set(win || []);
    boardEl.innerHTML = grid
      .map((v, i) => `<button type="button" class="gm${v === 1 ? " x" : v === 2 ? " o" : ""}${i === last ? " is-last" : ""}${ws.has(i) ? " is-win" : ""}" data-i="${i}" aria-label="${v === 1 ? "krzyżyk" : v === 2 ? "kółko" : "puste"}"></button>`)
      .join("");
    $("w").textContent = stats.w;
    $("l").textContent = stats.l;
  }

  function finish(win, who) {
    over = true;
    const key = who === 1 ? "w" : who === 2 ? "l" : "d";
    stats[key]++;
    save("piatka-stats", stats);
    render(win);
    const msg = { w: ["Wygrana!", "Pięć krzyżyków w linii."], l: ["Przegrana", "Komputer ułożył pięć kółek."], d: ["Remis", "Plansza pełna."] }[key];
    $("status").textContent = "";
    setTimeout(() => cover(msg[0], msg[1], "Nowa gra", newGame), 900);
  }

  boardEl.addEventListener("click", (e) => {
    const b = e.target.closest(".gm");
    if (!b || over) return;
    const i = Number(b.dataset.i);
    if (grid[i]) return;
    grid[i] = 1;
    last = i;
    let w = winLine(i, 1);
    if (w) return finish(w, 1);
    if (grid.every(Boolean)) return finish(null, 0);
    const j = aiPick();
    grid[j] = 2;
    last = j;
    w = winLine(j, 2);
    if (w) return finish(w, 2);
    if (grid.every(Boolean)) return finish(null, 0);
    $("status").textContent = "Twój ruch.";
    render();
  });
  pick($("level"), level, (v) => {
    level = v;
    save("piatka-level", v);
    newGame();
  });
  $("new-game").addEventListener("click", newGame);
  newGame();
})();
