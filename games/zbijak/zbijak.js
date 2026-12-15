// Zbijak: stuknij grupę co najmniej dwóch stykających się klocków jednego koloru, żeby ją zbić.
// Klocki nad nią spadają, a puste kolumny się zsuwają. Duże grupy są warte dużo więcej.

(() => {
  const { $, load, save, record, cover, pick, canvas, colors: C } = Solo;
  const COLS = 10;
  const ROWS = 12;
  const PALETTE = [C.pink, C.yellow, C.mint, C.violet, C.orange];
  const CELL = 36;
  const cv = $("board");
  const ctx = canvas(cv, COLS * CELL, ROWS * CELL);
  let colors = Number(load("zbijak-colors", 4));
  let grid, score, history, preview;

  // grid[c][r]: kolumny od dołu, null = puste
  function newGame() {
    grid = Array.from({ length: COLS }, () => Array.from({ length: ROWS }, () => Math.floor(Math.random() * colors)));
    score = 0;
    history = [];
    preview = null;
    draw();
    hud();
  }

  function group(c, r) {
    const color = grid[c]?.[r];
    if (color == null) return [];
    const seen = new Set([`${c},${r}`]);
    const stack = [[c, r]];
    const out = [];
    while (stack.length) {
      const [x, y] = stack.pop();
      out.push([x, y]);
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const k = `${nx},${ny}`;
        if (!seen.has(k) && grid[nx]?.[ny] === color) {
          seen.add(k);
          stack.push([nx, ny]);
        }
      }
    }
    return out;
  }

  function anyMove() {
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < grid[c].length; r++) {
        if (grid[c][r] == null) continue;
        if (grid[c][r + 1] === grid[c][r] || grid[c + 1]?.[r] === grid[c][r]) return true;
      }
    }
    return false;
  }

  function remove(cells) {
    history.push({ grid: JSON.stringify(grid), score });
    cells.forEach(([c, r]) => (grid[c][r] = null));
    grid = grid.map((col) => col.filter((v) => v != null));
    grid = grid.filter((col) => col.length).concat([]);
    while (grid.length < COLS) grid.push([]);
    score += (cells.length - 1) ** 2;
    if (!anyMove()) end();
  }

  function end() {
    const left = grid.reduce((a, col) => a + col.length, 0);
    if (left === 0) score += 1000;
    const r = record(`zbijak-best-${colors}`, score);
    hud();
    setTimeout(() => cover(left ? "Koniec ruchów" : "Plansza czysta!", `${Solo.plural(score, "punkt", "punkty", "punktów")}, zostało klocków: ${left}.${left ? "" : " Bonus 1000!"}${r.isNew && score ? " Nowy rekord!" : ""}`, "Nowa plansza", newGame), 400);
  }

  function hud() {
    $("score").textContent = score;
    $("best").textContent = load(`zbijak-best-${colors}`, 0);
    $("undo").disabled = !history.length;
    $("group").textContent = preview && preview.length > 1 ? `+${(preview.length - 1) ** 2}` : "";
  }

  function draw() {
    ctx.fillStyle = C.deep;
    ctx.fillRect(0, 0, COLS * CELL, ROWS * CELL);
    const hl = new Set((preview || []).map(([c, r]) => `${c},${r}`));
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < grid[c].length; r++) {
        const x = c * CELL;
        const y = (ROWS - 1 - r) * CELL;
        ctx.fillStyle = PALETTE[grid[c][r]];
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 2, CELL - 4, CELL - 4, 7);
        ctx.fill();
        ctx.fillStyle = "rgba(18,15,61,0.18)";
        ctx.fillRect(x + 5, y + CELL - 9, CELL - 10, 4);
        if (hl.has(`${c},${r}`)) {
          ctx.strokeStyle = C.ivory;
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }
    }
  }

  function cellAt(e) {
    const rect = cv.getBoundingClientRect();
    const c = Math.floor(((e.clientX - rect.left) / rect.width) * COLS);
    const r = ROWS - 1 - Math.floor(((e.clientY - rect.top) / rect.height) * ROWS);
    return [c, r];
  }

  // Pierwsze stuknięcie pokazuje grupę i jej wartość, drugie w tę samą grupę ją zbija.
  cv.addEventListener("click", (e) => {
    const [c, r] = cellAt(e);
    const g = group(c, r);
    if (g.length < 2) {
      preview = null;
    } else if (preview && preview.some(([x, y]) => x === c && y === r)) {
      preview = null;
      remove(g);
    } else preview = g;
    draw();
    hud();
  });
  $("undo").addEventListener("click", () => {
    const h = history.pop();
    if (!h) return;
    grid = JSON.parse(h.grid);
    score = h.score;
    preview = null;
    draw();
    hud();
  });
  $("new-game").addEventListener("click", newGame);
  pick($("colors"), String(colors), (v) => {
    colors = Number(v);
    save("zbijak-colors", colors);
    newGame();
  });
  newGame();
})();
