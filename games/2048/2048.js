// 2048 dla jednej osoby. Zwykły skrypt (nie moduł), więc działa też otwarty z dysku.
// Ruch: przesunięcie palcem po planszy albo strzałki / WASD. Jeden ruch można cofnąć.
// Gra zapisuje się po każdym ruchu w localStorage pod kluczem "2048".

(() => {
  const SIZE = 4;
  const STORE_KEY = "2048";
  const SWIPE_MIN = 24; // px
  const SLIDE_MS = 120;
  const VECTORS = { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] };
  const KEYS = {
    ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
    a: "left", d: "right", w: "up", s: "down",
  };

  const tilesEl = document.getElementById("tiles");
  const boardEl = document.getElementById("board");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const undoBtn = document.getElementById("undo");
  const cover = document.getElementById("cover");
  const coverTitle = document.getElementById("cover-title");
  const coverText = document.getElementById("cover-text");
  const coverMain = document.getElementById("cover-main");
  const coverUndo = document.getElementById("cover-undo");
  const live = document.getElementById("live");

  // grid: tablica 16 pól, w każdym płytka { id, v, r, c, el } albo null.
  let grid, score, best, won, keepPlaying, undo, nextId = 1;

  // ---------- Zapis ----------

  function load() {
    try {
      return JSON.parse(localStorage.getItem(STORE_KEY)) || null;
    } catch {
      return null;
    }
  }

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        cells: values(), score, best, won, keepPlaying, undo,
      }));
    } catch {
      // Brak miejsca albo tryb prywatny: gra działa dalej bez zapisu.
    }
  }

  function values() {
    return grid.map((t) => (t ? t.v : 0));
  }

  // ---------- Płytki ----------

  function makeTile(v, i) {
    return { id: nextId++, v, r: Math.floor(i / SIZE), c: i % SIZE, el: null };
  }

  function tileClass(v) {
    const digits = String(v).length;
    return `tile ${v > 2048 ? "vbig" : `v${v}`}${digits >= 3 ? ` d${Math.min(digits, 5)}` : ""}`;
  }

  function place(tile) {
    tile.el.style.setProperty("--r", tile.r);
    tile.el.style.setProperty("--c", tile.c);
  }

  function draw(tile, extra = "") {
    const el = document.createElement("div");
    el.className = `${tileClass(tile.v)}${extra ? ` ${extra}` : ""}`;
    el.textContent = tile.v;
    tile.el = el;
    place(tile);
    tilesEl.appendChild(el);
  }

  function addRandomTile() {
    const empty = [];
    grid.forEach((t, i) => { if (!t) empty.push(i); });
    if (!empty.length) return null;
    const i = empty[Math.floor(Math.random() * empty.length)];
    const tile = makeTile(Math.random() < 0.9 ? 2 : 4, i);
    grid[i] = tile;
    return tile;
  }

  // Rysuje całą planszę od nowa, bez animacji (start, wczytanie, cofnięcie).
  function redraw() {
    tilesEl.innerHTML = "";
    grid.forEach((t) => { if (t) draw(t); });
  }

  // ---------- Gra ----------

  function newGame() {
    grid = Array(SIZE * SIZE).fill(null);
    score = 0;
    won = false;
    keepPlaying = false;
    undo = null;
    addRandomTile();
    addRandomTile();
    redraw();
    hideCover();
    update();
    save();
  }

  function restore(data) {
    grid = data.cells.map((v, i) => (v ? makeTile(v, i) : null));
    score = data.score || 0;
    won = !!data.won;
    keepPlaying = !!data.keepPlaying;
    undo = data.undo || null;
    redraw();
    update();
    checkEnd();
  }

  function snapshot() {
    return { cells: values(), score };
  }

  function canMove() {
    for (let i = 0; i < SIZE * SIZE; i++) {
      const t = grid[i];
      if (!t) return true;
      const r = Math.floor(i / SIZE);
      const c = i % SIZE;
      if (c < SIZE - 1 && grid[i + 1] && grid[i + 1].v === t.v) return true;
      if (r < SIZE - 1 && grid[i + SIZE] && grid[i + SIZE].v === t.v) return true;
    }
    return false;
  }

  function move(dir) {
    if (!cover.hidden) return;
    const [dr, dc] = VECTORS[dir];
    const rows = [0, 1, 2, 3];
    const cols = [0, 1, 2, 3];
    if (dr === 1) rows.reverse();
    if (dc === 1) cols.reverse();

    const before = snapshot();
    const fresh = new Set(); // płytki powstałe z połączenia w tym ruchu
    const gone = []; // płytki, które wjechały w połączenie i znikają
    let moved = false;
    let gained = 0;
    const inside = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;

    for (const r of rows) {
      for (const c of cols) {
        const t = grid[r * SIZE + c];
        if (!t) continue;
        let pr = r;
        let pc = c;
        while (inside(pr + dr, pc + dc) && !grid[(pr + dr) * SIZE + pc + dc]) {
          pr += dr;
          pc += dc;
        }
        const nr = pr + dr;
        const nc = pc + dc;
        const next = inside(nr, nc) ? grid[nr * SIZE + nc] : null;
        grid[r * SIZE + c] = null;

        if (next && next.v === t.v && !fresh.has(next)) {
          const merged = makeTile(t.v * 2, nr * SIZE + nc);
          grid[nr * SIZE + nc] = merged;
          fresh.add(merged);
          t.r = nr;
          t.c = nc;
          gone.push(t, next);
          gained += merged.v;
          moved = true;
        } else {
          grid[pr * SIZE + pc] = t;
          if (pr !== r || pc !== c) moved = true;
          t.r = pr;
          t.c = pc;
        }
      }
    }

    if (!moved) return;

    undo = before;
    score += gained;

    // Animacja: stare płytki jadą na nowe miejsca, połączone znikają pod nową.
    grid.forEach((t) => { if (t && t.el) place(t); });
    for (const t of gone) {
      place(t);
      t.el.classList.add("is-gone");
      const el = t.el;
      setTimeout(() => el.remove(), SLIDE_MS);
    }
    for (const t of fresh) draw(t, "is-merged");
    const added = addRandomTile();
    if (added) draw(added, "is-new");

    update();
    checkEnd();
    save();
  }

  function undoMove() {
    if (!undo) return;
    restore({ cells: undo.cells, score: undo.score, won, keepPlaying, undo: null });
    hideCover();
    save();
  }

  function update() {
    if (score > (best || 0)) best = score;
    scoreEl.textContent = score;
    bestEl.textContent = best || 0;
    undoBtn.disabled = !undo;
  }

  // ---------- Koniec gry ----------

  function checkEnd() {
    if (!won && grid.some((t) => t && t.v >= 2048)) {
      won = true;
      if (!keepPlaying) {
        showCover("2048!", `Udało się, masz ${score} punktów. Grasz dalej o wyższy wynik?`, "Graj dalej", () => {
          keepPlaying = true;
          hideCover();
          save();
        }, false);
        return;
      }
    }
    if (!canMove()) {
      showCover("Koniec ruchów", `Wynik: ${score}.${score >= best ? " To Twój rekord!" : ""}`, "Nowa gra", newGame, !!undo);
    }
  }

  function showCover(title, text, mainLabel, onMain, allowUndo) {
    coverTitle.textContent = title;
    coverText.textContent = text;
    coverMain.textContent = mainLabel;
    coverMain.onclick = onMain;
    coverUndo.hidden = !allowUndo;
    // Pokazujemy po zakończeniu animacji ostatniego ruchu.
    setTimeout(() => {
      cover.hidden = false;
      live.textContent = `${title} ${text}`;
      coverMain.focus();
    }, SLIDE_MS + 200);
  }

  function hideCover() {
    cover.hidden = true;
  }

  // ---------- Sterowanie ----------

  let start = null;

  boardEl.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
  });

  boardEl.addEventListener("pointerup", (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    start = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return;
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? "right" : "left");
    else move(dy > 0 ? "down" : "up");
  });

  boardEl.addEventListener("pointercancel", () => { start = null; });

  document.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest("input, textarea, select")) return;
    const dir = KEYS[e.key] || KEYS[e.key.toLowerCase?.()];
    if (!dir) return;
    e.preventDefault();
    move(dir);
  });

  undoBtn.addEventListener("click", undoMove);
  coverUndo.addEventListener("click", undoMove);
  document.getElementById("new-game").addEventListener("click", () => {
    if (score > 0 && cover.hidden && !confirmNewGame()) return;
    confirmUntil = 0;
    newGameBtn.textContent = "Nowa gra";
    newGame();
  });

  // Nowa gra w trakcie: drugie dotknięcie w ciągu 3 s potwierdza (bez okienka confirm).
  let confirmUntil = 0;
  const newGameBtn = document.getElementById("new-game");
  function confirmNewGame() {
    if (Date.now() < confirmUntil) return true;
    confirmUntil = Date.now() + 3000;
    newGameBtn.textContent = "Na pewno? Dotknij jeszcze raz";
    setTimeout(() => { newGameBtn.textContent = "Nowa gra"; }, 3000);
    return false;
  }

  // ---------- Start ----------

  const saved = load();
  best = saved?.best || 0;
  if (saved && Array.isArray(saved.cells) && saved.cells.length === SIZE * SIZE && saved.cells.some(Boolean)) {
    restore(saved);
  } else {
    newGame();
  }
})();
