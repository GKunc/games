// Skoczek: odwiedź skoczkiem szachowym każde pole planszy dokładnie raz.
// Zaczynasz na dowolnym polu, potem skaczesz tylko ruchem konika (L).

(() => {
  const { $, load, save, record, cover, pick } = Solo;
  const JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const boardEl = $("board");
  let n = Number(load("skoczek-size", 6));
  let order, pos, path, hints = load("skoczek-hints", true);

  function targets(p) {
    if (p < 0) return [];
    const x = p % n;
    const y = Math.floor(p / n);
    return JUMPS.map(([dx, dy]) => [x + dx, y + dy])
      .filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n && !order[b * n + a])
      .map(([a, b]) => b * n + a);
  }

  function newGame() {
    order = Array(n * n).fill(0);
    pos = -1;
    path = [];
    render();
  }

  function render() {
    const t = new Set(pos < 0 ? [...Array(n * n).keys()] : targets(pos));
    boardEl.style.setProperty("--n", n);
    boardEl.innerHTML = order
      .map((v, i) => {
        const dark = (i % n + Math.floor(i / n)) % 2;
        const cls = ["kt", dark ? "dark" : "", v ? "is-done" : "", i === pos ? "is-here" : "", pos >= 0 && hints && t.has(i) ? "is-target" : ""].join(" ");
        const label = i === pos ? "♞" : v || "";
        return `<button type="button" class="${cls}" data-i="${i}">${label}</button>`;
      })
      .join("");
    $("count").textContent = `${path.length}/${n * n}`;
    const best = load(`skoczek-best-${n}`, 0);
    $("best").textContent = best;
    $("undo").disabled = path.length < 2;
  }

  function tap(i) {
    if (pos >= 0 && !targets(pos).includes(i)) return;
    if (order[i]) return;
    path.push(i);
    order[i] = path.length;
    pos = i;
    render();
    if (path.length === n * n) {
      record(`skoczek-best-${n}`, path.length);
      render();
      return setTimeout(() => cover("Pełna trasa!", `Skoczek odwiedził wszystkie ${n * n} pól.`, "Nowa plansza", newGame), 400);
    }
    if (!targets(pos).length) {
      const r = record(`skoczek-best-${n}`, path.length);
      render();
      setTimeout(() => cover("Brak skoku", `Odwiedzone pola: ${path.length} z ${n * n}.${r.isNew ? " Nowy rekord!" : ""} Możesz cofnąć ruch i szukać dalej.`, "Cofnij ruch", undo), 400);
    }
  }

  function undo() {
    if (path.length < 2) return;
    order[path.pop()] = 0;
    pos = path[path.length - 1];
    render();
  }

  boardEl.addEventListener("click", (e) => {
    const b = e.target.closest(".kt");
    if (b) tap(Number(b.dataset.i));
  });
  $("undo").addEventListener("click", undo);
  $("new-game").addEventListener("click", newGame);
  const hintBtn = $("hints");
  const showHints = () => (hintBtn.textContent = hints ? "Podpowiedzi: wł." : "Podpowiedzi: wył.");
  hintBtn.addEventListener("click", () => {
    hints = !hints;
    save("skoczek-hints", hints);
    showHints();
    render();
  });
  showHints();
  pick($("size"), String(n), (v) => {
    n = Number(v);
    save("skoczek-size", n);
    newGame();
  });
  newGame();
})();
