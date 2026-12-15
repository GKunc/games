// Samotnik: przeskakuj pionkiem przez sąsiedni pionek na wolne pole. Przeskoczony znika.
// Cel: zostawić jeden pionek, najlepiej na środku.

(() => {
  const { $, load, save, record, cover } = Solo;
  const N = 7;
  const boardEl = $("board");
  const inside = (r, c) => r >= 0 && c >= 0 && r < N && c < N && (r >= 2 && r <= 4 || c >= 2 && c <= 4);
  let pegs, sel, history;

  function newGame() {
    pegs = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) pegs.push(inside(r, c) && !(r === 3 && c === 3) ? 1 : 0);
    sel = -1;
    history = [];
    render();
  }

  function jumpsFrom(i) {
    const r = Math.floor(i / N);
    const c = i % N;
    const out = [];
    for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const mr = r + dr, mc = c + dc, tr = r + 2 * dr, tc = c + 2 * dc;
      if (inside(tr, tc) && pegs[mr * N + mc] && !pegs[tr * N + tc]) out.push({ to: tr * N + tc, over: mr * N + mc });
    }
    return out;
  }

  function anyMove() {
    return pegs.some((v, i) => v && jumpsFrom(i).length);
  }

  function render() {
    const targets = sel >= 0 ? jumpsFrom(sel).map((j) => j.to) : [];
    boardEl.innerHTML = pegs
      .map((v, i) => {
        const r = Math.floor(i / N);
        const c = i % N;
        if (!inside(r, c)) return "<span></span>";
        const cls = ["hole", v ? "has-peg" : "", i === sel ? "is-sel" : "", targets.includes(i) ? "is-target" : ""].join(" ");
        return `<button type="button" class="${cls}" data-i="${i}" aria-label="${v ? "pionek" : "puste pole"}"><i></i></button>`;
      })
      .join("");
    const left = pegs.reduce((a, b) => a + b, 0);
    $("left").textContent = left;
    const best = load("samotnik-best", null);
    $("best").textContent = best == null ? "–" : best;
    $("undo").disabled = !history.length;
  }

  function tap(i) {
    if (pegs[i]) {
      sel = sel === i || !jumpsFrom(i).length ? -1 : i;
      if (!jumpsFrom(i).length) {
        boardEl.children[i].classList.add("is-stuck");
        setTimeout(render, 200);
        return;
      }
    } else if (sel >= 0) {
      const jump = jumpsFrom(sel).find((j) => j.to === i);
      if (!jump) return;
      pegs[sel] = 0;
      pegs[jump.over] = 0;
      pegs[i] = 1;
      history.push([sel, jump.over, i]);
      // Ten sam pionek może skakać dalej: zostaje wybrany, jeśli ma ruch.
      sel = jumpsFrom(i).length ? i : -1;
      if (!anyMove()) return end();
    }
    render();
  }

  function end() {
    sel = -1;
    render();
    const left = pegs.reduce((a, b) => a + b, 0);
    const center = left === 1 && pegs[3 * N + 3];
    const r = record("samotnik-best", left, true);
    const title = center ? "Mistrzostwo!" : left === 1 ? "Jeden pionek!" : "Brak ruchów";
    const text = center ? "Został jeden pionek, i to na samym środku." : `Zostało pionków: ${left}.${r.isNew ? " Nowy rekord!" : ""}`;
    setTimeout(() => cover(title, text, "Nowa gra", newGame), 300);
  }

  boardEl.addEventListener("click", (e) => {
    const b = e.target.closest(".hole");
    if (b) tap(Number(b.dataset.i));
  });
  $("undo").addEventListener("click", () => {
    const last = history.pop();
    if (!last) return;
    const [from, over, to] = last;
    pegs[from] = 1;
    pegs[over] = 1;
    pegs[to] = 0;
    sel = -1;
    render();
  });
  $("new-game").addEventListener("click", newGame);
  newGame();
})();
