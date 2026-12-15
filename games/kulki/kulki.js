// Kulki: przestawiaj kulki tak, żeby ułożyć 5 lub więcej w linii tego samego koloru.
// Kulka przejdzie tylko tam, dokąd prowadzi wolna droga. Po ruchu bez linii dochodzą 3 nowe.

(() => {
  const { $, load, save, record, cover, vibrate } = Solo;
  const N = 9;
  const COLORS = ["#FF6F91", "#FFC93C", "#9BE15D", "#7CC7FF", "#B79CFF", "#FF9F5A", "#FFF4D6"];
  const boardEl = $("board");
  let grid, next, selected, score, busy;

  function empties() {
    const list = [];
    grid.forEach((v, i) => v < 0 && list.push(i));
    return list;
  }

  function rollNext() {
    next = Array.from({ length: 3 }, () => Math.floor(Math.random() * COLORS.length));
  }

  function newGame() {
    grid = Array(N * N).fill(-1);
    score = 0;
    selected = -1;
    busy = false;
    rollNext();
    addBalls(5);
    rollNext();
    render();
    persist();
  }

  function addBalls(count) {
    const placed = [];
    for (let k = 0; k < count; k++) {
      const free = empties();
      if (!free.length) break;
      const i = free[Math.floor(Math.random() * free.length)];
      grid[i] = k < next.length ? next[k] : Math.floor(Math.random() * COLORS.length);
      placed.push(i);
    }
    return placed;
  }

  function path(from, to) {
    const prev = new Map([[from, -1]]);
    const queue = [from];
    while (queue.length) {
      const cur = queue.shift();
      if (cur === to) break;
      const r = Math.floor(cur / N);
      const c = cur % N;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const rr = r + dr;
        const cc = c + dc;
        const ni = rr * N + cc;
        if (rr < 0 || cc < 0 || rr >= N || cc >= N || prev.has(ni) || grid[ni] >= 0) continue;
        prev.set(ni, cur);
        queue.push(ni);
      }
    }
    if (!prev.has(to)) return null;
    const out = [];
    for (let at = to; at !== -1; at = prev.get(at)) out.unshift(at);
    return out;
  }

  function linesAt(i) {
    const color = grid[i];
    const r = Math.floor(i / N);
    const c = i % N;
    const found = new Set();
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const line = [i];
      for (const s of [1, -1]) {
        let rr = r + dr * s;
        let cc = c + dc * s;
        while (rr >= 0 && cc >= 0 && rr < N && cc < N && grid[rr * N + cc] === color) {
          line.push(rr * N + cc);
          rr += dr * s;
          cc += dc * s;
        }
      }
      if (line.length >= 5) line.forEach((x) => found.add(x));
    }
    return [...found];
  }

  function clear(cells) {
    const all = new Set();
    cells.forEach((i) => {
      if (grid[i] >= 0) linesAt(i).forEach((x) => all.add(x));
    });
    if (!all.size) return 0;
    all.forEach((i) => (grid[i] = -1));
    const n = all.size;
    score += n * 2 + Math.max(0, n - 5) * 4;
    vibrate(40);
    return n;
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  async function moveTo(to) {
    const route = path(selected, to);
    if (!route) {
      boardEl.children[to].classList.add("is-blocked");
      setTimeout(() => boardEl.children[to]?.classList.remove("is-blocked"), 250);
      return;
    }
    busy = true;
    const color = grid[selected];
    selected = -1;
    for (let k = 1; k < route.length; k++) {
      grid[route[k - 1]] = -1;
      grid[route[k]] = color;
      render();
      await wait(28);
    }
    if (!clear([to])) {
      const placed = addBalls(3);
      rollNext();
      clear(placed);
      if (!empties().length) {
        render();
        busy = false;
        save("kulki-game", null);
        const r = record("kulki-best", score);
        cover("Plansza pełna", `${Solo.plural(score, "punkt", "punkty", "punktów")}.${r.isNew && score ? " Nowy rekord!" : ""}`, "Nowa gra", newGame);
        return;
      }
    }
    busy = false;
    render();
    persist();
  }

  function persist() {
    save("kulki-game", { grid, next, score });
  }

  function render() {
    boardEl.innerHTML = grid
      .map((v, i) => `<button type="button" class="kc${i === selected ? " is-sel" : ""}" data-i="${i}" aria-label="${v < 0 ? "puste pole" : "kulka"}">${v < 0 ? "" : `<span class="kb" style="--c:${COLORS[v]}"></span>`}</button>`)
      .join("");
    $("next").innerHTML = next.map((v) => `<span class="kb" style="--c:${COLORS[v]}"></span>`).join("");
    $("score").textContent = score;
    $("best").textContent = Math.max(load("kulki-best", 0), score);
  }

  boardEl.addEventListener("click", (e) => {
    const cell = e.target.closest(".kc");
    if (!cell || busy) return;
    const i = Number(cell.dataset.i);
    if (grid[i] >= 0) selected = selected === i ? -1 : i;
    else if (selected >= 0) return moveTo(i);
    render();
  });
  $("new-game").addEventListener("click", () => {
    if (score > 0) record("kulki-best", score);
    newGame();
  });

  const saved = load("kulki-game", null);
  if (saved) {
    ({ grid, next, score } = saved);
    selected = -1;
    busy = false;
    render();
  } else newGame();
})();
