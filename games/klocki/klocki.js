// Klocki: układaj spadające figury tak, żeby wypełniały całe rzędy.
// Dotyk: przeciągnij w bok, żeby przesunąć, stuknij, żeby obrócić, szybko pociągnij w dół, żeby zrzucić.

(() => {
  const { $, canvas, loop, record, load, cover, onHide, colors: C, vibrate } = Solo;
  const COLS = 10;
  const ROWS = 20;
  const CELL = 24;
  const W = COLS * CELL;
  const H = ROWS * CELL;
  const SHAPES = {
    I: [[0, 1], [1, 1], [2, 1], [3, 1]],
    O: [[1, 0], [2, 0], [1, 1], [2, 1]],
    T: [[1, 0], [0, 1], [1, 1], [2, 1]],
    S: [[1, 0], [2, 0], [0, 1], [1, 1]],
    Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
    J: [[0, 0], [0, 1], [1, 1], [2, 1]],
    L: [[2, 0], [0, 1], [1, 1], [2, 1]],
  };
  const TINT = { I: C.sky, O: C.yellow, T: C.violet, S: C.green, Z: C.pink, J: C.mint, L: C.orange };
  const LINE_POINTS = [0, 100, 300, 500, 800];

  const ctx = canvas($("board"), W, H);
  const nextCtx = canvas($("next"), 4 * 14, 2 * 14 + 4);
  let grid, piece, nextType, bag, score, lines, level, fall, over, clearing;

  const game = loop((dt) => {
    if (clearing) {
      clearing.t -= dt;
      if (clearing.t <= 0) finishClear();
    } else {
      fall += dt;
      const speed = Math.max(0.06, 0.8 * Math.pow(0.85, level - 1));
      if (fall >= speed) {
        fall = 0;
        if (!tryMove(0, 1)) lock();
      }
    }
    draw();
    return !over;
  });

  function takeType() {
    if (!bag.length) bag = Solo.shuffle(Object.keys(SHAPES));
    return bag.pop();
  }

  function spawn() {
    const type = nextType;
    nextType = takeType();
    piece = { type, cells: SHAPES[type].map(([x, y]) => [x, y]), x: 3, y: 0 };
    drawNext();
    if (!fits(piece.cells, piece.x, piece.y)) gameOver();
  }

  function fits(cells, px, py) {
    return cells.every(([x, y]) => {
      const gx = px + x;
      const gy = py + y;
      return gx >= 0 && gx < COLS && gy < ROWS && (gy < 0 || !grid[gy][gx]);
    });
  }

  function tryMove(dx, dy) {
    if (over || clearing || !game.running) return false;
    if (!fits(piece.cells, piece.x + dx, piece.y + dy)) return false;
    piece.x += dx;
    piece.y += dy;
    return true;
  }

  function rotate() {
    if (over || clearing || piece.type === "O" || !game.running) return;
    const size = piece.type === "I" ? 4 : 3;
    const turned = piece.cells.map(([x, y]) => [size - 1 - y, x]);
    for (const kick of [0, -1, 1, -2, 2]) {
      if (fits(turned, piece.x + kick, piece.y)) {
        piece.cells = turned;
        piece.x += kick;
        return;
      }
    }
  }

  function hardDrop() {
    if (over || clearing || !game.running) return;
    let d = 0;
    while (tryMove(0, 1)) d++;
    score += d * 2;
    lock();
  }

  function lock() {
    for (const [x, y] of piece.cells) {
      if (piece.y + y < 0) return gameOver();
      grid[piece.y + y][piece.x + x] = piece.type;
    }
    const full = grid.map((row, i) => (row.every(Boolean) ? i : -1)).filter((i) => i >= 0);
    if (full.length) {
      clearing = { rows: full, t: 0.18 };
      vibrate(full.length * 20);
      piece = null;
    } else spawn();
    fall = 0;
    hud();
  }

  function finishClear() {
    const n = clearing.rows.length;
    grid = grid.filter((_, i) => !clearing.rows.includes(i));
    while (grid.length < ROWS) grid.unshift(Array(COLS).fill(null));
    clearing = null;
    lines += n;
    score += LINE_POINTS[n] * level;
    level = 1 + Math.floor(lines / 10);
    hud();
    spawn();
  }

  function hud() {
    $("score").textContent = score;
    $("lines").textContent = lines;
    $("level").textContent = level;
  }

  function ghostY() {
    let y = piece.y;
    while (fits(piece.cells, piece.x, y + 1)) y++;
    return y;
  }

  function block(c, x, y, color, size = CELL, alpha = 1) {
    c.globalAlpha = alpha;
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x * size + 1, y * size + 1, size - 2, size - 2, 4);
    c.fill();
    c.fillStyle = "rgba(18,15,61,0.18)";
    c.fillRect(x * size + 3, y * size + size - 6, size - 6, 3);
    c.globalAlpha = 1;
  }

  function draw() {
    ctx.fillStyle = C.deep;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    for (let x = 1; x < COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * CELL, 0);
      ctx.lineTo(x * CELL, H);
      ctx.stroke();
    }
    grid.forEach((row, y) =>
      row.forEach((t, x) => {
        if (!t) return;
        const flashing = clearing && clearing.rows.includes(y);
        block(ctx, x, y, flashing ? C.ivory : TINT[t]);
      }),
    );
    if (piece) {
      const gy = ghostY();
      for (const [x, y] of piece.cells) block(ctx, piece.x + x, gy + y, TINT[piece.type], CELL, 0.22);
      for (const [x, y] of piece.cells) if (piece.y + y >= 0) block(ctx, piece.x + x, piece.y + y, TINT[piece.type]);
    }
  }

  function drawNext() {
    nextCtx.clearRect(0, 0, 56, 32);
    const cells = SHAPES[nextType];
    const offY = nextType === "I" ? -1 : 0;
    for (const [x, y] of cells) block(nextCtx, x, y + offY + (nextType === "I" ? 0.5 : 0), TINT[nextType], 14);
  }

  function newGame() {
    grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    bag = [];
    score = 0;
    lines = 0;
    level = 1;
    fall = 0;
    over = false;
    clearing = null;
    nextType = takeType();
    $("best").textContent = load("klocki-best", 0);
    hud();
    game.start();
    spawn();
  }

  function gameOver() {
    over = true;
    game.stop();
    const r = record("klocki-best", score);
    $("best").textContent = r.best;
    vibrate(150);
    cover("Koniec gry", `${Solo.plural(score, "punkt", "punkty", "punktów")}, ${Solo.plural(lines, "linia", "linie", "linii")}.${r.isNew && score ? " Nowy rekord!" : ""}`, "Jeszcze raz", newGame);
  }

  // ---------- Sterowanie dotykiem ----------
  const frame = $("frame");
  let touch = null;
  frame.addEventListener("pointerdown", (e) => {
    touch = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false, id: e.pointerId };
    frame.setPointerCapture?.(e.pointerId);
  });
  frame.addEventListener("pointermove", (e) => {
    if (!touch || e.pointerId !== touch.id) return;
    const step = frame.getBoundingClientRect().width / COLS;
    while (e.clientX - touch.x > step) { tryMove(1, 0); touch.x += step; touch.moved = true; }
    while (touch.x - e.clientX > step) { tryMove(-1, 0); touch.x -= step; touch.moved = true; }
    while (e.clientY - touch.y > step) { if (tryMove(0, 1)) score += 1; touch.y += step; touch.moved = true; }
  });
  frame.addEventListener("pointerup", (e) => {
    if (!touch || e.pointerId !== touch.id) return;
    const dt = performance.now() - touch.t;
    const dy = e.clientY - touch.sy;
    const dx = e.clientX - touch.sx;
    if (dy > 60 && dt < 250 && Math.abs(dy) > Math.abs(dx) * 2) hardDrop();
    else if (!touch.moved && Math.hypot(dx, dy) < 12) rotate();
    touch = null;
    hud();
  });
  frame.addEventListener("pointercancel", () => { touch = null; });

  const actions = { left: () => tryMove(-1, 0), right: () => tryMove(1, 0), rotate, down: () => tryMove(0, 1) && (score += 1), drop: hardDrop };
  let repeat = null;
  $("pad").addEventListener("pointerdown", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    e.preventDefault();
    const act = actions[b.dataset.act];
    act();
    clearInterval(repeat);
    if (b.dataset.act !== "rotate" && b.dataset.act !== "drop") {
      repeat = setTimeout(() => (repeat = setInterval(act, 60)), 220);
    }
  });
  const stopRepeat = () => { clearTimeout(repeat); clearInterval(repeat); };
  document.addEventListener("pointerup", stopRepeat);
  document.addEventListener("pointercancel", stopRepeat);
  document.addEventListener("keydown", (e) => {
    const map = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "rotate", ArrowDown: "down", " ": "drop" };
    if (!map[e.key]) return;
    e.preventDefault();
    actions[map[e.key]]();
    hud();
  });
  onHide(() => {
    if (game.running) {
      game.stop();
      cover("Pauza", "", "Graj dalej", () => game.start());
    }
  });
  cover("Klocki", "Przeciągaj palcem w bok, stuknij, żeby obrócić, a szybkim ruchem w dół zrzuć klocek.", "Start", newGame);
  grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  draw();
})();
