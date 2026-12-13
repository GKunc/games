// Sudoku: ekran startowy, plansza, notatki, cofanie, podpowiedzi, statystyki i praca offline.
(function () {
  "use strict";

  const E = window.SudokuEngine;
  const GAME_KEY = "sudoku:gra";
  const STATS_KEY = "sudoku:statystyki";
  const SETTINGS_KEY = "sudoku:ustawienia";
  const HISTORY_LIMIT = 300;

  const LEVEL_ORDER = ["easy", "medium", "hard", "expert"];
  const LEVEL_INFO = {
    easy: "Dużo cyfr na start. Wystarczy szukać pola, w które pasuje tylko jedna cyfra.",
    medium: "Mniej podpowiedzi na planszy, ale wciąż bez zgadywania i bez notatek.",
    hard: "Bez notatek ani rusz: trzeba wykluczać pary i trójki kandydatów.",
    expert: "Plansze, których proste techniki nie ruszą. Na długi wieczór.",
  };

  const app = document.getElementById("app");

  // ---------- Pamięć urządzenia ----------

  function readJson(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  }

  function writeJson(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Bez zapisu gra działa dalej.
    }
  }

  function validGame(g) {
    const ok81 = (a) => Array.isArray(a) && a.length === 81;
    return g && LEVEL_ORDER.includes(g.level) && ok81(g.puzzle) && ok81(g.solution) && ok81(g.values) && ok81(g.notes);
  }

  let game = readJson(GAME_KEY);
  if (!validGame(game)) game = null;
  let stats = readJson(STATS_KEY) || {};
  let settings = Object.assign({ showErrors: true, highlightSame: true, autoClean: true }, readJson(SETTINGS_KEY));

  // Stan widoku, którego nie zapisujemy.
  let sel = null;
  let notesMode = false;
  let paused = false;
  let runningSince = null;
  let tick = null;
  let flash = null; // { i, kind } – krótkie wyróżnienie pola po podpowiedzi albo błędzie
  let view = null; // odnośniki do elementów planszy, gdy ekran gry jest otwarty

  function saveGame() {
    if (game) game.elapsed = elapsed();
    writeJson(GAME_KEY, game);
    if (game && runningSince !== null) runningSince = Date.now();
  }

  function saveStats() {
    writeJson(STATS_KEY, stats);
  }

  function saveSettings() {
    writeJson(SETTINGS_KEY, settings);
  }

  // ---------- Pomocnicze ----------

  function escape(text) {
    return String(text).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
  }

  function formatTime(ms) {
    const total = Math.floor(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  function plural(n, one, few, many) {
    if (n === 1) return one;
    const last = n % 10;
    const lastTwo = n % 100;
    return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? few : many;
  }

  const levelLabel = (id) => E.LEVELS[id].label;
  const isGiven = (i) => game.puzzle[i] !== 0;
  const isSolved = () => game.values.every((v, i) => v === game.solution[i]);
  const filledCount = (g) => g.values.filter(Boolean).length;

  // ---------- Czas ----------

  function elapsed() {
    if (!game) return 0;
    return (game.elapsed || 0) + (runningSince !== null ? Date.now() - runningSince : 0);
  }

  function startClock() {
    if (!game || game.done || paused || runningSince !== null) return;
    runningSince = Date.now();
    clearInterval(tick);
    tick = setInterval(() => {
      updateTimer();
      // Co kilka sekund zapisujemy czas, żeby nie zginął przy zamknięciu karty.
      if (Math.floor(elapsed() / 1000) % 5 === 0) saveGame();
    }, 1000);
  }

  function stopClock() {
    if (runningSince !== null && game) {
      game.elapsed = elapsed();
      runningSince = null;
    }
    clearInterval(tick);
    tick = null;
  }

  function updateTimer() {
    if (view) view.timer.textContent = formatTime(elapsed());
  }

  // ---------- Nowa gra ----------

  function newGame(level) {
    app.innerHTML = `<p class="generating" role="status">Układam planszę…</p>`;
    stopClock();
    // Oddajemy przeglądarce chwilę na narysowanie komunikatu.
    setTimeout(() => {
      const { puzzle, solution } = E.generate(level);
      game = {
        level,
        puzzle,
        solution,
        values: puzzle.slice(),
        notes: new Array(81).fill(0),
        history: [],
        elapsed: 0,
        mistakes: 0,
        hints: 0,
        done: false,
      };
      sel = null;
      notesMode = false;
      paused = false;
      saveGame();
      renderGame();
    }, 30);
  }

  function confirmAbandon() {
    if (!game || game.done || game.history.length === 0) return true;
    return confirm("Zacząć nową planszę? Obecna gra przepadnie.");
  }

  // ---------- Ruchy ----------

  function snapshot(i) {
    return { i, v: game.values[i], n: game.notes[i] };
  }

  function commit(changes) {
    if (!changes.length) return;
    game.history.push(changes);
    if (game.history.length > HISTORY_LIMIT) game.history.shift();
  }

  function canEdit() {
    return game && !game.done && !paused && sel !== null && !isGiven(sel);
  }

  function input(d, asNote) {
    if (!canEdit()) return;
    const i = sel;
    if (asNote || notesMode) {
      if (game.values[i]) return;
      commit([snapshot(i)]);
      game.notes[i] ^= 1 << d;
      afterMove();
      return;
    }
    if (game.values[i] === d) {
      erase();
      return;
    }
    const changes = [snapshot(i)];
    game.values[i] = d;
    game.notes[i] = 0;
    if (settings.autoClean) {
      for (const p of E.PEERS[i]) {
        if (game.notes[p] & (1 << d)) {
          changes.push(snapshot(p));
          game.notes[p] &= ~(1 << d);
        }
      }
    }
    commit(changes);
    if (d !== game.solution[i] && settings.showErrors) {
      game.mistakes++;
      flash = { i, kind: "wrong" };
    }
    afterMove();
  }

  function erase() {
    if (!canEdit()) return;
    const i = sel;
    if (!game.values[i] && !game.notes[i]) return;
    commit([snapshot(i)]);
    game.values[i] = 0;
    game.notes[i] = 0;
    afterMove();
  }

  function undo() {
    if (!game || game.done || paused) return;
    const changes = game.history.pop();
    if (!changes) return;
    for (const c of changes) {
      game.values[c.i] = c.v;
      game.notes[c.i] = c.n;
    }
    sel = changes[0].i;
    afterMove();
  }

  function fillNotes() {
    if (!game || game.done || paused) return;
    const changes = [];
    const board = game.values;
    for (let i = 0; i < 81; i++) {
      if (board[i]) continue;
      const mask = E.candidates(board, i);
      if (mask !== game.notes[i]) {
        changes.push(snapshot(i));
        game.notes[i] = mask;
      }
    }
    commit(changes);
    afterMove();
  }

  // Podpowiedź: zaznaczone pole, jeśli jest puste albo błędne; inaczej pole z najmniejszą liczbą kandydatów.
  function hint() {
    if (!game || game.done || paused) return;
    let target = null;
    if (sel !== null && !isGiven(sel) && game.values[sel] !== game.solution[sel]) target = sel;
    if (target === null) {
      const wrong = game.values.findIndex((v, i) => v && v !== game.solution[i]);
      if (wrong >= 0) target = wrong;
    }
    if (target === null) {
      const clean = game.values.map((v, i) => (v === game.solution[i] ? v : 0));
      let best = 10;
      for (let i = 0; i < 81; i++) {
        if (clean[i]) continue;
        const n = E.digitsOf(E.candidates(clean, i)).length;
        if (n < best) {
          best = n;
          target = i;
        }
      }
    }
    if (target === null) return;
    const d = game.solution[target];
    const changes = [snapshot(target)];
    game.values[target] = d;
    game.notes[target] = 0;
    for (const p of E.PEERS[target]) {
      if (game.notes[p] & (1 << d)) {
        changes.push(snapshot(p));
        game.notes[p] &= ~(1 << d);
      }
    }
    commit(changes);
    game.hints++;
    sel = target;
    flash = { i: target, kind: "hint" };
    afterMove();
  }

  function afterMove() {
    if (isSolved()) finish();
    saveGame();
    update();
  }

  function finish() {
    stopClock();
    game.done = true;
    game.history = [];
    const time = game.elapsed;
    const s = stats[game.level] || { solved: 0, best: null, total: 0 };
    s.solved++;
    s.total += time;
    game.record = false;
    game.first = s.solved === 1;
    // Rekord liczymy tylko dla plansz rozwiązanych bez podpowiedzi.
    if (!game.hints && (s.best === null || time < s.best)) {
      game.record = s.best !== null;
      s.best = time;
    }
    stats[game.level] = s;
    saveStats();
  }

  function togglePause(force) {
    if (!game || game.done) return;
    paused = typeof force === "boolean" ? force : !paused;
    if (paused) stopClock();
    else startClock();
    saveGame();
    update();
  }

  // ---------- Ekran startowy ----------

  function renderStart() {
    stopClock();
    view = null;
    document.title = "Sudoku – Wieczór Gier";

    const unfinished = game && !game.done;
    const resume = unfinished
      ? `<section class="panel resume" aria-labelledby="resume-title">
          <div>
            <h2 id="resume-title" class="panel-title">Niedokończona plansza</h2>
            <p class="panel-text">${escape(levelLabel(game.level))} · ${formatTime(game.elapsed || 0)} · wypełnione ${filledCount(game)} z 81</p>
          </div>
          <button type="button" class="btn btn-big" data-action="resume">Graj dalej</button>
        </section>`
      : "";

    const levels = LEVEL_ORDER.map((id) => {
      const s = stats[id];
      const line = s && s.solved
        ? `Rozwiązane: ${s.solved}${s.best !== null ? ` · rekord ${formatTime(s.best)}` : ""}`
        : "Jeszcze nie rozwiązane";
      return `<li>
        <button type="button" class="level" data-level="${id}">
          <span class="level-name">${escape(levelLabel(id))}</span>
          <span class="level-pips" aria-hidden="true">${"<i></i>".repeat(LEVEL_ORDER.indexOf(id) + 1)}</span>
          <span class="level-text">${escape(LEVEL_INFO[id])}</span>
          <span class="level-stats">${line}</span>
        </button>
      </li>`;
    }).join("");

    app.innerHTML = `
      <section class="start">
        <h1 class="start-title">Sudoku</h1>
        <p class="start-lede">Wpisz cyfry od 1 do 9 tak, żeby każda wystąpiła raz w każdym wierszu, kolumnie i kwadracie 3×3. Każda plansza ma dokładnie jedno rozwiązanie.</p>
        ${resume}
        <h2 class="section-title">${unfinished ? "Albo zacznij nową" : "Wybierz poziom"}</h2>
        <ul class="levels">${levels}</ul>

        <section class="panel offline" aria-labelledby="offline-title">
          <h2 id="offline-title" class="panel-title">Gra bez internetu</h2>
          <p class="panel-text" id="offline-status">${offlineStatusText()}</p>
          <p class="panel-text install-tip" id="install-tip">${installTipText()}</p>
          <button type="button" class="btn" data-action="install" ${installPrompt ? "" : "hidden"}>Zainstaluj jako aplikację</button>
        </section>

        <section class="rules">
          <h2>Jak grać</h2>
          <ol>
            <li>Dotknij pola, potem cyfry poniżej planszy. Cyfry z planszy startowej są pogrubione i nie da się ich zmienić.</li>
            <li><strong>Notatki</strong> pozwalają wpisać kilku kandydatów w jedno pole. Gdy wpiszesz cyfrę, znika ona z notatek w tym samym wierszu, kolumnie i kwadracie.</li>
            <li><strong>Podpowiedź</strong> wpisuje poprawną cyfrę w zaznaczone pole, a jeśli ono jest już dobre, w pole najłatwiejsze do ustalenia. Rekord liczy się tylko bez podpowiedzi.</li>
            <li>Na klawiaturze: strzałki przesuwają zaznaczenie, cyfry wpisują, Shift + cyfra dodaje notatkę, N przełącza notatki, Backspace czyści pole, Ctrl+Z cofa, P pauzuje.</li>
          </ol>
        </section>
      </section>`;

    app.querySelector('[data-action="resume"]')?.addEventListener("click", renderGame);
    app.querySelectorAll("[data-level]").forEach((button) => {
      button.addEventListener("click", () => {
        if (!confirmAbandon()) return;
        newGame(button.dataset.level);
      });
    });
    app.querySelector('[data-action="install"]').addEventListener("click", install);
  }

  // ---------- Ekran gry ----------

  const ICONS = {
    undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
    erase: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 20H8.5L3.6 15.1a2 2 0 0 1 0-2.8l8.7-8.7a2 2 0 0 1 2.8 0l4.3 4.3a2 2 0 0 1 0 2.8L12 18.6"/><path d="m8 9 7 7"/></svg>',
    notes: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/></svg>',
    hint: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5-12-7.5Z"/></svg>',
  };

  function renderGame() {
    if (!game) {
      renderStart();
      return;
    }
    document.title = `Sudoku · ${levelLabel(game.level)} – Wieczór Gier`;

    const cells = [];
    for (let i = 0; i < 81; i++) {
      const r = E.rowOf(i);
      const c = E.colOf(i);
      // Dodatkowe kolumny i wiersze siatki (pozycje 4 i 8) dają grubsze linie między kwadratami.
      const gc = c + 1 + (c >= 3) + (c >= 6);
      const gr = r + 1 + (r >= 3) + (r >= 6);
      cells.push(`<button type="button" class="cell" data-i="${i}" tabindex="-1" style="grid-area:${gr}/${gc}"></button>`);
    }
    const pad = Array.from({ length: 9 }, (_, k) => `<button type="button" class="num" data-digit="${k + 1}"><span class="num-digit">${k + 1}</span><span class="num-left"></span></button>`).join("");

    app.innerHTML = `
      <section class="sudoku">
        <div class="status-bar">
          <span class="level-tag">${escape(levelLabel(game.level))}</span>
          <span class="stat" id="mistakes"></span>
          <span class="stat timer" id="timer" aria-label="Czas gry">${formatTime(elapsed())}</span>
          <button type="button" class="icon-btn" data-action="pause" aria-label="Pauza">${ICONS.pause}</button>
        </div>

        <div class="board-wrap">
          <div class="board" id="board" aria-label="Plansza sudoku, użyj strzałek, żeby się po niej poruszać">${cells.join("")}</div>
          <div class="cover" id="cover" hidden>
            <p class="cover-title">Pauza</p>
            <button type="button" class="btn btn-big" data-action="resume">Graj dalej</button>
          </div>
        </div>

        <div class="controls" id="controls">
          <div class="result" id="result" hidden></div>
          <div class="play-controls" id="play-controls">
            <div class="tools">
              <button type="button" class="tool" data-action="undo">${ICONS.undo}<span>Cofnij</span></button>
              <button type="button" class="tool" data-action="erase">${ICONS.erase}<span>Wymaż</span></button>
              <button type="button" class="tool" data-action="notes" aria-pressed="false">${ICONS.notes}<span>Notatki</span></button>
              <button type="button" class="tool" data-action="hint">${ICONS.hint}<span>Podpowiedź</span></button>
            </div>
            <div class="pad" role="group" aria-label="Cyfry">${pad}</div>
            <div class="extras">
              <button type="button" class="btn-quiet" data-action="fill-notes">Wypełnij notatki</button>
              <button type="button" class="btn-quiet" data-action="menu">Nowa gra</button>
            </div>
            <details class="settings">
              <summary>Ustawienia</summary>
              <label><input type="checkbox" data-setting="showErrors"> Pokazuj błędne cyfry od razu</label>
              <label><input type="checkbox" data-setting="highlightSame"> Podświetlaj takie same cyfry</label>
              <label><input type="checkbox" data-setting="autoClean"> Usuwaj wpisaną cyfrę z notatek obok</label>
            </details>
          </div>
        </div>
      </section>`;

    view = {
      board: app.querySelector("#board"),
      cells: [...app.querySelectorAll(".cell")],
      nums: [...app.querySelectorAll(".num")],
      timer: app.querySelector("#timer"),
      mistakes: app.querySelector("#mistakes"),
      cover: app.querySelector("#cover"),
      result: app.querySelector("#result"),
      playControls: app.querySelector("#play-controls"),
      notesBtn: app.querySelector('[data-action="notes"]'),
      pauseBtn: app.querySelector('[data-action="pause"]'),
      undoBtn: app.querySelector('[data-action="undo"]'),
    };

    view.board.addEventListener("click", (event) => {
      const cell = event.target.closest(".cell");
      if (!cell || paused) return;
      select(Number(cell.dataset.i));
    });

    app.querySelector(".pad").addEventListener("click", (event) => {
      const num = event.target.closest(".num");
      if (num) input(Number(num.dataset.digit), false);
    });

    app.querySelectorAll("[data-action]").forEach((button) => {
      button.addEventListener("click", () => action(button.dataset.action));
    });

    app.querySelectorAll("[data-setting]").forEach((box) => {
      const key = box.dataset.setting;
      box.checked = !!settings[key];
      box.addEventListener("change", () => {
        settings[key] = box.checked;
        saveSettings();
        update();
      });
    });

    if (sel === null && !game.done) sel = game.values.findIndex((v) => !v);
    if (sel < 0) sel = null;
    update();
    if (!document.hidden) startClock();
  }

  function action(name) {
    switch (name) {
      case "undo":
        undo();
        break;
      case "erase":
        erase();
        break;
      case "notes":
        notesMode = !notesMode;
        update();
        break;
      case "hint":
        hint();
        break;
      case "fill-notes":
        fillNotes();
        break;
      case "pause":
        togglePause();
        break;
      case "resume":
        togglePause(false);
        break;
      case "menu":
        saveGame();
        renderStart();
        break;
      case "again":
        newGame(game.level);
        break;
    }
  }

  function select(i) {
    if (!game || game.done) return;
    sel = i;
    update();
    view.cells[i].focus({ preventScroll: true });
  }

  function move(dr, dc) {
    if (!game || game.done || paused) return;
    const i = sel === null ? 40 : sel;
    const r = (E.rowOf(i) + dr + 9) % 9;
    const c = (E.colOf(i) + dc + 9) % 9;
    select(r * 9 + c);
  }

  function cellLabel(i, value, wrong) {
    const where = `Wiersz ${E.rowOf(i) + 1}, kolumna ${E.colOf(i) + 1}`;
    if (value) return `${where}: ${value}${isGiven(i) ? ", stała" : ""}${wrong ? ", błędna" : ""}`;
    const notes = E.digitsOf(game.notes[i]);
    return `${where}: puste${notes.length ? `, notatki ${notes.join(" ")}` : ""}`;
  }

  function update() {
    if (!view || !game) return;
    const { values, notes, solution } = game;
    const selVal = sel !== null ? values[sel] : 0;
    const peers = sel !== null ? new Set(E.PEERS[sel]) : new Set();

    // Konflikty: ta sama cyfra dwa razy w jednostce. Widać je zawsze, bo łamią zasady wprost.
    const conflict = new Array(81).fill(false);
    for (let i = 0; i < 81; i++) {
      if (!values[i]) continue;
      for (const p of E.PEERS[i]) if (values[p] === values[i]) conflict[i] = true;
    }

    for (let i = 0; i < 81; i++) {
      const el = view.cells[i];
      const v = values[i];
      const wrong = !!v && !isGiven(i) && v !== solution[i] && settings.showErrors;
      el.className = "cell";
      if (isGiven(i)) el.classList.add("is-given");
      else if (v) el.classList.add("is-entered");
      if (wrong) el.classList.add("is-wrong");
      if (conflict[i] && !isGiven(i)) el.classList.add("is-conflict");
      if (!game.done && sel === i) el.classList.add("is-selected");
      else if (!game.done && peers.has(i)) el.classList.add("is-peer");
      if (!game.done && settings.highlightSame && selVal && v === selVal && sel !== i) el.classList.add("is-same");
      if (flash && flash.i === i) el.classList.add(flash.kind === "hint" ? "is-hinted" : "is-flash");
      if (game.done) {
        el.classList.add("is-solved");
        el.style.setProperty("--wave", `${(E.rowOf(i) + E.colOf(i)) * 45}ms`);
      }
      el.tabIndex = !game.done && (sel === i || (sel === null && i === 0)) ? 0 : -1;
      el.setAttribute("aria-label", cellLabel(i, v, wrong));

      if (v) {
        el.innerHTML = `<span class="value">${v}</span>`;
      } else if (notes[i]) {
        let html = '<span class="notes">';
        for (let d = 1; d <= 9; d++) {
          const on = notes[i] & (1 << d);
          const hl = on && settings.highlightSame && selVal === d;
          html += `<span class="${hl ? "is-hl" : ""}">${on ? d : ""}</span>`;
        }
        el.innerHTML = html + "</span>";
      } else {
        el.textContent = "";
      }
    }
    flash = null;

    // Ile razy każda cyfra jeszcze się zmieści.
    const counts = new Array(10).fill(0);
    for (const v of values) counts[v]++;
    for (const btn of view.nums) {
      const d = Number(btn.dataset.digit);
      const left = Math.max(0, 9 - counts[d]);
      btn.classList.toggle("is-complete", left === 0);
      btn.classList.toggle("is-current", settings.highlightSame && selVal === d);
      btn.querySelector(".num-left").textContent = left ? left : "";
      btn.setAttribute("aria-label", notesMode ? `Notatka ${d}` : `Cyfra ${d}, zostało ${left}`);
    }

    view.notesBtn.setAttribute("aria-pressed", String(notesMode));
    view.board.classList.toggle("is-notes", notesMode);
    view.undoBtn.disabled = !game.history.length;

    view.mistakes.textContent = settings.showErrors ? `Błędy: ${game.mistakes}` : "";
    view.mistakes.hidden = !settings.showErrors;

    view.board.classList.toggle("is-paused", paused);
    view.cover.hidden = !paused;
    view.pauseBtn.innerHTML = paused ? ICONS.play : ICONS.pause;
    view.pauseBtn.setAttribute("aria-label", paused ? "Wznów" : "Pauza");
    view.pauseBtn.hidden = game.done;
    updateTimer();

    view.board.classList.toggle("is-done", game.done);
    view.playControls.hidden = game.done;
    view.result.hidden = !game.done;
    if (game.done && !view.result.innerHTML) renderResult();
  }

  function renderResult() {
    const s = stats[game.level] || {};
    const facts = [`czas ${formatTime(game.elapsed)}`];
    if (settings.showErrors || game.mistakes) facts.push(`${game.mistakes} ${plural(game.mistakes, "błąd", "błędy", "błędów")}`);
    facts.push(game.hints ? `${game.hints} ${plural(game.hints, "podpowiedź", "podpowiedzi", "podpowiedzi")}` : "bez podpowiedzi");
    let note = "";
    if (game.record) note = `<p class="result-note">Nowy rekord na poziomie ${escape(levelLabel(game.level).toLowerCase())}.</p>`;
    else if (game.first) note = `<p class="result-note">Pierwsza rozwiązana plansza na tym poziomie.</p>`;
    else if (s.best != null) note = `<p class="result-note">Rekord na tym poziomie: ${formatTime(s.best)}.</p>`;
    const nextIdx = LEVEL_ORDER.indexOf(game.level) + 1;
    const harder = nextIdx < LEVEL_ORDER.length
      ? `<button type="button" class="btn-quiet" data-level-next="${LEVEL_ORDER[nextIdx]}">Spróbuj: ${escape(levelLabel(LEVEL_ORDER[nextIdx]))}</button>`
      : "";

    view.result.innerHTML = `
      <h2 class="result-title">Rozwiązane!</h2>
      <p class="result-facts">${facts.join(" · ")}</p>
      ${note}
      <div class="result-actions">
        <button type="button" class="btn" data-action="again">Następna plansza</button>
        ${harder}
        <button type="button" class="btn-quiet" data-action="menu">Wybierz poziom</button>
      </div>`;
    view.result.querySelectorAll("[data-action]").forEach((b) => b.addEventListener("click", () => action(b.dataset.action)));
    view.result.querySelector("[data-level-next]")?.addEventListener("click", (e) => newGame(e.currentTarget.dataset.levelNext));
    view.result.querySelector(".btn").focus({ preventScroll: true });
  }

  // ---------- Klawiatura ----------

  document.addEventListener("keydown", (event) => {
    if (!view || !game) return;
    if (event.target.closest && event.target.closest("textarea, select, input:not([type=checkbox])")) return;
    const key = event.key;
    const mod = event.ctrlKey || event.metaKey;

    if (mod && (key === "z" || key === "Z")) {
      event.preventDefault();
      undo();
      return;
    }
    if (mod || event.altKey) return;

    const digit = /^(Digit|Numpad)([1-9])$/.exec(event.code || "");
    if (digit) {
      event.preventDefault();
      input(Number(digit[2]), event.shiftKey);
      return;
    }

    const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (moves[key]) {
      event.preventDefault();
      move(...moves[key]);
      return;
    }

    if (key === "Backspace" || key === "Delete" || key === "0") {
      event.preventDefault();
      erase();
    } else if (key === "n" || key === "N") {
      action("notes");
    } else if (key === "p" || key === "P") {
      togglePause();
    } else if (key === "Escape" && paused) {
      togglePause(false);
    }
  });

  // Ukryta karta albo zgaszony ekran: czas stoi, stan zapisany.
  document.addEventListener("visibilitychange", () => {
    if (!view || !game) return;
    if (document.hidden) {
      stopClock();
      saveGame();
    } else if (!paused) {
      startClock();
    }
  });

  window.addEventListener("pagehide", () => {
    if (game) saveGame();
  });

  // ---------- Praca offline i instalacja ----------

  let installPrompt = null;
  let offlineState = location.protocol === "file:" ? "file" : "serviceWorker" in navigator ? "pending" : "unsupported";

  function offlineStatusText() {
    switch (offlineState) {
      case "ready":
        return "Gra jest zapisana na tym urządzeniu. Działa też bez internetu, a postęp zostaje w przeglądarce.";
      case "pending":
        return "Zapisuję grę na tym urządzeniu, żeby działała bez internetu…";
      case "file":
        return "Gra jest otwarta z pliku na dysku, więc internet nie jest jej potrzebny.";
      case "failed":
        return "Nie udało się zapisać gry do pracy offline. Odśwież stronę, gdy będziesz mieć internet.";
      default:
        return "Ta przeglądarka nie zapisuje stron do pracy offline. Gra zadziała, dopóki karta jest otwarta.";
    }
  }

  function installTipText() {
    if (installPrompt || offlineState === "file") return "";
    const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    if (standalone) return "Grasz w zainstalowanej aplikacji.";
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (ios) return "Na iPhonie i iPadzie: Udostępnij, potem „Do ekranu początkowego”. Sudoku dostanie własną ikonę.";
    return "Możesz też dodać grę do ekranu głównego z menu przeglądarki.";
  }

  function refreshOfflinePanel() {
    const status = document.getElementById("offline-status");
    if (status) status.textContent = offlineStatusText();
    const tip = document.getElementById("install-tip");
    if (tip) tip.textContent = installTipText();
    const button = app.querySelector('[data-action="install"]');
    if (button) button.hidden = !installPrompt;
  }

  async function install() {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => null);
    installPrompt = null;
    refreshOfflinePanel();
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event;
    refreshOfflinePanel();
  });

  if (offlineState === "pending") {
    navigator.serviceWorker
      .register("sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        offlineState = "ready";
        refreshOfflinePanel();
        // Czcionkę z Google Fonts dokładamy do pamięci, gdy strona już ją pobrała.
        const fonts = performance
          .getEntriesByType("resource")
          .map((entry) => entry.name)
          .filter((url) => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url));
        if (fonts.length && registration.active) registration.active.postMessage({ type: "cache-fonts", urls: fonts });
      })
      .catch(() => {
        offlineState = "failed";
        refreshOfflinePanel();
      });
  }

  // ---------- Start ----------

  if (game && !game.done) renderGame();
  else renderStart();
})();
