// Zalewanie: zmieniaj kolor plamy z lewego górnego rogu, aż zaleje całą planszę.

(() => {
  const { $, load, save, record, cover, pick } = Solo;
  const COLORS = ["#FF6F91", "#FFC93C", "#9BE15D", "#7CC7FF", "#B79CFF", "#FF9F5A"];
  const SIZES = { "12": [12, 22], "14": [14, 25], "18": [18, 32] };
  const cv = $("board");
  let key = load("zalewanie-size", "14");
  let n, limit, grid, moves, ctx;

  function newGame() {
    [n, limit] = SIZES[key];
    grid = Array.from({ length: n * n }, () => Math.floor(Math.random() * COLORS.length));
    moves = 0;
    ctx = Solo.canvas(cv, 360, 360);
    draw();
    hud();
  }

  function region() {
    const color = grid[0];
    const seen = new Set([0]);
    const stack = [0];
    while (stack.length) {
      const i = stack.pop();
      const r = Math.floor(i / n);
      const c = i % n;
      for (const [rr, cc] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]]) {
        const j = rr * n + cc;
        if (rr >= 0 && cc >= 0 && rr < n && cc < n && !seen.has(j) && grid[j] === color) {
          seen.add(j);
          stack.push(j);
        }
      }
    }
    return seen;
  }

  function play(color) {
    if (color === grid[0] || moves >= limit) return;
    region().forEach((i) => (grid[i] = color));
    moves++;
    draw();
    hud();
    const size = region().size;
    if (size === n * n) {
      const r = record(`zalewanie-best-${key}`, moves, true);
      save(`zalewanie-wins-${key}`, load(`zalewanie-wins-${key}`, 0) + 1);
      hud();
      cover("Zalane!", `Udało się w ${moves} z ${limit} ruchów.${r.isNew ? " Nowy rekord!" : ""}`, "Nowa plansza", newGame);
    } else if (moves >= limit) {
      cover("Zabrakło ruchów", `Plama zajęła ${Math.round((size / (n * n)) * 100)}% planszy.`, "Spróbuj jeszcze raz", newGame);
    }
  }

  function draw() {
    const s = 360 / n;
    grid.forEach((v, i) => {
      ctx.fillStyle = COLORS[v];
      ctx.fillRect((i % n) * s, Math.floor(i / n) * s, s + 0.5, s + 0.5);
    });
  }

  function hud() {
    $("moves").textContent = `${moves}/${limit}`;
    const best = load(`zalewanie-best-${key}`, null);
    $("best").textContent = best == null ? "–" : best;
    $("wins").textContent = load(`zalewanie-wins-${key}`, 0);
  }

  $("palette").innerHTML = COLORS.map((c, i) => `<button type="button" class="fl-color" data-c="${i}" style="--c:${c}" aria-label="Kolor ${i + 1}"></button>`).join("");
  $("palette").addEventListener("click", (e) => {
    const b = e.target.closest(".fl-color");
    if (b) play(Number(b.dataset.c));
  });
  // Dotknięcie planszy wybiera kolor dotkniętego pola.
  cv.addEventListener("click", (e) => {
    const rect = cv.getBoundingClientRect();
    const c = Math.floor(((e.clientX - rect.left) / rect.width) * n);
    const r = Math.floor(((e.clientY - rect.top) / rect.height) * n);
    if (r >= 0 && c >= 0 && r < n && c < n) play(grid[r * n + c]);
  });
  document.addEventListener("keydown", (e) => {
    const i = "123456".indexOf(e.key);
    if (i >= 0) play(i);
  });
  pick($("size"), key, (v) => {
    key = v;
    save("zalewanie-size", v);
    newGame();
  });
  $("new-game").addEventListener("click", newGame);
  newGame();
})();
