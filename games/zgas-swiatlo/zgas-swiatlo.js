// Zgaś światło: dotknięcie lampy przełącza ją i jej sąsiadów. Zgaś wszystkie.
// Plansze powstają z wygaszonej przez losowe dotknięcia, więc zawsze da się je rozwiązać.

(() => {
  const { $, load, save, cover } = Solo;
  const N = 5;
  const boardEl = $("board");
  let level, lights, moves, presses;

  function toggle(list, i) {
    const r = Math.floor(i / N);
    const c = i % N;
    for (const [dr, dc] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 0 && rr < N && cc >= 0 && cc < N) list[rr * N + cc] ^= 1;
    }
  }

  function make(lvl) {
    const count = Math.min(3 + lvl, 15);
    const cells = [...Array(N * N).keys()];
    Solo.shuffle(cells);
    const list = Array(N * N).fill(0);
    cells.slice(0, count).forEach((i) => toggle(list, i));
    return list.some((v) => v) ? list : make(lvl);
  }

  function start(lvl, saved) {
    level = lvl;
    lights = saved ? saved.lights : make(level);
    presses = saved ? saved.presses : lights.slice();
    moves = saved ? saved.moves : 0;
    render();
    persist();
  }

  function persist() {
    save("zgas-swiatlo", { level, lights, presses, moves });
  }

  function render() {
    boardEl.innerHTML = lights
      .map((v, i) => `<button type="button" class="lamp${v ? " is-on" : ""}" data-i="${i}" aria-label="Lampa ${v ? "zapalona" : "zgaszona"}"></button>`)
      .join("");
    $("level").textContent = level;
    $("moves").textContent = moves;
    $("left").textContent = lights.filter((v) => v).length;
  }

  function tap(i) {
    toggle(lights, i);
    moves++;
    render();
    if (lights.every((v) => !v)) {
      save("zgas-swiatlo", { level: level + 1 });
      cover(`Poziom ${level}!`, `Zgaszone w ${moves} ruchach.`, "Następny poziom", () => start(level + 1));
    } else persist();
  }

  boardEl.addEventListener("click", (e) => {
    const b = e.target.closest(".lamp");
    if (b) tap(Number(b.dataset.i));
  });
  $("restart").addEventListener("click", () => {
    lights = presses.slice();
    moves = 0;
    render();
    persist();
  });
  $("skip").addEventListener("click", () => start(level));

  const saved = load("zgas-swiatlo", null);
  if (saved && saved.lights) start(saved.level, saved);
  else start(saved?.level || 1);
})();
