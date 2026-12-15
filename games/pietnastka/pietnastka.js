// Piętnastka: ułóż płytki po kolei, przesuwając je na puste pole.
// Dotknięcie płytki w tym samym rzędzie albo kolumnie co puste pole przesuwa cały ciąg.

(() => {
  const { $, load, save, record, cover, pick, time } = Solo;
  const boardEl = $("board");
  let n = Number(load("pietnastka-size", 4));
  let cells, moves, started, timer, done;

  function solvable(list) {
    let inv = 0;
    const nums = list.filter((v) => v);
    for (let i = 0; i < nums.length; i++) for (let j = i + 1; j < nums.length; j++) if (nums[i] > nums[j]) inv++;
    if (n % 2) return inv % 2 === 0;
    const blankRowFromBottom = n - Math.floor(list.indexOf(0) / n);
    return (inv + blankRowFromBottom) % 2 === 1;
  }

  function solved(list) {
    return list.every((v, i) => v === (i === list.length - 1 ? 0 : i + 1));
  }

  function newGame() {
    const total = n * n;
    do {
      cells = Solo.shuffle([...Array(total).keys()]);
    } while (!solvable(cells) || solved(cells));
    moves = 0;
    started = 0;
    done = false;
    clearInterval(timer);
    save("pietnastka-game", null);
    render();
  }

  function persist() {
    save("pietnastka-game", done ? null : { n, cells, moves, elapsed: elapsed() });
  }

  function elapsed() {
    return started ? (Date.now() - started) / 1000 : 0;
  }

  function tickClock() {
    $("time").textContent = time(elapsed());
  }

  function render() {
    boardEl.style.setProperty("--n", n);
    boardEl.innerHTML = cells
      .map((v, i) =>
        v
          ? `<button type="button" class="p15-tile${v === i + 1 ? " is-home" : ""}" data-i="${i}" aria-label="${v}">${v}</button>`
          : `<span class="p15-hole"></span>`,
      )
      .join("");
    $("moves").textContent = moves;
    tickClock();
    const best = load(`pietnastka-best-${n}`, null);
    $("best").textContent = best == null ? "–" : `${best} r.`;
  }

  function tap(i) {
    if (done) return;
    const hole = cells.indexOf(0);
    const [r, c] = [Math.floor(i / n), i % n];
    const [hr, hc] = [Math.floor(hole / n), hole % n];
    if (r !== hr && c !== hc) return;
    const delta = r === hr ? (c < hc ? -1 : 1) : r < hr ? -n : n;
    let h = hole;
    while (h !== i) {
      cells[h] = cells[h + delta];
      cells[h + delta] = 0;
      h += delta;
      moves++;
    }
    if (!started) {
      started = Date.now();
      timer = setInterval(tickClock, 500);
    }
    if (solved(cells)) finish();
    render();
    persist();
  }

  function finish() {
    done = true;
    clearInterval(timer);
    const secs = elapsed();
    const r = record(`pietnastka-best-${n}`, moves, true);
    setTimeout(
      () => cover("Ułożone!", `${moves} ruchów w ${time(secs)}.${r.isNew ? " Nowy rekord ruchów!" : ""}`, "Nowa plansza", newGame),
      350,
    );
  }

  boardEl.addEventListener("click", (e) => {
    const b = e.target.closest(".p15-tile");
    if (b) tap(Number(b.dataset.i));
  });

  pick($("size"), String(n), (v) => {
    n = Number(v);
    save("pietnastka-size", n);
    newGame();
  });
  $("new-game").addEventListener("click", newGame);

  const saved = load("pietnastka-game", null);
  if (saved && saved.n === n) {
    cells = saved.cells;
    moves = saved.moves;
    done = false;
    started = saved.elapsed ? Date.now() - saved.elapsed * 1000 : 0;
    if (started) timer = setInterval(tickClock, 500);
    render();
  } else newGame();
})();
