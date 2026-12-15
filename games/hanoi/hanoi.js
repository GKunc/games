// Wieże Hanoi: przenieś stos krążków na prawy słupek. Większy krążek nie może leżeć na mniejszym.

(() => {
  const { $, load, save, record, cover, pick } = Solo;
  const COLORS = ["#FF6F91", "#FF9F5A", "#FFC93C", "#D7F75B", "#5EE0C8", "#7CC7FF", "#B79CFF", "#FFB3D9"];
  const pegsEl = [...document.querySelectorAll(".peg")];
  let n = Number(load("hanoi-n", 4));
  let pegs, held, moves, history;

  function newGame() {
    pegs = [[...Array(n).keys()].map((i) => n - i), [], []];
    held = null;
    moves = 0;
    history = [];
    render();
  }

  function render() {
    pegsEl.forEach((el, p) => {
      el.classList.toggle("is-held", held === p);
      el.querySelector(".disks").innerHTML = pegs[p]
        .map((d, k) => {
          const lifted = held === p && k === pegs[p].length - 1;
          return `<span class="disk${lifted ? " is-lifted" : ""}" style="--w:${30 + (d / n) * 68}%;--c:${COLORS[(d - 1) % COLORS.length]}"></span>`;
        })
        .join("");
    });
    $("moves").textContent = moves;
    $("min").textContent = 2 ** n - 1;
    const best = load(`hanoi-best-${n}`, null);
    $("best").textContent = best == null ? "–" : best;
    $("undo").disabled = !history.length;
  }

  function tap(p) {
    if (held === null) {
      if (pegs[p].length) held = p;
    } else if (held === p) {
      held = null;
    } else {
      const disk = pegs[held][pegs[held].length - 1];
      const top = pegs[p][pegs[p].length - 1];
      if (top !== undefined && top < disk) {
        pegsEl[p].classList.add("is-wrong");
        setTimeout(() => pegsEl[p].classList.remove("is-wrong"), 300);
        Solo.vibrate(60);
        return;
      }
      pegs[p].push(pegs[held].pop());
      history.push([held, p]);
      held = null;
      moves++;
      if (pegs[2].length === n) {
        render();
        const perfect = moves === 2 ** n - 1;
        const r = record(`hanoi-best-${n}`, moves, true);
        return setTimeout(() => cover(perfect ? "Perfekcyjnie!" : "Przeniesione!", `${moves} ruchów, minimum to ${2 ** n - 1}.${r.isNew ? " Nowy rekord!" : ""}${n < 8 ? " Spróbuj z jednym krążkiem więcej." : ""}`, "Jeszcze raz", newGame), 300);
      }
    }
    render();
  }

  pegsEl.forEach((el, p) => el.addEventListener("click", () => tap(p)));
  $("undo").addEventListener("click", () => {
    const last = history.pop();
    if (!last) return;
    pegs[last[0]].push(pegs[last[1]].pop());
    moves++;
    held = null;
    render();
  });
  $("new-game").addEventListener("click", newGame);
  pick($("size"), String(n), (v) => {
    n = Number(v);
    save("hanoi-n", n);
    newGame();
  });
  newGame();
})();
