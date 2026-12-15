// Pary (memory): odkrywaj po dwie karty i zapamiętuj, gdzie leżą takie same obrazki.

(() => {
  const { $, load, save, record, cover, pick, time, shuffle } = Solo;
  const SYMBOLS = ["🍎", "🍋", "🍇", "🍉", "🥕", "🌶️", "🍄", "🌵", "🌻", "🐙", "🦊", "🐸", "🦉", "🐝", "🐢", "⚓", "🎈", "🎲", "🔑", "⭐", "🌙", "☂️", "🎸", "🚲"];
  const SIZES = { "4x4": [4, 4], "4x5": [4, 5], "5x6": [5, 6] };
  const boardEl = $("board");
  let size = load("pary-size", "4x4");
  let cards, open, moves, found, started, timer, lock;

  function newGame() {
    const [cols, rows] = SIZES[size];
    const pairs = shuffle([...SYMBOLS]).slice(0, (cols * rows) / 2);
    cards = shuffle([...pairs, ...pairs]).map((s) => ({ s, up: false, done: false }));
    open = [];
    moves = 0;
    found = 0;
    started = 0;
    lock = false;
    clearInterval(timer);
    boardEl.style.setProperty("--cols", cols);
    boardEl.innerHTML = cards
      .map((c, i) => `<button type="button" class="card" data-i="${i}" aria-label="Zakryta karta"><span class="card-face">${c.s}</span></button>`)
      .join("");
    stats();
  }

  function stats() {
    $("moves").textContent = moves;
    $("time").textContent = time(started ? (Date.now() - started) / 1000 : 0);
    const best = load(`pary-best-${size}`, null);
    $("best").textContent = best == null ? "–" : best;
  }

  function flip(i, up) {
    const el = boardEl.children[i];
    cards[i].up = up;
    el.classList.toggle("is-up", up);
    el.setAttribute("aria-label", up ? cards[i].s : "Zakryta karta");
  }

  function tap(i) {
    const c = cards[i];
    if (lock || c.up || c.done) return;
    if (!started) {
      started = Date.now();
      timer = setInterval(stats, 500);
    }
    flip(i, true);
    open.push(i);
    if (open.length < 2) return;
    moves++;
    const [a, b] = open;
    open = [];
    if (cards[a].s === cards[b].s) {
      cards[a].done = cards[b].done = true;
      boardEl.children[a].classList.add("is-done");
      boardEl.children[b].classList.add("is-done");
      found++;
      if (found === cards.length / 2) finish();
    } else {
      lock = true;
      setTimeout(() => {
        flip(a, false);
        flip(b, false);
        lock = false;
      }, 750);
    }
    stats();
  }

  function finish() {
    clearInterval(timer);
    const secs = (Date.now() - started) / 1000;
    const r = record(`pary-best-${size}`, moves, true);
    stats();
    setTimeout(() => cover("Wszystkie pary!", `${moves} ruchów w ${time(secs)}.${r.isNew ? " Nowy rekord!" : ""}`, "Nowa gra", newGame), 500);
  }

  boardEl.addEventListener("click", (e) => {
    const b = e.target.closest(".card");
    if (b) tap(Number(b.dataset.i));
  });
  pick($("size"), size, (v) => {
    size = v;
    save("pary-size", v);
    newGame();
  });
  $("new-game").addEventListener("click", newGame);
  newGame();
})();
