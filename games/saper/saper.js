// Saper: klasyczna gra dla jednej osoby. Zwykły skrypt (nie moduł), więc działa też otwarty z dysku.
// Dotknięcie odkrywa pole, przytrzymanie (albo prawy przycisk myszy) stawia flagę.
// Rekordy i statystyki zostają w localStorage pod kluczem "saper".

(() => {
  const LEVELS = {
    easy: { name: "Łatwy", rows: 9, cols: 9, mines: 10, text: "Plansza 9×9 z 10 minami. Na rozgrzewkę." },
    medium: { name: "Średni", rows: 16, cols: 12, mines: 32, text: "Plansza 12×16 z 32 minami. Trzeba już liczyć." },
    hard: { name: "Trudny", rows: 22, cols: 14, mines: 60, text: "Plansza 14×22 z 60 minami. Dla wytrwałych." },
  };
  const LEVEL_ORDER = ["easy", "medium", "hard"];
  const STORE_KEY = "saper";
  const LONG_PRESS_MS = 380;

  const ICONS = {
    mine: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.8 2.8M16.2 16.2 19 19M19 5l-2.8 2.8M7.8 16.2 5 19" stroke="#120F3D" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="12" r="6.2" fill="#120F3D"/><circle cx="9.8" cy="9.8" r="1.6" fill="#FFF4D6"/></svg>',
    flag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 21V3.5" stroke="#120F3D" stroke-width="2.4" stroke-linecap="round"/><path d="M8 4h10.5l-3 4.2 3 4.3H8z" fill="#D92D33" stroke="#120F3D" stroke-width="1.6" stroke-linejoin="round"/><path d="M4 21h7" stroke="#120F3D" stroke-width="2.4" stroke-linecap="round"/></svg>',
    cross: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19" stroke="#D92D33" stroke-width="3" stroke-linecap="round"/></svg>',
    flagStat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 21V3.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M8 4h10.5l-3 4.2 3 4.3H8z" fill="#FF6B6F" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    clock: '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M10 2.5h4"/></svg>',
  };

  const app = document.getElementById("app");

  // ---------- Zapis ----------

  function load() {
    try {
      const data = JSON.parse(localStorage.getItem(STORE_KEY)) || {};
      return { best: data.best || {}, played: data.played || {}, won: data.won || {}, level: data.level };
    } catch {
      return { best: {}, played: {}, won: {} };
    }
  }

  function save(data) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
    } catch {
      // Brak miejsca albo tryb prywatny: gra działa dalej bez zapisu.
    }
  }

  function escape(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  // ---------- Ekran startowy ----------

  function renderStart() {
    stopTimer();
    window.removeEventListener("resize", fitBoard);
    const data = load();
    const levels = LEVEL_ORDER.map((id) => {
      const lvl = LEVELS[id];
      const played = data.played[id] || 0;
      const won = data.won[id] || 0;
      const stats = played
        ? `Wygrane ${won} z ${played}${data.best[id] ? ` · rekord ${formatTime(data.best[id])}` : ""}`
        : "Jeszcze nie grane";
      return `<li>
        <button type="button" class="level" data-level="${id}">
          <span class="level-name">${escape(lvl.name)}</span>
          <span class="level-text">${escape(lvl.text)}</span>
          <span class="level-stats">${escape(stats)}</span>
        </button>
      </li>`;
    }).join("");

    app.innerHTML = `
      <section class="start">
        <h1 class="start-title">Saper</h1>
        <p class="start-lede">Odkryj wszystkie pola, pod którymi nie ma min. Liczba na polu mówi, ile min leży dookoła niego.</p>
        <h2 class="section-title">Wybierz poziom</h2>
        <ul class="levels">${levels}</ul>
        <section class="rules">
          <h2>Jak grać</h2>
          <ol>
            <li>Dotknij pola, żeby je odkryć. Pierwsze dotknięcie jest zawsze bezpieczne.</li>
            <li>Przytrzymaj pole, żeby postawić albo zdjąć flagę. Na komputerze użyj prawego przycisku myszy.</li>
            <li>Dotknij odkrytej liczby, gdy dookoła stoi już tyle flag, ile ona pokazuje: odkryjesz od razu resztę sąsiadów.</li>
            <li>Jeśli wolisz nie przytrzymywać, włącz tryb flag: wtedy dotknięcie stawia flagę, a przytrzymanie odkrywa.</li>
          </ol>
        </section>
      </section>`;

    app.querySelectorAll("[data-level]").forEach((btn) =>
      btn.addEventListener("click", () => startGame(btn.dataset.level)),
    );
  }

  // ---------- Stan gry ----------

  let level, R, C, M, cells, opened, flags, started, over, timerId, t0, flagMode = false;
  let view = {};

  function neighbors(i) {
    const r = Math.floor(i / C);
    const c = i % C;
    const out = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < R && nc >= 0 && nc < C) out.push(nr * C + nc);
      }
    }
    return out;
  }

  function startGame(id) {
    level = id;
    ({ rows: R, cols: C, mines: M } = LEVELS[level]);
    cells = [];
    opened = 0;
    flags = 0;
    started = false;
    over = false;
    stopTimer();

    const data = load();
    data.level = level;
    save(data);

    const cellHtml = Array.from({ length: R * C }, (_, i) => `<div class="cell" data-i="${i}"></div>`).join("");
    app.innerHTML = `
      <section class="saper">
        <div class="status-bar">
          <span class="level-tag">${escape(LEVELS[level].name)}</span>
          <span class="stat" id="mines-left" aria-label="Pozostałe miny"></span>
          <span class="stat" id="timer" aria-label="Czas gry">${ICONS.clock}<span>0:00</span></span>
        </div>
        <div class="board" id="board" aria-label="Plansza sapera" style="grid-template-columns:repeat(${C}, var(--cell-size))">${cellHtml}</div>
        <div class="result" id="result" hidden></div>
        <div class="game-actions">
          <button type="button" class="btn mode-btn" id="mode" aria-pressed="${flagMode}"></button>
          <button type="button" class="btn" data-action="restart">Nowa plansza</button>
          <button type="button" class="btn-quiet" data-action="menu">Zmień poziom</button>
        </div>
        <p class="hint">Przytrzymaj pole, żeby postawić flagę.</p>
      </section>`;

    view = {
      board: document.getElementById("board"),
      minesLeft: document.getElementById("mines-left"),
      timer: document.querySelector("#timer span"),
      result: document.getElementById("result"),
      mode: document.getElementById("mode"),
    };
    app.querySelectorAll(".cell").forEach((el) => {
      cells.push({ mine: false, adj: 0, open: false, flag: false, el });
    });

    view.mode.addEventListener("click", () => {
      flagMode = !flagMode;
      renderMode();
    });
    app.querySelector('[data-action="restart"]').addEventListener("click", () => startGame(level));
    app.querySelector('[data-action="menu"]').addEventListener("click", renderStart);
    bindBoard(view.board);

    renderMode();
    updateMines();
    fitBoard();
    window.addEventListener("resize", fitBoard);
  }

  function renderMode() {
    view.mode.setAttribute("aria-pressed", String(flagMode));
    view.mode.textContent = flagMode ? "Tryb: flagi" : "Tryb: odkrywanie";
  }

  // Rozmiar pola: cała plansza ma się zmieścić w szerokości ekranu, a na komputerze także w wysokości.
  function fitBoard() {
    if (!view.board || !document.body.contains(view.board)) return;
    const width = app.clientWidth - 16 - (C - 1) * 3;
    const height = window.innerHeight - 260 - (R - 1) * 3;
    const byWidth = Math.floor(width / C);
    const byHeight = Math.floor(height / R);
    const size = Math.max(20, Math.min(44, byWidth, Math.max(byHeight, 26)));
    document.documentElement.style.setProperty("--cell-size", `${Math.min(size, byWidth)}px`);
  }

  function placeMines(safe) {
    const banned = new Set([safe, ...neighbors(safe)]);
    if (R * C - banned.size < M) {
      banned.clear();
      banned.add(safe);
    }
    const pool = [];
    for (let i = 0; i < R * C; i++) if (!banned.has(i)) pool.push(i);
    for (let k = 0; k < M; k++) {
      const j = k + Math.floor(Math.random() * (pool.length - k));
      [pool[k], pool[j]] = [pool[j], pool[k]];
      cells[pool[k]].mine = true;
    }
    cells.forEach((cell, i) => {
      cell.adj = neighbors(i).filter((n) => cells[n].mine).length;
    });
  }

  function startTimer() {
    t0 = Date.now();
    timerId = setInterval(() => {
      view.timer.textContent = formatTime(Math.floor((Date.now() - t0) / 1000));
    }, 250);
  }

  function stopTimer() {
    clearInterval(timerId);
    timerId = null;
  }

  function updateMines() {
    view.minesLeft.innerHTML = `${ICONS.flagStat}<span>${M - flags}</span>`;
  }

  function countGame() {
    const data = load();
    data.played[level] = (data.played[level] || 0) + 1;
    save(data);
  }

  // ---------- Ruchy ----------

  function openCell(i) {
    if (over) return;
    const cell = cells[i];
    if (cell.flag || cell.open) return;
    if (!started) {
      placeMines(i);
      started = true;
      countGame();
      startTimer();
    }
    if (cell.mine) {
      lose(i);
      return;
    }

    const stack = [i];
    while (stack.length) {
      const k = stack.pop();
      const c = cells[k];
      if (c.open || c.flag) continue;
      c.open = true;
      opened++;
      c.el.classList.add("is-open");
      if (c.adj) {
        c.el.textContent = c.adj;
        c.el.classList.add(`n${c.adj}`);
      } else {
        neighbors(k).forEach((n) => {
          if (!cells[n].open) stack.push(n);
        });
      }
    }
    if (opened === R * C - M) win();
  }

  function toggleFlag(i) {
    if (over) return;
    const cell = cells[i];
    if (cell.open) return;
    cell.flag = !cell.flag;
    flags += cell.flag ? 1 : -1;
    cell.el.innerHTML = cell.flag ? ICONS.flag : "";
    updateMines();
  }

  function chord(i) {
    const cell = cells[i];
    if (!cell.open || !cell.adj) return;
    const around = neighbors(i);
    if (around.filter((n) => cells[n].flag).length !== cell.adj) return;
    for (const n of around) {
      if (over) return;
      if (!cells[n].flag && !cells[n].open) openCell(n);
    }
  }

  function primary(i) {
    if (cells[i].open) return chord(i);
    if (flagMode) toggleFlag(i);
    else openCell(i);
  }

  function secondary(i) {
    if (cells[i].open) return chord(i);
    if (flagMode) openCell(i);
    else toggleFlag(i);
  }

  function lose(i) {
    over = true;
    stopTimer();
    cells.forEach((c) => {
      if (c.mine && !c.flag) {
        c.el.innerHTML = ICONS.mine;
        c.el.classList.add("is-open");
      }
      if (!c.mine && c.flag) {
        c.el.innerHTML = ICONS.cross;
        c.el.classList.add("is-wrong");
      }
    });
    cells[i].el.classList.add("is-boom");
    if (navigator.vibrate) navigator.vibrate([80, 50, 120]);
    showResult("Boom!", "Trafiła się mina. Spróbuj jeszcze raz.");
  }

  function win() {
    over = true;
    stopTimer();
    const secs = Math.max(1, Math.round((Date.now() - t0) / 1000));
    view.timer.textContent = formatTime(secs);
    cells.forEach((c) => {
      if (c.mine && !c.flag) {
        c.flag = true;
        c.el.innerHTML = ICONS.flag;
      }
    });
    flags = M;
    updateMines();

    const data = load();
    data.won[level] = (data.won[level] || 0) + 1;
    const prev = data.best[level];
    let note;
    if (!prev || secs < prev) {
      data.best[level] = secs;
      note = prev ? `Nowy rekord! Poprzedni: ${formatTime(prev)}.` : "Pierwsza wygrana na tym poziomie.";
    } else {
      note = `Rekord na tym poziomie: ${formatTime(prev)}.`;
    }
    save(data);
    showResult(`Wygrana w ${formatTime(secs)}`, note);
  }

  function showResult(title, note) {
    view.result.innerHTML = `<p class="result-title">${escape(title)}</p><p class="result-note">${escape(note)}</p>`;
    view.result.hidden = false;
  }

  // ---------- Dotyk i mysz ----------

  function bindBoard(board) {
    let pressTimer = null;
    let pressIdx = -1;
    let longFired = false;
    let sx = 0;
    let sy = 0;

    const cancel = () => {
      clearTimeout(pressTimer);
      pressTimer = null;
      pressIdx = -1;
    };

    board.addEventListener("pointerdown", (e) => {
      const el = e.target.closest(".cell");
      if (!el || over) return;
      const i = Number(el.dataset.i);
      if (e.button === 2) {
        secondary(i);
        return;
      }
      if (e.button !== 0) return;
      pressIdx = i;
      longFired = false;
      sx = e.clientX;
      sy = e.clientY;
      clearTimeout(pressTimer);
      pressTimer = setTimeout(() => {
        pressTimer = null;
        longFired = true;
        if (navigator.vibrate) navigator.vibrate(25);
        secondary(pressIdx);
      }, LONG_PRESS_MS);
    });

    board.addEventListener("pointermove", (e) => {
      if (pressIdx >= 0 && Math.hypot(e.clientX - sx, e.clientY - sy) > 12) cancel();
    });

    board.addEventListener("pointerup", () => {
      if (pressIdx < 0) return;
      const i = pressIdx;
      const wasLong = longFired;
      cancel();
      if (!wasLong) primary(i);
    });

    board.addEventListener("pointercancel", cancel);
    board.addEventListener("pointerleave", cancel);
    board.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  // ---------- Start ----------

  renderStart();
})();
