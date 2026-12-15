// Obrazki logiczne (nonogram): liczby przy wierszach i kolumnach mówią, ile kolejnych pól
// jest zamalowanych w każdym ciągu. Zamaluj pola tak, żeby wszystkie liczby się zgadzały.
// Wygrywa każdy układ zgodny z liczbami, nawet jeśli różni się od wylosowanego.

(() => {
  const { $, load, save, record, cover, pick, time } = Solo;
  const boardEl = $("board");
  let n = Number(load("obrazki-size", 8));
  let solution, cells, mode = "fill", started, timer, done;

  const clue = (line) => {
    const out = [];
    let run = 0;
    for (const v of line) {
      if (v === 1) run++;
      else if (run) { out.push(run); run = 0; }
    }
    if (run) out.push(run);
    return out.length ? out : [0];
  };
  const row = (g, r) => g.slice(r * n, r * n + n);
  const col = (g, c) => Array.from({ length: n }, (_, r) => g[r * n + c]);
  const same = (a, b) => a.join() === b.join();

  function newGame(saved) {
    if (saved) {
      ({ solution, cells } = saved);
    } else {
      do {
        solution = Array.from({ length: n * n }, () => (Math.random() < 0.58 ? 1 : 0));
      } while ([...Array(n).keys()].some((i) => !row(solution, i).some(Boolean) || !col(solution, i).some(Boolean)));
      cells = Array(n * n).fill(0); // 0 puste, 1 zamalowane, 2 krzyżyk
    }
    started = Date.now() - (saved?.elapsed || 0) * 1000;
    done = false;
    clearInterval(timer);
    timer = setInterval(tick, 1000);
    build();
    tick();
  }

  function tick() {
    $("time").textContent = time((Date.now() - started) / 1000);
  }

  function build() {
    boardEl.style.setProperty("--n", n);
    const filled = cells.map((v) => (v === 1 ? 1 : 0));
    let html = '<span class="ng-corner"></span>';
    for (let c = 0; c < n; c++) {
      const ok = same(clue(col(filled, c)), clue(col(solution, c)));
      html += `<span class="ng-clue ng-col${ok ? " is-ok" : ""}">${clue(col(solution, c)).join("<br>")}</span>`;
    }
    for (let r = 0; r < n; r++) {
      const ok = same(clue(row(filled, r)), clue(row(solution, r)));
      html += `<span class="ng-clue ng-row${ok ? " is-ok" : ""}">${clue(row(solution, r)).join(" ")}</span>`;
      for (let c = 0; c < n; c++) {
        const i = r * n + c;
        const v = cells[i];
        const edges = `${c % 5 === 4 && c < n - 1 ? " e-r" : ""}${r % 5 === 4 && r < n - 1 ? " e-b" : ""}`;
        html += `<span class="ng-cell${v === 1 ? " is-fill" : v === 2 ? " is-x" : ""}${edges}" data-i="${i}"></span>`;
      }
    }
    boardEl.innerHTML = html;
    const best = load(`obrazki-best-${n}`, null);
    $("best").textContent = best == null ? "–" : time(best);
  }

  function set(i, value) {
    if (done || cells[i] === value) return;
    cells[i] = value;
    build();
    check();
    save("obrazki-game", done ? null : { n, solution, cells, elapsed: (Date.now() - started) / 1000 });
  }

  function check() {
    const filled = cells.map((v) => (v === 1 ? 1 : 0));
    for (let i = 0; i < n; i++) {
      if (!same(clue(row(filled, i)), clue(row(solution, i))) || !same(clue(col(filled, i)), clue(col(solution, i)))) return;
    }
    done = true;
    clearInterval(timer);
    const secs = (Date.now() - started) / 1000;
    boardEl.classList.add("is-done");
    const r = record(`obrazki-best-${n}`, Math.round(secs), true);
    setTimeout(() => cover("Gotowe!", `Obrazek ${n}×${n} w ${time(secs)}.${r.isNew ? " Nowy rekord czasu!" : ""}`, "Następny obrazek", () => {
      boardEl.classList.remove("is-done");
      newGame();
    }), 600);
  }

  // Przeciąganie palcem maluje kilka pól jednym ruchem.
  let paint = null;
  boardEl.addEventListener("pointerdown", (e) => {
    const cell = e.target.closest(".ng-cell");
    if (!cell) return;
    e.preventDefault();
    const i = Number(cell.dataset.i);
    const want = mode === "fill" ? 1 : 2;
    paint = cells[i] === want ? 0 : want;
    set(i, paint);
  });
  boardEl.addEventListener("pointermove", (e) => {
    if (paint === null) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const cell = el?.closest?.(".ng-cell");
    if (!cell) return;
    const i = Number(cell.dataset.i);
    if (paint === 1 && cells[i] === 2) return; // krzyżyków nie zamalowujemy przeciąganiem
    set(i, paint);
  });
  const stop = () => { paint = null; };
  document.addEventListener("pointerup", stop);
  document.addEventListener("pointercancel", stop);

  pick($("mode"), mode, (v) => { mode = v; });
  pick($("size"), String(n), (v) => {
    n = Number(v);
    save("obrazki-size", n);
    newGame();
  });
  $("new-game").addEventListener("click", () => newGame());

  const saved = load("obrazki-game", null);
  if (saved && saved.n === n) newGame(saved);
  else newGame();
})();
